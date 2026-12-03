"""Turn the Sea Ice Index monthly CSVs into the country-series table and a run report.

See docs/design/sea-ice.md.
"""

import hashlib
import json
from dataclasses import dataclass
from importlib.resources import files
from pathlib import Path

import polars as pl

from climate_diary.country_series import ANTARCTIC, ARCTIC, SCHEMA, write_country_series
from climate_diary.measurements import load_measurements
from climate_diary.sources.download import cached_file, fetch_file
from climate_diary.sources.nsidc_sea_ice import BASE_URL, CITATION, CREDIT, LICENCE, SOURCE
from climate_diary.sources.nsidc_sea_ice.parse import FileError, parse_month_file

MAX_FILE_BYTES = 1024 * 1024  # the files are a few KB
MONTHS = range(1, 13)
FIRST_MONTH = (1978, 11)  # the first monthly value of the record
STATISTICS = {
    "mean": lambda extents: sum(extents) / len(extents),
    "lowest_month": min,
    "highest_month": max,
}


class RunFailed(Exception):
    """A file could not be read; nothing was written."""


@dataclass(frozen=True)
class Region:
    folder: str
    letter: str
    area: str


REGIONS = (Region("north", "N", ARCTIC), Region("south", "S", ANTARCTIC))


@dataclass(frozen=True)
class MonthFile:
    """One NSIDC file: one region's extent in one calendar month, year by year."""

    region: Region
    month: int

    @property
    def name(self) -> str:
        return f"{self.region.letter}_{self.month:02d}_extent_v4.0.csv"

    @property
    def path(self) -> str:
        return f"{self.region.folder}/monthly/data/{self.name}"

    @property
    def first_year(self) -> int:
        year, month = FIRST_MONTH
        return year if self.month >= month else year + 1


FILES = tuple(MonthFile(region, month) for region in REGIONS for month in MONTHS)


def _measurement_ids() -> dict[str, str]:
    return json.loads(files(__package__).joinpath("measurements.json").read_text("utf-8"))


def _read(
    file: MonthFile, files_dir: Path | None, cache_dir: Path | None, offline: bool
) -> tuple[bytes, dict[str, object]]:
    """The bytes of one file (a local folder, the cache, or a download) and their version."""
    if files_dir is not None:
        data = (Path(files_dir) / file.name).read_bytes()
        return data, {"size": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    if cache_dir is None:
        raise ValueError("cache_dir is needed unless a local folder is given")
    if offline:
        info = cached_file(cache_dir, file.name)
    else:
        info = fetch_file(BASE_URL + file.path, cache_dir, file.name, max_bytes=MAX_FILE_BYTES)
    return info.path.read_bytes(), {**info.metadata(), "changed": info.changed}


def _check_no_hole(region: Region, months: dict[tuple[int, int], float | None]) -> None:
    """Every month from the start of the record to the newest one has a row."""
    year, month = FIRST_MONTH
    newest = max(months)
    while (year, month) <= newest:
        if (year, month) not in months:
            raise RunFailed(
                f"region {region.letter}: no row for {year}-{month:02d}, "
                f"but there is one for {newest[0]}-{newest[1]:02d}"
            )
        year, month = (year, month + 1) if month < 12 else (year + 1, 1)


def run(
    *,
    out_dir: Path,
    files_dir: Path | None = None,
    cache_dir: Path | None = None,
    offline: bool = False,
) -> dict[str, object]:
    """Get the 24 files and write the table and report.

    A year gets values only when all twelve of its months have an extent. Raises
    DownloadError, RunFailed or OSError; the outputs in `out_dir` are then unchanged
    (see `write_country_series` for a replacement stopped half-way).
    """
    extents: dict[Region, dict[tuple[int, int], float | None]] = {region: {} for region in REGIONS}
    versions: list[dict[str, object]] = []
    for file in FILES:
        data, version = _read(file, files_dir, cache_dir, offline)
        try:
            parsed = parse_month_file(data, file.region.letter, file.month)
        except FileError as error:
            raise RunFailed(f"{file.name}: {error}") from error
        if parsed[0][0] != file.first_year:
            raise RunFailed(
                f"{file.name}: the series starts in {parsed[0][0]}, not {file.first_year}"
            )
        extents[file.region].update({(year, file.month): extent for year, extent in parsed})
        versions.append({"file": file.name, "rows": len(parsed), "version": version})

    measurements = load_measurements()
    rows: list[tuple[object, ...]] = []
    series: list[dict[str, object]] = []
    incomplete: list[dict[str, object]] = []
    for region, months in extents.items():
        _check_no_hole(region, months)
        complete: dict[int, list[float]] = {}
        for year in range(FIRST_MONTH[0], max(months)[0] + 1):
            missing = [month for month in MONTHS if months.get((year, month)) is None]
            if missing:
                incomplete.append({"country": region.area, "year": year, "missing_months": missing})
            else:
                complete[year] = [months[year, month] for month in MONTHS]
        if not complete:
            raise RunFailed(f"region {region.letter}: no year has all twelve months")
        for statistic, measurement in _measurement_ids().items():
            unit = measurements[measurement].unit
            rows.extend(
                (
                    SOURCE,
                    region.area,
                    year,
                    measurement,
                    STATISTICS[statistic](year_values),
                    None,
                    unit,
                )
                for year, year_values in complete.items()
            )
            series.append(
                {
                    "country": region.area,
                    "measurement": measurement,
                    "credit": CREDIT,
                    "citation": CITATION,
                    "rows": len(complete),
                    "years": {"first": min(complete), "last": max(complete)},
                }
            )

    table = pl.DataFrame(rows, schema=SCHEMA, orient="row", strict=True)
    report: dict[str, object] = {
        "source": SOURCE,
        "status": "complete",
        "licence": LICENCE,
        "rows": table.height,
        "series": series,
        "incomplete_years": incomplete,
        "files": versions,
    }
    return write_country_series(out_dir, SOURCE, table, report)
