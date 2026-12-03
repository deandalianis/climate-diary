"""The yearly table of a gridded source's country series: its anomalies against 1991–2020.

The country-series table holds only values; decades and trends need anomalies and the
`shown` flag that the aggregate stage gives station series. See
docs/design/country-trends.md, "The ERA5 series".
"""

import polars as pl

from climate_diary.aggregate.method import load_method as load_base_period
from climate_diary.aggregate.series import NO_BASELINE
from climate_diary.sources.cckp_era5 import SOURCE as ERA5
from climate_diary.trends.method import TrendsError

# The sources of the common country-series table that get decades and trends; the CO2
# and sea ice series do not.
GRIDDED_SOURCES = (ERA5,)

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
    anomalies against it. A gridded series has no coverage rule: every year is shown if
    the series has the baseline, and none otherwise."""
    kinds = load_base_period().measurements
    for measurement in series["measurement"].unique().sort():
        if kinds.get(measurement) != "difference":
            raise TrendsError(f"no anomaly rule for the gridded measurement {measurement}")
    base = baseline()
    normals = (
        series.filter(pl.col("year").is_between(base["first"], base["last"]))
        .group_by(KEY)
        .agg(normal=pl.col("value").mean(), base_years=pl.len())
        .filter(pl.col("base_years") >= base["min_years"])
        .drop("base_years")
    )
    return (
        series.join(normals, on=KEY, how="left")
        .with_columns(
            anomaly=pl.col("value") - pl.col("normal"),
            anomaly_unit=pl.col("unit"),
            shown=pl.col("normal").is_not_null(),
            reason=pl.when(pl.col("normal").is_null()).then(pl.lit(NO_BASELINE)),
        )
        .select(YEARLY_SCHEMA.names())
        .cast(YEARLY_SCHEMA)
        .sort("country", "measurement", "year")
    )
