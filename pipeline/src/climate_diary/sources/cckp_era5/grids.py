"""Read one of CCKP's yearly ERA5 grids: its cells, its years and its values, checked."""

import re
from pathlib import Path

import numpy as np

from climate_diary.sources.cckp_era5.netcdf import Header, read_variable
from climate_diary.sources.cckp_era5.variables import Variable
from climate_diary.sources.cckp_era5.weights import CellGrid

TIME_UNITS = re.compile(r"days since ([0-9]{4}-[0-9]{2}-[0-9]{2})(?:[ T]00:00(?::00)?)?")
CALENDARS = {"gregorian", "standard", "proleptic_gregorian"}
FILL_ABOVE = 1e19  # CCKP's fill values are 1e20 and 9.999e20


class GridError(Exception):
    """The file cannot be used."""


def cells_of(header: Header, path: Path, variable: Variable) -> CellGrid:
    """The cells of a variable's grid."""
    variables = header.variables
    grid = variables.get(variable.in_file)
    if grid is None or len(grid.dimensions) != 3:
        raise GridError(f"{path}: no variable {variable.in_file!r} with three dimensions")
    _, lat_name, lon_name = grid.dimensions
    centres = {}
    for name in (lat_name, lon_name):
        if name not in variables or variables[name].dimensions != (name,):
            raise GridError(f"{path}: no coordinate variable {name!r}")
        centres[name] = read_variable(path, header, name).astype(np.float64)
    try:
        return grid_from_centres(centres[lat_name], centres[lon_name])
    except ValueError as error:
        raise GridError(f"{path}: {error}") from error


def grid_from_centres(latitude: np.ndarray, longitude: np.ndarray) -> CellGrid:
    """Cells of a regular grid from their centres: each cell reaches halfway to the next,
    polar cells stop at the pole, and the longitude cells go once around.

    The file's own cell bounds are not used: in CCKP's file the cell centred on −180° is
    cut to half its width and the strip from 179.75° to 180° belongs to no cell.
    """
    for name, centres in (("latitude", latitude), ("longitude", longitude)):
        if centres.ndim != 1 or len(centres) < 2 or not np.isfinite(centres).all():
            raise ValueError(f"the {name} coordinate is not a list of at least two numbers")
        steps = np.diff(centres)
        if not np.allclose(steps, steps[0], rtol=0, atol=1e-6) or steps[0] == 0:
            raise ValueError(f"the {name} coordinate is not evenly spaced")
    lat_half = abs(latitude[1] - latitude[0]) / 2
    lon_half = abs(longitude[1] - longitude[0]) / 2
    if abs(len(longitude) * lon_half * 2 - 360) > 1e-6:
        raise ValueError("the longitude cells do not go once around the globe")
    latitude_bounds = np.clip(np.column_stack([latitude - lat_half, latitude + lat_half]), -90, 90)
    longitude_bounds = np.column_stack([longitude - lon_half, longitude + lon_half])
    return CellGrid(latitude_bounds=latitude_bounds, longitude_bounds=longitude_bounds)


def years_of(header: Header, path: Path, in_file: str) -> np.ndarray:
    """The year of each step of the grid variable `in_file`."""
    time_name = header.variables[in_file].dimensions[0]
    if time_name not in header.variables:
        raise GridError(f"{path}: no time coordinate")
    attributes = header.variables[time_name].attributes
    match = TIME_UNITS.fullmatch(str(attributes.get("units", "")).strip())
    if not match or str(attributes.get("calendar", "standard")).lower() not in CALENDARS:
        raise GridError(f"{path}: time is not in days since a date of the standard calendar")
    days = read_variable(path, header, time_name)
    if not np.isfinite(days).all():
        raise GridError(f"{path}: a time value is not a number")
    dates = np.datetime64(match[1], "D") + np.floor(days).astype("timedelta64[D]")
    years = dates.astype("datetime64[Y]").astype(np.int64) + 1970
    if len(set(years.tolist())) != len(years):
        raise GridError(f"{path}: a year appears twice")
    return years


def values_of(header: Header, path: Path, variable: Variable) -> np.ndarray:
    """The grid in the variable's unit, with missing cells as NaN."""
    attributes = header.variables[variable.in_file].attributes
    units = str(attributes.get("units", "")).strip()
    if units not in variable.file_units:
        raise GridError(
            f"{path}: {variable.name} in {units!r}, not {' or '.join(variable.file_units)}"
        )
    calculation = attributes.get("calculation")
    if variable.calculation is not None and calculation != variable.calculation:
        raise GridError(
            f"{path}: {variable.name} is a yearly {calculation!r}, not a {variable.calculation}"
        )
    values = read_variable(path, header, variable.in_file).astype(np.float64)
    missing = ~np.isfinite(values) | (np.abs(values) > FILL_ABOVE)
    for name in ("_FillValue", "missing_value"):
        if isinstance(attributes.get(name), float | int):
            missing |= values == np.float32(attributes[name])
    values[missing] = np.nan
    if units == "K":
        values -= 273.15
    if missing.all():
        raise GridError(f"{path}: every cell of {variable.name} is missing")
    low, high = np.nanmin(values), np.nanmax(values)
    if not variable.plausible[0] <= low <= high <= variable.plausible[1]:
        raise GridError(
            f"{path}: {variable.name} from {low:.1f} to {high:.1f} {variable.unit} is implausible"
        )
    return values
