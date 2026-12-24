"""The series of the world and its regions for a station measurement: the land-area-weighted
mean of the country series the map shows (docs/design/world-series.md, compare.md).

It is the mean of the countries with records, not of the whole area: a year is shown only
when those countries cover enough of its land, and the share is kept with it.
"""

from collections.abc import Mapping

import polars as pl

from climate_diary import regions as m49
from climate_diary.aggregate.method import Method
from climate_diary.aggregate.series import NO_BASELINE, NOT_APPLICABLE
from climate_diary.country_series import WORLD
from climate_diary.headline import SHOWN_YEARS_FOR_A_PAGE
from climate_diary.regions import Region

TOO_LITTLE_LAND = "too little land covered"


def _mapped(table: pl.DataFrame) -> pl.DataFrame:
    """The shown years, with anomalies, of the series a country page and the map show: at
    least 30 shown years, and not a threshold the country never reaches (one it reaches
    nearly every day has no shown year)."""
    keys = ["country", "measurement"]
    standing = (
        table.group_by(keys)
        .agg(
            shown=pl.col("shown").sum(),
            never=pl.col("reason").eq(NOT_APPLICABLE).fill_null(False).all(),
        )
        .filter((pl.col("shown") >= SHOWN_YEARS_FOR_A_PAGE) & ~pl.col("never"))
        .select(keys)
    )
    return table.join(standing, on=keys, how="semi").filter(
        pl.col("shown") & pl.col("anomaly").is_not_null()
    )


def world_series(
    table: pl.DataFrame, land_km2: Mapping[str, float], method: Method
) -> pl.DataFrame:
    """The `WLD` rows of a station source's country yearly table, over all the land in
    `land_km2`."""
    return area_series(table, land_km2, method, WORLD, method.world_min_land_share)


def region_series(
    table: pl.DataFrame,
    land_km2: Mapping[str, float],
    method: Method,
    regions: Mapping[str, Region] | None = None,
) -> pl.DataFrame:
    """The rows of every region (M49's, unless `regions` gives others), each over the land of
    its own countries."""
    parts = [table.clear()]
    for code, region in (m49.load_regions() if regions is None else regions).items():
        land = {country: km2 for country, km2 in land_km2.items() if country in region.countries}
        own = table.filter(pl.col("country").is_in(list(land)))
        parts.append(area_series(own, land, method, code, method.region_min_land_share))
    return pl.concat(parts)


def area_series(
    table: pl.DataFrame,
    land_km2: Mapping[str, float],
    method: Method,
    code: str,
    min_land_share: float,
) -> pl.DataFrame:
    """The rows of the area `code`, which `land_km2`'s countries make up, from their yearly
    table and with its columns.

    For each measurement not given by a gridded source (`method.world_from_gridded`) and
    year: the mean of the shown country anomalies weighted by each country's land area,
    then re-based on its 1991–2020 mean as a country's is (minus it; for a ratio, divided by
    it, so percent of normal stays about 100). `coverage` is the share of
    the area's land (every country in `land_km2`) in that mean; the year is shown when it is
    at least `min_land_share` and the series has the baseline. `stations` and `boxes`
    are the sums over the countries in the mean. A mean of countries has no absolute value,
    normal or band.
    """
    columns = list(table.columns)
    ratios = [m for m, kind in method.measurements.items() if kind == "ratio"]
    land = sum(land_km2.values())
    areas = pl.DataFrame(
        {"country": list(land_km2), "land_km2": list(land_km2.values())},
        schema={"country": pl.String, "land_km2": pl.Float64},
    )
    used = (
        _mapped(table)
        .filter(~pl.col("measurement").is_in(list(method.world_from_gridded)))
        .join(areas, on="country", how="left")
    )
    if used.is_empty():
        return table.clear()
    if used["land_km2"].null_count():
        missing = used.filter(pl.col("land_km2").is_null())["country"][0]
        raise ValueError(f"{missing} has a country series but no land area")
    ever = used.group_by("measurement", "country").agg(pl.col("boxes_ever").first())
    ever = ever.group_by("measurement").agg(boxes_ever=pl.col("boxes_ever").sum())
    base = pl.col("year").is_between(method.base_first, method.base_last)
    yearly = (
        used.group_by("source", "measurement", "unit", "anomaly_unit", "year")
        .agg(
            mean=(pl.col("anomaly") * pl.col("land_km2")).sum() / pl.col("land_km2").sum(),
            coverage=pl.col("land_km2").sum() / land,
            stations=pl.col("stations").sum(),
            boxes=pl.col("boxes").sum(),
        )
        .join(ever, on="measurement")
        .with_columns(covered=pl.col("coverage") >= min_land_share)
        .with_columns(
            normal_years=(pl.col("covered") & base).sum().over("measurement"),
            offset=pl.col("mean").filter(pl.col("covered") & base).mean().over("measurement"),
        )
        .with_columns(
            has_baseline=pl.col("normal_years") >= method.baseline_min_years,
        )
    )
    return (
        yearly.with_columns(
            country=pl.lit(code),
            station_land_share=pl.lit(None, dtype=pl.Float64),
            value=pl.lit(None, dtype=pl.Float64),
            anomaly=pl.when(pl.col("has_baseline")).then(
                # As a country's: a ratio's percent of normal stays relative to 100
                pl.when(pl.col("measurement").is_in(ratios))
                .then(pl.col("mean") / pl.col("offset") * 100)
                .otherwise(pl.col("mean") - pl.col("offset"))
            ),
            anomaly_low=pl.lit(None, dtype=pl.Float64),
            anomaly_high=pl.lit(None, dtype=pl.Float64),
            normal=pl.lit(None, dtype=pl.Float64),
            shown=pl.col("covered") & pl.col("has_baseline"),
            reason=pl.when(~pl.col("covered"))
            .then(pl.lit(TOO_LITTLE_LAND))
            .when(~pl.col("has_baseline"))
            .then(pl.lit(NO_BASELINE)),
        )
        .select(columns)
        .cast(dict(table.schema))
        .sort("measurement", "year")
    )
