"""Each quality rule, with a value just inside and just outside its threshold.

The numbers here repeat docs/design/methodology.md and docs/design/quality-rules.md on
purpose: changing a threshold in `rules.json` has to change a test too.
"""

import polars as pl
import pytest

from climate_diary.measurements import load_measurements
from climate_diary.quality.rules import REASONS, QualityError, apply_rules, load_rules
from climate_diary.sources.gsoy.parse import load_gsoy_measurements

PRCP = "precipitation.total"
WETTEST = "precipitation.wettest_day"
RAIN_DAYS = (
    "days.precipitation_at_least_0.25mm",
    "days.precipitation_at_least_2.5mm",
    "days.precipitation_at_least_25.4mm",
)

BOUNDS = {
    "temperature.mean": (-70, 42),
    "temperature.max": (-70, 46),
    "temperature.min": (-70, 40),
    "temperature.highest": (-89.2, 56.7),
    "temperature.lowest": (-89.2, 56.7),
    "precipitation.total": (0, 26470),
    "precipitation.wettest_day": (0, 1825),
    "snowfall.total": (0, 31500),
    "snowfall.largest_day": (0, 1930),
    "snow_depth.max": (0, 11820),
    "days.max_at_least_32.2c": (0, 366),
    "days.max_at_least_21.1c": (0, 366),
    "days.max_at_most_0c": (0, 366),
    "days.min_at_most_0c": (0, 366),
    "days.min_at_most_-17.8c": (0, 366),
    "days.precipitation_at_least_0.25mm": (0, 366),
    "days.precipitation_at_least_2.5mm": (0, 366),
    "days.precipitation_at_least_25.4mm": (0, 366),
    "days.snowfall_at_least_25.4mm": (0, 366),
    "days.snow_depth_at_least_25.4mm": (0, 366),
    "degree_days.heating": (0, 30000),
    "degree_days.cooling": (0, 7000),
}


def row(
    value: float,
    measurement: str = PRCP,
    *,
    year: int = 2000,
    station: str = "AA000000001",
    source_flag: str | None = "W",
    measurement_flag: str | None = None,
    source_measurement: str = "X",
) -> dict[str, object]:
    return {
        "source": "gsoy",
        "station": station,
        "year": year,
        "measurement": measurement,
        "source_measurement": source_measurement,
        "value": float(value),
        "measurement_flag": measurement_flag,
        "source_flag": source_flag,
    }


def observations(*rows: dict[str, object]) -> pl.DataFrame:
    """The rows, plus a later temperature value so none of them is in the current year."""
    later = row(10, "temperature.mean", year=2030, station="ZZ000000001")
    return pl.DataFrame(
        [*rows, later],
        schema_overrides={
            "year": pl.Int16,
            "measurement_flag": pl.String,
            "source_flag": pl.String,
        },
    )


def statuses(*rows: dict[str, object]) -> list[str]:
    return apply_rules(observations(*rows), load_rules())["quality"].to_list()[: len(rows)]


def test_every_gsoy_measurement_has_bounds() -> None:
    mapped = {entry.measurement for entry in load_gsoy_measurements().values()}
    assert mapped <= set(load_rules().bounds)
    assert set(load_rules().bounds) <= set(load_measurements())
    assert mapped == set(BOUNDS)


@pytest.mark.parametrize("measurement", BOUNDS)
def test_bounds(measurement: str) -> None:
    low, high = BOUNDS[measurement]
    assert statuses(
        row(low, measurement, station="AA000000001"),
        row(high, measurement, station="AA000000002"),
        row(low - 0.01, measurement, station="AA000000003"),
        row(high + 0.01, measurement, station="AA000000004"),
    ) == ["used", "used", "out_of_bounds", "out_of_bounds"]


@pytest.mark.parametrize("measurement", [PRCP, *RAIN_DAYS])
def test_synoptic_precipitation_is_dropped(measurement: str) -> None:
    assert statuses(
        row(5, measurement, source_flag="S", year=2000),
        row(5, measurement, source_flag="s", year=2001),
        row(5, measurement, source_flag="W", year=2002),
        row(5, measurement, source_flag=None, year=2003),
    ) == ["synoptic_source", "used", "used", "used"]


@pytest.mark.parametrize(
    "measurement", ["temperature.mean", "temperature.highest", WETTEST, "snowfall.total"]
)
def test_other_synoptic_values_are_kept(measurement: str) -> None:
    assert statuses(row(5, measurement, source_flag="S")) == ["used"]


