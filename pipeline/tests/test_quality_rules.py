"""Each quality rule, with a value just inside and just outside its threshold.

The numbers here repeat docs/design/methodology.md and docs/design/quality-rules.md on
purpose: changing a threshold in `rules.json` has to change a test too.
"""

from dataclasses import replace

import polars as pl
import pytest

from climate_diary.measurements import load_measurements
from climate_diary.quality.rules import REASONS, QualityError, apply_rules, load_rules
from climate_diary.sources.gsoy import season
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
    "days.frost_free_season": (0, 366),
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
    mapped.add(season.MEASUREMENT)  # worked out from the freeze dates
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


DP01 = "days.precipitation_at_least_0.25mm"


def record(text: str) -> dict[int, tuple[float, float]]:
    """A station's years, each written as "year: total in mm, then days of 0.25 mm or more"."""
    years = (entry.split() for entry in text.replace("\n", " ").split(","))
    return {int(year[:-1]): (float(total), float(days)) for year, total, days in years}


# Prilep, North Macedonia (MKE00100915), every year GSOY has. The amounts of 1995 to 1999 are
# about ten times too small.
PRILEP = record(
    """1949: 646.9 110, 1950: 465.8 89, 1951: 643.2 120, 1952: 393.2 96, 1953: 345.3 82,
    1954: 673.6 128, 1955: 642.9 123, 1956: 531.6 102, 1957: 494.1 97, 1958: 598.2 107,
    1959: 652.4 120, 1960: 609.3 110, 1961: 440.8 77, 1962: 710.6 111, 1963: 751.1 133,
    1964: 670.3 103, 1965: 517.8 100, 1966: 542.0 111, 1967: 470.7 96, 1968: 524.8 110,
    1969: 478.2 113, 1970: 542.5 106, 1971: 481.9 106, 1972: 614.3 113, 1973: 695.0 119,
    1974: 589.1 112, 1975: 517.6 89, 1976: 643.6 116, 1977: 416.1 85, 1978: 572.0 110,
    1979: 714.2 112, 1980: 639.9 107, 1981: 807.0 112, 1982: 475.7 91, 1983: 643.4 90,
    1984: 474.1 98, 1985: 500.9 83, 1986: 527.8 103, 1987: 419.9 93, 1988: 299.0 84,
    1989: 466.6 88, 1990: 361.2 89, 1991: 452.6 102, 1992: 411.0 74, 1993: 341.5 85,
    1994: 344.2 82, 1995: 101.6 63, 1996: 59.9 63, 1997: 44.7 46, 1998: 51.3 50,
    1999: 51.1 49, 2001: 403.0 92, 2002: 661.6 114, 2003: 534.5 116, 2004: 587.5 108,
    2005: 518.3 92, 2006: 444.9 96, 2007: 598.5 102, 2008: 431.3 86, 2009: 657.6 113,
    2010: 747.6 127, 2011: 399.7 96, 2012: 564.5 100, 2013: 566.9 106, 2014: 801.4 120,
    2015: 683.8 94, 2016: 536.7 95, 2017: 459.7 100, 2018: 588.1 108, 2019: 535.3 104,
    2020: 567.4 90"""
)
# Port Hedland, Australia (ASN00004032), from GSOY, every year. 1944 was a drought: the stations
# within 150 km had 17 % of their normal.
PORT_HEDLAND = record(
    """1943: 500.9 48, 1944: 44.5 24, 1945: 179.0 28, 1946: 455.5 28, 1947: 357.2 33,
    1948: 391.1 34, 1949: 118.9 41, 1950: 212.0 50, 1951: 220.9 54, 1952: 309.5 51,
    1953: 146.8 33, 1954: 375.0 33, 1956: 626.8 38, 1959: 59.2 16, 1960: 316.7 28,
    1961: 419.3 38, 1962: 162.3 41, 1963: 576.4 65, 1964: 135.1 40, 1965: 128.7 27,
    1966: 521.0 33, 1967: 516.6 36, 1968: 304.7 49, 1969: 380.3 36, 1970: 228.5 25,
    1971: 360.6 31, 1972: 56.7 20, 1973: 493.6 46, 1974: 224.0 37, 1975: 392.7 34,
    1976: 258.2 22, 1977: 323.4 26, 1978: 411.2 37, 1979: 178.2 24, 1980: 478.6 35,
    1981: 376.8 32, 1982: 381.4 28, 1983: 288.8 17, 1984: 253.0 29, 1985: 102.0 14,
    1986: 172.0 27, 1987: 154.6 13, 1988: 533.8 28, 1989: 568.6 21, 1990: 97.2 16,
    1991: 212.8 18, 1992: 118.6 19, 1993: 405.6 26, 1994: 225.0 14, 1995: 348.0 29,
    1996: 267.6 29, 1997: 487.6 41, 1998: 216.2 35, 1999: 573.6 44, 2000: 488.4 42,
    2001: 545.0 30, 2002: 168.6 12, 2003: 304.4 19, 2004: 257.8 26, 2005: 168.4 15,
    2006: 448.8 34, 2007: 506.2 23, 2008: 194.6 30, 2010: 80.6 11, 2012: 230.4 18,
    2019: 439.2 16, 2020: 310.6 19, 2022: 385.0 23, 2023: 183.0 19, 2025: 416.0 26"""
)


