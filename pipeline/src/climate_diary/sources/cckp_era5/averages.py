"""Every country's yearly averages of one grid, kept in the cache instead of the grid.

A grid is about 315 MB and hardly compresses; its averages take under 1 MB. They are made
again only when the grid, the boundaries or the way of averaging changed
(docs/design/era5-measurements.md, "The refresh").
"""

import hashlib
import json
import os
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import polars as pl

from climate_diary.assign.boundaries import read_boundaries
from climate_diary.sources.cckp_era5.bucket import ListedFile, newest_file
from climate_diary.sources.cckp_era5.grids import GridError, cells_of, values_of, years_of
from climate_diary.sources.cckp_era5.netcdf import NetCDFError, read_header
from climate_diary.sources.cckp_era5.variables import Variable
from climate_diary.sources.cckp_era5.weights import CellGrid, CellWeights, cell_weights
from climate_diary.sources.download import CachedFile, temporary_download

CACHE_FOLDER = "cckp-era5"
# The mean temperature grid, which earlier versions kept: nothing reads it any more.
KEPT_BEFORE = ("cckp-era5-tas-annual.nc", "cckp-era5-tas-annual.nc.json")
METHOD = 1  # raise when a change to the averaging should invalidate cached averages
MAX_FILE_BYTES = 1024**3  # the 1950-2025 files are about 315 MB


class NoAverages(Exception):
    """There are no cached averages to use offline."""


@dataclass(frozen=True)
class Averages:
    """The area-weighted mean of every country with cells in the grid, per year."""

    years: np.ndarray
    countries: tuple[str, ...]
    means: np.ndarray  # countries × years; NaN where a cell of the country is missing
    km2: np.ndarray  # per country, its area in the grid
    without_cells: tuple[str, ...]
    rows: int  # of the grid
    columns: int


