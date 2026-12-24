"""Give every station-year value a quality status, by the thresholds in `rules.json`.

The rules are those of docs/design/methodology.md ("Which station-years count"); how they
are applied is in docs/design/quality-rules.md.
"""

import json
from dataclasses import dataclass
from functools import cache
from importlib.resources import files

import polars as pl

USED = "used"
# In the order they apply: a value gets the reason of the first rule it fails.
REASONS = (
    "out_of_bounds",
    "synoptic_source",
    "partial_year",
    "known_error",
    "implausible_zero",
    "implausible_amounts",
)
STATION = ("source", "station")
STATION_YEAR = (*STATION, "year")
MAD_TO_DEVIATION = 1.4826  # the standard deviation of a normal distribution, from its MAD


class QualityError(Exception):
    """The observations cannot be judged completely."""


@dataclass(frozen=True)
class SourceDrop:
    """Values of these measurements with this source flag are not used."""

    source: str
    source_flag: str
    measurements: tuple[str, ...]


@dataclass(frozen=True)
class KnownError:
    """Years of one station whose daily values prove them wrong, first and last included."""

    source: str
    station: str
    first_year: int
    last_year: int
    reason: str


@dataclass(frozen=True)
class KnownErrors:
    """The `measurements` of these station-years are not used."""

    measurements: tuple[str, ...]
    entries: tuple[KnownError, ...]


@dataclass(frozen=True)
class ZeroTotal:
    """A total of zero is implausible where the station's normal is above `normal_over`.

    The normal is the median of the station's other totals above zero, from at least
    `min_years` years. The `also_drop` measurements of such a station-year go with it.
    """

    measurement: str
    also_drop: tuple[str, ...]
    normal_over: float
    min_years: int


@dataclass(frozen=True)
class SmallAmounts:
    """A very low total made of a fair number of rain days that each brought far too little.

    Every share is of the station's own median, over its `min_years` or more used totals above
    zero that have a count of `rain_days`; its median total has to be above `normal_over`. The
    amount per rain day also has to be `min_deviations` robust standard deviations below the
    median, on a logarithmic scale. A run of consecutive years at or under
    `max_amount_share_in_run` is dropped, with the `also_drop` measurements, when one of them
    is at or under `max_amount_share`.
    """

    measurement: str
    rain_days: str
    also_drop: tuple[str, ...]
    normal_over: float
    min_years: int
    max_total_share: float
    min_rain_days_share: float
    max_amount_share: float
    max_amount_share_in_run: float
    min_deviations: float


@dataclass(frozen=True)
class Rules:
    bounds: dict[str, tuple[float, float]]  # measurement -> lowest and highest plausible value
    dropped_sources: tuple[SourceDrop, ...]
    no_completeness_rule: dict[str, tuple[str, ...]]  # source -> its own measurement codes
    known_errors: KnownErrors
    zero_total: ZeroTotal
    small_amounts: SmallAmounts


@cache
def load_rules() -> Rules:
    """The thresholds from `rules.json` next to this module."""
    raw = json.loads(files(__package__).joinpath("rules.json").read_text("utf-8"))
    zero = raw["zero_total"]
    return Rules(
        bounds={key: (value["min"], value["max"]) for key, value in raw["bounds"].items()},
        dropped_sources=tuple(
            SourceDrop(entry["source"], entry["source_flag"], tuple(entry["measurements"]))
            for entry in raw["dropped_sources"]
        ),
        no_completeness_rule={
            source: tuple(codes) for source, codes in raw["no_completeness_rule"].items()
        },
        known_errors=KnownErrors(
            tuple(raw["known_errors"]["measurements"]),
            tuple(KnownError(**entry) for entry in raw["known_errors"]["entries"]),
        ),
        zero_total=ZeroTotal(
            zero["measurement"], tuple(zero["also_drop"]), zero["normal_over"], zero["min_years"]
        ),
        small_amounts=SmallAmounts(
            **{**raw["small_amounts"], "also_drop": tuple(raw["small_amounts"]["also_drop"])}
        ),
    )


def _out_of_bounds(observations: pl.DataFrame, rules: Rules) -> pl.Expr:
    present = observations["measurement"].unique().to_list()
    missing = sorted(set(present) - set(rules.bounds))
    if missing:
        raise QualityError(f"no plausibility bounds for {', '.join(missing)}")
    low = {key: float(value[0]) for key, value in rules.bounds.items()}
    high = {key: float(value[1]) for key, value in rules.bounds.items()}
    measurement = pl.col("measurement")
    return ~pl.col("value").is_between(
        measurement.replace_strict(low, default=None, return_dtype=pl.Float64),
        measurement.replace_strict(high, default=None, return_dtype=pl.Float64),
    )


def _dropped_source(rules: Rules) -> pl.Expr:
    return pl.any_horizontal(
        pl.lit(False),
        *(
            (pl.col("source") == drop.source)
            & pl.col("source_flag").eq_missing(drop.source_flag)
            & pl.col("measurement").is_in(drop.measurements)
            for drop in rules.dropped_sources
        ),
    )


