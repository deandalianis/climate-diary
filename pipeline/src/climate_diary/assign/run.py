"""Build the boundary file and the station inventory from the sources' station tables.

See docs/design/station-inventory.md for the outputs and the rule.
"""

import hashlib
import json
import os
import time
import zipfile
from collections.abc import Callable, Sequence
from pathlib import Path

import polars as pl

from climate_diary.assign.boundaries import Country, build_boundaries, write_boundaries
from climate_diary.assign.naturalearth import NATURAL_EARTH_FILES, fetch_pinned, read_features
from climate_diary.assign.stations import NEAR_KM, STATION_COLUMNS, assign_stations
from climate_diary.sources import STATION_SOURCES
from climate_diary.sources.ghcnm import countries as ghcnm_countries
from climate_diary.sources.gsoy import countries as gsoy_countries

OUTPUT_NAMES = {
    "inventory": "stations.parquet",
    "boundaries": "boundaries.geojson",
    "report": "stations-report.json",
}
# Sources whose station IDs name a country, and how to read it.
SourceCountries = Callable[[Sequence[str], Sequence[Country]], list[tuple[str, str]]]
SOURCE_COUNTRIES: dict[str, SourceCountries] = {
    "gsoy": gsoy_countries.source_countries,
    "ghcnm": ghcnm_countries.source_countries,
}

INVENTORY_COLUMNS = (
    "source",
    "station",
    "name",
    "latitude",
    "longitude",
    "elevation",
    "first_year",
    "last_year",
    "country_iso3",
    "country_iso2",
    "country_name",
    "distance_km",
    "offshore",
    "coordinates_corrected",
    "published_latitude",
    "published_longitude",
    "source_country_code",
    "source_country_iso3",
    "source_country_km",
    "unassigned_reason",
)


class RunFailed(Exception):
    """Nothing was written."""


def load_countries(
    cache_dir: Path, *, offline: bool = False
) -> tuple[list[Country], list[dict[str, object]], dict[str, dict[str, object]]]:
    """The boundary file built from the cached (or downloaded) Natural Earth files."""
    paths = {
        key: fetch_pinned(file, cache_dir, offline=offline)
        for key, file in NATURAL_EARTH_FILES.items()
    }
    try:
        features = {key: read_features(path) for key, path in paths.items()}
    except (ValueError, zipfile.BadZipFile) as error:
        raise RunFailed(f"a Natural Earth file cannot be read: {error}") from error
    countries, pieces = build_boundaries(features["iso"], features["default"], features["ukraine"])
    sources = {
        file.name: {"url": file.url, "size": file.size, "sha256": file.sha256}
        for file in NATURAL_EARTH_FILES.values()
    }
    return countries, pieces, sources


def check_inputs(out_dir: Path, source: str) -> dict[str, object]:
    """The source's station tables, checked against the SHA-256 its run report gives."""
    report_path = out_dir / f"{source}-report.json"
    names = [f"{source}-stations.parquet", f"{source}-observations.parquet"]
    try:
        report = json.loads(report_path.read_text("utf-8"))
        expected, status = {name: report["outputs"][name] for name in names}, report["status"]
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise RunFailed(
            f"{report_path} is missing or cannot be read; run `climate-diary {source}`"
        ) from error
    for name in names:
        if _sha256(out_dir / name) != expected[name]:
            raise RunFailed(
                f"{out_dir / name} does not match {report_path}; run `climate-diary {source}`"
            )
    return {"report": report_path.name, "status": status, "files": expected}


def _source_stations(out_dir: Path, source: str, countries: Sequence[Country]) -> pl.DataFrame:
    stations = pl.read_parquet(out_dir / f"{source}-stations.parquet")
    years = (
        pl.scan_parquet(out_dir / f"{source}-observations.parquet")
        .group_by("station")
        .agg(
            pl.col("year").min().alias("first_year"),
            pl.col("year").max().alias("last_year"),
        )
        .collect()
    )
    codes: list[tuple[str | None, str | None]] = [(None, None)] * stations.height
    if source in SOURCE_COUNTRIES:
        try:
            codes = SOURCE_COUNTRIES[source](stations["station"].to_list(), countries)
        except ValueError as error:
            raise RunFailed(f"{source}: {error}") from error
    stations = stations.with_columns(
        pl.Series("source_country_code", [code for code, _ in codes], dtype=pl.String),
        pl.Series("source_country_iso3", [iso3 for _, iso3 in codes], dtype=pl.String),
    ).select(STATION_COLUMNS.names())
    return stations.join(years, on="station", how="left", maintain_order="left")


def build_inventory(stations: pl.DataFrame, countries: Sequence[Country]) -> pl.DataFrame:
    """Assign the stations (STATION_COLUMNS plus first_year, last_year) and order the columns."""
    try:
        assigned = assign_stations(stations, countries)
    except ValueError as error:
        raise RunFailed(str(error)) from error
    years = stations.select("source", "station", "first_year", "last_year")
    return (
        assigned.join(years, on=["source", "station"], how="left", maintain_order="left")
        .select(INVENTORY_COLUMNS)
        .sort("source", "station")
    )


