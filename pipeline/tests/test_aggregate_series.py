"""Hand-computed cases for one country's yearly series (docs/design/country-yearly-series.md)."""

import dataclasses
from collections.abc import Iterable

import numpy as np
import polars as pl
import pytest

from climate_diary.aggregate.method import load_method
from climate_diary.aggregate.series import country_series

METHOD = load_method()
BASE = range(1991, 2021)


def station(name: str, box: int, values: dict[int, float]) -> list[dict[str, object]]:
    return [
        {"station": name, "year": year, "value": value, "box": box}
        for year, value in values.items()
    ]


def table(*stations: Iterable[dict[str, object]]) -> pl.DataFrame:
    rows = [row for rows in stations for row in rows]
    return pl.DataFrame(
        rows, schema={"station": pl.String, "year": pl.Int16, "value": pl.Float64, "box": pl.Int32}
    )


def year_row(rows: pl.DataFrame, year: int) -> dict[str, object]:
    return rows.filter(pl.col("year") == year).row(0, named=True)


def flat(years: Iterable[int], level: float, **changes: float) -> dict[int, float]:
    values = dict.fromkeys(years, level)
    for key, change in changes.items():
        values[int(key.removeprefix("y"))] += change
    return values


def test_two_stations_averaged() -> None:
    # A is 10 °C with 11 in 2000, B 20 °C with 23 in 2000, both every year of 1991-2020,
    # in two boxes of equal weight. Each normal is its station's 1991-2020 mean (10 + 1/30
    # and 20 + 3/30), so the 2000 anomalies are 1 - 1/30 and 3 - 3/30, averaged: 29/15.
    values = table(
        station("A", 1, flat(BASE, 10.0, y2000=1.0)),
        station("B", 2, flat(BASE, 20.0, y2000=3.0)),
    )
    rows, _ = country_series(
        values, kind="difference", box_weights={1: 1.0, 2: 1.0}, small=True, method=METHOD
    )

    assert rows.height == 30
    peak = year_row(rows, 2000)
    assert peak["anomaly"] == pytest.approx(29 / 15)
    assert year_row(rows, 1999)["anomaly"] == pytest.approx(-(1 / 30 + 3 / 30) / 2)
    assert peak["normal"] == pytest.approx(15 + 2 / 30)
    assert peak["value"] == pytest.approx(17.0)  # the mean of 11 and 23
    assert rows["anomaly"].mean() == pytest.approx(0.0)
    assert (peak["stations"], peak["boxes"], peak["boxes_ever"]) == (2, 2, 2)
    assert peak["coverage"] == 1.0
    assert rows["shown"].all()
    assert rows["reason"].null_count() == 30


def test_station_land_share_is_of_all_the_countrys_land() -> None:
    """`coverage` counts only boxes that ever had a station. The country also has a box
    without one (3), which only `station_land_share` counts."""
    values = table(
        station("A", 1, flat(BASE, 10.0)),
        station("B", 2, flat(range(1991, 2011), 20.0)),
    )
    rows, _ = country_series(
        values, kind="difference", box_weights={1: 1.0, 2: 3.0, 3: 4.0}, small=True, method=METHOD
    )
    assert (year_row(rows, 2000)["coverage"], year_row(rows, 2000)["station_land_share"]) == (
        1.0,
        0.5,
    )
    assert (year_row(rows, 2015)["coverage"], year_row(rows, 2015)["station_land_share"]) == (
        0.5,
        0.125,
    )


def test_boxes_weighted_by_area() -> None:
    # The same stations, B's box three times the area of A's: 2000 is (1 * 11 + 3 * 23) / 4.
    values = table(
        station("A", 1, flat(BASE, 10.0, y2000=1.0)),
        station("B", 2, flat(BASE, 20.0, y2000=3.0)),
    )
    rows, _ = country_series(
        values, kind="difference", box_weights={1: 1.0, 2: 3.0}, small=True, method=METHOD
    )

    assert year_row(rows, 2000)["value"] == pytest.approx(20.0)
    assert year_row(rows, 2000)["anomaly"] == pytest.approx((1 - 1 / 30) / 4 + 3 * 2.9 / 4)


