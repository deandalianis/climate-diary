"""Average CCKP's yearly ERA5 grids over every country and write the series.

See docs/design/gridded-temperature.md and docs/design/era5-measurements.md.
"""

import hashlib
import json
import time
from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
import polars as pl

from climate_diary.aggregate.method import load_method
from climate_diary.country_series import SCHEMA, WORLD, write_country_series
from climate_diary.regions import load_regions
from climate_diary.sources.cckp_era5 import CITATION, CREDIT, LICENCE, SOURCE
from climate_diary.sources.cckp_era5.averages import Averager, Averages, NoAverages
from climate_diary.sources.cckp_era5.grids import GridError
from climate_diary.sources.cckp_era5.variables import Variable, load_sea_air, load_variables

BOUNDARIES = "boundaries.geojson"
STATIONS_REPORT = "stations-report.json"


class RunFailed(Exception):
    """A grid or the boundary file could not be used; nothing was written."""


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


def _area_means(averages: Averages) -> dict[str, np.ndarray]:
    """The world and its regions: every country's mean weighted by its area in the grid, that
    is every land cell weighted by its area inside a country. NaN in a year some country of
    the area is not complete."""
    areas = {WORLD: None, **{code: region.countries for code, region in load_regions().items()}}
    means = {}
    for code, members in areas.items():
        own = np.array([members is None or c in members for c in averages.countries], dtype=bool)
        if own.any():
            km2 = averages.km2[own]
            means[code] = km2 @ averages.means[own] / km2.sum()
    return means


def _rows(variable: Variable, averages: Averages) -> tuple[list[tuple], dict[str, object]]:
    """The rows of one measurement, and what the report says of them."""
    years = averages.years.tolist()
    of_countries = dict(zip(averages.countries, averages.means, strict=True))
    of_areas = _area_means(averages)
    rows = [
        (SOURCE, code, year, variable.measurement, value, None, variable.unit)
        for code, means in (of_countries | of_areas).items()
        for year, value in zip(years, means.tolist(), strict=True)
        if np.isfinite(value)
    ]
    summary = {
        "countries": sum(bool(np.isfinite(means).any()) for means in of_countries.values()),
        "countries_without_cells": list(averages.without_cells),
        "world_years": int(np.isfinite(of_areas[WORLD]).sum()) if WORLD in of_areas else 0,
        "incomplete_country_years": [
            {"country": country, "year": year}
            for country, means in of_countries.items()
            for year, value in zip(years, means.tolist(), strict=True)
            if not np.isfinite(value)
        ],
    }
    return rows, summary


def _without_sea_air(table: pl.DataFrame) -> tuple[pl.DataFrame, dict[str, float]]:
    """The table without the maximum and minimum of the countries and regions where they are
    those of the air over the sea, which has hardly any difference of day and night; and
    these, with that difference (docs/design/era5-measurements.md, "Small islands")."""
    rule, base = load_sea_air(), load_method()
    pair = pl.col("measurement").is_in([rule.above, rule.below])
    normals = (
        table.filter(pair & pl.col("year").is_between(base.base_first, base.base_last))
        .group_by("country")
        .agg(
            range=pl.col("value").filter(pl.col("measurement") == rule.above).mean()
            - pl.col("value").filter(pl.col("measurement") == rule.below).mean()
        )
        .filter(pl.col("range") < rule.min_range)
        .sort("country")
    )
    of_sea = {code: round(gap, 2) for code, gap in normals.iter_rows()}
    return table.filter(~(pair & pl.col("country").is_in(list(of_sea)))), of_sea


def run(
    *,
    data_dir: Path,
    cache_dir: Path | None = None,
    files: Mapping[str, Path] | None = None,
    offline: bool = False,
    log: Callable[[str], None] = lambda text: None,
) -> dict[str, object]:
    """Average the newest grid of every variable (`variables.json`) over every country of
    the boundary file in `data_dir`; with `files`, those local grids alone, by measurement.

    Writes `cckp_era5-country-series.parquet` and `cckp_era5-report.json` into `data_dir`.
    Raises DownloadError, RunFailed or OSError; the outputs are then unchanged.
    """
    started = time.monotonic()
    data_dir = Path(data_dir)
    variables = load_variables()
    if files:
        unknown = sorted(set(files) - set(variables))
        if unknown:
            raise RunFailed(f"{unknown[0]} is not read from ERA5; known: {', '.join(variables)}")
        variables = {m: v for m, v in variables.items() if m in files}
        rule = load_sea_air()
        if (rule.above in files) != (rule.below in files):
            raise RunFailed(f"{rule.above} and {rule.below} are only read together")
    boundaries_path, boundaries_sha = _boundaries(data_dir)
    averager = Averager(boundaries_path, boundaries_sha, cache_dir, offline, log)

    rows: list[tuple] = []
    grids: dict[str, dict[str, object]] = {}
    for measurement, variable in variables.items():
        try:
            averages, version = averager.get(variable, (files or {}).get(measurement))
        except (GridError, NoAverages) as error:
            raise RunFailed(str(error)) from error
        own, summary = _rows(variable, averages)
        if not summary["countries"]:
            raise RunFailed(f"no country has a complete year of {measurement}")
        rows += own
        grids[measurement] = {
            "variable": variable.in_file,
            "rows": averages.rows,
            "columns": averages.columns,
            "years": {"first": int(averages.years.min()), "last": int(averages.years.max())},
            "version": version,
            **summary,
        }

    table = pl.DataFrame(rows, schema=SCHEMA, orient="row", strict=True)
    table, of_sea = _without_sea_air(table)
    today = datetime.now(UTC).date()
    areas = [WORLD, *load_regions()]
    report: dict[str, object] = {
        "source": SOURCE,
        "status": "complete",
        "licence": LICENCE,
        "credit": CREDIT.format(year=today.year, accessed=f"accessed {today.isoformat()}"),
        "citation": CITATION,
        "grids": grids,
        # Their maximum and minimum are left out: the day-night range there (°C)
        "sea_air": of_sea,
        "inputs": {BOUNDARIES: boundaries_sha},
        "rows": table.height,
        "countries": table.filter(~pl.col("country").is_in(areas))["country"].n_unique(),
        "seconds": round(time.monotonic() - started, 1),
    }
    return write_country_series(data_dir, SOURCE, table, report)
