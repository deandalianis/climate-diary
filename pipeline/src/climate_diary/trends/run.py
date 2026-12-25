"""Read the country yearly series, compute decadal values, trends and the smoothed line,
and write them.

A station source's yearly series come from the aggregate stage. A gridded source (ERA5, GPCC)
has only the country-series table, so its yearly table is made and written here first.
"""

import dataclasses
import hashlib
import json
import os
import time
from collections import Counter
from collections.abc import Mapping
from pathlib import Path

import polars as pl

from climate_diary.aggregate.method import load_method as load_aggregate_method
from climate_diary.aggregate.run import RATIO_UNIT
from climate_diary.headline import station_order
from climate_diary.sources.gpcc import SOURCE as GPCC
from climate_diary.sources.gpcc import load_definition as load_gpcc
from climate_diary.sources.gsoy import SOURCE
from climate_diary.trends.gridded import GRIDDED_SOURCES, anomalies, baseline, has_trends
from climate_diary.trends.method import Method, TrendsError, load_method
from climate_diary.trends.series import DECADE_SCHEMA, RECORD, SINCE, TREND_SCHEMA, decades, trends
from climate_diary.trends.smooth import SMOOTH_SCHEMA, smoothed

YEARLY = "{source}-country-yearly.parquet"
YEARLY_REPORT = "{source}-country-yearly-report.json"
SERIES = "{source}-country-series.parquet"
SERIES_REPORT = "{source}-report.json"
DECADAL = "{source}-country-decadal.parquet"
TRENDS = "{source}-country-trends.parquet"
SMOOTHED = "{source}-country-smoothed.parquet"
REPORT = "{source}-country-trends-report.json"

KEY_SCHEMA = {"source": pl.String, "country": pl.String, "measurement": pl.String}
DECADAL_SCHEMA = pl.Schema(
    {
        **KEY_SCHEMA,
        **{name: DECADE_SCHEMA[name] for name in ("kind", "first_year", "last_year", "years")},
        "value": pl.Float64,
        "unit": pl.String,
        "anomaly": pl.Float64,
        "anomaly_unit": pl.String,
        **{name: DECADE_SCHEMA[name] for name in ("change", "given", "reason")},
    }
)
TRENDS_SCHEMA = pl.Schema(
    {
        **KEY_SCHEMA,
        **{name: TREND_SCHEMA[name] for name in ("period", "first_year", "last_year", "years")},
        "anomaly_unit": pl.String,
        **{
            name: TREND_SCHEMA[name]
            for name in TREND_SCHEMA.names()
            if name not in ("period", "first_year", "last_year", "years")
        },
    }
)
SMOOTHED_SCHEMA = pl.Schema(
    {
        **KEY_SCHEMA,
        "year": SMOOTH_SCHEMA["year"],
        "anomaly_smooth": SMOOTH_SCHEMA["anomaly_smooth"],
        "anomaly_unit": pl.String,
        "line": SMOOTH_SCHEMA["line"],
    }
)


