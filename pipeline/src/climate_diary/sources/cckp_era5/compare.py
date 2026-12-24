"""Compare each country's station series with its ERA5 series.

The station series is the one that stands for the country (`climate_diary.headline`): of
the primary station source, or of the next where that one stands in. See
docs/design/gridded-temperature.md ("Comparison with the station series"). Writes
`cckp_era5-comparison.json`: per measurement and country, the station source, how closely the
two follow each other year by year, and both trends since 1971 by the trends stage's method,
over the window of that source's station trends. ERA5's precipitation has no trend
(docs/design/era5-measurements.md).
"""

import hashlib
import json
import math
import os
from collections import Counter
from pathlib import Path

import numpy as np
import polars as pl

from climate_diary.aggregate.method import load_method as load_aggregate_method
from climate_diary.aggregate.run import RATIO_UNIT
from climate_diary.headline import series_source, station_order
from climate_diary.sources.cckp_era5 import SOURCE
from climate_diary.sources.cckp_era5.variables import Variable, load_variables, stands_in
from climate_diary.trends.gridded import anomalies
from climate_diary.trends.method import Method, load_method
from climate_diary.trends.series import SINCE, trends

STATION_TABLE = "{source}-country-yearly.parquet"
STATION_REPORT = "{source}-country-yearly-report.json"
TRENDS_TABLE = "{source}-country-trends.parquet"
TRENDS_REPORT = "{source}-country-trends-report.json"
GRIDDED_TABLE = f"{SOURCE}-country-series.parquet"
GRIDDED_REPORT = f"{SOURCE}-report.json"
OUTPUT = f"{SOURCE}-comparison.json"
PUBLISHED = "temperature.mean"  # the measurement whose comparison the output set holds
REFERENCE_COUNTRIES = ("GRC", "ARG", "TCD")  # methodology.md, "How the test came out"
MIN_YEARS_COMPARED = 10


class CompareError(Exception):
    """An input is missing or does not match its run report; nothing was written."""


