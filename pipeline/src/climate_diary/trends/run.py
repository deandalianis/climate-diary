"""Read the country yearly series, compute decadal values and trends and write them."""

import dataclasses
import hashlib
import json
import os
import time
from collections import Counter
from pathlib import Path

import polars as pl

from climate_diary.sources.gsoy import SOURCE
from climate_diary.trends.method import Method, TrendsError, load_method
from climate_diary.trends.series import DECADE_SCHEMA, RECORD, SINCE, TREND_SCHEMA, decades, trends

YEARLY = "{source}-country-yearly.parquet"
YEARLY_REPORT = "{source}-country-yearly-report.json"
DECADAL = "{source}-country-decadal.parquet"
TRENDS = "{source}-country-trends.parquet"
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


def _sha256(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def check_input(data_dir: Path, source: str) -> dict[str, str]:
    """The country yearly table, checked against the SHA-256 its run report gives."""
    table = data_dir / YEARLY.format(source=source)
    report_path = data_dir / YEARLY_REPORT.format(source=source)
    hint = "run `climate-diary aggregate`"
    try:
        expected = json.loads(report_path.read_text("utf-8"))["outputs"][table.name]
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise TrendsError(f"{report_path} is missing or cannot be read; {hint}") from error
    if not table.is_file() or _sha256(table) != expected:
        raise TrendsError(f"{table} is missing or does not match {report_path}; {hint}")
    return {table.name: str(expected)}


def compute(
    yearly: pl.DataFrame, method: Method
) -> tuple[pl.DataFrame, pl.DataFrame, dict[str, dict[str, object]]]:
    """Decadal values and trends of every country and measurement in the yearly table,
    and counts for the report."""
    since = SINCE.format(year=method.since)
    decadal_parts: list[pl.DataFrame] = []
    trend_parts: list[pl.DataFrame] = []
    summary: dict[str, dict[str, object]] = {}
    for (measurement,), part in yearly.sort("measurement").group_by(
        "measurement", maintain_order=True
    ):
        shown_years = part.filter(pl.col("shown") & pl.col("anomaly").is_not_null())["year"]
        end_year = int(shown_years.max()) if shown_years.len() else None
        given: Counter[str] = Counter()
        not_given: Counter[str] = Counter()
        disagree: list[str] = []
        decades_given = 0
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
    return (
        decadal.sort("country", "measurement", "kind", "first_year"),
        trend_table.sort("country", "measurement", "period"),
        summary,
    )


def run(data_dir: Path, *, source: str = SOURCE) -> dict[str, object]:
    """Write `<source>-country-decadal.parquet`, `<source>-country-trends.parquet` and
    their report into `data_dir`.

    Raises TrendsError or OSError; the outputs are then unchanged. The report is removed
    first and written last, with the tables' SHA-256.
    """
    started = time.monotonic()
    data_dir = Path(data_dir)
    method = load_method()
    inputs = check_input(data_dir, source)
    yearly = pl.read_parquet(data_dir / YEARLY.format(source=source))
    decadal, trend_table, summary = compute(yearly, method)

    tables = {DECADAL.format(source=source): decadal, TRENDS.format(source=source): trend_table}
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
            "decadal_rows": decadal.height,
            "trend_rows": trend_table.height,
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
