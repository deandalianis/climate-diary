"""Average CCKP's yearly ERA5 temperature grid over every country and write the series.

See docs/design/gridded-temperature.md.
"""

import hashlib
import json
import re
import time
import urllib.error
import urllib.request
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import quote

import numpy as np
import polars as pl

from climate_diary.assign.boundaries import read_boundaries
from climate_diary.country_series import SCHEMA, WORLD, write_country_series
from climate_diary.regions import load_regions
from climate_diary.sources.cckp_era5 import (
    BUCKET_URL,
    CITATION,
    CREDIT,
    FILE_NAME,
    LICENCE,
    PREFIX,
    SOURCE,
    VARIABLE,
)
from climate_diary.sources.cckp_era5.netcdf import (
    Header,
    NetCDFError,
    read_header,
    read_variable,
)
from climate_diary.sources.cckp_era5.weights import CellGrid, cell_weights
from climate_diary.sources.download import DownloadError, cached_file, fetch_file

MEASUREMENT = "temperature.mean"
UNIT = "°C"
CACHE_NAME = "cckp-era5-tas-annual.nc"
MAX_FILE_BYTES = 1024**3  # the 1950-2025 file is 315 MB
MAX_LISTING_BYTES = 1024 * 1024
BOUNDARIES = "boundaries.geojson"
STATIONS_REPORT = "stations-report.json"
TIME_UNITS = re.compile(r"days since ([0-9]{4}-[0-9]{2}-[0-9]{2})(?:[ T]00:00(?::00)?)?")
CALENDARS = {"gregorian", "standard", "proleptic_gregorian"}
FILL_ABOVE = 1e19  # CCKP's fill value is 9.999e20
PLAUSIBLE_C = (-90.0, 60.0)  # a yearly mean outside this is a unit or file error


class RunFailed(Exception):
    """The grid or the boundary file could not be used; nothing was written."""


def latest_file_url(timeout: float = 60) -> str:
    """The URL of the newest yearly file in CCKP's public bucket (S3 ListObjectsV2)."""
    url = f"{BUCKET_URL}?list-type=2&prefix={quote(PREFIX)}"
    try:
        with urllib.request.urlopen(url, timeout=timeout) as response:
            text = response.read(MAX_LISTING_BYTES + 1).decode("utf-8")
    except (urllib.error.URLError, OSError, UnicodeDecodeError) as error:
        raise DownloadError(f"{url}: {error}") from None
    if len(text) > MAX_LISTING_BYTES or "<IsTruncated>false</IsTruncated>" not in text:
        raise DownloadError(f"{url}: the bucket listing is longer than expected")
    pattern = re.compile(re.escape(PREFIX) + FILE_NAME)
    found = [
        (int(match["last"]), key)
        for key in re.findall(r"<Key>([^<]*)</Key>", text)
        if (match := pattern.fullmatch(key))
    ]
    if not found:
        raise DownloadError(f"{url}: no yearly ERA5 temperature file in the listing")
    return BUCKET_URL + quote(max(found)[1])


