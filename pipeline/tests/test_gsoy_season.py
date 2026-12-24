"""The frost-free season (docs/design/frost-free-season.md)."""

from datetime import date

import pytest

from climate_diary.sources.gsoy.season import Freeze, FreezeYear, Season, seasons


def freeze(year: int, month: int, day: int, flag: str | None = "W") -> Freeze:
    return Freeze(date(year, month, day), flag, f"{flag},{month:02d}{day:02d}")


def frosty(last: Freeze | None, first: Freeze | None, flag: str | None = "W") -> FreezeYear:
    return FreezeYear(10.0, flag, last, first)


NO_FROST = FreezeYear(0.0, "W", None, None)


def days(latitude: float, years: dict[int, FreezeYear]) -> dict[int, tuple[int, bool]]:
    return {found.year: (found.days, found.at_limit) for found in seasons(latitude, years)}


def test_neither_freeze_day_counts() -> None:
    years = {2001: frosty(freeze(2001, 5, 1), freeze(2001, 9, 30))}
    assert list(seasons(50.0, years)) == [Season(2001, 151, False, "W", "W,0501;W,0930;W")]


def test_a_side_without_a_freeze_runs_to_the_end_of_the_year() -> None:
    years = {
        2001: frosty(freeze(2001, 1, 31), None),
        2002: frosty(None, freeze(2002, 12, 1)),
        2003: NO_FROST,
        2004: NO_FROST,
    }
    assert days(50.0, years) == {
        2001: (334, True),
        2002: (334, True),
        2003: (365, True),
        2004: (366, True),
    }


def test_the_southern_season_runs_from_one_year_into_the_next() -> None:
    years = {
        2000: frosty(freeze(2000, 9, 30), freeze(2000, 5, 1)),
        2001: frosty(freeze(2001, 10, 15), freeze(2001, 4, 30)),
        2003: frosty(freeze(2003, 9, 1), freeze(2003, 5, 1)),  # 2002 is missing
    }
    # 1 October 2000 to 29 April 2001; the first year has no spring before it
    assert days(-35.0, years) == {2001: (31 + 30 + 31 + 31 + 28 + 31 + 29, False)}


def test_a_southern_year_without_frost_runs_from_august_to_july() -> None:
    assert days(-30.0, {2002: NO_FROST, 2003: NO_FROST, 2004: NO_FROST}) == {
        2003: (365, True),
        2004: (366, True),  # with 29 February 2004
    }


def test_the_last_and_first_freeze_can_be_neighbours() -> None:
    years = {2001: frosty(freeze(2001, 7, 31), freeze(2001, 8, 1))}
    assert days(70.0, years) == {2001: (0, False)}


@pytest.mark.parametrize(
    "year",
    [
        frosty(freeze(2001, 5, 1, "S"), freeze(2001, 9, 30)),  # another supplier's date
        frosty(freeze(2001, 5, 1), freeze(2001, 9, 30), flag="S"),  # and count
        FreezeYear(0.0, "W", freeze(2001, 5, 1), None),  # a freeze, but no freezing day
        FreezeYear(3.0, "W", None, None),  # freezing days without a date
        frosty(freeze(2001, 9, 1), None),  # an autumn date for the last freeze of spring
        frosty(None, freeze(2001, 3, 1)),
    ],
)
def test_a_year_that_contradicts_itself_has_no_season(year: FreezeYear) -> None:
    assert days(50.0, {2001: year}) == {}


def test_a_southern_season_from_two_suppliers_is_left_out() -> None:
    years = {2000: FreezeYear(0.0, "S", None, None), 2001: NO_FROST}
    assert days(-30.0, years) == {}


def test_a_season_names_the_flags_of_years_without_one() -> None:
    years = {
        2000: frosty(freeze(2000, 5, 1, "E"), freeze(2000, 9, 30)),  # mixed: no season
        2001: frosty(freeze(2001, 5, 1), freeze(2001, 9, 30)),
        2002: FreezeYear(0.0, "S", None, None),
    }
    found = {season.year: season.attributes for season in seasons(50.0, years)}
    assert found == {2001: "W,0501;W,0930;ESW", 2002: ";;ESW"}