def _sha256(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


class Averager:
    """The averages of the newest grid of each variable: from the cache where they are of
    that grid and these boundaries, else from the grid, downloaded for the time it takes."""

    def __init__(
        self,
        boundaries: Path,
        boundaries_sha: str,
        cache_dir: Path | None,
        offline: bool,
        log: Callable[[str], None],
    ) -> None:
        self.boundaries = boundaries
        self.boundaries_sha = boundaries_sha
        self.cache = None if cache_dir is None else Path(cache_dir) / CACHE_FOLDER
        self.offline = offline
        self.log = log
        self._cells: tuple[CellGrid, dict[str, CellWeights]] | None = None

    def get(self, variable: Variable, file: Path | None) -> tuple[Averages, dict[str, object]]:
        """The averages, and the version of the grid they are of, for the run report."""
        if file is not None:
            path = Path(file)
            # Only the name: the report is published, and a local path says nothing to others
            version = {"file": path.name, "size": path.stat().st_size, "sha256": _sha256(path)}
            return self._average(path, variable), version
        if self.cache is None:
            raise ValueError("cache_dir is needed unless a local file is given")
        listed = None if self.offline else newest_file(variable)
        found = self._cached(variable, listed)
        if found is None:
            if listed is None:
                raise NoAverages(
                    f"no cached averages of {variable.name} for these boundaries "
                    "(run without --offline)"
                )
            found = self._download(variable, listed)
        for name in KEPT_BEFORE:
            (self.cache.parent / name).unlink(missing_ok=True)
        return found

    # --- the cache ---------------------------------------------------------------------

    def _paths(self, variable: Variable) -> tuple[Path, Path]:
        assert self.cache is not None
        return self.cache / f"{variable.name}.json", self.cache / f"{variable.name}.parquet"

    def _cached(
        self, variable: Variable, listed: ListedFile | None
    ) -> tuple[Averages, dict[str, object]] | None:
        """The cached averages, if they are of the grid as `listed` (offline: of any)."""
        record_path, table_path = self._paths(variable)
        try:
            record = json.loads(record_path.read_text("utf-8"))
            current = (
                record["method"] == METHOD
                and record["boundaries"] == self.boundaries_sha
                and record["averages_sha256"] == _sha256(table_path)
                and (
                    listed is None
                    or listed.etag is not None
                    and (record["key"], record["size"], record["etag"])
                    == (listed.key, listed.size, listed.etag)
                )
            )
            if not current:
                return None
            table = pl.read_parquet(table_path)
            countries = tuple(record["km2"])
            averages = Averages(
                years=table["year"].to_numpy().astype(np.int64),
                countries=countries,
                means=table.select(countries).to_numpy().T.astype(np.float64),
                km2=np.array(list(record["km2"].values()), dtype=np.float64),
                without_cells=tuple(record["without_cells"]),
                rows=record["rows"],
                columns=record["columns"],
            )
            return averages, record["version"]
        except OSError, ValueError, KeyError, TypeError, pl.exceptions.PolarsError:
            return None  # damaged: made again

    def _store(
        self, variable: Variable, listed: ListedFile, averages: Averages, version: dict
    ) -> None:
        """The table first and its record last, so a run cut short leaves no record."""
        record_path, table_path = self._paths(variable)
        record_path.unlink(missing_ok=True)
        table = pl.DataFrame(
            {"year": averages.years}
            | {country: averages.means[i] for i, country in enumerate(averages.countries)}
        )
        staged = table_path.with_name(f".{table_path.name}.part")
        table.write_parquet(staged)
        os.replace(staged, table_path)
        record = {
            "key": listed.key,
            "size": listed.size,
            "etag": listed.etag,
            "version": version,
            "boundaries": self.boundaries_sha,
            "method": METHOD,
            "rows": averages.rows,
            "columns": averages.columns,
            "km2": dict(zip(averages.countries, averages.km2.tolist(), strict=True)),
            "without_cells": list(averages.without_cells),
            "averages_sha256": _sha256(table_path),
        }
        staged = record_path.with_name(f".{record_path.name}.part")
        staged.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
        os.replace(staged, record_path)

    # --- the grid ----------------------------------------------------------------------

    def _download(
        self, variable: Variable, listed: ListedFile
    ) -> tuple[Averages, dict[str, object]]:
        assert self.cache is not None
        self.log(f"Downloading {listed.name} ({listed.size / 1e6:,.0f} MB)...")
        info: CachedFile
        with temporary_download(
            listed.url,
            self.cache / "download",
            listed.name,
            size=listed.size,
            etag=listed.etag,
            max_bytes=MAX_FILE_BYTES,
        ) as info:
            averages, version = self._average(info.path, variable), info.metadata()
        self._store(variable, listed, averages, version)
        return averages, version

    def _weights(self, grid: CellGrid) -> dict[str, CellWeights]:
        """Every country's cells, found once for all grids with the same cells."""
        if self._cells is not None:
            known, weights = self._cells
            if np.array_equal(known.latitude_bounds, grid.latitude_bounds) and np.array_equal(
                known.longitude_bounds, grid.longitude_bounds
            ):
                return weights
        weights = {
            country.iso3: cell_weights(country.geometry, grid)
            for country in read_boundaries(self.boundaries)
        }
        self._cells = grid, weights
        return weights

    def _average(self, path: Path, variable: Variable) -> Averages:
        try:
            header = read_header(path)
            grid = cells_of(header, path, variable)
            years = years_of(header, path, variable.in_file)
            values = values_of(header, path, variable)
        except NetCDFError as error:
            raise GridError(str(error)) from error
        shape = len(grid.latitude_bounds), len(grid.longitude_bounds)
        if values.shape[1:] != shape:
            raise GridError(f"{path}: the grid and its cell bounds differ in size")
        weights = self._weights(grid)
        with_cells = {country: w for country, w in weights.items() if w.rows.size}
        means = np.empty((len(with_cells), len(years)))
        for i, own in enumerate(with_cells.values()):
            cells = values[:, own.rows, own.columns]  # years × cells; a missing one gives NaN
            means[i] = cells @ own.area_km2 / own.total_km2
        return Averages(
            years=years,
            countries=tuple(with_cells),
            means=means,
            km2=np.array([own.total_km2 for own in with_cells.values()]),
            without_cells=tuple(c for c, w in weights.items() if not w.rows.size),
            rows=shape[0],
            columns=shape[1],
        )
