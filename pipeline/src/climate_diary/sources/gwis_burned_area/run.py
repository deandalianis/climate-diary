"""Turn the GWIS burned area file into the country-series table and a run report.

See docs/design/fires.md.
"""

import hashlib
from pathlib import Path

import polars as pl
import shapely
from shapely.geometry.base import BaseGeometry

from climate_diary.assign.boundaries import (
    BOUNDARIES,
    BoundariesError,
    area_km2,
    assigned_countries,
    polygons_only,
    read_boundaries,
)
from climate_diary.country_series import SCHEMA, write_country_series
from climate_diary.measurements import load_measurements
from climate_diary.sources.download import cached_file, fetch_file
from climate_diary.sources.gwis_burned_area import (
    BURNED_AREA,
    CITATION,
    CREDIT,
    CROPLAND,
    LAST_YEAR,
    LICENCE,
    SEASON,
    SHARE,
    SOURCE,
    URL,
    ZIP_NAME,
)
from climate_diary.sources.gwis_burned_area.parse import (
    PIXEL_HA,
    FileError,
    finished_years,
    parse,
    unzip,
)

CACHED = f"{SOURCE}.zip"  # its name in the cache
MAX_ZIP_BYTES = 50 * 1024 * 1024  # the file of 2026 has 12 MB
AREAS, REGIONS = 228, 3610  # of the file; others mean another boundary edition or lost rows

# The source's areas that the site's boundary file draws in another country
AREA_COUNTRY = {
    "XKO": "SRB",  # Kosovo
    "XNC": "CYP",  # Northern Cyprus
    "XAD": "CYP",  # Akrotiri and Dhekelia
}
REGION_COUNTRY = {"ISR.1_1": ("Golan", "SYR")}  # by region, with the name it must have
# Wholly outside the tiles NASA makes the product for, so their 0 is no measurement
NOT_MAPPED = {"SJM": "Svalbard and Jan Mayen"}

# The product's tiles end at this parallel, so land north of it is not in a country's share
NORTH_LIMIT = 70
# The parallel is drawn with a point every 0.1°, since an area's straight lines are the shortest
# way between two points, which far north lies well away from the parallel
MAPPED = shapely.segmentize(shapely.box(-180, -90, 180, NORTH_LIMIT), 0.1)

SEASON_PERCENT = 80
SEASON_FROM_HA = 10_000  # a year that burned less has too few fires for a season


class RunFailed(Exception):
    """An input could not be used; nothing was written."""