def test_stations_in_one_box_count_once() -> None:
    # A and B share box 1 and are averaged there first; C alone in box 2 weighs the same.
    values = table(
        station("A", 1, flat(BASE, 10.0, y2000=2.0)),
        station("B", 1, flat(BASE, 12.0)),
        station("C", 2, flat(BASE, 30.0, y2000=4.0)),
    )
    rows, _ = country_series(
        values, kind="difference", box_weights={1: 1.0, 2: 1.0}, small=False, method=METHOD
    )

    peak = year_row(rows, 2000)
    box_1 = ((2 - 2 / 30) + 0) / 2
    box_2 = 4 - 4 / 30
    assert peak["anomaly"] == pytest.approx((box_1 + box_2) / 2)
    assert (peak["stations"], peak["boxes"]) == (3, 2)
    assert peak["shown"]


def test_station_starting_mid_record_makes_no_step() -> None:
    # A warms by 0.1 °C a year from 1971. B, 15 °C warmer, joins in 2001 in the same box.
    # A plain mean would jump by 7.5 °C in 2001; the fitted normals take B's level out.
    def warming(years: Iterable[int], level: float) -> dict[int, float]:
        return {year: level + 0.1 * (year - 1971) for year in years}

    values = table(
        station("A", 1, warming(range(1971, 2021), 10.0)),
        station("B", 1, warming(range(2001, 2021), 25.0)),
    )
    rows, _ = country_series(
        values, kind="difference", box_weights={1: 1.0}, small=True, method=METHOD
    )

    anomalies = dict(rows.select("year", "anomaly").iter_rows())
    for year in range(1971, 2021):
        # 0.1 a year, zero at the middle of 1991-2020
        assert anomalies[year] == pytest.approx(0.1 * (year - 2005.5), abs=1e-5)
    assert year_row(rows, 2000)["stations"] == 1
    assert year_row(rows, 2001)["stations"] == 2
    assert rows["shown"].all()


def test_sparse_year_below_coverage_is_kept_and_marked() -> None:
    # Box 1 has three stations, boxes 2, 3 and 4 one each. In 1995 only box 1 reports
    # (three stations, a quarter of the boxes); in 1996 one station in box 1 and one in
    # box 2 (half the boxes, two stations).
    years = range(1981, 2021)
    box_1 = [
        station(name, 1, flat(years, level)) for name, level in (("A", 10), ("B", 11), ("C", 9))
    ]
    others = [station(name, box, flat(years, 15.0)) for name, box in (("D", 2), ("E", 3), ("F", 4))]
    values = table(*box_1, *others).filter(
        ~((pl.col("year") == 1995) & pl.col("box").is_in([2, 3, 4]))
        & ~((pl.col("year") == 1996) & pl.col("station").is_in(["B", "C", "E", "F"]))
    )
    weights = {1: 1.0, 2: 1.0, 3: 1.0, 4: 1.0}
    rows, _ = country_series(
        values, kind="difference", box_weights=weights, small=False, method=METHOD
    )

    assert rows.height == 40
    sparse = year_row(rows, 1995)
    assert (sparse["stations"], sparse["boxes"], sparse["boxes_ever"]) == (3, 1, 4)
    assert sparse["coverage"] == 0.25
    assert not sparse["shown"]
    assert sparse["reason"] == "too few boxes"
    assert sparse["anomaly"] == pytest.approx(0.0)  # computed and kept, only not shown
    few = year_row(rows, 1996)
    assert (few["stations"], few["boxes"], few["coverage"]) == (2, 2, 0.5)
    assert few["reason"] == "too few stations"
    assert rows.filter(~pl.col("year").is_in([1995, 1996]))["shown"].all()


