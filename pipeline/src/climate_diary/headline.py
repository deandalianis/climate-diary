"""Which station source a country's series comes from, as `station_choice.json` orders them.

The first source of a measurement is its primary one; the others are comparison lines
(methodology, "When two sources give the same measurement")."""

import json
from collections.abc import Mapping
from functools import cache
from importlib.resources import files

SHOWN_YEARS_FOR_A_PAGE = 30  # the methodology's minimum for a country page series


@cache
def _choices() -> dict[str, list[str]]:
    return json.loads(files("climate_diary").joinpath("station_choice.json").read_text("utf-8"))


def station_order(measurement: str) -> tuple[str, ...]:
    """The station sources of a measurement, the primary one first."""
    choices = _choices()
    return tuple(choices.get(measurement, choices["default"]))


def headline_source(measurement: str, shown_years: Mapping[str, int]) -> str | None:
    """The source of a country's series: the first in order with enough shown years for a
    country page, so a later one stands in, under its own name, only where those before
    it have too few. None where none has enough."""
    for source in station_order(measurement):
        if shown_years.get(source, 0) >= SHOWN_YEARS_FOR_A_PAGE:
            return source
    return None


def series_source(measurement: str, shown_years: Mapping[str, int]) -> str | None:
    """The station source whose series stands for a country: `headline_source`'s, else the
    first in order that has a series, however short (its page says why it is not shown).
    `shown_years` has an entry for every source with a series; None where none has one."""
    return headline_source(measurement, shown_years) or next(
        (source for source in station_order(measurement) if source in shown_years), None
    )
