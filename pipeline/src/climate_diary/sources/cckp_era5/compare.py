"""Compare each country's station series (GSOY) with its ERA5 series.

See docs/design/gridded-temperature.md ("Comparison with the station series"). Writes
`cckp_era5-comparison.json`: per country, how closely the two follow each other year by
year, and both trends since 1971 by the trends stage's method and window.
"""

import hashlib
import json
import math
import os
from pathlib import Path

import numpy as np
import polars as pl

from climate_diary.sources.cckp_era5 import SOURCE
from climate_diary.trends.method import Method, load_method
from climate_diary.trends.series import SINCE, trends

STATION_SOURCE = "gsoy"
STATION_TABLE = f"{STATION_SOURCE}-country-yearly.parquet"
STATION_REPORT = f"{STATION_SOURCE}-country-yearly-report.json"
TRENDS_TABLE = f"{STATION_SOURCE}-country-trends.parquet"
TRENDS_REPORT = f"{STATION_SOURCE}-country-trends-report.json"
GRIDDED_TABLE = f"{SOURCE}-country-series.parquet"
GRIDDED_REPORT = f"{SOURCE}-report.json"
OUTPUT = f"{SOURCE}-comparison.json"
MEASUREMENT = "temperature.mean"
REFERENCE_COUNTRIES = ("GRC", "ARG", "TCD")  # methodology.md, "How the test came out"
NORMAL = (1991, 2020)  # the base period both series are re-zeroed to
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


def gridded_trend(
    gridded: list[tuple[int, float]], end_year: int | None, method: Method
) -> dict[str, object] | None:
    """The ERA5 trend since 1971 by the trends stage's method, every year counting as
    shown, over the same window as the station trends."""
    values = dict(gridded)
    base = [values[y] for y in range(NORMAL[0], NORMAL[1] + 1) if y in values]
    if end_year is None or len(base) < NORMAL[1] - NORMAL[0] + 1:
        return None
    normal = sum(base) / len(base)
    rows = pl.DataFrame(
        {
            "year": [y for y, _ in gridded],
            "value": [v for _, v in gridded],
            "anomaly": [v - normal for _, v in gridded],
            "shown": [True] * len(gridded),
        },
        schema={"year": pl.Int16, "value": pl.Float64, "anomaly": pl.Float64, "shown": pl.Boolean},
    )
    since = SINCE.format(year=method.since)
    fitted = trends(rows, end_year, method).filter(pl.col("period") == since)
    return _trend(fitted.row(0, named=True))


def compare_country(
    station: list[tuple[int, float, bool]],
    gridded: list[tuple[int, float]],
    station_trend: dict[str, object] | None,
    era5_trend: dict[str, object] | None,
) -> dict[str, object] | None:
    """`station`: (year, value, shown) of the station series; `gridded`: (year, value);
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


def run(data_dir: Path) -> dict[str, object]:
    """Compare every country that has both series; write `cckp_era5-comparison.json`.

    Reads the station yearly series (`aggregate`), its trends (`trends`) and the ERA5
    series (`cckp-era5`), each checked against its run report.
    """
    data_dir = Path(data_dir)
    method = load_method()
    inputs: dict[str, str] = {}
    inputs[STATION_TABLE], _ = _checked(data_dir, STATION_TABLE, STATION_REPORT, "aggregate")
    inputs[TRENDS_TABLE], trends_report = _checked(data_dir, TRENDS_TABLE, TRENDS_REPORT, "trends")
    inputs[GRIDDED_TABLE], _ = _checked(data_dir, GRIDDED_TABLE, GRIDDED_REPORT, "cckp-era5")
    try:
        end_year = trends_report["measurements"][MEASUREMENT]["end_year"]
    except (KeyError, TypeError) as error:
        raise CompareError(f"{TRENDS_REPORT} has no end year for {MEASUREMENT}") from error

    def read(name: str, columns: list[str]) -> pl.DataFrame:
        table = pl.read_parquet(data_dir / name)
        if not {"measurement", *columns} <= set(table.columns):
            raise CompareError(f"{name} does not have the columns {columns}")
        return table.filter(pl.col("measurement") == MEASUREMENT).select(columns)

    stations = read(STATION_TABLE, ["country", "year", "value", "shown"]).filter(
        pl.col("value").is_not_null()
    )
    gridded = read(GRIDDED_TABLE, ["country", "year", "value"])
    since = SINCE.format(year=method.since)
    station_trends = {
        row["country"]: row
        for row in read(
            TRENDS_TABLE, ["country", "period", "given", "rate", "rate_low", "rate_high"]
        )
        .filter(pl.col("period") == since)
        .iter_rows(named=True)
    }
    by_country: dict[str, list[tuple[int, float]]] = {}
    for country, year, value in gridded.sort("year").iter_rows():
        by_country.setdefault(country, []).append((year, value))

    countries: dict[str, object] = {}
    for (country,), rows in stations.sort("year").group_by("country", maintain_order=True):
        if country not in by_country:
            continue
        result = compare_country(
            list(rows.select("year", "value", "shown").iter_rows()),
            by_country[country],
            _trend(station_trends.get(country)),
            gridded_trend(by_country[country], end_year, method),
        )
        if result is not None:
            countries[country] = result
    ordered = {c: countries[c] for c in REFERENCE_COUNTRIES if c in countries}
    ordered |= {c: countries[c] for c in sorted(countries) if c not in ordered}
    report: dict[str, object] = {
        "measurement": MEASUREMENT,
        "station_source": STATION_SOURCE,
        "gridded_source": SOURCE,
        "inputs": inputs,
        "trend_window": {"first": method.since, "last": end_year},
        "reference_countries": list(REFERENCE_COUNTRIES),
        "countries_compared": len(ordered),
        "trends_differ": sorted(c for c, r in ordered.items() if r["trends_differ"]),
        "countries": ordered,
    }
    staged = data_dir / f".{OUTPUT}.part"
    try:
        staged.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", "utf-8")
        os.replace(staged, data_dir / OUTPUT)
    finally:
        staged.unlink(missing_ok=True)
    return report
