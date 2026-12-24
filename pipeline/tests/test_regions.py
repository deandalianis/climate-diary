"""The M49 regions and their series (docs/design/compare.md, "Regions")."""

import dataclasses
import json
from importlib.resources import files

import polars as pl
import pytest
from test_aggregate_world import by_year, rows, table

from climate_diary.aggregate.method import load_method
from climate_diary.aggregate.run import TABLE_SCHEMA
from climate_diary.aggregate.world import TOO_LITTLE_LAND, region_series
from climate_diary.country_series import ANTARCTIC, ARCTIC, WORLD
from climate_diary.regions import CONTINENT, SUBREGION, Region, load_regions, region_of
from climate_diary.regions import without_region as none_for

ISO_ENTRIES = 249  # countries of the boundary file


def test_every_country_is_in_one_finest_region_or_named_as_in_none() -> None:
    raw = json.loads(files("climate_diary").joinpath("regions.json").read_text("utf-8"))
    listed = [c for region in raw["regions"].values() for c in region["countries"]]
    assert len(listed) == len(set(listed)) == ISO_ENTRIES - len(none_for())
    assert none_for() == {"ATA"} and not none_for() & set(listed)
    assert region_of()["GRC"] == "XUE" and region_of()["TWN"] == "XES"


def test_the_continents_are_made_of_their_regions() -> None:
    regions = load_regions()
    finest = [r for r in regions.values() if r.level == SUBREGION]
    continents = [r for r in regions.values() if r.level == CONTINENT]
    assert (len(finest), len(continents)) == (22, 5)
    assert {r.continent for r in finest} == {r.code for r in continents}
    assert sum(len(r.countries) for r in continents) == len(region_of())
    assert "GRC" in regions["XEU"].countries and "EGY" in regions["XAF"].countries


def test_codes_are_free_for_users_and_not_taken() -> None:
    """ISO 3166-1 leaves XAA to XZZ to its users; XKX is in wide use for Kosovo."""
    codes = set(load_regions())
    assert all(len(code) == 3 and code[0] == "X" and code.isupper() for code in codes)
    assert not codes & {WORLD, ARCTIC, ANTARCTIC, "XKX"}
    m49 = [region.m49 for region in load_regions().values()]
    assert len(m49) == len(set(m49)) and all(len(code) == 3 for code in m49)


LAND = {"AAA": 100.0, "BBB": 51.0, "CCC": 49.0, "DDD": 900.0}
NORTH = Region("XNN", "900", "North", SUBREGION, "XTT", frozenset({"AAA", "BBB", "CCC"}))


def region(*parts: list[dict], **changes) -> pl.DataFrame:
    method = dataclasses.replace(load_method(), **changes)
    return region_series(table(*parts), LAND, method, {"XNN": NORTH})


def test_a_region_is_a_mean_of_its_own_countries_only() -> None:
    out = region(
        rows("AAA", "temperature.highest", lambda year: 1.0 if year < 1991 else 0.0),
        rows("BBB", "temperature.highest", 0.0),
        rows("DDD", "temperature.highest", 50.0),  # in no region
    )
    assert out.schema == TABLE_SCHEMA
    assert out["country"].unique().to_list() == ["XNN"]
    assert by_year(out, "anomaly")[1985] == pytest.approx(100 / 151)
    assert by_year(out, "coverage")[1985] == pytest.approx(151 / 200)  # of the region's land
    assert by_year(out, "coverage")[1985] == pytest.approx(151 / 200)
    assert out["shown"].all()


def test_a_year_needs_half_of_the_regions_land() -> None:
    """AAA alone is exactly half of the region's 200; BBB alone is 25.5 %, enough only for
    the world."""
    half = region(rows("AAA", "temperature.highest", 1.0))
    assert by_year(half, "coverage")[2000] == 0.5 and half["shown"].all()

    out = region(
        rows("AAA", "temperature.highest", 1.0, shown=lambda year: year >= 1990),
        rows("BBB", "temperature.highest", 1.0),
    )
    assert by_year(out, "shown")[1990] and not by_year(out, "shown")[1989]
    assert by_year(out, "coverage")[1989] == pytest.approx(51 / 200)
    assert by_year(out, "reason")[1989] == TOO_LITTLE_LAND


def test_a_region_without_records_has_no_rows() -> None:
    assert region(rows("DDD", "temperature.highest", 1.0)).is_empty()
    for measurement in ("temperature.mean", "temperature.max", "temperature.min"):
        assert region(rows("AAA", measurement, 1.0)).is_empty()  # left to ERA5
