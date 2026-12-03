import dataclasses

import polars as pl
import pytest

from climate_diary.trends.method import load_method
from climate_diary.trends.smooth import SMOOTH_SCHEMA, smoothed


def rows(values: dict[int, float], hidden: dict[int, float] | None = None) -> pl.DataFrame:
    """Yearly rows: `values` are shown, `hidden` have an anomaly but are not shown."""
    every = {**{year: (v, True) for year, v in values.items()}}
    every.update({year: (v, False) for year, v in (hidden or {}).items()})
    return pl.DataFrame(
        [
            {"year": year, "anomaly": value, "shown": shown}
            for year, (value, shown) in sorted(every.items(), reverse=True)
        ],
        schema={"year": pl.Int16, "anomaly": pl.Float64, "shown": pl.Boolean},
    )


def by_year(result: pl.DataFrame) -> dict[int, float | None]:
    return dict(zip(result["year"], result["anomaly_smooth"], strict=True))


def test_method_numbers() -> None:
    method = load_method()
    assert (method.smooth_span, method.smooth_max_gap, method.smooth_min_shown) == (20, 5, 10)


def test_a_single_spike_by_hand() -> None:
    # 1951-2001 all zero but 1 in 1976. In the middle the window is 10 years either side
    # with tricube weights (1 - (d/10)^3)^3: 1 at the year itself, then 0.997002999,
    # 0.976191488, 0.921167317, 0.820025856, 0.669921875, 0.481890304, 0.283593393,
    # 0.116214272 and 0.019902511 on each side, 11.57182003 in all. On a complete
    # symmetric window the local line at its centre is the weighted mean.
    result = smoothed(rows({year: float(year == 1976) for year in range(1951, 2002)}))

    assert result.schema == SMOOTH_SCHEMA
    assert result["year"].to_list() == list(range(1951, 2002))
    smooth = by_year(result)
    assert smooth[1976] == pytest.approx(1 / 11.57182003)
    assert smooth[1975] == pytest.approx(0.997002999 / 11.57182003)
    assert smooth[1985] == pytest.approx(0.019902511 / 11.57182003)
    assert smooth[1986] == 0.0


def test_a_straight_line_comes_back_unchanged() -> None:
    # Gappy, with both ends and a break: the local lines are the line itself.
    years = [y for y in range(1901, 2026) if y not in (1903, 1950, 1951, 1952) and y % 17]
    years = [y for y in years if not 1960 <= y <= 1975]
    line = {year: 0.03 * (year - 1990) - 0.4 for year in years}

    result = smoothed(rows(line))

    assert result["line"].unique().sort().to_list() == [1, 2]
    assert result["anomaly_smooth"].to_list() == pytest.approx([line[y] for y in sorted(line)])


def test_years_not_shown_get_no_value_and_do_not_count() -> None:
    values = {year: 1.0 for year in range(1981, 2011) if year != 1995}

    result = smoothed(rows(values, hidden={1995: 100.0, 2011: 100.0}))

    assert result["year"].to_list() == sorted(values)
    assert result["anomaly_smooth"].to_list() == pytest.approx([1.0] * len(values))


def test_a_shown_year_without_an_anomaly_gets_no_value() -> None:
    table = rows({year: 1.0 for year in range(1981, 2011)}).with_columns(
        anomaly=pl.when(pl.col("year") != 1990).then(pl.col("anomaly"))
    )

    assert 1990 not in smoothed(table)["year"]


def test_a_gap_of_five_years_is_bridged_and_of_six_breaks_the_line() -> None:
    low = {year: 0.0 for year in range(1951, 1971)}
    bridged = smoothed(rows(low | {year: 1.0 for year in range(1976, 1996)}))
    broken = smoothed(rows(low | {year: 1.0 for year in range(1977, 1997)}))

    assert bridged["line"].unique().to_list() == [1]
    assert 0.0 < by_year(bridged)[1970] < 1.0
    # Broken, each side is smoothed from its own years only.
    assert broken["line"].to_list() == [1] * 20 + [2] * 20
    assert broken["anomaly_smooth"].to_list() == pytest.approx([0.0] * 20 + [1.0] * 20)


def test_a_piece_with_under_ten_shown_years_gets_no_line() -> None:
    short = {year: 2.0 for year in range(1901, 1910)}  # 9 years
    just = {year: 3.0 for year in range(1931, 1941)}  # 10 years
    later = {year: 4.0 for year in range(1961, 1991)}

    result = smoothed(rows(short | just | later))

    assert result["anomaly_smooth"][:9].to_list() == [None] * 9
    assert result["line"][:9].to_list() == [None] * 9
    assert result["line"][9:].to_list() == [1] * 10 + [2] * 30
    assert result["anomaly_smooth"][9:].to_list() == pytest.approx([3.0] * 10 + [4.0] * 30)


@pytest.mark.parametrize(("spike", "counts"), [(1982, True), (1981, False)])
def test_at_an_end_the_window_still_covers_twenty_years(spike: int, counts: bool) -> None:
    values = {year: float(year == spike) for year in range(1951, 2001)}

    last = by_year(smoothed(rows(values)))[2000]

    assert (last != 0.0) is counts


@pytest.mark.parametrize(("spike", "counts"), [(1982, True), (1981, False)])
def test_near_an_end_the_window_reaches_further_inwards(spike: int, counts: bool) -> None:
    # 1995 is 5 years from the end, so the window reaches 19 - 5 = 14 years.
    values = {year: float(year == spike) for year in range(1951, 2001)}

    assert (by_year(smoothed(rows(values)))[1995] != 0.0) is counts


def test_an_end_by_hand() -> None:
    # Span 4, years 0, 0, 3: at the first year the half-width is 3, the weights 1,
    # (26/27)^3 and (19/27)^3; the weighted line through the points is evaluated there.
    method = dataclasses.replace(load_method(), smooth_span=4, smooth_min_shown=3)
    w = [1.0, (26 / 27) ** 3, (19 / 27) ** 3]
    total = sum(w)
    mean_x = (w[1] + 2 * w[2]) / total
    mean_y = 3 * w[2] / total
    sxx = sum(wi * (x - mean_x) ** 2 for x, wi in enumerate(w))
    sxy = sum(
        wi * (x - mean_x) * (y - mean_y) for (x, y), wi in zip(enumerate([0, 0, 3]), w, strict=True)
    )

    result = smoothed(rows({2000: 0.0, 2001: 0.0, 2002: 3.0}), method)

    assert result["anomaly_smooth"][0] == pytest.approx(mean_y - sxy / sxx * mean_x)


def test_the_line_stays_above_a_floor() -> None:
    # A steep fall to zero days: the local line at the end undershoots the data.
    values = {year: max(0.0, 100.0 - 10 * (year - 1971)) - 5.0 for year in range(1971, 2001)}
    table = rows(values)

    assert smoothed(table)["anomaly_smooth"].min() < -5.0
    assert smoothed(table, floor=-5.0)["anomaly_smooth"].min() == -5.0


def test_nothing_shown() -> None:
    result = smoothed(rows({}, hidden={2000: 1.0}))

    assert result.schema == SMOOTH_SCHEMA
    assert result.height == 0