def _sha256(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def _checked(data_dir: Path, name: str, report_name: str, command: str) -> tuple[str, dict]:
    """The SHA-256 of the table `name`, checked against the one its run report gives, and
    that report."""
    table = data_dir / name
    report_path = data_dir / report_name
    hint = f"run `climate-diary {command}`"
    try:
        report = json.loads(report_path.read_text("utf-8"))
        expected = report["outputs"][name]
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise TrendsError(f"{report_path} is missing or cannot be read; {hint}") from error
    if not table.is_file() or _sha256(table) != expected:
        raise TrendsError(f"{table} is missing or does not match {report_path}; {hint}")
    return str(expected), report


def check_input(data_dir: Path, source: str) -> dict[str, str]:
    """The country yearly table, checked against the SHA-256 its run report gives."""
    table = YEARLY.format(source=source)
    report = YEARLY_REPORT.format(source=source)
    checksum, _ = _checked(data_dir, table, report, f"aggregate --source {source}")
    return {table: checksum}


def gridded_input(
    data_dir: Path, source: str
) -> tuple[dict[str, str], pl.DataFrame, dict[str, int], dict[str, str]]:
    """The SHA-256 of the inputs, a gridded source's yearly table, made from its
    country-series table, and per measurement the end of the `since` window and the station
    source it comes from: the primary one, whose trends the headline station series have
    (none for GPCC, whose window ends with its own last year).
    A measurement that ERA5 only runs beside the stations (precipitation) has no such end: its
    long-term change is not to be read (docs/design/era5-measurements.md)."""
    series = SERIES.format(source=source)
    series_sha, _ = _checked(
        data_dir, series, SERIES_REPORT.format(source=source), source.replace("_", "-")
    )
    inputs = {series: series_sha}
    yearly = anomalies(pl.read_parquet(data_dir / series))
    end_years: dict[str, int] = {}
    end_from: dict[str, str] = {}
    if source == GPCC:
        # Its own last year: it stops before the stations do (gpcc-precipitation.md)
        return inputs, yearly, {load_gpcc().measurement: load_gpcc().last_year}, end_from
    for measurement in yearly["measurement"].unique().sort():
        if not has_trends(source, measurement):
            continue
        station = station_order(measurement)[0]
        table, report_name = TRENDS.format(source=station), REPORT.format(source=station)
        inputs[table], report = _checked(data_dir, table, report_name, f"trends --source {station}")
        try:
            end_years[measurement] = int(report["measurements"][measurement]["end_year"])
        except (KeyError, TypeError, ValueError) as error:
            raise TrendsError(
                f"{data_dir / report_name} has no end year for {measurement}"
            ) from error
        end_from[measurement] = station
    return inputs, yearly, end_years, end_from


def compute(
    yearly: pl.DataFrame, method: Method, end_years: Mapping[str, int] | None = None
) -> tuple[pl.DataFrame, pl.DataFrame, pl.DataFrame, dict[str, dict[str, object]]]:
    """Decadal values, trends and smoothed lines of every country and measurement in the
    yearly table, and counts for the report. The `since` window of a measurement ends at its year in
    `end_years`, or without them at the last year shown in any country of the table."""
    since = SINCE.format(year=method.since)
    decadal_parts: list[pl.DataFrame] = []
    trend_parts: list[pl.DataFrame] = []
    smooth_parts: list[pl.DataFrame] = []
    never_below_zero = load_aggregate_method().never_below_zero
    summary: dict[str, dict[str, object]] = {}
    for (measurement,), part in yearly.sort("measurement").group_by(
        "measurement", maintain_order=True
    ):
        if end_years is None:
            shown_years = part.filter(pl.col("shown") & pl.col("anomaly").is_not_null())["year"]
            end_year = int(shown_years.max()) if shown_years.len() else None
        else:
            end_year = end_years[measurement]
        given: Counter[str] = Counter()
        not_given: Counter[str] = Counter()
        disagree: list[str] = []
        decades_given = 0
        years_smoothed = years_without_line = 0
        series = 0
        for (country,), rows in part.sort("country", "year").group_by(
            "country", maintain_order=True
        ):
            series += 1
            keys = {"source": rows["source"][0], "country": country, "measurement": measurement}
            unit, anomaly_unit = rows["unit"][0], rows["anomaly_unit"][0]
            periods = decades(rows, method)
            decades_given += int(periods.filter(pl.col("kind") == "decade")["given"].sum())
            decadal_parts.append(
                periods.with_columns(
                    **{name: pl.lit(value) for name, value in keys.items()},
                    unit=pl.lit(unit),
                    anomaly_unit=pl.lit(anomaly_unit),
                ).select(DECADAL_SCHEMA.names())
            )
            fitted = trends(rows, end_year, method)
            trend_parts.append(
                fitted.with_columns(
                    **{name: pl.lit(value) for name, value in keys.items()},
                    anomaly_unit=pl.lit(anomaly_unit),
                ).select(TRENDS_SCHEMA.names())
            )
            floor = None
            normal = rows["normal"].drop_nulls()
            if measurement in never_below_zero and normal.len():
                # The anomaly of a value of zero.
                floor = 0.0 if anomaly_unit == RATIO_UNIT else -float(normal[0])
            line = smoothed(rows, method, floor=floor)
            years_smoothed += line["line"].count()
            years_without_line += line["line"].null_count()
            smooth_parts.append(
                line.with_columns(
                    **{name: pl.lit(value) for name, value in keys.items()},
                    anomaly_unit=pl.lit(anomaly_unit),
                ).select(SMOOTHED_SCHEMA.names())
            )
            for trend in fitted.iter_rows(named=True):
                if not trend["given"]:
                    not_given[trend["reason"]] += 1
                    continue
                given[trend["period"]] += 1
                if not trend["rate_low"] <= trend["theil_sen"] <= trend["rate_high"]:
                    disagree.append(f"{country} {trend['period']}")
        summary[measurement] = {
            "end_year": end_year,
            "series": series,
            "decades_given": decades_given,
            "trends_given": {period: given[period] for period in sorted((RECORD, since))},
            "trends_not_given": dict(sorted(not_given.items())),
            "theil_sen_outside_interval": disagree,
            "years_smoothed": years_smoothed,
            "years_without_line": years_without_line,
        }
    decadal = (
        pl.concat(decadal_parts).cast(DECADAL_SCHEMA)
        if decadal_parts
        else pl.DataFrame(schema=DECADAL_SCHEMA)
    )
    trend_table = (
        pl.concat(trend_parts).cast(TRENDS_SCHEMA)
        if trend_parts
        else pl.DataFrame(schema=TRENDS_SCHEMA)
    )
    smooth_table = (
        pl.concat(smooth_parts).cast(SMOOTHED_SCHEMA)
        if smooth_parts
        else pl.DataFrame(schema=SMOOTHED_SCHEMA)
    )
    return (
        decadal.sort("country", "measurement", "kind", "first_year"),
        trend_table.sort("country", "measurement", "period"),
        smooth_table.sort("country", "measurement", "year"),
        summary,
    )


def run(data_dir: Path, *, source: str = SOURCE) -> dict[str, object]:
    """Write `<source>-country-decadal.parquet`, `<source>-country-trends.parquet`,
    `<source>-country-smoothed.parquet` and their report into `data_dir`; for a gridded
    source, `<source>-country-yearly.parquet` (its anomalies) too.

    Raises TrendsError or OSError; the outputs are then unchanged. The report is removed
    first and written last, with the tables' SHA-256.
    """
    started = time.monotonic()
    data_dir = Path(data_dir)
    method = load_method()
    tables: dict[str, pl.DataFrame] = {}
    extra: dict[str, object] = {}
    if source in GRIDDED_SOURCES:
        inputs, yearly, end_years, end_from = gridded_input(data_dir, source)
        tables[YEARLY.format(source=source)] = yearly
        trended = yearly.filter(pl.col("measurement").is_in(list(end_years)))
        extra = {"baseline": baseline(), "window_end_from": end_from, "yearly_rows": yearly.height}
    else:
        inputs, end_years = check_input(data_dir, source), None
        trended = pl.read_parquet(data_dir / YEARLY.format(source=source))
    decadal, trend_table, smooth_table, summary = compute(trended, method, end_years)

    tables[DECADAL.format(source=source)] = decadal
    tables[TRENDS.format(source=source)] = trend_table
    tables[SMOOTHED.format(source=source)] = smooth_table
    report_path = data_dir / REPORT.format(source=source)
    staged = {name: data_dir / f".{name}.part" for name in tables}
    staged_report = data_dir / f".{report_path.name}.part"
    try:
        for name, table in tables.items():
            table.write_parquet(staged[name])
        report: dict[str, object] = {
            "source": source,
            "inputs": inputs,
            "method": {
                key: [list(item) for item in value] if key == "normals" else value
                for key, value in dataclasses.asdict(method).items()
            },
            **extra,
            "decadal_rows": decadal.height,
            "trend_rows": trend_table.height,
            "smoothed_rows": smooth_table.height,
            "measurements": summary,
            "seconds": round(time.monotonic() - started, 1),
            "outputs": {name: _sha256(path) for name, path in staged.items()},
        }
        staged_report.write_text(
            json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )
        report_path.unlink(missing_ok=True)
        for name, path in staged.items():
            os.replace(path, data_dir / name)
        os.replace(staged_report, report_path)
    finally:
        for path in (*staged.values(), staged_report):
            path.unlink(missing_ok=True)
    return report