def _sha256(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def _checked(data_dir: Path, table: str, report: str, command: str) -> tuple[str, dict]:
    """The SHA-256 of `table`, checked against the run report that wrote it, and that
    report."""
    path, report_path = data_dir / table, data_dir / report
    hint = f"run `climate-diary {command}`"
    try:
        content = json.loads(report_path.read_text("utf-8"))
        expected = content["outputs"][table]
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise CompareError(f"{report_path} is missing or cannot be read; {hint}") from error
    if not path.is_file() or _sha256(path) != expected:
        raise CompareError(f"{path} is missing or does not match {report_path}; {hint}")
    return str(expected), content


def _correlation(a: np.ndarray, b: np.ndarray) -> float | None:
    da, db = a - a.mean(), b - b.mean()
    scale = math.sqrt(float(np.dot(da, da)) * float(np.dot(db, db)))
    return None if scale == 0 else float(np.dot(da, db)) / scale


def _closeness(years: np.ndarray, ours: np.ndarray, theirs: np.ndarray) -> dict | None:
    """How closely two series follow each other over the given years. The RMS difference
    is taken after each series has its own mean over those years removed, so a constant
    offset (ERA5 is the whole country's area, the stations are where people measure) does
    not count."""
    if years.size < MIN_YEARS_COMPARED:
        return None
    differences = (ours - ours.mean()) - (theirs - theirs.mean())
    correlation = _correlation(ours, theirs)
    return {
        "years": int(years.size),
        "first_year": int(years.min()),
        "last_year": int(years.max()),
        "correlation": None if correlation is None else round(correlation, 3),
        "rms_difference": round(math.sqrt(float(np.mean(differences**2))), 3),
        "mean_offset": round(float(ours.mean() - theirs.mean()), 3),
    }


def _trend(row: dict[str, object] | None) -> dict[str, object] | None:
    if row is None or not row["given"]:
        return None
    return {
        "per_decade": round(float(row["rate"]), 3),
        "low": round(float(row["rate_low"]), 3),
        "high": round(float(row["rate_high"]), 3),
    }


def _anomalies(gridded: list[tuple[int, float]], variable: Variable) -> pl.DataFrame:
    """One country's ERA5 series with its anomalies, as the trends stage makes them."""
    return anomalies(
        pl.DataFrame(
            {"year": [y for y, _ in gridded], "value": [v for _, v in gridded]},
            schema={"year": pl.Int16, "value": pl.Float64},
        ).with_columns(
            source=pl.lit(SOURCE),
            country=pl.lit(""),
            measurement=pl.lit(variable.measurement),
            unit=pl.lit(variable.unit),
        )
    )


def gridded_trend(
    gridded: list[tuple[int, float]],
    end_year: int | None,
    method: Method,
    measurement: str = PUBLISHED,
) -> dict[str, object] | None:
    """The ERA5 trend since 1971 as `trends --source cckp_era5` computes it: the same
    anomalies and method, over the same window as the station trends. None where ERA5 is
    given no trend."""
    if end_year is None or not gridded or not stands_in(measurement):
        return None
    rows = _anomalies(gridded, load_variables()[measurement])
    since = SINCE.format(year=method.since)
    fitted = trends(rows, end_year, method).filter(pl.col("period") == since)
    return _trend(fitted.row(0, named=True))


def compare_country(
    station: list[tuple[int, float, bool]],
    gridded: list[tuple[int, float]],
    station_trend: dict[str, object] | None,
    era5_trend: dict[str, object] | None,
) -> dict[str, object] | None:
    """`station`: (year, value, shown) of the station series; `gridded`: (year, value), in
    the same unit;
    the trends as `_trend` gives them."""
    era5 = dict(gridded)
    pairs = [(y, v, s, era5[y]) for y, v, s in station if y in era5]
    every = np.array([p[0] for p in pairs]), np.array([p[1] for p in pairs])
    all_years = _closeness(every[0], every[1], np.array([p[3] for p in pairs]))
    if all_years is None:
        return None
    shown = [p for p in pairs if p[2]]
    shown_years = _closeness(
        np.array([p[0] for p in shown]),
        np.array([p[1] for p in shown]),
        np.array([p[3] for p in shown]),
    )
    differ = None
    if station_trend and era5_trend:
        gap = abs(station_trend["per_decade"] - era5_trend["per_decade"])
        halves = sum((t["high"] - t["low"]) / 2 for t in (station_trend, era5_trend))
        differ = gap > halves
    return {
        "all_years": all_years,
        "shown_years": shown_years,
        "trend_since_1971": {"station": station_trend, "era5": era5_trend},
        "trends_differ": differ,
    }


def _compared_value(measurement: str) -> str:
    """The column the two series are compared by. The depths of precipitation at a few
    gauges and over a whole country differ too much: there it is percent of normal."""
    ratio = load_aggregate_method().measurements[measurement] == "ratio"
    return "anomaly" if ratio else "value"


def _compare_measurement(
    variable: Variable,
    stations: dict[str, pl.DataFrame],
    station_trends: dict[str, pl.DataFrame],
    end_years: dict[str, int | None],
    gridded: pl.DataFrame,
    method: Method,
) -> dict[str, object]:
    """One measurement's part of the report. `stations` and `station_trends` hold its rows
    per station source, `gridded` ERA5's."""
    measurement = variable.measurement
    column = _compared_value(measurement)
    since = SINCE.format(year=method.since)
    yearly: dict[str, dict[str, pl.DataFrame]] = {}  # country -> source -> its series
    for source, table in stations.items():
        for (country,), rows in table.sort("year").group_by("country", maintain_order=True):
            yearly.setdefault(country, {})[source] = rows
    trend_of = {
        (source, row["country"]): row
        for source, table in station_trends.items()
        for row in table.filter(pl.col("period") == since).iter_rows(named=True)
    }
    by_country: dict[str, list[tuple[int, float]]] = {}
    for country, year, value in gridded.select("country", "year", "value").sort("year").iter_rows():
        by_country.setdefault(country, []).append((year, value))

    countries: dict[str, dict] = {}
    for country in sorted(set(yearly) & set(by_country)):
        by_source = yearly[country]
        source = series_source(
            measurement, {name: int(rows["shown"].sum()) for name, rows in by_source.items()}
        )
        station = by_source[source].filter(pl.col(column).is_not_null())
        series = by_country[country]
        beside = series
        if column == "anomaly":
            own = _anomalies(series, variable).filter(pl.col(column).is_not_null())
            beside = list(own.select("year", column).iter_rows())
        result = compare_country(
            list(station.select("year", column, "shown").iter_rows()),
            beside,
            _trend(trend_of.get((source, country))),
            gridded_trend(series, end_years[source], method, measurement),
        )
        if result is not None:
            countries[country] = {"station_source": source, **result}
    ordered = {c: countries[c] for c in REFERENCE_COUNTRIES if c in countries}
    ordered |= {c: countries[c] for c in countries if c not in ordered}
    used = Counter(result["station_source"] for result in ordered.values())
    return {
        "measurement": measurement,
        "unit": RATIO_UNIT if column == "anomaly" else variable.unit,
        "station_sources": list(stations),
        "trend_window": {"first": method.since, "last": end_years},
        "reference_countries": list(REFERENCE_COUNTRIES),
        "countries_compared": len(ordered),
        "countries_by_source": {source: used[source] for source in stations},
        "trends_differ": sorted(c for c, r in ordered.items() if r["trends_differ"]),
        "countries": ordered,
    }


def run(data_dir: Path) -> dict[str, object]:
    """Compare every country that has both series, for every measurement ERA5 gives; write
    `cckp_era5-comparison.json`.

    Reads every station source's yearly series (`aggregate`) and trends (`trends`) and the
    ERA5 series (`cckp-era5`), each checked against its run report.
    """
    data_dir = Path(data_dir)
    method = load_method()
    inputs: dict[str, str] = {}

    def read(name: str, report: str, command: str, columns: list[str]) -> tuple[pl.DataFrame, dict]:
        inputs[name], content = _checked(data_dir, name, report, command)
        table = pl.read_parquet(data_dir / name)
        if not {"measurement", *columns} <= set(table.columns):
            raise CompareError(f"{name} does not have the columns {columns}")
        return table.select("measurement", *columns), content

    gridded, _ = read(GRIDDED_TABLE, GRIDDED_REPORT, "cckp-era5", ["country", "year", "value"])
    known = load_variables()
    given = [m for m in known if m in set(gridded["measurement"])]
    yearly: dict[str, pl.DataFrame] = {}
    fitted: dict[str, pl.DataFrame] = {}
    trend_reports: dict[str, dict] = {}
    for source in sorted({source for m in given for source in station_order(m)}):
        option = "" if source == "gsoy" else f" --source {source}"
        yearly[source], _ = read(
            STATION_TABLE.format(source=source),
            STATION_REPORT.format(source=source),
            f"aggregate{option}",
            ["country", "year", "value", "anomaly", "shown"],
        )
        fitted[source], trend_reports[source] = read(
            TRENDS_TABLE.format(source=source),
            TRENDS_REPORT.format(source=source),
            f"trends{option}",
            ["country", "period", "given", "rate", "rate_low", "rate_high"],
        )

    measurements: dict[str, dict] = {}
    for measurement in given:
        of_it = pl.col("measurement") == measurement
        end_years: dict[str, int | None] = {}
        for source in station_order(measurement):
            try:
                end_years[source] = trend_reports[source]["measurements"][measurement]["end_year"]
            except (KeyError, TypeError) as error:
                name = TRENDS_REPORT.format(source=source)
                raise CompareError(f"{name} has no end year for {measurement}") from error
        measurements[measurement] = _compare_measurement(
            known[measurement],
            {source: yearly[source].filter(of_it) for source in end_years},
            {source: fitted[source].filter(of_it) for source in end_years},
            end_years,
            gridded.filter(of_it),
            method,
        )
    report: dict[str, object] = {
        "gridded_source": SOURCE,
        "inputs": inputs,
        "measurements": measurements,
    }
    staged = data_dir / f".{OUTPUT}.part"
    try:
        staged.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", "utf-8")
        os.replace(staged, data_dir / OUTPUT)
    finally:
        staged.unlink(missing_ok=True)
    return report