def dropped_amounts(years: dict[int, tuple[float, float]], **changed: float) -> list[int]:
    """The years whose total is dropped as made of too small amounts, with the rule's limits
    `changed` if given."""
    rows = [row(total, year=year) for year, (total, _) in years.items()]
    rows += [row(days, DP01, year=year) for year, (_, days) in years.items()]
    rules = load_rules()
    rules = replace(rules, small_amounts=replace(rules.small_amounts, **changed))
    result = apply_rules(observations(*rows), rules)["quality"].to_list()
    found = [year for year, status in zip(years, result, strict=False) if status != "used"]
    assert result[len(years) : 2 * len(years)] == [
        "implausible_amounts" if year in found else "used" for year in years
    ]
    return found


def steady(**years: tuple[float, float]) -> dict[int, tuple[float, float]]:
    """1980 to 1990 at 460 to 540 mm on 100 days, so a median of 5 mm on a rain day that a year
    or two more leaves as it is, with the years given as y2000=(total, days)."""
    amounts = (4.6, 4.7, 4.8, 4.9, 5, 5, 5, 5.1, 5.2, 5.3, 5.4)
    normal = {1980 + i: (amount * 100, 100.0) for i, amount in enumerate(amounts)}
    return normal | {int(name[1:]): pair for name, pair in years.items()}


def test_a_run_of_amounts_recorded_too_small_is_dropped() -> None:
    assert dropped_amounts(PRILEP) == [1995, 1996, 1997, 1998, 1999]


@pytest.mark.parametrize("measurement", [WETTEST, *RAIN_DAYS])
def test_precipitation_of_a_year_of_too_small_amounts_is_dropped_too(measurement: str) -> None:
    rows = [row(value, year=year) for year, (value, _) in PRILEP.items()]
    rows += [row(days, DP01, year=year) for year, (_, days) in PRILEP.items()]
    if measurement != DP01:
        rows += [row(3, measurement, year=1997), row(3, measurement, year=1994)]
        assert statuses(*rows)[-2:] == ["implausible_amounts", "used"]
    rows += [row(12, "temperature.mean", year=1997), row(3, measurement, station="B", year=1997)]
    assert statuses(*rows)[-2:] == ["used", "used"]


def test_a_real_dry_year_is_kept() -> None:
    # Fewer rain days, each with somewhat less rain, though the total is as low.
    assert dropped_amounts(steady(y2000=(100, 38), y2001=(60, 25))) == []


def test_real_droughts_at_stations_fed_by_few_storms_are_kept() -> None:
    # Each rain day of 1944 brought a sixth of the usual, but this station's years differ that much.
    assert dropped_amounts(PORT_HEDLAND) == []
    assert 1944 in dropped_amounts(PORT_HEDLAND, min_deviations=0)
    # The same shares of the normal, 0.14 of the total on 0.86 of the days, at a steady station.
    assert dropped_amounts(steady(y1944=(72, 86))) == [1944]


def test_too_small_amounts_need_a_very_low_total() -> None:
    assert dropped_amounts(steady(y2000=(150, 200))) == [2000]
    assert dropped_amounts(steady(y2000=(151, 200))) == []


def test_too_small_amounts_need_a_fair_number_of_rain_days() -> None:
    assert dropped_amounts(steady(y2000=(20, 40))) == [2000]
    assert dropped_amounts(steady(y2000=(20, 39))) == []


def test_too_small_amounts_are_a_quarter_of_the_stations_own_or_less() -> None:
    assert dropped_amounts(steady(y2000=(125, 100))) == [2000]
    assert dropped_amounts(steady(y2000=(126, 100))) == []