def test_country_with_a_single_station() -> None:
    values = table(station("A", 7, flat(BASE, 18.0, y2010=1.5)))
    small, _ = country_series(
        values, kind="difference", box_weights={7: 1.0}, small=True, method=METHOD
    )

    assert small["shown"].all()
    assert year_row(small, 2010)["anomaly"] == pytest.approx(1.5 - 1.5 / 30)
    assert year_row(small, 2010)["value"] == pytest.approx(19.5)  # the station's own value
    assert year_row(small, 2010)["stations"] == 1
    # One station leaves nothing to resample: no band rather than a zero-width one.
    assert small["anomaly_low"].null_count() == small["anomaly_high"].null_count() == 30

    large, _ = country_series(
        values, kind="difference", box_weights={7: 1.0}, small=False, method=METHOD
    )
    assert not large["shown"].any()
    assert set(large["reason"]) == {"too few stations"}
    assert large["anomaly"].to_list() == small["anomaly"].to_list()


def test_precipitation_as_percent_of_normal() -> None:
    # A wet station (1000 mm) and a dry one (100 mm), each 50 % above normal in 2000.
    # As ratios both count the same: the country is 150 % of normal in 2000. The mm
    # value is the weighted mean of the normals times that ratio.
    wet = flat(BASE, 1000.0)
    dry = flat(BASE, 100.0)
    wet[2000], dry[2000] = 1500.0, 150.0
    values = table(station("W", 1, wet), station("D", 2, dry))
    rows, _ = country_series(
        values, kind="ratio", box_weights={1: 1.0, 2: 1.0}, small=True, method=METHOD
    )

    # normals: the 1991-2020 means, 1000 * 30.5 / 30 and 100 * 30.5 / 30
    scale = 30 / 30.5
    assert year_row(rows, 2000)["anomaly"] == pytest.approx(150 * scale)
    assert year_row(rows, 1999)["anomaly"] == pytest.approx(100 * scale)
    assert rows["anomaly"].mean() == pytest.approx(100.0)
    assert year_row(rows, 2000)["normal"] == pytest.approx(550 * 30.5 / 30)
    assert year_row(rows, 2000)["value"] == pytest.approx(825.0)  # (1500 + 150) / 2


def test_ratio_station_with_only_zeros_cannot_take_part() -> None:
    values = table(
        station("W", 1, flat(BASE, 300.0, y2000=30.0)),
        station("Z", 2, flat(BASE, 0.0)),
    )
    rows, info = country_series(
        values, kind="ratio", box_weights={1: 1.0, 2: 1.0}, small=True, method=METHOD
    )

    assert info["left_out"] == {"all zero": 1}
    assert year_row(rows, 2000)["boxes_ever"] == 1
    assert year_row(rows, 2000)["stations"] == 1


def test_count_never_reached_is_not_applicable() -> None:
    values = table(station("A", 1, flat(BASE, 0.0)), station("B", 2, flat(BASE, 0.0)))
    rows, _ = country_series(
        values, kind="count", box_weights={1: 1.0, 2: 1.0}, small=True, method=METHOD
    )

    assert not rows["shown"].any()
    assert set(rows["reason"]) == {"threshold never reached"}


@pytest.mark.parametrize(("days", "shown"), [(349.0, True), (352.0, False)])
def test_count_reached_nearly_every_day_is_not_shown(days: float, shown: bool) -> None:
    values = table(station("A", 1, flat(BASE, days)), station("B", 1, flat(BASE, days)))
    rows, _ = country_series(values, kind="count", box_weights={1: 1.0}, small=True, method=METHOD)

    assert set(rows["shown"]) == {shown}
    assert set(rows["reason"]) == {None if shown else "threshold reached nearly every day"}
    assert year_row(rows, 2000)["value"] == days  # kept, with the reason


def test_a_count_without_a_normal_is_judged_by_its_stations() -> None:
    early = range(1950, 1980)  # nothing in 1991-2020
    values = table(station("A", 1, flat(early, 360.0)), station("B", 1, flat(early, 360.0)))
    rows, _ = country_series(values, kind="count", box_weights={1: 1.0}, small=True, method=METHOD)

    assert rows["normal"].null_count() == rows.height
    assert set(rows["reason"]) == {"threshold reached nearly every day"}


