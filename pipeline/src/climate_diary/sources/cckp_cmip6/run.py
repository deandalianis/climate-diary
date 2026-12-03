"""Fetch CCKP's CMIP6 temperature anomalies, re-base them to 1991–2020 with our observed
series and write the projections table and its run report.

See docs/design/projections.md.
"""

import hashlib
import json
import os
from datetime import datetime
from pathlib import Path

import polars as pl

from climate_diary import __version__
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
from climate_diary.sources.download import CachedFile, cached_file, fetch_file
from climate_diary.sources.gsoy import SOURCE as STATION_SOURCE
from climate_diary.trends.method import TrendsError
from climate_diary.trends.run import YEARLY, check_input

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
    `data_dir`, from its `<station_source>-country-yearly.parquet`.

    Raises DownloadError, RunFailed or OSError; the outputs are then unchanged.
    """
    data_dir = Path(data_dir)
    try:
        inputs = check_input(data_dir, station_source)
    except TrendsError as error:
        raise RunFailed(str(error)) from error
    yearly = pl.read_parquet(data_dir / YEARLY.format(source=station_source))
    found, without = offsets(yearly)
    answers, versions, fetched = _fetch_all(files_dir, cache_dir, offline)

    covered = set(answers[PERIODS[0]])
    unit = load_measurements()[MEASUREMENT].unit
    rows: list[tuple[object, ...]] = []
    for country in sorted(covered & found.keys()):
        offset, years = found[country]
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
                            years,
                            cckp_path(period),
                        )
                    )
    if not rows:
        raise RunFailed(f"no country has both a CCKP value and an offset ({TOO_FEW})")

    table = pl.DataFrame(rows, schema=SCHEMA, orient="row", strict=True)
    accessed = f"accessed {fetched}" if fetched else "access date not recorded"
    report: dict[str, object] = {
        "source": SOURCE,
        "status": "complete",
        "licence": LICENCE,
        "credit": CREDIT.format(accessed=accessed),
        "citation": CITATION,
        "measurement": MEASUREMENT,
        "station_source": station_source,
        "baseline": {
            "cckp": list(CCKP_BASELINE),
            "ours": [1991, 2020],
            "min_offset_years": MIN_OFFSET_YEARS,
        },
        "inputs": inputs,
        "fetched": fetched,
        "files": versions,
        "rows": table.height,
        "countries": table["country"].n_unique(),
        "countries_without_projection": [
            {"country": country, **without.get(country, {"reason": NO_SERIES, "shown_years": 0})}
            for country in sorted(covered - found.keys())
        ],
        "countries_not_in_cckp": sorted(found.keys() - covered),
    }
    return _write(data_dir, table, report)
