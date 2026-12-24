"""The weather of a lifetime: the interval, the thresholds and the published documents."""

import json
import math
from pathlib import Path

import numpy as np
import pytest
from jsonschema import Draft202012Validator

from climate_diary.publish import lifetime
from climate_diary.publish.lifetime import Side, change_interval, comparison, load_rules, side
from climate_diary.trends.stats import student_t

SCHEMA = json.loads((Path(__file__).parents[1] / "schema/lifetime.schema.json").read_text("utf-8"))
RULES = load_rules()
HOT, FROST, RAIN = "days.max_at_least_32.2c", "days.min_at_most_0c", "precipitation.total"


def record(first: int, last: int, level, *, without=()) -> dict[int, float]:
    """A record that swings by 1 about `level(year)`."""
    return {
        year: float(level(year) + (1 if year % 2 else -1))
        for year in range(first, last + 1)
        if year not in without
    }


def born(result: dict, year: int) -> dict | None:
    return next((row for row in result["births"] if row["birth_year"] == year), None)


def test_without_persistence_the_interval_is_welchs() -> None:
    first = Side(tuple(range(1980, 1990)), (20, 23, 19, 25, 22, 18, 27, 21, 24, 20))
    latest = Side(tuple(range(2016, 2024)), (30, 41, 25, 38, 44, 29, 35, 40))
    a, b = (np.var(part.values, ddof=1) / len(part.values) for part in (first, latest))
    df = (a + b) ** 2 / (a**2 / 9 + b**2 / 7)
    half = student_t(0.975, df) * math.sqrt(a + b)
    change = np.mean(latest.values) - np.mean(first.values)
    assert change_interval(first, latest, 0.0) == pytest.approx((change - half, change + half))


def test_the_quick_quantile_is_the_exact_one() -> None:
    for df in (1.0, 1.3, 2.0, 4.7, 9.0, 17.9, 18.0, 0.5, 40.0):
        assert lifetime._quantile(0.975, df) == pytest.approx(student_t(0.975, df), rel=1e-12)


def test_persistence_widens_the_interval_as_worked_by_hand() -> None:
    """Three years a side at r = 0.5: factor = (3 + 2(0.5 + 0.5 + 0.25)) / 3 = 11/6, so with
    a sum of squares of 2 the variance of the mean is 2 / (3 - 11/6) * (11/6) / 3 = 22/21, and
    the side is worth 18/11 years."""
    first = Side((2000, 2001, 2002), (1.0, 2.0, 3.0))
    latest = Side((2010, 2011, 2012), (5.0, 6.0, 7.0))
    df = 2 * (18 / 11 - 1)
    half = student_t(0.975, df) * math.sqrt(44 / 21)
    assert change_interval(first, latest, 0.5) == pytest.approx((4 - half, 4 + half))


def test_years_apart_by_a_gap_are_less_alike() -> None:
    values = (1.0, 2.0, 4.0, 3.0)
    latest = Side((2020, 2021, 2022, 2023), values)
    close = change_interval(Side((2000, 2001, 2002, 2003), values), latest, 0.5)
    apart = change_interval(Side((2000, 2003, 2006, 2009), values), latest, 0.5)
    assert apart[1] - apart[0] < close[1] - close[0]


def test_no_spread_on_either_side_gives_an_interval_of_no_width() -> None:
    first, latest = Side((2000, 2001), (0.1, 0.1)), Side((2010, 2011), (3.1, 3.1))
    assert change_interval(first, latest, 0.3) == (3.0, 3.0)


def test_no_spread_on_one_side_still_has_an_interval() -> None:
    low, high = change_interval(
        Side((2000, 2001, 2002), (2.0, 2.0, 2.0)), Side((2010, 2011, 2012), (5.0, 6.0, 7.0)), 0.0
    )
    assert low < 4 < high
    assert high - 4 == pytest.approx(student_t(0.975, 2) * math.sqrt(1 / 3))


def test_negative_persistence_counts_as_none() -> None:
    assert lifetime.persistence(record(1960, 2025, lambda _: 10)) == 0.0
    assert lifetime.persistence({y: math.sin(y / 5) for y in range(1960, 2020)}) > 0.5


def test_the_words_follow_the_interval() -> None:
    rising = comparison(record(1960, 2025, lambda y: 5 if y < 2000 else 30), 2025, "days", RULES)
    row = born(rising, 1980)
    assert (row["value"], rising["latest"]["value"], row["change"]) == (5.0, 30.0, 25.0)
    assert row["result"] == "more" and 0 < row["change_low"] < 25 < row["change_high"]

    falling = comparison(record(1960, 2025, lambda y: 30 if y < 2000 else 5), 2025, "days", RULES)
    assert born(falling, 1980)["result"] == "fewer"

    level = comparison(record(1960, 2025, lambda _: 20), 2025, "days", RULES)
    row = born(level, 1980)
    assert row["result"] == "unclear" and row["change_low"] <= 0 <= row["change_high"]