@pytest.mark.parametrize(("years_at_limit", "shown"), [(15, True), (16, False)])
def test_a_season_the_year_cuts_off_most_years_is_not_shown(
    years_at_limit: int, shown: bool
) -> None:
    values = table(station("A", 1, flat(range(1981, 2021), 300.0))).with_columns(
        # All of 1981-1990, which the share of 1991-2020 leaves out
        at_limit=pl.col("year") < 1991 + years_at_limit
    )
    rows, _ = country_series(values, kind="count", box_weights={1: 1.0}, small=True, method=METHOD)

    assert set(rows["shown"]) == {shown}
    assert set(rows["reason"]) == {
        None if shown else "most years have no freeze before or after summer"
    }


def test_only_a_count_is_held_to_the_days_of_a_year() -> None:
    values = table(station("A", 1, flat(BASE, 3000.0)), station("B", 1, flat(BASE, 3000.0)))
    rows, _ = country_series(
        values, kind="difference", box_weights={1: 1.0}, small=True, method=METHOD
    )

    assert rows["shown"].all()


def test_count_is_a_difference_otherwise() -> None:
    values = table(station("A", 1, flat(BASE, 10.0, y2000=6.0)))
    rows, _ = country_series(values, kind="count", box_weights={1: 1.0}, small=True, method=METHOD)

    assert year_row(rows, 2000)["anomaly"] == pytest.approx(6 - 6 / 30)
    assert rows["shown"].all()


def test_long_gap_splits_a_station() -> None:
    # A reports 1951-1970 at 10 °C and 1991-2020 at 12 °C: a 20-year gap, so two records
    # with their own normals, and no step between them. B bridges both periods at 20 °C.
    a = {**flat(range(1951, 1971), 10.0), **flat(BASE, 12.0)}
    values = table(station("A", 1, a), station("B", 1, flat(range(1951, 2021), 20.0)))
    rows, info = country_series(
        values, kind="difference", box_weights={1: 1.0}, small=True, method=METHOD
    )

    assert info["records"] == 3
    assert rows["anomaly"].abs().max() == pytest.approx(0.0, abs=1e-5)


def test_gap_under_ten_years_does_not_split() -> None:
    a = {**flat(range(1971, 1982), 10.0), **flat(range(1991, 2021), 12.0)}  # 9 missing years
    values = table(station("A", 1, a), station("B", 1, flat(range(1971, 2021), 20.0)))
    _, info = country_series(
        values, kind="difference", box_weights={1: 1.0}, small=True, method=METHOD
    )

    assert info["records"] == 2


def test_records_need_ten_years_and_a_shared_year() -> None:
    values = table(
        station("A", 1, flat(range(1971, 2021), 10.0)),
        station("SHORT", 1, flat(range(2011, 2020), 30.0)),  # 9 years
        station("APART", 2, flat(range(1900, 1915), 5.0)),  # 15 years, shares none with A
    )
    rows, info = country_series(
        values, kind="difference", box_weights={1: 1.0, 2: 1.0}, small=True, method=METHOD
    )

    assert info["left_out"] == {"fewer than 10 years": 1, "not connected": 1}
    assert info["records"] == 1
    # The rows still cover every year with a used value, the left-out ones without a value.
    assert rows["year"].min() == 1900
    early = year_row(rows, 1905)
    assert early["value"] is None and early["stations"] == 0
    assert early["reason"] == "no station takes part this year"
    assert year_row(rows, 2015)["stations"] == 1
    assert year_row(rows, 2015)["boxes_ever"] == 1


def test_no_station_takes_part() -> None:
    values = table(station("A", 1, flat(range(2011, 2020), 10.0)))
    rows, _ = country_series(
        values, kind="difference", box_weights={1: 1.0}, small=True, method=METHOD
    )

    assert rows.height == 9
    assert set(rows["reason"]) == {"no station takes part"}
    assert rows["value"].null_count() == 9


