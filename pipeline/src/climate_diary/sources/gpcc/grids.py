"""Read one of GPCC's packages of monthly grids as yearly ones, checked."""

import gzip
import re
import shutil
import zlib
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from climate_diary.sources.cckp_era5.grids import GridError, grid_from_centres
from climate_diary.sources.cckp_era5.netcdf import Header, NetCDFError, read_header, read_variable
from climate_diary.sources.cckp_era5.weights import CellGrid

DEPTH, GAUGES = "precip_infill", "gauge"
DEPTH_UNIT = "mm/month"
MONTHS = 12
MAX_MONTH_MM = 10_000.0  # the wettest month measured anywhere had about 9,300 mm
MAX_UNPACKED_BYTES = 1024**3  # a package has about 140 MB
TIME_UNITS = re.compile(r"hours since ([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?: 0?0:00(?::00)?)?")


@dataclass(frozen=True)
class YearGrids:
    """Every whole year of a package."""

    cells: CellGrid
    years: np.ndarray
    depth: np.ndarray  # years × rows × columns, mm in the year; NaN where a month is missing
    gauged_months: np.ndarray  # the same shape: the months with a gauge in the cell


@contextmanager
def _unpacked(path: Path, folder: Path) -> Iterator[Path]:
    """The NetCDF file inside a gzip file, for the time of the `with` block."""
    target = Path(folder) / f"{path.name.removesuffix('.gz')}.part"
    try:
        with gzip.open(path) as packed, open(target, "wb") as out:
            while chunk := packed.read(shutil.COPY_BUFSIZE):
                out.write(chunk)
                if out.tell() > MAX_UNPACKED_BYTES:
                    raise GridError(f"{path} unpacks to more than {MAX_UNPACKED_BYTES:,} bytes")
        yield target
    except (EOFError, gzip.BadGzipFile, zlib.error) as error:
        raise GridError(f"{path} is not a complete gzip file: {error}") from error
    finally:
        target.unlink(missing_ok=True)


def _months(header: Header, path: Path) -> np.ndarray:
    """The months of the package, checked to be whole years without a gap."""
    time = header.variables.get("time")
    match = time and TIME_UNITS.fullmatch(str(time.attributes.get("units", "")).strip())
    if not match:
        raise GridError(f"{path}: time is not in hours since a date")
    hours = read_variable(path, header, "time")
    if not np.isfinite(hours).all():
        raise GridError(f"{path}: a time value is not a number")
    start = np.datetime64(f"{match[1]}-{int(match[2]):02}-{int(match[3]):02}", "h")
    months = (start + np.round(hours).astype("timedelta64[h]")).astype("datetime64[M]")
    if (
        len(months) == 0
        or len(months) % MONTHS
        or months[0] != months[0].astype("datetime64[Y]").astype("datetime64[M]")
        or (np.diff(months).astype(int) != 1).any()
    ):
        raise GridError(f"{path}: not the twelve months of every year in order")
    return months


def _values(header: Header, path: Path, name: str) -> np.ndarray:
    """A monthly variable by year, month, row and column, with missing cells as NaN."""
    variable = header.variables.get(name)
    if variable is None or variable.dimensions != ("time", "lat", "lon"):
        raise GridError(f"{path}: no variable {name!r} by time, lat and lon")
    values = read_variable(path, header, name).astype(np.float64)
    for attribute in ("_FillValue", "missing_value"):
        fill = variable.attributes.get(attribute)
        if isinstance(fill, float | int):
            values[values == np.float32(fill)] = np.nan
    if (values < 0).any() or np.isinf(values).any():
        raise GridError(f"{path}: {name} has a value below zero or infinite")
    return values.reshape(-1, MONTHS, *values.shape[1:])


def read_years(path: Path, folder: Path) -> YearGrids:
    """The yearly depths and gauged months of a package, unpacked in `folder` meanwhile."""
    with _unpacked(Path(path), folder) as unpacked:
        try:
            header = read_header(unpacked)
            months = _months(header, unpacked)
            units = (
                header.variables[DEPTH].attributes.get("units")
                if DEPTH in header.variables
                else None
            )
            if units != DEPTH_UNIT:
                raise GridError(f"{path}: {DEPTH} in {units!r}, not {DEPTH_UNIT}")
            depth = _values(header, unpacked, DEPTH)
            if np.isnan(depth).all() or np.nanmax(depth) > MAX_MONTH_MM:
                raise GridError(f"{path}: {DEPTH} is empty or implausibly high")
            gauges = _values(header, unpacked, GAUGES)
            cells = grid_from_centres(
                *(read_variable(unpacked, header, n).astype(np.float64) for n in ("lat", "lon"))
            )
        except (NetCDFError, ValueError) as error:
            raise GridError(f"{path}: {error}") from error
    if depth.shape[2:] != (len(cells.latitude_bounds), len(cells.longitude_bounds)):
        raise GridError(f"{path}: the grid and its cells differ in size")
    return YearGrids(
        cells=cells,
        years=months[::MONTHS].astype("datetime64[Y]").astype(np.int64) + 1970,
        depth=depth.sum(axis=1),
        gauged_months=(gauges > 0).sum(axis=1),  # no number of gauges: no gauge
    )
