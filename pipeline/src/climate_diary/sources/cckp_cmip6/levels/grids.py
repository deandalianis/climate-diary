"""Reduce one of CCKP's yearly grids to the global mean and every country's mean per year,
reading one year at a time (docs/design/warming-levels.md, "Per file")."""

from dataclasses import dataclass
from pathlib import Path

import numpy as np

from climate_diary.sources.cckp_cmip6.levels.method import Summary
from climate_diary.sources.cckp_era5 import grids as era5_grids
from climate_diary.sources.cckp_era5.netcdf import Header, NetCDFError, read_header, read_variable
from climate_diary.sources.cckp_era5.variables import grid_variable
from climate_diary.sources.cckp_era5.weights import CellGrid, CellWeights

VARIABLE = grid_variable("tas")
FILL_ABOVE = 1e19  # CCKP's missing value is 1e20
PLAUSIBLE_C = (-90.0, 60.0)  # a cell's yearly mean outside this is a unit or file error
PLAUSIBLE_GLOBAL_C = (0.0, 30.0)
MAX_MISSING_SHARE = 0.01  # of the Earth's area


class GridError(Exception):
    """The file cannot be used."""


@dataclass(frozen=True)
class Coordinates:
    """The cell centres of a file, which every file of a run must share."""

    latitude: np.ndarray
    longitude: np.ndarray

    def same_as(self, other: Coordinates) -> bool:
        return np.array_equal(self.latitude, other.latitude) and np.array_equal(
            self.longitude, other.longitude
        )


@dataclass(frozen=True)
class CountryCells:
    """Every country's cells as one flat index into a year's grid, with the area of each
    cell's part in the country and the country it belongs to."""

    countries: tuple[str, ...]
    flat: np.ndarray
    area_km2: np.ndarray
    owner: np.ndarray  # position in `countries` of each entry
    total_km2: np.ndarray  # per country

    @classmethod
    def of(cls, weights: dict[str, CellWeights], columns: int) -> CountryCells:
        countries = tuple(sorted(c for c, w in weights.items() if w.rows.size))
        parts = [weights[c] for c in countries]
        return cls(
            countries=countries,
            flat=np.concatenate([w.rows * columns + w.columns for w in parts]),
            area_km2=np.concatenate([w.area_km2 for w in parts]),
            owner=np.concatenate(
                [np.full(w.rows.size, i, dtype=np.int64) for i, w in enumerate(parts)]
            ),
            total_km2=np.array([w.total_km2 for w in parts]),
        )


def coordinates(path: Path) -> tuple[Header, Coordinates]:
    """The header and cell centres of a yearly grid file."""
    try:
        header = read_header(path)
        variable = header.variables.get(VARIABLE)
        if variable is None or len(variable.dimensions) != 3 or not variable.is_record:
            raise GridError(f"{path.name}: no yearly variable {VARIABLE!r}")
        _, lat_name, lon_name = variable.dimensions
        centres = []
        for name in (lat_name, lon_name):
            if name not in header.variables or header.variables[name].dimensions != (name,):
                raise GridError(f"{path.name}: no coordinate variable {name!r}")
            centres.append(read_variable(path, header, name).astype(np.float64))
    except NetCDFError as error:
        raise GridError(f"{path.name}: {error}") from error
    return header, Coordinates(*centres)


def grid_of(coords: Coordinates) -> CellGrid:
    try:
        return era5_grids.grid_from_centres(coords.latitude, coords.longitude)
    except ValueError as error:
        raise GridError(str(error)) from error


def cell_areas(grid: CellGrid) -> np.ndarray:
    """Each row's cell area, proportional to the Earth's (the sine of latitude between
    the cell's edges), in the file's row order."""
    radians = np.radians(grid.latitude_bounds)
    return np.abs(np.sin(radians[:, 1]) - np.sin(radians[:, 0]))


def _years(path: Path, header: Header) -> np.ndarray:
    try:
        years = era5_grids.years_of(header, path, VARIABLE)
    except (era5_grids.GridError, NetCDFError) as error:
        raise GridError(str(error)) from error
    if len(years) == 0 or not np.array_equal(years, np.arange(years[0], years[0] + len(years))):
        raise GridError(f"{path.name}: the years are not consecutive")
    return years


def summarise(
    path: Path, header: Header, grid: CellGrid, cells: CountryCells
) -> tuple[Summary, float]:
    """The file's global and country means per year, and the share of the Earth's area
    its missing cells cover."""
    years = _years(path, header)
    variable = header.variables[VARIABLE]
    attributes = variable.attributes
    units = str(attributes.get("units", "")).strip()
    if units not in ("degC", "K"):
        raise GridError(f"{path.name}: temperature in {units!r}, not degC or K")
    shape = variable.shape[1:]
    if shape != (len(grid.latitude_bounds), len(grid.longitude_bounds)):
        raise GridError(f"{path.name}: the grid is {shape}, not the size of its coordinates")
    fills = [
        np.float32(attributes[name])
        for name in ("_FillValue", "missing_value")
        if isinstance(attributes.get(name), float | int)
    ]
    count = shape[0] * shape[1]
    size = count * variable.dtype.itemsize
    end = variable.begin + header.record_size * (header.records - 1) + size
    if header.records != len(years) or path.stat().st_size < end:
        raise GridError(f"{path.name} is shorter than its header says")

    rows_area = np.repeat(cell_areas(grid), shape[1])
    global_means = np.empty(len(years))
    country_means = np.empty((len(cells.countries), len(years)))
    first_missing: np.ndarray | None = None
    with open(path, "rb") as file:
        for record in range(len(years)):
            file.seek(variable.begin + record * header.record_size)
            raw = file.read(size)
            if len(raw) != size:
                raise GridError(f"{path.name} ends early")
            values = np.frombuffer(raw, dtype=variable.dtype).astype(np.float64)
            missing = ~np.isfinite(values) | (np.abs(values) > FILL_ABOVE)
            for fill in fills:
                missing |= values == fill
            if first_missing is None:
                first_missing = missing
            elif not np.array_equal(missing, first_missing):
                raise GridError(f"{path.name}: the missing cells change in {years[record]}")
            values = np.where(missing, 0.0, values - (273.15 if units == "K" else 0.0))
            present = values[~missing]
            if present.size == 0 or not (
                PLAUSIBLE_C[0] <= present.min() <= present.max() <= PLAUSIBLE_C[1]
            ):
                raise GridError(f"{path.name}: implausible values in {years[record]}")
            weights = np.where(missing, 0.0, rows_area)
            global_means[record] = float(values @ weights / weights.sum())

            picked = values[cells.flat]
            sums = np.bincount(
                cells.owner, weights=picked * cells.area_km2, minlength=len(cells.countries)
            )
            gaps = np.bincount(
                cells.owner, weights=missing[cells.flat], minlength=len(cells.countries)
            )
            country_means[:, record] = np.where(gaps > 0, np.nan, sums / cells.total_km2)

    assert first_missing is not None
    share = float(rows_area[first_missing].sum() / rows_area.sum())
    if share > MAX_MISSING_SHARE:
        raise GridError(f"{path.name}: missing cells cover {share:.1%} of the Earth")
    low, high = global_means.min(), global_means.max()
    if not PLAUSIBLE_GLOBAL_C[0] <= low <= high <= PLAUSIBLE_GLOBAL_C[1]:
        raise GridError(f"{path.name}: global means from {low:.1f} to {high:.1f} °C")
    summary = Summary(
        years=years,
        global_mean=global_means,
        countries=cells.countries,
        country_means=country_means,
    )
    return summary, share
