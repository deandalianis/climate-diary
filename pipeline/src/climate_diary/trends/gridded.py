"""The yearly table of a gridded source's country series: its anomalies against 1991–2020.

The country-series table holds only values; decades and trends need anomalies and the
`shown` flag that the aggregate stage gives station series. See
docs/design/country-trends.md, "The ERA5 series".
"""

import polars as pl

from climate_diary.aggregate.method import load_method as load_base_period
from climate_diary.aggregate.run import RATIO_UNIT
from climate_diary.aggregate.series import NO_BASELINE
from climate_diary.country_series import COVERAGE
from climate_diary.sources.cckp_era5 import SOURCE as ERA5
from climate_diary.sources.cckp_era5.variables import stands_in
from climate_diary.sources.gpcc import SOURCE as GPCC
from climate_diary.sources.gpcc import load_definition as load_gpcc
from climate_diary.trends.method import TrendsError

# The sources of the common country-series table that get decades and trends; the CO2
# and sea ice series do not.
GRIDDED_SOURCES = (ERA5, GPCC)
TOO_FEW_GAUGES = "too few rain gauges"

YEARLY_SCHEMA = pl.Schema(
    {
        "source": pl.String,
        "country": pl.String,
        "measurement": pl.String,
        "year": pl.Int16,
        "value": pl.Float64,
        "unit": pl.String,
        "anomaly": pl.Float64,
        "anomaly_unit": pl.String,
        "normal": pl.Float64,
        "shown": pl.Boolean,
        "reason": pl.String,
    }
)
KEY = ("source", "country", "measurement")


def has_trends(source: str, measurement: str) -> bool:
    """Whether a gridded source's series of a measurement gets decades and trends: not ERA5's
    precipitation, whose long-term change is not to be read (era5-measurements.md)."""
    return source != ERA5 or stands_in(measurement)


def world_source(measurement: str) -> str | None:
    """The gridded source that gives the world, its regions and every comparison of a
    measurement; None where they come from the station series (world-series.md)."""
    if measurement not in load_base_period().world_from_gridded:
        return None
    return GPCC if measurement == load_gpcc().measurement else ERA5


def baseline() -> dict[str, int]:
    """The base period and the number of its years a series needs, as for station series."""
    method = load_base_period()
    return {
        "first": method.base_first,
        "last": method.base_last,
        "min_years": method.baseline_min_years,
    }


def anomalies(series: pl.DataFrame) -> pl.DataFrame:
    """The country-series rows with each series' 1991–2020 mean (`normal`) and the
    anomalies against it. Every year is shown if the series has the baseline, and none
    otherwise; in a series with the share of land in gauged cells (`coverage`, GPCC's) only
    the years with enough of it, which alone make the baseline. An anomaly is the difference from the
    mean or, for a ratio measurement (precipitation), the percentage of it, which a mean of
    zero does not give."""
    schema = YEARLY_SCHEMA
    if "coverage" in series.columns:
        schema = pl.Schema({**YEARLY_SCHEMA, **COVERAGE})
    kinds = load_base_period().measurements
    for measurement in series["measurement"].unique().sort():
        if kinds.get(measurement) not in ("difference", "ratio"):
            raise TrendsError(f"no anomaly rule for the gridded measurement {measurement}")
    ratio = pl.col("measurement").is_in([m for m, kind in kinds.items() if kind == "ratio"])
    base = baseline()
    gauged = pl.lit(True)
    if "coverage" in series.columns:
        gauged = pl.col("coverage") >= load_gpcc().min_gauged_share
    normals = (
        series.filter(pl.col("year").is_between(base["first"], base["last"]) & gauged)
        .group_by(KEY)
        .agg(normal=pl.col("value").mean(), base_years=pl.len())
        .filter(pl.col("base_years") >= base["min_years"])
        .filter((pl.col("normal") > 0) | ~ratio)
        .drop("base_years")
    )
    return (
        series.join(normals, on=KEY, how="left")
        .with_columns(
            anomaly=pl.when(ratio)
            .then(pl.col("value") / pl.col("normal") * 100)
            .otherwise(pl.col("value") - pl.col("normal")),
            anomaly_unit=pl.when(ratio).then(pl.lit(RATIO_UNIT)).otherwise(pl.col("unit")),
            shown=pl.col("normal").is_not_null() & gauged,
            reason=pl.when(~gauged)
            .then(pl.lit(TOO_FEW_GAUGES))
            .when(pl.col("normal").is_null())
            .then(pl.lit(NO_BASELINE)),
        )
        .select(schema.names())
        .cast(schema)
        .sort("country", "measurement", "year")
    )