def test_a_mixed_year_goes_only_with_a_dropped_year_next_to_it() -> None:
    mixed, bad = (100, 55), (50, 60)  # 0.36 and 0.17 of the usual amount
    assert dropped_amounts(steady(y2000=mixed)) == []
    assert dropped_amounts(steady(y2000=mixed, y2001=mixed, y2002=bad, y2003=mixed)) == [
        2000,
        2001,
        2002,
        2003,
    ]
    # The next year on record is not the next year.
    assert dropped_amounts(steady(y2000=mixed, y2002=bad)) == [2002]
    # Few rain days are a dry year's, next to a dropped one too.
    assert dropped_amounts(steady(y2000=(50, 30), y2001=bad)) == [2001]


def test_too_small_amounts_are_six_robust_deviations_below_the_stations_own() -> None:
    # Amounts of 5 mm times or divided by the same factor in every other pair of years: the median
    # absolute logarithm is the factor's, and the limit exp(-6 * 1.4826 * log(factor)).
    def station(factor: float, amount: float) -> dict[int, tuple[float, float]]:
        amounts = [5 / factor, 5 * factor] * 6 + [5]
        years = {1980 + i: (each * 100, 100.0) for i, each in enumerate(amounts)}
        return years | {2000: (amount * 100, 100.0), 2010: (2000, 100.0)}

    limit = 5 * 1.2 ** (-6 * 1.4826)  # 0.99 mm, below a quarter of 5 mm
    assert dropped_amounts(station(1.2, limit * 0.99)) == [2000]
    assert dropped_amounts(station(1.2, limit * 1.01)) == []


def test_each_source_has_its_own_amounts() -> None:
    rows = [row(total, year=year) for year, (total, _) in PRILEP.items()]
    rows += [row(days, DP01, year=year) for year, (_, days) in PRILEP.items()]
    # The same station and years, all ten times as wet, in another source.
    other = [
        dict(
            entry,
            source="other",
            value=entry["value"] * (10 if entry["measurement"] == PRCP else 1),
        )
        for entry in rows
    ]
    result = apply_rules(observations(*rows, *other), load_rules())
    dropped = result.filter(pl.col("quality") != "used").group_by("source").len()
    assert dict(dropped.iter_rows()) == {"gsoy": 10, "other": 10}


def test_too_small_amounts_need_ten_years() -> None:
    years = {year: pair for year, pair in steady(y2000=(50, 60)).items() if year > 1981}
    assert len(years) == 10
    assert dropped_amounts(years) == [2000]
    del years[1982]
    assert dropped_amounts(years) == []


def test_too_small_amounts_need_a_normal_over_100_mm() -> None:
    def scaled(factor: float) -> dict[int, tuple[float, float]]:
        years = steady(y2000=(50, 60), y2001=(500, 100))
        return {year: (total * factor, days) for year, (total, days) in years.items()}

    assert dropped_amounts(scaled(0.21)) == [2000]
    assert dropped_amounts(scaled(0.2)) == []


def test_a_year_without_a_count_of_rain_days_is_kept() -> None:
    rows = [row(value, year=year) for year, (value, _) in PRILEP.items()]
    rows += [row(days, DP01, year=y) for y, (_, days) in PRILEP.items() if y != 1997]
    result = dict(zip(PRILEP, statuses(*rows), strict=False))
    assert [year for year, status in result.items() if status != "used"] == [
        1995,
        1996,
        1998,
        1999,
    ]


def test_a_dropped_total_is_not_judged_for_its_amounts() -> None:
    rows = [row(value, year=year) for year, (value, _) in steady().items()]
    rows += [row(days, DP01, year=year) for year, (_, days) in steady().items()]
    rows += [row(50, year=2000, source_flag="S"), row(60, DP01, year=2000), row(3, WETTEST)]
    assert statuses(*rows)[-3:] == ["synoptic_source", "used", "used"]


@pytest.mark.parametrize("code", ["DYTS", "DYFG", "DYHF"])
def test_counts_without_a_completeness_rule_skip_the_current_year(code: str) -> None:
    # `observations` ends in 2030, the current year.
    counts = [
        row(5, "days.max_at_most_0c", year=year, source_measurement=code) for year in (2029, 2030)
    ]
    assert statuses(*counts) == ["used", "partial_year"]


def test_other_values_of_the_current_year_are_used() -> None:
    assert statuses(row(5, "degree_days.heating", year=2030, source_measurement="HTDD")) == ["used"]


