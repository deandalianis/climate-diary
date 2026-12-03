"""Turn the GML annual CO2 files into the country-series table and a run report.

See docs/design/atmospheric-co2.md.
"""

import hashlib
import json
from dataclasses import dataclass
from importlib.resources import files
from pathlib import Path

import polars as pl

from climate_diary.country_series import SCHEMA, WORLD, write_country_series
from climate_diary.measurements import load_measurements
from climate_diary.sources.download import cached_file, fetch_file
from climate_diary.sources.noaa_gml import BASE_URL, LICENCE, SOURCE
from climate_diary.sources.noaa_gml.parse import FileError, parse_annual_file

MAX_FILE_BYTES = 1024 * 1024  # the files are a few KB


class RunFailed(Exception):
    """A file could not be read; nothing was written."""


@dataclass(frozen=True)
class Series:
    """One GML file: the measurement it holds and whom to credit for it."""

    file: str
    measurement: str
    first_year: int
    credit: str
    citation: str | None


def _load_series() -> tuple[Series, ...]:
    raw = json.loads(files(__package__).joinpath("measurements.json").read_text("utf-8"))
    return tuple(Series(file=name, **entry) for name, entry in raw.items())


SERIES = _load_series()


def _read(
    series: Series, files_dir: Path | None, cache_dir: Path | None, offline: bool
) -> tuple[bytes, dict[str, object]]:
    """The bytes of one file (a local folder, the cache, or a download) and their version."""
    if files_dir is not None:
        data = (Path(files_dir) / series.file).read_bytes()
        return data, {"size": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    if cache_dir is None:
        raise ValueError("cache_dir is needed unless a local folder is given")
    if offline:
        info = cached_file(cache_dir, series.file)
    else:
        info = fetch_file(BASE_URL + series.file, cache_dir, series.file, max_bytes=MAX_FILE_BYTES)
    return info.path.read_bytes(), {**info.metadata(), "changed": info.changed}


def run(
    *,
    out_dir: Path,
    files_dir: Path | None = None,
    cache_dir: Path | None = None,
    offline: bool = False,
) -> dict[str, object]:
    """Get both files and write the table and report.

    Raises DownloadError, RunFailed or OSError; the outputs in `out_dir` are then
    unchanged (see `write_country_series` for a replacement stopped half-way).
    """
    measurements = load_measurements()
    rows: list[tuple[object, ...]] = []
    described: list[dict[str, object]] = []
    for series in SERIES:
        data, version = _read(series, files_dir, cache_dir, offline)
        try:
            parsed = parse_annual_file(data)
        except FileError as error:
            raise RunFailed(f"{series.file}: {error}") from error
        if parsed[0][0] != series.first_year:
            raise RunFailed(
                f"{series.file}: the series starts in {parsed[0][0]}, not {series.first_year}"
            )
        unit = measurements[series.measurement].unit
        rows.extend(
            (SOURCE, WORLD, year, series.measurement, mean, uncertainty, unit)
            for year, mean, uncertainty in parsed
        )
        described.append(
            {
                "file": series.file,
                "country": WORLD,
                "measurement": series.measurement,
                "credit": series.credit,
                "citation": series.citation,
                "rows": len(parsed),
                "years": {"first": parsed[0][0], "last": parsed[-1][0]},
                "version": version,
            }
        )

    table = pl.DataFrame(rows, schema=SCHEMA, orient="row", strict=True)
    report: dict[str, object] = {
        "source": SOURCE,
        "status": "complete",
        "licence": LICENCE,
        "rows": table.height,
        "series": described,
    }
    return write_country_series(out_dir, SOURCE, table, report)
