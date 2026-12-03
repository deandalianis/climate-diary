"""Fetch CCKP's CMIP6 temperature anomalies, re-base them to 1991–2020 with each country's
headline series (station or ERA5) and write the projections table and its run report.

See docs/design/projections.md.
"""

import hashlib
import json
import os
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import NamedTuple

import polars as pl

from climate_diary import __version__
from climate_diary.aggregate.run import SHOWN_YEARS_FOR_A_PAGE
from climate_diary.measurements import load_measurements
from climate_diary.sources.cckp_cmip6 import API_URL, CITATION, CREDIT, LICENCE, SOURCE
from climate_diary.sources.cckp_cmip6.parse import (
    PERCENTILES,
    PERIODS,
    SCENARIOS,
    FileError,
    Values,
    cckp_path,
    parse_response,
)
from climate_diary.sources.cckp_era5 import CITATION as ERA5_CITATION
from climate_diary.sources.cckp_era5 import SOURCE as ERA5_SOURCE
from climate_diary.sources.download import CachedFile, cached_file, fetch_file
from climate_diary.sources.gsoy import SOURCE as STATION_SOURCE
from climate_diary.trends.method import TrendsError
from climate_diary.trends.run import REPORT as TRENDS_REPORT
from climate_diary.trends.run import SERIES, SERIES_REPORT, YEARLY, check_input

MEASUREMENT = "temperature.mean"
CCKP_BASELINE = (1995, 2014)
MIN_OFFSET_YEARS = 14  # 70 % of the baseline's 20 years
TOO_FEW = f"fewer than {MIN_OFFSET_YEARS} shown years in {CCKP_BASELINE[0]}–{CCKP_BASELINE[1]}"
NO_SHOWN = "no shown years"
NO_SERIES = "no mean temperature series"
USER_AGENT = f"climate-diary/{__version__}"  # the API answers Python's default with 403
MAX_ANSWER_BYTES = 5 * 1024 * 1024  # an answer for all countries is about 85 KB
OUTPUT = f"{SOURCE}-country-projections.parquet"
REPORT = f"{SOURCE}-report.json"

SCHEMA = pl.Schema(
    {
        "source": pl.String,
        "country": pl.String,
        "measurement": pl.String,
        "scenario": pl.String,
        "period": pl.String,
        "first_year": pl.Int16,
        "last_year": pl.Int16,
        "percentile": pl.String,
        "value": pl.Float64,
        "unit": pl.String,
        "cckp_anomaly": pl.Float64,
        "offset": pl.Float64,
        "offset_source": pl.String,
        "offset_years": pl.Int16,
        "cckp_path": pl.String,
    }
)


class RunFailed(Exception):
    """An input or an answer cannot be used; nothing was written."""


def offsets(
    yearly: pl.DataFrame,
) -> tuple[dict[str, tuple[float, int]], dict[str, dict[str, object]]]:
    """Per country of the station table, the mean shown mean-temperature anomaly (against
    1991–2020) of CCKP's baseline and the number of years behind it, or why there is none."""
    found: dict[str, tuple[float, int]] = {}
    without: dict[str, dict[str, object]] = {}
    series = yearly.filter(pl.col("measurement") == MEASUREMENT).sort("country", "year")
    for (country,), rows in series.group_by("country", maintain_order=True):
        shown = rows.filter(pl.col("shown") & pl.col("anomaly").is_not_null())
        baseline = shown.filter(pl.col("year").is_between(*CCKP_BASELINE))
        if baseline.height >= MIN_OFFSET_YEARS:
            found[str(country)] = (float(baseline["anomaly"].mean()), baseline.height)
        else:
            reason = TOO_FEW if shown.height else NO_SHOWN
            without[str(country)] = {"reason": reason, "shown_years": baseline.height}
    return found, without


class Offset(NamedTuple):
    value: float
    years: int
    source: str


