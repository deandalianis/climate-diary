"""The world regions of the UN's M49 standard and their countries (docs/design/compare.md,
"Regions").

`regions.json` holds M49's finest regions (its intermediate regions where it has them, else
its sub-regions) with their ISO 3166-1 countries, and the continental regions they make up.
"""

import json
from dataclasses import dataclass
from functools import cache
from importlib.resources import files

SUBREGION, CONTINENT = "subregion", "continent"


@dataclass(frozen=True)
class Region:
    code: str  # from the range ISO 3166-1 leaves to users
    m49: str
    name: str
    level: str
    continent: str | None  # the code of the continental region a finest region is in
    countries: frozenset[str]


@cache
def load_regions() -> dict[str, Region]:
    """Every region by code: the continental ones, then the finest."""
    raw = json.loads(files("climate_diary").joinpath("regions.json").read_text("utf-8"))
    finest = {
        code: Region(
            code,
            entry["m49"],
            entry["name"],
            SUBREGION,
            entry["continent"],
            frozenset(entry["countries"]),
        )
        for code, entry in raw["regions"].items()
    }
    continents = {
        code: Region(
            code,
            entry["m49"],
            entry["name"],
            CONTINENT,
            None,
            frozenset().union(*(r.countries for r in finest.values() if r.continent == code)),
        )
        for code, entry in raw["continents"].items()
    }
    return {**continents, **finest}


@cache
def region_of() -> dict[str, str]:
    """The finest region of every country in one."""
    return {
        country: region.code
        for region in load_regions().values()
        if region.level == SUBREGION
        for country in region.countries
    }


@cache
def without_region() -> frozenset[str]:
    """The countries M49 puts in no region (Antarctica)."""
    raw = json.loads(files("climate_diary").joinpath("regions.json").read_text("utf-8"))
    return frozenset(raw["no_region"])