def station_totals(*values: float, **zero: object) -> list[dict[str, object]]:
    """A zero total in 2010 and the same station's other totals from 2000 on."""
    others = [row(value, year=2000 + i) for i, value in enumerate(values)]
    return [row(0, year=2010, **zero), *others]


@pytest.mark.parametrize("flag", ["T", None])
def test_zero_total_at_a_wet_station_is_dropped(flag: str | None) -> None:
    result = statuses(*station_totals(90, 100.1, 500, measurement_flag=flag))
    assert result == ["implausible_zero", "used", "used", "used"]


def test_zero_total_at_a_median_of_exactly_100_mm_is_kept() -> None:
    assert statuses(*station_totals(90, 100, 500))[0] == "used"


def test_zero_total_needs_three_other_years() -> None:
    assert statuses(*station_totals(500, 500))[0] == "used"
    assert statuses(*station_totals(500, 500, 500))[0] == "implausible_zero"


def test_a_total_just_above_zero_is_kept() -> None:
    assert statuses(row(0.1, year=2010), *[row(500, year=2000 + i) for i in range(3)])[0] == "used"


def test_other_zeros_are_not_part_of_the_stations_normal() -> None:
    rows = [row(0, year=2010 + i) for i in range(5)] + [row(500, year=2000 + i) for i in range(3)]
    assert statuses(*rows) == ["implausible_zero"] * 5 + ["used"] * 3


def test_dropped_values_are_not_part_of_the_stations_normal() -> None:
    rows = [
        row(0, year=2010),
        row(500, year=2000),
        row(500, year=2001),
        row(500, year=2002, source_flag="S"),
        row(30000, year=2003),
    ]
    assert statuses(*rows) == ["used", "used", "used", "synoptic_source", "out_of_bounds"]


def test_the_normal_is_each_stations_own() -> None:
    rows = [row(0, station="DD000000001", year=2010)]
    rows += [row(500, station="WW000000001", year=2000 + i) for i in range(3)]
    assert statuses(*rows)[0] == "used"


@pytest.mark.parametrize("measurement", [WETTEST, *RAIN_DAYS])
def test_precipitation_of_a_dropped_zero_year_is_dropped_too(measurement: str) -> None:
    rows = [
        *station_totals(500, 500, 500),
        row(0, measurement, year=2010),
        row(0, measurement, year=2000),
        row(0, measurement, year=2010, station="BB000000001"),
    ]
    assert statuses(*rows)[4:] == ["implausible_zero", "used", "used"]


def test_a_synoptic_zero_total_takes_the_wettest_day_with_it() -> None:
    rows = [
        *station_totals(500, 500, 500, source_flag="S"),
        row(0, WETTEST, year=2010, source_flag="S"),
    ]
    result = statuses(*rows)
    assert (result[0], result[-1]) == ("synoptic_source", "implausible_zero")


def test_an_out_of_bounds_total_is_not_a_zero_year() -> None:
    rows = [*station_totals(500, 500, 500), row(0, WETTEST, year=2011), row(-1, year=2011)]
    assert statuses(*rows)[-2:] == ["used", "out_of_bounds"]


@pytest.mark.parametrize("measurement", ["temperature.mean", "snowfall.total"])
def test_other_measurements_of_a_dropped_zero_year_are_kept(measurement: str) -> None:
    rows = [*station_totals(500, 500, 500), row(0, measurement, year=2010)]
    assert statuses(*rows)[-1] == "used"


@pytest.mark.parametrize("code", ["DYTS", "DYFG", "DYHF"])
def test_counts_without_a_completeness_rule_skip_the_current_year(code: str) -> None:
    # `observations` ends in 2030, the current year.
    counts = [
        row(5, "days.max_at_most_0c", year=year, source_measurement=code) for year in (2029, 2030)
    ]
    assert statuses(*counts) == ["used", "partial_year"]


def test_other_values_of_the_current_year_are_used() -> None:
    assert statuses(row(5, "degree_days.heating", year=2030, source_measurement="HTDD")) == ["used"]


def test_the_first_rule_that_fails_gives_the_reason() -> None:
    assert statuses(row(-1, source_flag="S")) == ["out_of_bounds"]
    assert REASONS == ("out_of_bounds", "synoptic_source", "partial_year", "implausible_zero")


def test_every_row_and_column_is_kept_in_order() -> None:
    table = observations(row(-1), row(5), row(1, station="AA000000000"))
    result = apply_rules(table, load_rules())
    assert result.drop("quality").equals(table)
    assert result.columns == [*table.columns, "quality"]


def test_a_measurement_without_bounds_is_an_error() -> None:
    with pytest.raises(QualityError, match="co2.total"):
        apply_rules(observations(row(1, "co2.total")), load_rules())
