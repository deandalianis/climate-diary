"""The yearly averages of one package over every area, kept in the cache instead of the package."""

import hashlib
import json
import os
from collections.abc import Callable, Mapping
from pathlib import Path

import numpy as np
import polars as pl

from climate_diary.assign.boundaries import read_boundaries
from climate_diary.country_series import WORLD
from climate_diary.regions import load_regions
from climate_diary.sources.cckp_era5.grids import GridError
from climate_diary.sources.cckp_era5.weights import CellGrid, cell_weights
from climate_diary.sources.download import (
    DownloadError,
    ServedFile,
    served_file,
    temporary_download,
)
from climate_diary.sources.gpcc import Definition
from climate_diary.sources.gpcc.grids import YearGrids, read_years

CACHE_FOLDER = "gpcc"
METHOD = 1  # raise when a change to the averaging should invalidate cached averages
MAX_FILE_BYTES = 200 * 1024**2  # the packages are 15 to 19 MB

# `value` in mm, null where too little of the area has one; both shares are of its land
SCHEMA = pl.Schema(
    {
        "country": pl.String,
        "year": pl.Int64,
        "value": pl.Float64,
        "gauged_share": pl.Float64,
        "valued_share": pl.Float64,
    }
)


def sha256(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def area_means(
    grids: YearGrids, land_km2: Mapping[str, np.ndarray], definition: Definition
) -> pl.DataFrame:
    """Every area's depth and shares in the years used. `land_km2` holds, per area, its land
    in each cell of the grid; a cell without a value counts neither as land nor as rain."""
    parts = []
    for i, year in enumerate(grids.years.tolist()):
        if not definition.first_year <= year <= definition.last_year:
            continue
        depth = grids.depth[i]
        valued = np.isfinite(depth)
        rain = np.where(valued, depth, 0.0)
        gauged = valued & (grids.gauged_months[i] >= definition.gauged_months)
        for area, land in land_km2.items():
            total, with_value = land.sum(), land[valued].sum()
            share = with_value / total
            complete = share >= definition.min_valued_share
            parts.append(
                (
                    area,
                    year,
                    float((rain * land).sum() / with_value) if complete else None,
                    min(float(land[gauged].sum() / total), 1.0),  # sums differ by rounding
                    min(float(share), 1.0),
                )
            )
    return pl.DataFrame(parts, schema=SCHEMA, orient="row")


class Averager:
    """The averages of each package: from the cache where they are of the file the publisher
    serves now and of these boundaries, else from the package, kept only while it is read."""

    def __init__(
        self,
        definition: Definition,
        boundaries: Path,
        boundaries_sha: str,
        cache_dir: Path,
        offline: bool,
        log: Callable[[str], None],
    ) -> None:
        self.definition = definition
        self.boundaries = boundaries
        self.boundaries_sha = boundaries_sha
        self.cache = Path(cache_dir) / CACHE_FOLDER
        self.offline = offline
        self.log = log
        self._land: tuple[CellGrid, dict[str, np.ndarray]] | None = None

    def get(self, name: str) -> tuple[pl.DataFrame, dict[str, object]]:
        """The averages of the package `name`, and the version of it for the run report."""
        url = f"{self.definition.folder}{name}"
        try:
            served = None if self.offline else served_file(url)
        except DownloadError as error:
            if (found := self._cached(name, None)) is None:
                raise
            self.log(f"{error}; going on with the cached averages of {name}")
            return found
        if found := self._cached(name, served):
            return found
        if served is None:
            raise DownloadError(
                f"no cached averages of {name} for these boundaries (run without --offline)"
            )
        self.log(f"Downloading {name} ({served.size / 1e6:,.0f} MB)...")
        with temporary_download(
            url,
            self.cache / "download",
            name,
            size=served.size,
            etag=served.etag,
            max_bytes=MAX_FILE_BYTES,
        ) as info:
            table, version = self.average(info.path), info.metadata()
        self._store(name, table, version)
        return table, version

    def average(self, path: Path) -> pl.DataFrame:
        grids = read_years(path, path.parent)
        return area_means(grids, self._land_of(grids.cells), self.definition)

    def _land_of(self, cells: CellGrid) -> dict[str, np.ndarray]:
        """The land (km²) in each cell of every country GPCC covers, region and the world."""
        if self._land is not None:
            known, land = self._land
            if np.array_equal(known.latitude_bounds, cells.latitude_bounds) and np.array_equal(
                known.longitude_bounds, cells.longitude_bounds
            ):
                return land
            raise GridError("two packages have different grids")
        shape = len(cells.latitude_bounds), len(cells.longitude_bounds)
        countries = {}
        for country in read_boundaries(self.boundaries):
            if country.iso3 in self.definition.without_data:
                continue
            weights = cell_weights(country.geometry, cells)
            if weights.rows.size:
                own = countries[country.iso3] = np.zeros(shape)
                own[weights.rows, weights.columns] = weights.area_km2
        areas = {WORLD: set(countries)} | {c: r.countries for c, r in load_regions().items()}
        land = dict(countries)
        for code, members in areas.items():
            inside = [countries[c] for c in sorted(members) if c in countries]
            if inside:
                land[code] = np.sum(inside, axis=0)
        self._land = cells, land
        return land

    # --- the cache ---------------------------------------------------------------------

    def _paths(self, name: str) -> tuple[Path, Path]:
        stem = name.removesuffix(".nc.gz")
        return self.cache / f"{stem}.json", self.cache / f"{stem}.parquet"

    def _key(self) -> dict[str, object]:
        """What the averages depend on besides the package."""
        d = self.definition
        years = [d.first_year, d.last_year]
        return {
            "method": METHOD,
            "boundaries": self.boundaries_sha,
            "regions": {code: sorted(r.countries) for code, r in load_regions().items()},
            "definition": [*years, d.gauged_months, d.min_valued_share, *d.without_data],
        }

    def _cached(
        self, name: str, served: ServedFile | None
    ) -> tuple[pl.DataFrame, dict[str, object]] | None:
        record_path, table_path = self._paths(name)
        try:
            record = json.loads(record_path.read_text("utf-8"))
            version = record["version"]
            if (
                record["key"] != self._key()
                or record["averages_sha256"] != sha256(table_path)
                or (served is not None and not served.same_as(version))
            ):
                return None
            table = pl.read_parquet(table_path)
            return (table, version) if table.schema == SCHEMA else None
        except OSError, ValueError, KeyError, TypeError, pl.exceptions.PolarsError:
            return None  # damaged: made again

    def _store(self, name: str, table: pl.DataFrame, version: dict[str, object]) -> None:
        """The table first and its record last, so a run cut short leaves no record."""
        record_path, table_path = self._paths(name)
        record_path.unlink(missing_ok=True)
        staged = table_path.with_name(f".{table_path.name}.part")
        table.write_parquet(staged)
        os.replace(staged, table_path)
        record = {"key": self._key(), "version": version, "averages_sha256": sha256(table_path)}
        staged = record_path.with_name(f".{record_path.name}.part")
        staged.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
        os.replace(staged, record_path)
