"""Decadal values and trends of one country's series."""

import numpy as np
import polars as pl
import pytest

from climate_diary.trends.method import load_method
from climate_diary.trends.series import decades, trends

METHOD = load_method()


def yearly(years, anomalies, shown=None, values=None) -> pl.DataFrame:
    """Yearly rows as the aggregate stage writes them, reduced to what this stage reads."""
    years = list(years)
    anomalies = [float(a) for a in anomalies]
    return pl.DataFrame(
        {
            "year": years,
            "value": values if values is not None else [10.0 + a for a in anomalies],
            "anomaly": anomalies,
            "shown": shown if shown is not None else [True] * len(years),
        },
        schema={"year": pl.Int16, "value": pl.Float64, "anomaly": pl.Float64, "shown": pl.Boolean},
    )


def by_period(table: pl.DataFrame, period: str) -> dict[str, object]:
    return table.filter(pl.col("period") == period).row(0, named=True)


# Decades


def test_decades_run_1991_to_2000_and_need_7_of_10_shown_years() -> None:
    years = list(range(1989, 2012))  # 1989, 1990 belong to the decade 1981-1990
    shown = [year not in (1993, 1994, 1995, 2001, 2002, 2003, 2004) for year in years]
    table = decades(yearly(years, [year - 2000 for year in years], shown))

    decade = table.filter(pl.col("kind") == "decade").sort("first_year")
    assert decade["first_year"].to_list() == [1981, 1991, 2001, 2011]
    assert decade["last_year"].to_list() == [1990, 2000, 2010, 2020]
    assert decade["years"].to_list() == [2, 7, 6, 1]
    assert decade["given"].to_list() == [False, True, False, False]
    # 1991-2000 without 1993-1995: anomalies -9, -8, -4, -3, -2, -1, 0, mean -27 / 7.
    row = decade.row(1, named=True)
    assert row["anomaly"] == pytest.approx(-27 / 7)
    assert row["value"] == pytest.approx(10 - 27 / 7)
    assert row["reason"] is None
    assert decade["reason"][0] == "fewer than 7 of 10 years shown"
    # The years that are not shown do not count, even with a value.
    assert decade["anomaly"][2] is None