def _rounded(value: float | None, digits: int = 1) -> float | None:
    return None if value is None else round(value, digits)


def inventory_report(inventory: pl.DataFrame, countries: Sequence[Country]) -> dict[str, object]:
    """Counts and the four lists: unassigned, corrected, offshore, for review."""
    assigned = inventory.filter(pl.col("country_iso3").is_not_null())
    review = inventory.filter(
        pl.col("country_iso3").is_not_null()
        & (pl.col("country_iso3") != pl.col("source_country_iso3"))
        & (pl.col("source_country_km") > NEAR_KM)
    ).sort("source_country_km", descending=True)
    corrected = inventory.filter(pl.col("coordinates_corrected").is_not_null())
    offshore = inventory.filter(pl.col("offshore")).sort("distance_km", descending=True)
    unassigned = inventory.filter(pl.col("country_iso3").is_null())
    return {
        "counts": {
            "stations": inventory.height,
            "inside": assigned.filter(pl.col("distance_km") == 0).height,
            f"within_{NEAR_KM:g}_km": assigned.filter(
                (pl.col("distance_km") > 0) & ~pl.col("offshore")
            ).height,
            "offshore": offshore.height,
            "unassigned": unassigned.height,
            "coordinates_corrected": corrected.height,
            "review": review.height,
            "countries": len(countries),
            "countries_with_stations": assigned["country_iso3"].n_unique(),
        },
        "unassigned": [
            {
                "source": r["source"],
                "station": r["station"],
                "name": r["name"],
                "reason": r["unassigned_reason"],
            }
            for r in unassigned.iter_rows(named=True)
        ],
        "coordinates_corrected": [
            {
                "source": r["source"],
                "station": r["station"],
                "name": r["name"],
                "flipped": r["coordinates_corrected"],
                "published": [r["published_latitude"], r["published_longitude"]],
                "used": [r["latitude"], r["longitude"]],
                "country": r["country_iso3"],
            }
            for r in corrected.iter_rows(named=True)
        ],
        "offshore": [
            {
                "source": r["source"],
                "station": r["station"],
                "name": r["name"],
                "country": r["country_iso3"],
                "distance_km": _rounded(r["distance_km"]),
            }
            for r in offshore.iter_rows(named=True)
        ],
        "review": [
            {
                "source": r["source"],
                "station": r["station"],
                "name": r["name"],
                "country": r["country_iso3"],
                "source_country_code": r["source_country_code"],
                "source_country": r["source_country_iso3"],
                "source_country_km": _rounded(r["source_country_km"]),
            }
            for r in review.iter_rows(named=True)
        ],
    }


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(*, out_dir: Path, cache_dir: Path, offline: bool = False) -> dict[str, object]:
    """Read `<source>-stations.parquet` from `out_dir` and write the inventory next to it.

    Raises RunFailed, BuildError or DownloadError before anything is written. The three
    files are moved into place last, report last of all, so a set left half-replaced (a
    file locked by another program) has no report.
    """
    started = time.monotonic()
    out_dir = Path(out_dir)
    present = [s for s in STATION_SOURCES if (out_dir / f"{s}-stations.parquet").is_file()]
    if not present:
        commands = " or ".join(f"`climate-diary {source}`" for source in STATION_SOURCES)
        raise RunFailed(f"no station table in {out_dir}; run {commands} first")

    inputs = {source: check_inputs(out_dir, source) for source in present}
    countries, pieces, natural_earth = load_countries(Path(cache_dir), offline=offline)
    stations = pl.concat([_source_stations(out_dir, s, countries) for s in present])
    inventory = build_inventory(stations, countries)
    report: dict[str, object] = {
        "sources": present,
        "inputs": inputs,
        "natural_earth": natural_earth,
        "boundary_pieces": pieces,
        **inventory_report(inventory, countries),
    }

    staged = {key: out_dir / f".{name}.part" for key, name in OUTPUT_NAMES.items()}
    try:
        inventory.write_parquet(staged["inventory"])
        write_boundaries(countries, staged["boundaries"])
        report["outputs"] = {
            OUTPUT_NAMES[key]: _sha256(staged[key]) for key in ("inventory", "boundaries")
        }
        report["seconds"] = round(time.monotonic() - started, 1)
        staged["report"].write_text(
            json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )
        (out_dir / OUTPUT_NAMES["report"]).unlink(missing_ok=True)
        for key in ("inventory", "boundaries", "report"):
            os.replace(staged[key], out_dir / OUTPUT_NAMES[key])
    finally:
        for path in staged.values():
            path.unlink(missing_ok=True)
    return report