KAPELLEBRUG = "NLE00102061"  # listed for 1958: its rain record starts in December
KARKARALINSK = "KZ000036335"  # listed to 1965: tenths of a millimetre read as millimetres


def test_the_precipitation_of_a_listed_year_is_dropped() -> None:
    rain = [row(5, code, station=KAPELLEBRUG, year=1958) for code in (PRCP, WETTEST, *RAIN_DAYS)]
    others = [
        row(9, "temperature.mean", station=KAPELLEBRUG, year=1958),
        row(5, "snowfall.total", station=KAPELLEBRUG, year=1958),
        row(5, station=KAPELLEBRUG, year=1957),
        row(5, station=KAPELLEBRUG, year=1959),
        row(5, station="NLE00102062", year=1958),
        row(5, station=KAPELLEBRUG, year=1958) | {"source": "other"},
    ]
    assert statuses(*rain, *others) == ["known_error"] * 5 + ["used"] * 6


def test_every_listed_error() -> None:
    known = load_rules().known_errors
    assert known.measurements == (PRCP, WETTEST, *RAIN_DAYS)
    assert {(e.source, e.station, e.first_year, e.last_year) for e in known.entries} == {
        ("gsoy", KAPELLEBRUG, 1958, 1958),
        ("gsoy", "AU000006306", 1945, 1946),
        ("gsoy", "IS000004640", 1961, 1964),
        ("gsoy", "IS000051690", 1949, 1949),
        ("gsoy", "IS000002011", 1970, 1970),
        ("gsoy", KARKARALINSK, 1901, 1965),
        ("gsoy", "KZ000035582", 1939, 1965),
        ("gsoy", "AU000015410", 1986, 1986),
        ("gsoy", "AU000015410", 1996, 2001),
    }
    assert all(e.reason for e in known.entries)
    for e in known.entries:
        years = (e.first_year - 1, e.first_year, e.last_year, e.last_year + 1)
        assert statuses(*(row(5, station=e.station, year=year) for year in years)) == [
            "used",
            "known_error",
            "known_error",
            "used",
        ]


def test_a_dry_year_is_not_judged_by_the_neighbours() -> None:
    # A real drought at three stations, one dry station among wet ones, and a station on its
    # own: no rule looks at other stations, so all are kept (docs/design/quality-rules.md).
    shared = [row(60, station=name, year=1958) for name in ("A", "B", "C")]
    alone = [row(60, station="D", year=1959), *(row(800, station=n, year=1959) for n in "ABC")]
    normal = [row(800, station=name, year=year) for name in "ABCDE" for year in range(1960, 1975)]
    rows = [*shared, *alone, row(60, station="E", year=1958), *normal]
    assert set(statuses(*rows)) == {"used"}


def test_a_listed_year_does_not_count_in_the_median_of_its_station() -> None:
    wrong = [row(1500, station=KARKARALINSK, year=1950 + i) for i in range(5)]
    right = [row(90, station=KARKARALINSK, year=1970 + i) for i in range(3)]
    zero = row(0, station=KARKARALINSK, year=1980)
    # The median is 90 mm, too dry for a zero to be implausible; with the wrong years, 1,500 mm.
    assert statuses(*wrong, *right, zero) == ["known_error"] * 5 + ["used"] * 4
    same_elsewhere = [value | {"station": "A"} for value in (*wrong, *right, zero)]
    assert statuses(*same_elsewhere)[-1] == "implausible_zero"


def test_the_first_rule_that_fails_gives_the_reason() -> None:
    assert statuses(row(-1, source_flag="S")) == ["out_of_bounds"]
    listed = {"station": KAPELLEBRUG, "year": 1958}
    assert statuses(row(5, source_flag="S", **listed)) == ["synoptic_source"]
    wet = [row(800, station=KAPELLEBRUG, year=year) for year in range(1960, 1965)]
    assert statuses(row(0, **listed), *wet)[0] == "known_error"
    assert REASONS == (
        "out_of_bounds",
        "synoptic_source",
        "partial_year",
        "known_error",
        "implausible_zero",
        "implausible_amounts",
    )


def test_every_row_and_column_is_kept_in_order() -> None:
    table = observations(row(-1), row(5), row(1, station="AA000000000"))
    result = apply_rules(table, load_rules())
    assert result.drop("quality").equals(table)
    assert result.columns == [*table.columns, "quality"]


def test_a_measurement_without_bounds_is_an_error() -> None:
    with pytest.raises(QualityError, match="co2.total"):
        apply_rules(observations(row(1, "co2.total")), load_rules())
