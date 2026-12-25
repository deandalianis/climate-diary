"""Average GPCC's rain-gauge analysis over the world, its regions and the countries compared
with them, and write the series (docs/design/gpcc-precipitation.md)."""

import json
import time
from collections.abc import Callable
from pathlib import Path

import polars as pl

from climate_diary.country_series import SCHEMA, WORLD, write_country_series
from climate_diary.headline import SHOWN_YEARS_FOR_A_PAGE, station_order
from climate_diary.regions import load_regions
from climate_diary.sources.cckp_era5.grids import GridError
from climate_diary.sources.gpcc import CITATION, CREDIT, LICENCE, SOURCE, load_definition
from climate_diary.sources.gpcc.averages import Averager, sha256

BOUNDARIES = "boundaries.geojson"
STATIONS_REPORT = "stations-report.json"
YEARLY = "{source}-country-yearly.parquet"
YEARLY_REPORT = "{source}-country-yearly-report.json"


class RunFailed(Exception):
    """A package or an input could not be used; nothing was written."""


def _checked(data_dir: Path, name: str, report_name: str, command: str) -> str:
    """The SHA-256 of an earlier stage's output, checked against that stage's report."""
    path, report_path = data_dir / name, data_dir / report_name
    try:
        expected = json.loads(report_path.read_text("utf-8"))["outputs"][name]
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise RunFailed(f"{report_path} is missing or unreadable; run `{command}`") from error
    if not path.is_file() or sha256(path) != expected:
        raise RunFailed(f"{path} is missing or does not match {report_path}; run `{command}`")
    return expected


def compared_countries(yearly: pl.DataFrame, measurement: str) -> list[str]:
    """The countries whose stations make a series the site shows. Only they get one of GPCC,
    to be compared with their region and the world; no other country is shown one."""
    shown = yearly.filter((pl.col("measurement") == measurement) & pl.col("shown"))
    counts = shown.group_by("country").len().filter(pl.col("len") >= SHOWN_YEARS_FOR_A_PAGE)
    areas = {WORLD, *load_regions()}
    return sorted(set(counts["country"]) - areas)


def run(
    *,
    data_dir: Path,
    cache_dir: Path,
    offline: bool = False,
    log: Callable[[str], None] = lambda text: None,
) -> dict[str, object]:
    """Write `gpcc-country-series.parquet`, with each year's share of land in gauged cells as
    `coverage`, and `gpcc-report.json` into `data_dir`, from the packages and the yearly
    country table of the stations.

    Raises DownloadError, RunFailed or OSError; the outputs are then unchanged.
    """
    started = time.monotonic()
    data_dir = Path(data_dir)
    definition = load_definition()
    station = station_order(definition.measurement)[0]
    yearly = YEARLY.format(source=station)
    inputs = {
        BOUNDARIES: _checked(data_dir, BOUNDARIES, STATIONS_REPORT, "climate-diary assign"),
        yearly: _checked(
            data_dir,
            yearly,
            YEARLY_REPORT.format(source=station),
            f"climate-diary aggregate --source {station}",
        ),
    }
    averager = Averager(
        definition, data_dir / BOUNDARIES, inputs[BOUNDARIES], cache_dir, offline, log
    )
    parts, versions = [], []
    try:
        for name in definition.names():
            table, version = averager.get(name)
            parts.append(table)
            versions.append(version)
    except GridError as error:
        raise RunFailed(str(error)) from error
    averages = pl.concat(parts)
    years = sorted(averages["year"].unique())
    if years != list(range(definition.first_year, definition.last_year + 1)):
        raise RunFailed("the packages do not hold every year once")

    countries = compared_countries(pl.read_parquet(data_dir / yearly), definition.measurement)
    kept = averages.filter(
        pl.col("country").is_in([WORLD, *load_regions(), *countries])
        & pl.col("value").is_not_null()
    )
    if kept.select("country", "year").is_duplicated().any():
        raise RunFailed("the packages do not hold every year once")
    table = kept.select(
        source=pl.lit(SOURCE),
        country="country",
        year=pl.col("year").cast(pl.Int16),
        measurement=pl.lit(definition.measurement),
        value="value",
        uncertainty=pl.lit(None, dtype=pl.Float64),
        unit=pl.lit(definition.unit),
        coverage="gauged_share",
    )
    assert table.drop("coverage").schema == SCHEMA
    report: dict[str, object] = {
        "source": SOURCE,
        "status": "complete",
        "licence": LICENCE,
        "credit": CREDIT,
        "citation": CITATION,
        "files": versions,
        "inputs": inputs,
        "years": {"first": definition.first_year, "last": definition.last_year},
        "rows": table.height,
        "countries": table.filter(pl.col("country").is_in(countries))["country"].n_unique(),
        "seconds": round(time.monotonic() - started, 1),
    }
    return write_country_series(data_dir, SOURCE, table, report)