def _sha256(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def _boundaries(data_dir: Path) -> tuple[Path, str]:
    """The boundary file of the last `assign` run, checked against that run's report."""
    path, report_path = data_dir / BOUNDARIES, data_dir / STATIONS_REPORT
    try:
        expected = json.loads(report_path.read_text("utf-8"))["outputs"][BOUNDARIES]
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise RunFailed(
            f"{report_path} is missing or unreadable; run `climate-diary assign`"
        ) from (error)
    if not path.is_file() or _sha256(path) != expected:
        raise RunFailed(f"{path} is missing or does not match {report_path}; run `assign` again")
    return path, expected


def _grid(header: Header, path: Path) -> CellGrid:
    variables = header.variables
    variable = variables.get(VARIABLE)
    if variable is None or len(variable.dimensions) != 3:
        raise RunFailed(f"{path}: no variable {VARIABLE!r} with three dimensions")
    _, lat_name, lon_name = variable.dimensions
    centres = {}
    for name in (lat_name, lon_name):
        if name not in variables or variables[name].dimensions != (name,):
            raise RunFailed(f"{path}: no coordinate variable {name!r}")
        centres[name] = read_variable(path, header, name).astype(np.float64)
    try:
        return grid_from_centres(centres[lat_name], centres[lon_name])
    except ValueError as error:
        raise RunFailed(f"{path}: {error}") from error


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


def _years(header: Header, path: Path) -> np.ndarray:
    time_name = header.variables[VARIABLE].dimensions[0]
    if time_name not in header.variables:
        raise RunFailed(f"{path}: no time coordinate")
    attributes = header.variables[time_name].attributes
    match = TIME_UNITS.fullmatch(str(attributes.get("units", "")).strip())
    if not match or str(attributes.get("calendar", "standard")).lower() not in CALENDARS:
        raise RunFailed(f"{path}: time is not in days since a date of the standard calendar")
    days = read_variable(path, header, time_name)
    if not np.isfinite(days).all():
        raise RunFailed(f"{path}: a time value is not a number")
    dates = np.datetime64(match[1], "D") + np.floor(days).astype("timedelta64[D]")
    years = dates.astype("datetime64[Y]").astype(np.int64) + 1970
    if len(set(years.tolist())) != len(years):
        raise RunFailed(f"{path}: a year appears twice")
    return years


def _temperatures(header: Header, path: Path) -> np.ndarray:
    """The grid in °C, with missing cells as NaN."""
    attributes = header.variables[VARIABLE].attributes
    units = str(attributes.get("units", "")).strip()
    if units not in ("degC", "K"):
        raise RunFailed(f"{path}: temperature in {units!r}, not degC or K")
    values = read_variable(path, header, VARIABLE).astype(np.float64)
    missing = ~np.isfinite(values) | (np.abs(values) > FILL_ABOVE)
    for name in ("_FillValue", "missing_value"):
        if isinstance(attributes.get(name), float | int):
            missing |= values == np.float32(attributes[name])
    values[missing] = np.nan
    if units == "K":
        values -= 273.15
    low, high = np.nanmin(values), np.nanmax(values)
    if not PLAUSIBLE_C[0] <= low <= high <= PLAUSIBLE_C[1]:
        raise RunFailed(f"{path}: yearly means from {low:.1f} to {high:.1f} °C are implausible")
    return values


def _read_grid(
    file: Path | None, cache_dir: Path | None, offline: bool, url: str | None
) -> tuple[Path, dict[str, object]]:
    if file is not None:
        path = Path(file)
        # Only the name: the report is published, and a local path says nothing to others.
        return path, {"file": path.name, "size": path.stat().st_size, "sha256": _sha256(path)}
    if cache_dir is None:
        raise ValueError("cache_dir is needed unless a local file is given")
    if offline:
        info = cached_file(cache_dir, CACHE_NAME)
    else:
        info = fetch_file(url or latest_file_url(), cache_dir, CACHE_NAME, max_bytes=MAX_FILE_BYTES)
    return info.path, {**info.metadata(), "changed": info.changed}


def run(
    *,
    data_dir: Path,
    cache_dir: Path | None = None,
    file: Path | None = None,
    offline: bool = False,
    url: str | None = None,
) -> dict[str, object]:
    """Average the newest grid over every country of the boundary file in `data_dir`.

    Writes `cckp_era5-country-series.parquet` and `cckp_era5-report.json` into `data_dir`.
    Raises DownloadError, RunFailed or OSError; the outputs are then unchanged.
    """
    started = time.monotonic()
    data_dir = Path(data_dir)
    boundaries_path, boundaries_sha = _boundaries(data_dir)
    path, version = _read_grid(file, cache_dir, offline, url)
    try:
        header = read_header(path)
        grid = _grid(header, path)
        years = _years(header, path)
        values = _temperatures(header, path)
    except NetCDFError as error:
        raise RunFailed(str(error)) from error
    if values.shape[1:] != (len(grid.latitude_bounds), len(grid.longitude_bounds)):
        raise RunFailed(f"{path}: the grid and its cell bounds differ in size")

    rows: list[tuple[object, ...]] = []
    without_cells: list[str] = []
    incomplete: list[dict[str, object]] = []
    # The world and its regions: every country's mean weighted by its area in the grid, that
    # is every land cell weighted by its area inside a country; only in years every country
    # of the area is complete
    regions = load_regions()
    sums = {area: np.zeros(len(years)) for area in (WORLD, *regions)}
    km2 = dict.fromkeys(sums, 0.0)
    for country in read_boundaries(boundaries_path):
        weights = cell_weights(country.geometry, grid)
        if weights.rows.size == 0:
            without_cells.append(country.iso3)
            continue
        cells = values[:, weights.rows, weights.columns]  # years × cells
        complete = ~np.isnan(cells).any(axis=1)
        means = np.where(complete, np.nan_to_num(cells) @ weights.area_km2, np.nan)
        for area in (WORLD, *(code for code, r in regions.items() if country.iso3 in r.countries)):
            sums[area] += means
            km2[area] += weights.total_km2
        means /= weights.total_km2
        for year, mean, ok in zip(years.tolist(), means.tolist(), complete.tolist(), strict=True):
            if ok:
                rows.append((SOURCE, country.iso3, year, MEASUREMENT, mean, None, UNIT))
            else:
                incomplete.append({"country": country.iso3, "year": year})
    if not rows:
        raise RunFailed("no country has a complete year")
    world_years = 0
    for area, total_km2 in km2.items():
        if total_km2 == 0:
            continue
        for year, total in zip(years.tolist(), sums[area].tolist(), strict=True):
            if np.isfinite(total):
                rows.append((SOURCE, area, year, MEASUREMENT, total / total_km2, None, UNIT))
                world_years += area == WORLD

    table = pl.DataFrame(rows, schema=SCHEMA, orient="row", strict=True)
    today = datetime.now(UTC).date()
    report: dict[str, object] = {
        "source": SOURCE,
        "status": "complete",
        "licence": LICENCE,
        "credit": CREDIT.format(year=today.year, accessed=f"accessed {today.isoformat()}"),
        "citation": CITATION,
        "measurement": MEASUREMENT,
        "grid": {
            "variable": VARIABLE,
            "rows": len(grid.latitude_bounds),
            "columns": len(grid.longitude_bounds),
            "years": {"first": int(years.min()), "last": int(years.max())},
            "version": version,
        },
        "inputs": {BOUNDARIES: boundaries_sha},
        "rows": table.height,
        "countries": table.filter(~pl.col("country").is_in(list(sums)))["country"].n_unique(),
        "countries_without_cells": without_cells,
        "world_years": world_years,
        "incomplete_country_years": incomplete,
        "seconds": round(time.monotonic() - started, 1),
    }
    return write_country_series(data_dir, SOURCE, table, report)