def test_an_end_that_rounds_to_zero_is_not_clear(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(lifetime, "change_interval", lambda *_: (0.04, 3.0))
    row = born(comparison(record(1960, 2025, lambda _: 20), 2025, "days", RULES), 1980)
    assert (row["change_low"], row["result"]) == (0.0, "unclear")


def test_the_change_is_the_difference_of_the_rounded_means() -> None:
    values = {**dict.fromkeys(range(1960, 1990), 10.04), **dict.fromkeys(range(1990, 2026), 12.06)}
    result = comparison(values, 2025, "days", RULES)
    row = born(result, 1970)
    assert (row["value"], result["latest"]["value"], row["change"]) == (10.0, 12.1, 2.1)


@pytest.mark.parametrize(("gaps", "value"), [(3, 10.0), (4, None)])
def test_seven_of_the_ten_first_years_need_a_value(gaps: int, value: float | None) -> None:
    values = dict.fromkeys(range(1960, 2026), 10.0)
    for year in range(1980, 1980 + gaps):
        del values[year]
    row = born(comparison(values, 2025, "days", RULES), 1980)
    assert (row["years"], row["value"]) == (10 - gaps, value)
    assert (row["first_shown"], row["last_shown"]) == (1980 + gaps, 1989)
    assert row["result"] == ("unclear" if value else "few_first_years")
    assert (row["change"] is None) is (value is None)


@pytest.mark.parametrize(("last", "value"), [(2022, 10.0), (2021, None)])
def test_seven_of_the_ten_latest_years_need_a_value(last: int, value: float | None) -> None:
    result = comparison(dict.fromkeys(range(1960, last + 1), 10.0), 2025, "days", RULES)
    assert result["latest"] == {
        "first_year": 2016,
        "last_year": 2025,
        "years": last - 2015,
        "first_shown": 2016,
        "last_shown": last,
        "value": value,
    }
    assert born(result, 1980)["result"] == ("unclear" if value else "few_latest_years")
    # Of a birth year short on both sides, the latest side is the one that says why
    assert born(result, 1955)["result"] == ("few_first_years" if value else "few_latest_years")


def test_a_record_that_ended_long_ago_has_no_latest_years() -> None:
    result = comparison(dict.fromkeys(range(1960, 2010), 10.0), 2025, "days", RULES)
    latest = result["latest"]
    assert (latest["years"], latest["first_shown"], latest["last_shown"]) == (0, None, None)
    assert {row["result"] for row in result["births"]} == {"few_latest_years"}


def test_rows_start_with_a_value_and_stop_before_the_sides_overlap() -> None:
    years = [
        row["birth_year"]
        for row in comparison(dict.fromkeys(range(1960, 2026), 10.0), 2025, "days", RULES)["births"]
    ]
    assert years == list(range(1951, 2007))  # 1951-1960 has one value; 2006-2015 meets 2016
    long = comparison(dict.fromkeys(range(1850, 2026), 10.0), 2025, "days", RULES)["births"]
    assert long[0]["birth_year"] == 1900


def test_days_under_one_a_year_on_both_sides_are_rare() -> None:
    def result(before: float, after: float, unit: str) -> str:
        values = {y: before if y < 2000 else after for y in range(1960, 2026)}
        return born(comparison(values, 2025, unit, RULES), 1980)["result"]

    assert result(0.0, 0.9, "days") == "rare"
    assert result(0.0, 1.0, "days") == "more"
    assert result(0.0, 0.96, "days") == "more"  # its rounded mean is 1.0
    assert result(0.0, 0.9, "mm") == "more"  # rain has no such rule


def test_a_side_takes_only_its_own_years() -> None:
    assert side({1979: 1.0, 1980: 2.0, 1989: 3.0, 1990: 4.0}, 1980, 1989) == Side(
        (1980, 1989), (2.0, 3.0)
    )


def _series(code: str, last: int, *, status="shown", kind="country", end=2025) -> dict:
    entry = {
        "source": "gsoy",
        "status": status,
        "unit": "days",
        "first_year": 1960,
        "value": [None if year == 1970 else 10.0 for year in range(1960, last + 1)],
        "trends": [
            {"period": "record", "last_year": last},
            {"period": "since_1971", "last_year": end},
        ],
    }
    return {"code": code, "name": code.title(), "kind": kind, "measurements": {HOT: entry}}


def test_documents_of_the_shown_countries_share_their_latest_years() -> None:
    documents = lifetime.documents(
        {
            "AAA": _series("AAA", 2025),
            "BBB": _series("BBB", 2018, end=2018),
            "CCC": _series("CCC", 2025, status="too_short"),
            "WLD": _series("WLD", 2030, kind="region", end=2030),
        },
        "2026.12.03",
    )
    assert list(documents) == ["AAA", "BBB"]
    for document in documents.values():
        assert list(Draft202012Validator(SCHEMA).iter_errors(document)) == []
        assert document["measurements"][HOT]["latest"]["last_year"] == 2025
    assert born(documents["AAA"]["measurements"][HOT], 1970)["years"] == 9
    assert lifetime.without_latest(documents) == {HOT: ["BBB"]}
    assert lifetime.file_sources(documents["AAA"]) == {"gsoy", "naturalearth"}


def test_the_schema_names_the_measurements_and_birth_years_of_the_rules() -> None:
    assert RULES.measurements == (HOT, FROST, RAIN)
    assert set(SCHEMA["properties"]["measurements"]["properties"]) == set(RULES.measurements)
    minimum = SCHEMA["$defs"]["birth"]["properties"]["birth_year"]["minimum"]
    assert minimum == RULES.first_birth_year
    assert SCHEMA["$defs"]["side_years"]["maximum"] == RULES.side_years


@pytest.mark.parametrize("r1", [0.0, 0.4])
def test_the_interval_holds_no_change_as_often_as_it_says(r1: float) -> None:
    """On made-up records without a change, with persistence estimated from the record."""
    rng = np.random.default_rng(116)
    years, runs, held = list(range(1966, 2026)), 600, 0
    for _ in range(runs):
        noise = rng.normal(size=len(years))
        for i in range(1, len(years)):
            noise[i] = r1 * noise[i - 1] + math.sqrt(1 - r1**2) * noise[i]
        values = dict(zip(years, noise.tolist(), strict=True))
        low, high = change_interval(
            side(values, 1970, 1979), side(values, 2016, 2025), lifetime.persistence(values)
        )
        held += low <= 0 <= high
    assert 0.92 <= held / runs <= 0.99