def test_too_few_baseline_years_hides_the_series() -> None:
    # 1971-2010: only 20 of 1991-2020 have values, one short of 21.
    values = table(station("A", 1, flat(range(1971, 2011), 10.0, y2000=1.0)))
    rows, _ = country_series(
        values, kind="difference", box_weights={1: 1.0}, small=True, method=METHOD
    )

    assert set(rows["reason"]) == {"no 1991–2020 baseline"}
    # Still re-zeroed on the 1991-2020 years it has, for the downloads.
    assert year_row(rows, 2000)["anomaly"] == pytest.approx(1 - 1 / 20)

    enough = table(station("A", 1, flat(range(1971, 2012), 10.0)))
    rows, _ = country_series(
        enough, kind="difference", box_weights={1: 1.0}, small=True, method=METHOD
    )
    assert rows["shown"].all()


def test_baseline_counts_only_covered_years() -> None:
    # Two stations in two boxes; B misses 1991-2000, so those years cover half the boxes
    # and one station in a large country: 20 covered baseline years, not enough.
    values = table(
        station("A", 1, flat(range(1971, 2021), 10.0)),
        station("B", 2, flat(range(1971, 1991), 20.0) | flat(range(2001, 2021), 20.0)),
        station("C", 1, flat(range(1971, 2021), 11.0)),
        station("D", 2, flat(range(1971, 1991), 21.0) | flat(range(2001, 2021), 21.0)),
    )
    rows, _ = country_series(
        values, kind="difference", box_weights={1: 1.0, 2: 1.0}, small=False, method=METHOD
    )

    reasons = dict(rows.select("year", "reason").iter_rows())
    assert {reasons[year] for year in range(1991, 2001)} == {"too few stations"}
    assert {reasons[year] for year in range(2001, 2021)} == {"no 1991–2020 baseline"}
    assert not rows["shown"].any()


def test_bootstrap_band() -> None:
    # Identical anomalies at every station leave nothing to resample: a zero-width band.
    same = table(
        station("A", 1, flat(BASE, 10.0, y2000=1.0)),
        station("B", 2, flat(BASE, 20.0, y2000=1.0)),
        station("C", 3, flat(BASE, 30.0, y2000=1.0)),
    )
    weights = {1: 1.0, 2: 1.0, 3: 1.0}
    rows, _ = country_series(
        same, kind="difference", box_weights=weights, small=False, method=METHOD
    )
    peak = year_row(rows, 2000)
    assert peak["anomaly_low"] == pytest.approx(peak["anomaly"])
    assert peak["anomaly_high"] == pytest.approx(peak["anomaly"])

    # Different anomalies: the band holds the estimate and is no wider than the stations' range.
    spread = table(
        station("A", 1, flat(BASE, 10.0, y2000=0.0)),
        station("B", 2, flat(BASE, 20.0, y2000=1.0)),
        station("C", 3, flat(BASE, 30.0, y2000=5.0)),
    )
    rows, _ = country_series(
        spread, kind="difference", box_weights=weights, small=False, method=METHOD
    )
    peak = year_row(rows, 2000)
    assert peak["anomaly_low"] < peak["anomaly"] < peak["anomaly_high"]
    assert peak["anomaly_high"] - peak["anomaly_low"] <= 5 - 5 / 30  # the stations' range

    again, _ = country_series(
        spread, kind="difference", box_weights=weights, small=False, method=METHOD
    )
    assert again.equals(rows)  # a fixed seed: the same band every run


def test_bootstrap_band_stays_around_the_estimate() -> None:
    # Six stations at 0 in box 1, one station at +3 in each of boxes 2-4: the estimate is
    # 2.25. Resampling often loses a single-station box, which pulls the resamples towards
    # box 1; the band is their spread put around the estimate, so it still holds it.
    dense = [station(f"A{i}", 1, flat(BASE, 10.0)) for i in range(6)]
    sparse = [station(f"B{box}", box, flat(BASE, 10.0, y2000=3.0)) for box in (2, 3, 4)]
    weights = {1: 1.0, 2: 1.0, 3: 1.0, 4: 1.0}
    rows, _ = country_series(
        table(*dense, *sparse), kind="difference", box_weights=weights, small=False, method=METHOD
    )

    peak = year_row(rows, 2000)
    assert peak["anomaly"] == pytest.approx(3 * (3 - 0.1) / 4)
    assert peak["anomaly_low"] < peak["anomaly"] < peak["anomaly_high"]