def headline_offsets(
    station: pl.DataFrame, era5: pl.DataFrame, station_source: str
) -> tuple[dict[str, Offset], dict[str, dict[str, object]]]:
    """Per country, the offset of the series the site shows for its mean temperature, or
    why that series gives none. The station series is shown where it has enough years for a
    country page, or where ERA5 does not have the country; ERA5 everywhere else."""
    mean = pl.col("measurement") == MEASUREMENT
    page = set(
        station.filter(mean & pl.col("shown"))
        .group_by("country")
        .len()
        .filter(pl.col("len") >= SHOWN_YEARS_FOR_A_PAGE)["country"]
    )
    gridded = set(era5.filter(mean)["country"])
    by_source = {station_source: offsets(station), ERA5_SOURCE: offsets(era5)}
    found: dict[str, Offset] = {}
    without: dict[str, dict[str, object]] = {}
    for country in sorted(set(station.filter(mean)["country"]) | gridded):
        source = ERA5_SOURCE if country in gridded - page else station_source
        offset, why = by_source[source]
        if country in offset:
            found[country] = Offset(*offset[country], source)
        else:
            without[country] = {"series": source, **why[country]}
    return found, without


def _era5_input(data_dir: Path) -> tuple[dict[str, str], str]:
    """The ERA5 yearly table, checked against the trends report and made from the series
    table of the last `cckp-era5` run; returns its SHA-256 and ERA5's credit."""
    yearly = YEARLY.format(source=ERA5_SOURCE)
    series = SERIES.format(source=ERA5_SOURCE)
    hint = f"run `climate-diary trends --source {ERA5_SOURCE}`"
    try:
        made, fetched = (
            json.loads((data_dir / name.format(source=ERA5_SOURCE)).read_text("utf-8"))
            for name in (TRENDS_REPORT, SERIES_REPORT)
        )
        expected = str(made["outputs"][yearly])
        stale = made["inputs"][series] != fetched["outputs"][series]
        credit = str(fetched["credit"])
        matches = _digest((data_dir / yearly).read_bytes()) == expected
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise RunFailed(f"{yearly} or its run reports cannot be read; {hint}") from error
    if not matches:
        raise RunFailed(f"{data_dir / yearly} does not match its trends report; {hint}")
    if stale:
        raise RunFailed(f"{data_dir / yearly} is older than {series}; {hint}")
    return {yearly: expected}, credit


def _read(
    period: tuple[int, int], files_dir: Path | None, cache_dir: Path | None, offline: bool
) -> tuple[bytes, dict[str, object], CachedFile | None]:
    """One period's answer (a local folder, the cache, or a download) and its version."""
    name = f"tas-anomaly-{period[0]}-{period[1]}.json"
    if files_dir is not None:
        data = (Path(files_dir) / name).read_bytes()
        return data, {"file": name, "size": len(data), "sha256": _digest(data)}, None
    if cache_dir is None:
        raise ValueError("cache_dir is needed unless a local folder is given")
    cached_name = f"cckp-cmip6-{name}"
    if offline:
        info = cached_file(cache_dir, cached_name)
    else:
        info = fetch_file(
            f"{API_URL}{cckp_path(period)}?_format=json",
            cache_dir,
            cached_name,
            max_bytes=MAX_ANSWER_BYTES,
            allow_chunked=True,
            user_agent=USER_AGENT,
        )
    return info.path.read_bytes(), {**info.metadata(), "changed": info.changed}, info


def _digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _fetch_all(
    files_dir: Path | None, cache_dir: Path | None, offline: bool
) -> tuple[dict[tuple[int, int], Values], list[dict[str, object]], str | None]:
    """Every period's values, the versions of the answers and the date they were fetched
    (the oldest of them; None for local files)."""
    answers: dict[tuple[int, int], Values] = {}
    versions: list[dict[str, object]] = []
    dates: list[str] = []
    for period in PERIODS:
        data, version, info = _read(period, files_dir, cache_dir, offline)
        try:
            answers[period] = parse_response(data, period)
        except FileError as error:
            raise RunFailed(f"{cckp_path(period)}: {error}") from error
        differing = set(answers[period]) ^ set(answers[PERIODS[0]])
        if differing:
            raise RunFailed(
                f"{cckp_path(period)}: not the same countries as the first period "
                f"({', '.join(sorted(differing))})"
            )
        versions.append({"path": cckp_path(period), "version": version})
        if info is not None:
            dates.append(datetime.fromisoformat(info.downloaded_at).date().isoformat())
    return answers, versions, min(dates, default=None)