def _read(
    file: Path | None, cache_dir: Path | None, offline: bool
) -> tuple[bytes, dict[str, object]]:
    """The bytes of the zip (a local file, the cache, or a download) and its version."""
    if file is not None:
        data = Path(file).read_bytes()
        return data, {"size": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    if cache_dir is None:
        raise ValueError("cache_dir is needed unless a local file is given")
    if offline:
        info = cached_file(cache_dir, CACHED)
    else:
        info = fetch_file(URL, cache_dir, CACHED, max_bytes=MAX_ZIP_BYTES)
    return info.path.read_bytes(), {**info.metadata(), "changed": info.changed}


def _moved(rows: pl.DataFrame) -> pl.DataFrame:
    """The rows with the country of the site their land is in, in `code`."""
    for region, (name, _) in REGION_COUNTRY.items():
        found = rows.filter(pl.col("gid_1") == region)["region"].unique().to_list()
        if found != [name]:
            raise RunFailed(f"region {region} is {found}, not {name}: the regions have changed")
    by_region = {region: country for region, (_, country) in REGION_COUNTRY.items()}
    return rows.with_columns(
        code=pl.coalesce(
            pl.col("gid_1").replace_strict(by_region, default=None, return_dtype=pl.String),
            pl.col("gid_0").replace(AREA_COUNTRY),
        )
    )


def season_length(months: list[float]) -> int | None:
    """The fewest of a year's months that hold 80 % of its burned area; None for a year
    that burned too little. Counted in whole pixels, so that no rounding decides."""
    if sum(months) < SEASON_FROM_HA:
        return None
    pixels = sorted((round(area / PIXEL_HA) for area in months), reverse=True)
    needed, held = SEASON_PERCENT * sum(pixels), 0
    for count, month in enumerate(pixels, 1):
        held += month
        if 100 * held >= needed:
            return count
    raise AssertionError("all months hold the whole year")


def mapped_km2(geometry: BaseGeometry) -> float:
    """The area of a country's land that the product maps."""
    if geometry.bounds[3] > NORTH_LIMIT:
        geometry = polygons_only(shapely.intersection(geometry, MAPPED))
    return area_km2(shapely.orient_polygons(geometry))


def _with_share(values: pl.DataFrame, land: dict[str, float]) -> pl.DataFrame:
    """The values with the burned area as a percentage of the country's mapped land."""
    # Hectares per km² are percent
    share = pl.col(BURNED_AREA) / pl.col("code").replace_strict(land, return_dtype=pl.Float64)
    values = values.with_columns(share.alias(SHARE))
    if not values[SHARE].is_between(0, 100).all():
        bad = values.filter(~pl.col(SHARE).is_between(0, 100))["code"].unique().sort().to_list()
        raise RunFailed(f"more burned than the mapped land of {', '.join(bad)}: check their areas")
    return values


def _values(rows: pl.DataFrame) -> pl.DataFrame:
    """One row per code and year: the burned area, its cropland part and the season.

    Sums are rounded, since the order they are added in, and so their last digits, change
    from run to run; the source has at most 6 decimals."""
    monthly = rows.group_by("code", "year", "month").agg(pl.sum("total", "croplands").round(6))
    return (
        monthly.group_by("code", "year")
        .agg(
            pl.sum("total").round(6).alias(BURNED_AREA),
            pl.sum("croplands").round(6).alias(CROPLAND),
            pl.col("total").alias("months"),
        )
        .with_columns(
            pl.col("months")
            .map_elements(lambda months: season_length(months.to_list()), return_dtype=pl.Int64)
            .cast(pl.Float64)
            .alias(SEASON)
        )
        .drop("months")
    )


def _areas(rows: pl.DataFrame, *columns: str) -> list[dict[str, object]]:
    """Areas for the report, with what burned in them over the published years."""
    return (
        rows.group_by(*columns)
        .agg(pl.sum("total").round(0).cast(pl.Int64).alias("hectares"))
        .sort(*columns)
        .to_dicts()
    )


def run(
    *,
    data_dir: Path,
    file: Path | None = None,
    cache_dir: Path | None = None,
    offline: bool = False,
) -> dict[str, object]:
    """Read the burned area file and write its table and report into `data_dir`, which
    holds the outputs of `assign`.

    Raises DownloadError, RunFailed or OSError; the outputs are then unchanged.
    """
    data_dir = Path(data_dir)
    try:
        countries, boundaries_sha = assigned_countries(data_dir)
    except BoundariesError as error:
        raise RunFailed(str(error)) from error
    data, version = _read(file, cache_dir, offline)
    try:
        rows = parse(unzip(data))
        years, unfinished = finished_years(rows)
    except FileError as error:
        raise RunFailed(f"{ZIP_NAME}: {error}") from error
    found = rows["gid_0"].n_unique(), rows["gid_1"].n_unique()
    if found != (AREAS, REGIONS):
        raise RunFailed(
            f"{ZIP_NAME}: {found[0]} areas with {found[1]} regions, not {AREAS} with {REGIONS}: "
            "check how they match the site's countries"
        )
    published = [year for year in years if year <= LAST_YEAR]
    if not published:
        raise RunFailed(f"{ZIP_NAME}: no complete year up to {LAST_YEAR}")

    not_mapped = rows.filter(pl.col("gid_0").is_in(list(NOT_MAPPED)))
    if not_mapped["total"].sum() > 0:
        raise RunFailed(
            f"{ZIP_NAME}: a burned area in {', '.join(NOT_MAPPED)}, which the product did not "
            "cover: check its tiles"
        )
    rows = _moved(
        rows.filter(~pl.col("gid_0").is_in(list(NOT_MAPPED)) & pl.col("year").is_in(published))
    )
    known = pl.col("code").is_in(list(countries))
    values = _values(rows.filter(known))
    if values.is_empty():
        raise RunFailed("no country of the boundary file has a burned area")

    with_values = set(values["code"])
    shapes = {
        country.iso3: country.geometry
        for country in read_boundaries(data_dir / BOUNDARIES)
        if country.iso3 in with_values
    }
    land = {code: mapped_km2(geometry) for code, geometry in shapes.items()}
    values = _with_share(values, land)

    names = (BURNED_AREA, CROPLAND, SHARE, SEASON)
    units = {name: load_measurements()[name].unit for name in names}
    table = pl.concat(
        [
            values.filter(pl.col(name).is_not_null()).select(
                source=pl.lit(SOURCE),
                country="code",
                year=pl.col("year").cast(pl.Int16),
                measurement=pl.lit(name),
                value=name,
                uncertainty=pl.lit(None, pl.Float64),
                unit=pl.lit(unit),
            )
            for name, unit in units.items()
        ]
    ).select(SCHEMA.names())
    moved = rows.filter(known & (pl.col("code") != pl.col("gid_0")))
    report: dict[str, object] = {
        "source": SOURCE,
        "status": "complete",
        "licence": LICENCE,
        "credit": CREDIT,
        "citation": CITATION,
        "edition": {"first_year": int(rows["year"].min()), "last_year": max(years + unfinished)},
        "files": [{**version, "file": ZIP_NAME}],
        "inputs": {BOUNDARIES: boundaries_sha},
        "season": {"percent": SEASON_PERCENT, "from_hectares": SEASON_FROM_HA},
        "rows": table.height,
        "countries": len(with_values),
        "years": {"first": min(published), "last": max(published)},
        "unfinished_years": unfinished,
        "held_back_years": [year for year in years if year > LAST_YEAR],
        "moved": _areas(
            moved.with_columns(
                name=pl.when(pl.col("gid_1").is_in(list(REGION_COUNTRY)))
                .then(pl.col("region"))
                .otherwise(pl.col("country"))
            ).rename({"gid_0": "from", "code": "to"}),
            "from",
            "name",
            "to",
        ),
        "not_in_boundaries": _areas(
            rows.filter(~known).select("total", code="gid_0", name="country"), "code", "name"
        ),
        "not_mapped": [{"code": code, "name": name} for code, name in NOT_MAPPED.items()],
        "partly_mapped": {
            "north_limit": NORTH_LIMIT,
            "countries": [
                {
                    "code": code,
                    "name": countries[code],
                    "mapped_km2": round(land[code]),
                    "land_km2": round(area_km2(shapely.orient_polygons(shapes[code]))),
                }
                for code in sorted(shapes)
                if shapes[code].bounds[3] > NORTH_LIMIT
            ],
        },
        "without_values": [
            {"code": code, "name": name}
            for code, name in sorted(countries.items())
            if code not in with_values
        ],
    }
    return write_country_series(data_dir, SOURCE, table, report)