def test_change_from_the_period_before() -> None:
    years = list(range(1961, 2021))
    table = decades(yearly(years, [0.1 * ((year - 1961) // 10) for year in years]))

    decade = table.filter(pl.col("kind") == "decade").sort("first_year")
    assert decade["change"][0] is None
    assert decade["change"].to_list()[1:] == pytest.approx([0.1] * 5)

    normals = table.filter(pl.col("kind") == "normal").sort("first_year")
    assert normals["first_year"].to_list() == [1961, 1991]
    assert normals["last_year"].to_list() == [1990, 2020]
    # 1961-1990: decades 0, 0.1, 0.2 -> 0.1; 1991-2020: 0.3, 0.4, 0.5 -> 0.4.
    assert normals["anomaly"].to_list() == pytest.approx([0.1, 0.4])
    assert normals["change"][1] == pytest.approx(0.3)


def test_normals_need_21_of_30_years() -> None:
    years = list(range(1961, 2021))
    shown = [not (1961 <= year <= 1970) for year in years]
    table = decades(yearly(years, [0.0] * len(years), shown))

    normals = table.filter(pl.col("kind") == "normal").sort("first_year")
    assert normals["years"].to_list() == [20, 30]
    assert normals["given"].to_list() == [False, True]
    assert normals["reason"][0] == "fewer than 21 of 30 years shown"
    assert normals["change"][1] is None


def test_a_series_never_shown_has_no_given_period() -> None:
    table = decades(yearly(range(1991, 2021), [0.0] * 30, [False] * 30))

    assert not table["given"].any()


# Trends


def blocks(n: int, size: float) -> np.ndarray:
    """Noise +, -, -, + repeated: it sums to zero over every 4 years and is orthogonal to
    a straight line over any window of a multiple of 4 years starting with a block, so it
    leaves the OLS slope of such a window exactly as it was."""
    return np.tile([size, -size, -size, size], n // 4 + 1)[:n]


def test_known_slope_after_a_break_point() -> None:
    # Flat at 0 from 1941 to 1970, then rising 0.03 °C a year from 1971 to 2034 (64 years,
    # a multiple of 4), with noise that does not move the slope.
    years = np.arange(1941, 2035)
    signal = np.where(years <= 1970, 0.0, 0.03 * (years - 1970))
    noise = np.concatenate([blocks(30, 0.05), blocks(64, 0.05)])
    table = trends(yearly(years.tolist(), (signal + noise).tolist()), end_year=2034)

    since = by_period(table, "since_1971")
    assert since["given"]
    assert (since["first_year"], since["last_year"], since["years"]) == (1971, 2034, 64)
    assert since["rate"] == pytest.approx(0.3)
    # Noise of 0.05 °C around the line: a narrow interval, not one of any width.
    assert since["rate_low"] < 0.3 < since["rate_high"]
    assert since["rate_high"] - since["rate_low"] < 0.02
    assert since["theil_sen"] == pytest.approx(0.3, abs=0.01)
    # The line passes through the mean year and mean anomaly of the years fitted.
    assert since["mean_year"] == pytest.approx(years[years >= 1971].mean())
    assert since["mean_anomaly"] == pytest.approx((signal + noise)[years >= 1971].mean())

    # The whole record bends at 1970; its one straight line is the OLS slope of the
    # hinge, here checked against NumPy's own least squares.
    record = by_period(table, "record")
    assert (record["first_year"], record["last_year"], record["years"]) == (1941, 2034, 94)
    expected = np.polyfit(years, signal + noise, 1)[0] * 10
    assert record["rate"] == pytest.approx(expected)
    assert record["rate"] < since["rate"]
    # The method fits no break points (methodology, "No automatic break points").
    assert not any("break" in name for name in table.columns)


def test_flat_noisy_series_has_an_interval_that_includes_zero() -> None:
    years = list(range(1971, 2026))
    noise = np.random.default_rng(17).normal(0.0, 0.5, len(years))
    table = trends(yearly(years, noise.tolist()), end_year=2025)

    for period in ("since_1971", "record"):
        row = by_period(table, period)
        assert row["given"]
        assert row["rate_low"] < 0 < row["rate_high"]
        # Noise of 0.5 °C over 55 years: OLS gives about +-0.1 °C per decade, not more.
        assert row["rate_high"] - row["rate_low"] < 0.3


def test_rate_is_per_decade_of_the_anomaly() -> None:
    years = list(range(1971, 2026))
    table = trends(
        yearly(years, [0.01 * (y - 1971) for y in years], values=[99.0] * 55), end_year=2025
    )

    assert by_period(table, "since_1971")["rate"] == pytest.approx(0.1)


@pytest.mark.parametrize(
    ("shown_years", "reason"),
    [
        # No shown year in 1971-1980.
        (range(1981, 2026), "no shown year in the first decade"),
        # No shown year in 2016-2025.
        (range(1960, 2016), "no shown year in the last decade"),
        # 1971-1980 and 2002-2025: 34 of 55 years, 62 %.
        (list(range(1971, 1981)) + list(range(2002, 2026)), "under 70 % of the years shown"),
    ],
)
def test_since_1971_coverage_rule(shown_years, reason: str) -> None:
    years = list(range(1950, 2026))
    shown = [year in set(shown_years) for year in years]
    row = by_period(trends(yearly(years, [0.0] * len(years), shown), end_year=2025), "since_1971")

    assert not row["given"]
    assert row["reason"] == reason
    assert row["rate"] is None and row["rate_low"] is None and row["theil_sen"] is None
    assert row["first_year"] == 1971 and row["last_year"] == 2025


def test_too_few_shown_years() -> None:
    # 29 years, all shown: the record passes the 70 % and decade rules but is too short.
    years = list(range(1997, 2026))
    table = trends(yearly(years, [0.0] * 29), end_year=2025)

    record = by_period(table, "record")
    assert not record["given"]
    assert record["reason"] == "fewer than 30 shown years"
    assert record["years"] == 29
    assert by_period(table, "since_1971")["reason"] == "no shown year in the first decade"


def test_record_window_is_first_to_last_shown_year() -> None:
    years = list(range(1900, 2026))
    shown = [1920 <= year <= 2010 for year in years]
    record = by_period(trends(yearly(years, [0.0] * len(years), shown), end_year=2025), "record")

    assert (record["first_year"], record["last_year"], record["years"]) == (1920, 2010, 91)
    assert record["given"]


def test_series_never_shown() -> None:
    table = trends(yearly(range(1971, 2026), [0.0] * 55, [False] * 55), end_year=2025)

    record = by_period(table, "record")
    assert record["reason"] == "no shown years"
    assert record["first_year"] is None and record["years"] == 0
    assert by_period(table, "since_1971")["reason"] == "no shown years"


def test_window_end_is_the_same_for_every_country() -> None:
    # Dean, 2026-12-03: "since_1971" ends at the last year shown in any country, so a
    # country whose series stops earlier fails the last-decade rule.
    years = list(range(1971, 2011))
    row = by_period(trends(yearly(years, [0.0] * 40), end_year=2025), "since_1971")

    assert row["last_year"] == 2025
    assert row["reason"] == "no shown year in the last decade"


def test_no_end_year_when_nothing_is_shown_anywhere() -> None:
    row = by_period(trends(yearly(range(1971, 2026), [0.0] * 55), end_year=None), "since_1971")

    assert row["last_year"] is None
    assert row["reason"] == "no shown years"


def test_too_much_persistence_for_an_interval() -> None:
    years = np.arange(1971, 2026)
    wave = np.sin((years - 1971) / 55 * 2 * np.pi * 3)
    row = by_period(trends(yearly(years.tolist(), wave.tolist()), end_year=2025), "since_1971")

    assert not row["given"]
    assert row["reason"] == "too much year-to-year persistence for an interval"
    assert row["rate"] is None
    assert row["n_eff"] < 3