def test_counts_and_totals_never_go_below_zero() -> None:
    # A has 2 hot days a year, B 40; in 1990 only B reports, with none. B's anomaly is
    # -40 days, the country normal 21: 21 - 40 would be -19 days.
    values = table(
        station("A", 1, flat(BASE, 2.0)),
        station("B", 1, {1990: 0.0, **flat(BASE, 40.0)}),
    )
    raw, _ = country_series(values, kind="count", box_weights={1: 1.0}, small=True, method=METHOD)
    assert year_row(raw, 1990)["value"] == pytest.approx(-19.0)

    rows, _ = country_series(
        values,
        kind="count",
        box_weights={1: 1.0},
        small=True,
        method=METHOD,
        never_below_zero=True,
    )
    cold = year_row(rows, 1990)
    assert cold["value"] == 0.0
    assert cold["anomaly"] == pytest.approx(-21.0)  # the normal, below it is impossible
    assert cold["shown"]
    assert year_row(rows, 2000)["value"] == pytest.approx(21.0)


def test_a_count_of_days_never_passes_the_length_of_its_year() -> None:
    # A has 365 warm days a year, B and C 300: the country normal is about 322. In 1992 and
    # 1993 only B and C report, 60 and 50 days over their own, which would make about 377.
    values = table(
        station("A", 1, {y: v for y, v in flat(BASE, 365.0).items() if y not in (1992, 1993)}),
        station("B", 1, {**flat(BASE, 300.0), 1992: 360.0, 1993: 360.0}),
        station("C", 1, {**flat(BASE, 300.0), 1992: 350.0, 1993: 350.0}),
    )
    raw, _ = country_series(values, kind="count", box_weights={1: 1.0}, small=True, method=METHOD)
    assert year_row(raw, 1993)["value"] > 370
    rows, _ = country_series(
        values,
        kind="count",
        box_weights={1: 1.0},
        small=True,
        method=METHOD,
        never_below_zero=True,
    )
    assert year_row(rows, 1992)["value"] == 366.0  # a leap year
    warm = year_row(rows, 1993)
    assert warm["value"] == 365.0 and warm["shown"]
    assert warm["anomaly"] == pytest.approx(365.0 - warm["normal"])
    raw_warm = year_row(raw, 1993)  # the band ends there too
    assert raw_warm["normal"] + raw_warm["anomaly_high"] > 370
    assert warm["anomaly_high"] == pytest.approx(365.0 - warm["normal"])
    assert year_row(rows, 2000)["value"] == pytest.approx(year_row(raw, 2000)["value"])


def test_series_without_1991_2020_values_keeps_its_values() -> None:
    values = table(station("A", 1, flat(range(1950, 1978), 25.0, y1960=1.0)))
    rows, _ = country_series(
        values, kind="difference", box_weights={1: 1.0}, small=True, method=METHOD
    )

    early = year_row(rows, 1960)
    assert early["value"] == pytest.approx(26.0)
    assert early["anomaly"] is None and early["normal"] is None
    assert early["anomaly_low"] is None and early["anomaly_high"] is None
    assert early["reason"] == "no 1991–2020 baseline"


def test_never_reached_comes_before_no_station() -> None:
    values = table(station("A", 1, flat(range(2011, 2020), 0.0)))  # 9 years, all zero
    rows, _ = country_series(values, kind="count", box_weights={1: 1.0}, small=True, method=METHOD)

    assert set(rows["reason"]) == {"threshold never reached"}


def test_gap_of_exactly_ten_years_splits() -> None:
    a = {**flat(range(1951, 1971), 10.0), **flat(range(1981, 2021), 12.0)}  # 1971-1980 missing
    values = table(station("A", 1, a), station("B", 1, flat(range(1951, 2021), 20.0)))
    rows, info = country_series(
        values, kind="difference", box_weights={1: 1.0}, small=True, method=METHOD
    )

    assert info["records"] == 3
    assert rows["anomaly"].abs().max() == pytest.approx(0.0, abs=1e-5)