def _partial_year(rules: Rules) -> pl.Expr:
    # The current year is the latest one the source's table holds: it does not depend on
    # when the pipeline runs, and NCEI publishes rows for a year while it is running.
    current = pl.col("year") == pl.col("year").max().over("source")
    return current & pl.any_horizontal(
        pl.lit(False),
        *(
            (pl.col("source") == source) & pl.col("source_measurement").is_in(codes)
            for source, codes in rules.no_completeness_rule.items()
        ),
    )


def _known_error(rules: Rules) -> pl.Expr:
    return pl.col("measurement").is_in(rules.known_errors.measurements) & pl.any_horizontal(
        pl.lit(False),
        *(
            (pl.col("source") == error.source)
            & (pl.col("station") == error.station)
            & pl.col("year").is_between(error.first_year, error.last_year)
            for error in rules.known_errors.entries
        ),
    )


def _implausible_zero_years(judged: pl.DataFrame, zero: ZeroTotal) -> pl.DataFrame:
    """The station-years whose zero total the station's other years rule out.

    The normal comes from used totals only, but every zero total within bounds is judged,
    so that one dropped for its source still takes the year's other values with it.
    """
    totals = judged.filter(pl.col("measurement") == zero.measurement)
    wet = (
        totals.filter((pl.col("quality") == USED) & (pl.col("value") > 0))
        .group_by(STATION)
        .agg(pl.col("value").median().alias("normal"), pl.len().alias("years"))
        .filter((pl.col("years") >= zero.min_years) & (pl.col("normal") > zero.normal_over))
    )
    return (
        totals.filter((pl.col("value") == 0) & (pl.col("quality") != "out_of_bounds"))
        .join(wet, on=list(STATION), how="semi")
        .select(STATION_YEAR)
    )


def _small_amount_years(judged: pl.DataFrame, small: SmallAmounts) -> pl.DataFrame:
    """The station-years whose rain fell on enough days but in amounts recorded too small."""
    totals, days = (
        judged.filter(
            pl.col("measurement") == measurement, pl.col("quality") == USED, pl.col("value") > 0
        ).select(*STATION_YEAR, pl.col("value").alias(name))
        for measurement, name in ((small.measurement, "value"), (small.rain_days, "days"))
    )
    amount = pl.col("value") / pl.col("days")
    log_share = pl.col("amount_share").log()
    return (
        totals.join(days, on=list(STATION_YEAR))
        .with_columns(
            normal=pl.col("value").median().over(STATION),
            normal_days=pl.col("days").median().over(STATION),
            amount_share=amount / amount.median().over(STATION),
            years=pl.len().over(STATION),
        )
        .filter((pl.col("years") >= small.min_years) & (pl.col("normal") > small.normal_over))
        .with_columns(deviation=MAD_TO_DEVIATION * log_share.abs().median().over(STATION))
        .filter(
            pl.col("value") <= small.max_total_share * pl.col("normal"),
            pl.col("days") >= small.min_rain_days_share * pl.col("normal_days"),
            pl.col("amount_share") <= small.max_amount_share_in_run,
            log_share <= -small.min_deviations * pl.col("deviation"),
        )
        .sort(STATION_YEAR)
        # Consecutive years, and only those, have the same year minus rank.
        .with_columns(run=pl.col("year") - pl.col("year").rank("ordinal").over(STATION))
        .filter((pl.col("amount_share").min() <= small.max_amount_share).over(*STATION, "run"))
        .select(STATION_YEAR)
    )


def apply_rules(observations: pl.DataFrame, rules: Rules) -> pl.DataFrame:
    """The observations, unchanged and in order, with a `quality` column.

    `quality` is `used`, or the name of the rule that dropped the value (see `REASONS`).
    """
    judged = observations.with_columns(
        pl.when(_out_of_bounds(observations, rules))
        .then(pl.lit("out_of_bounds"))
        .when(_dropped_source(rules))
        .then(pl.lit("synoptic_source"))
        .when(_partial_year(rules))
        .then(pl.lit("partial_year"))
        # Before the medians below are taken, so that a wrong year does not count in them.
        .when(_known_error(rules))
        .then(pl.lit("known_error"))
        .otherwise(pl.lit(USED))
        .alias("quality")
    )
    # Which measurements of a dropped year go. A year is at most in one of the two: the first
    # needs a total of zero, the second one above.
    zero, small = rules.zero_total, rules.small_amounts
    zero_years = _implausible_zero_years(judged, zero)
    small_years = _small_amount_years(judged, small)
    # One join, on a one-byte column: text on every row would raise the stage's peak memory.
    dropped_years = pl.concat(
        [
            zero_years.with_columns(rule=pl.lit(1, pl.UInt8)),
            small_years.with_columns(rule=pl.lit(2, pl.UInt8)),
        ]
    )
    used, measurement = pl.col("quality") == USED, pl.col("measurement")
    return (
        judged.join(dropped_years, on=list(STATION_YEAR), how="left", maintain_order="left")
        .with_columns(
            pl.when(
                used
                & (pl.col("rule") == 1)
                & measurement.is_in((zero.measurement, *zero.also_drop))
            )
            .then(pl.lit("implausible_zero"))
            .when(
                used
                & (pl.col("rule") == 2)
                & measurement.is_in((small.measurement, *small.also_drop))
            )
            .then(pl.lit("implausible_amounts"))
            .otherwise(pl.col("quality"))
            .alias("quality")
        )
        .drop("rule")
    )