def _write(data_dir: Path, table: pl.DataFrame, report: dict[str, object]) -> dict[str, object]:
    """The report is removed first and written last, with the SHA-256 of the table."""
    table_path, report_path = data_dir / OUTPUT, data_dir / REPORT
    staged_table = data_dir / f".{OUTPUT}.part"
    staged_report = data_dir / f".{REPORT}.part"
    try:
        table.write_parquet(staged_table)
        report = {**report, "outputs": {OUTPUT: _digest(staged_table.read_bytes())}}
        text = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
        staged_report.write_text(text, encoding="utf-8")
        report_path.unlink(missing_ok=True)
        os.replace(staged_table, table_path)
        os.replace(staged_report, report_path)
    finally:
        staged_table.unlink(missing_ok=True)
        staged_report.unlink(missing_ok=True)
    return report


def run(
    *,
    data_dir: Path,
    cache_dir: Path | None = None,
    files_dir: Path | None = None,
    offline: bool = False,
    station_source: str = STATION_SOURCE,
) -> dict[str, object]:
    """Write `cckp_cmip6-country-projections.parquet` and `cckp_cmip6-report.json` into
    `data_dir`, from its `<station_source>-country-yearly.parquet` and
    `cckp_era5-country-yearly.parquet`.

    Raises DownloadError, RunFailed or OSError; the outputs are then unchanged.
    """
    data_dir = Path(data_dir)
    try:
        inputs = check_input(data_dir, station_source)
    except TrendsError as error:
        raise RunFailed(str(error)) from error
    era5_inputs, era5_credit = _era5_input(data_dir)
    inputs |= era5_inputs
    found, without = headline_offsets(
        pl.read_parquet(data_dir / YEARLY.format(source=station_source)),
        pl.read_parquet(data_dir / YEARLY.format(source=ERA5_SOURCE)),
        station_source,
    )
    answers, versions, fetched = _fetch_all(files_dir, cache_dir, offline)

    covered = set(answers[PERIODS[0]])
    unit = load_measurements()[MEASUREMENT].unit
    rows: list[tuple[object, ...]] = []
    for country in sorted(covered & found.keys()):
        offset, years, source = found[country]
        for scenario in SCENARIOS:
            for period in PERIODS:
                for percentile in PERCENTILES:
                    anomaly = answers[period][country][scenario, percentile]
                    rows.append(
                        (
                            SOURCE,
                            country,
                            MEASUREMENT,
                            scenario,
                            f"{period[0]}-{period[1]}",
                            *period,
                            percentile,
                            anomaly + offset,
                            unit,
                            anomaly,
                            offset,
                            source,
                            years,
                            cckp_path(period),
                        )
                    )
    if not rows:
        raise RunFailed(f"no country has both a CCKP value and an offset ({TOO_FEW})")

    table = pl.DataFrame(rows, schema=SCHEMA, orient="row", strict=True)
    accessed = f"accessed {fetched}" if fetched else "access date not recorded"
    used = Counter(found[country].source for country in covered & found.keys())
    credit = CREDIT.format(accessed=accessed)
    citation = CITATION
    if used[ERA5_SOURCE]:
        credit = f"{credit} Re-base of some countries: {era5_credit}"
        citation = f"{CITATION}; {ERA5_CITATION}"
    report: dict[str, object] = {
        "source": SOURCE,
        "status": "complete",
        "licence": LICENCE,
        "credit": credit,
        "citation": citation,
        "measurement": MEASUREMENT,
        "station_source": station_source,
        "baseline": {
            "cckp": list(CCKP_BASELINE),
            "ours": [1991, 2020],
            "min_offset_years": MIN_OFFSET_YEARS,
            "station_headline_min_shown_years": SHOWN_YEARS_FOR_A_PAGE,
        },
        "inputs": inputs,
        "fetched": fetched,
        "files": versions,
        "rows": table.height,
        "countries": table["country"].n_unique(),
        "offset_sources": dict(sorted(used.items())),
        "countries_without_projection": [
            {
                "country": country,
                **without.get(country, {"series": None, "reason": NO_SERIES, "shown_years": 0}),
            }
            for country in sorted(covered - found.keys())
        ],
        "countries_not_in_cckp": sorted(found.keys() - covered),
    }
    return _write(data_dir, table, report)