def test_ratio_with_a_dry_year_everywhere() -> None:
    wet, dry = flat(BASE, 1000.0), flat(BASE, 100.0)
    wet[1995] = dry[1995] = 0.0
    rows, _ = country_series(
        table(station("W", 1, wet), station("D", 2, dry)),
        kind="ratio",
        box_weights={1: 1.0, 2: 1.0},
        small=True,
        method=METHOD,
        never_below_zero=True,
    )

    assert year_row(rows, 1995)["anomaly"] == 0.0
    assert year_row(rows, 1995)["value"] == 0.0
    assert year_row(rows, 2000)["anomaly"] == pytest.approx(100 * 30 / 29)


def test_ratio_band_never_goes_below_zero_percent() -> None:
    # A dry station alone in a heavy box and three wet ones in a light box: resamples
    # without the dry station pull the band's lower end below 0 % unless it is floored.
    dry = flat(BASE, 100.0)
    dry[2000] = 0.0
    wet = flat(BASE, 100.0)
    wet[2000] = 300.0
    values = table(station("A", 1, dry), *(station(name, 2, wet) for name in "BCD"))

    def year_2000(floor: bool) -> dict[str, object]:
        rows, _ = country_series(
            values,
            kind="ratio",
            box_weights={1: 10.0, 2: 1.0},
            small=True,
            method=METHOD,
            never_below_zero=floor,
        )
        return year_row(rows, 2000)

    assert year_2000(floor=False)["anomaly_low"] < 0
    floored = year_2000(floor=True)
    assert floored["anomaly_low"] == 0.0
    assert floored["anomaly"] == year_2000(floor=False)["anomaly"]


def chain(records: int, offset: float = 0.0) -> pl.DataFrame:
    """Records that each share one year with the next, all in one box."""
    rng = np.random.default_rng(1)
    stations = []
    for i in range(records):
        years = range(1900 + 9 * i, 1910 + 9 * i)  # ten years, the last shared with the next
        stations.append(station(f"S{i:03}", 1, {year: offset + i + rng.normal() for year in years}))
    return table(*stations)


@pytest.mark.parametrize("offset", [0.0, 1e5])
def test_fit_reaches_the_least_squares_solution_on_a_chain(offset: float) -> None:
    # Single shared years make alternating means close in slowly; the fit must still end
    # at the least-squares normals, not merely where its steps became small. Large values
    # must not make the first steps look like a fast-shrinking fit.
    values = chain(20, offset)
    rows, info = country_series(
        values, kind="difference", box_weights={1: 1.0}, small=True, method=METHOD
    )

    stations = sorted(set(values["station"]))
    years = sorted(set(values["year"]))
    design = np.zeros((values.height, len(stations) + len(years) - 1))
    for i, (name, year) in enumerate(values.select("station", "year").iter_rows()):
        design[i, stations.index(name)] = 1
        if years.index(year):
            design[i, len(stations) + years.index(year) - 1] = 1
    solution = np.linalg.lstsq(design, values["value"].to_numpy(), rcond=None)[0]
    effects = np.concatenate([[0.0], solution[len(stations) :]])
    # One station per year, so the country anomaly is the year effect, re-zeroed.
    exact = effects - effects[: len(years)].mean()
    ours = rows["anomaly"].to_numpy()
    assert info["rounds"] > 100
    assert np.abs((ours - ours.mean()) - (exact - exact.mean())).max() < 1e-5


def test_normals_that_do_not_settle_mark_only_that_series() -> None:
    impatient = dataclasses.replace(METHOD, fit_max_rounds=5)
    rows, info = country_series(
        chain(20), kind="difference", box_weights={1: 1.0}, small=True, method=impatient
    )

    assert info["not_settled"]
    assert set(rows["reason"]) == {"station normals did not settle"}
    assert rows["value"].null_count() == rows.height
