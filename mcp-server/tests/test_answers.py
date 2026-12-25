"""What every answer carries, how long it can be, and what is said when there is none."""

import asyncio

import pytest
from conftest import run
from test_examples import call

from climate_diary_mcp import tools
from climate_diary_mcp.server import build_server
from climate_diary_mcp.tools import ToolFailure

COMMON = ["data", "terms", "sources", "reference_period", "notes"]
FIVE = ["GRC", "ISL", "KEN", "TCD", "WLD"]
LARGEST = [
    ("find_place", {"query": "a", "limit": 20}),
    ("list_measurements", {}),
    ("list_measurements", {"place": "GRC"}),
    ("get_yearly_series", {"place": "GRC"}),
    ("get_trends", {"place": "GRC"}),
    ("compare_places", {"places": FIVE, "include_years": True}),
    ("rank_countries", {"limit": 50}),
    ("get_projections", {"place": "GRC", "all_scenarios": True, "warming_levels": True}),
    ("get_sources", {}),
    ("get_sources", {"source": "sample"}),
    ("get_sources", {"place": "GRC"}),
]


def lengthen(site, path, years):
    """Give every yearly array of a file as many years as a long real record has."""
    content = site.read(path)
    for series in content["measurements"].values():
        for name, values in series.items():
            if isinstance(values, list) and len(values) in (24, 76):
                series[name] = (values * years)[:years]
        series["first_year"] = 2026 - years
    site.replace(path, content)


@pytest.mark.parametrize("tool,arguments", LARGEST)
def test_every_answer_has_the_common_part_and_is_short(site, store, tool, arguments):
    for code in FIVE:
        lengthen(site, f"series/{code}.json", 326)
        if code != "NIU":
            lengthen(site, f"compare/{code}.json", 326)
    result = asyncio.run(call(build_server(store), tool, arguments))
    assert not result.is_error, result.content[0].text
    answer = result.structured_content
    assert list(answer)[:5] == COMMON
    assert answer["data"]["version"] and answer["reference_period"] == [1991, 2020]
    assert isinstance(answer["terms"]["commercial_use"], bool)
    assert len(result.content[0].text) <= tools.MAX_CHARACTERS


def test_an_answer_too_long_keeps_the_newest_years_and_says_so(site, store):
    lengthen(site, "series/GRC.json", 1500)
    answer = run(store, tools.get_yearly_series, "GRC")
    assert tools.size(answer) <= tools.MAX_CHARACTERS
    assert answer["rows"][-1][0] == 2025
    assert any("are left out to keep the answer short" in n for n in answer["notes"])


def test_an_answer_names_only_the_sources_of_its_values(store):
    answer = run(store, tools.get_yearly_series, "TCD")
    assert [s["id"] for s in answer["sources"]] == ["cckp_era5"]
    assert answer["terms"] == {
        "commercial_use": True,
        "non_commercial_licences": [],
        "licences": ["mit"],
    }


def test_terms_that_forbid_commercial_use_are_said(store):
    terms = run(store, tools.get_trends, "ISL", "precipitation.total")["terms"]
    assert terms["commercial_use"] is False
    assert terms["notice"].startswith("Not for commercial use")
    assert terms["licences"] == ["mit", "sample-noncommercial"]


def test_the_terms_follow_the_source_of_the_values_not_the_file(store):
    """ISL's file holds restricted values of one source; its CO2 is of another and stays free."""
    assert not run(store, tools.get_trends, "ISL")["terms"]["commercial_use"]
    assert run(store, tools.get_trends, "ISL", "co2.emissions.fossil")["terms"]["commercial_use"]


@pytest.mark.parametrize(
    "tool,arguments,message",
    [
        (tools.get_trends, ("Narnia",), "Unknown place 'Narnia'"),
        (tools.get_trends, ("Gree",), r"Did you mean: Greece \(GRC\)"),
        (tools.get_trends, ("GRC", "rain"), "Unknown measurement 'rain'.*temperature.mean"),
        (tools.get_trends, ("ATA",), "It has no series at all"),
        (tools.compare_places, (["GRC", "greece"],), "Name each place once"),
        (tools.compare_places, (["GRC", "NIU"],), "Niue .* has no mean temperature series"),
        (tools.rank_countries, ("fastest", 5, "GRC"), "is not a region"),
        (tools.rank_countries, ("fastest", 5, None, "WLD"), "only countries are ranked"),
        (tools.get_projections, ("WLD",), "for countries only"),
        (tools.get_sources, ("nobody",), "Unknown source 'nobody'"),
        (tools.get_sources, (None, None, "temperature.mean"), "Give the place"),
        (tools.get_sources, ("sample", "GRC"), "not both"),
        (tools.get_yearly_series, ("GRC", "temperature.mean", 2000, 1990), "is after"),
    ],
)
def test_no_answer_says_why(store, tool, arguments, message):
    with pytest.raises(ToolFailure, match=message):
        run(store, tool, *arguments)


def test_names_ignore_case_and_accents(store):
    for name in ("grc", "GREECE", "Gréece", "  greece "):
        assert run(store, tools.get_trends, name)["place"]["code"] == "GRC"


def test_years_outside_the_record_give_no_rows_and_the_years_there_are(store):
    answer = run(store, tools.get_yearly_series, "GRC", first_year=1700, last_year=1800)
    assert answer["rows"] == [] and "highest" not in answer
    assert "from 1959 to 2025" in answer["notes"][-1]


def test_a_series_without_trends_says_none_is_published(store):
    answer = run(store, tools.get_trends, "GRC", "co2.emissions.fossil")
    assert answer["trends"] == [] and tools.NO_TREND_PUBLISHED in answer["notes"]


@pytest.mark.parametrize(
    "drop,tool,arguments,message",
    [
        ("projections/", tools.get_projections, ("GRC",), "has no projections"),
        ("compare/", tools.compare_places, (["GRC", "WLD"],), "has no comparisons"),
        ("ranking", tools.rank_countries, (), "has no ranking"),
    ],
)
def test_a_data_version_without_a_kind_of_file_says_so(site, store, drop, tool, arguments, message):
    site.publish("2000.02.01", drop=(drop,))
    with pytest.raises(ToolFailure, match=f"Data version 2000.02.01 {message}"):
        run(store, tool, *arguments)


def test_the_ranking_can_be_read_backwards_and_by_region(store):
    fastest = run(store, tools.rank_countries)["rows"]
    assert run(store, tools.rank_countries, "slowest")["rows"] == fastest[::-1]
    southern = run(store, tools.rank_countries, "fastest", 10, "Southern Europe")
    assert [row[3] for row in southern["rows"]] == ["GRC"]
    assert southern["countries"] == len(fastest)


def test_compared_years_say_which_values_are_missing(site, store):
    content = site.read("compare/KEN.json")
    series = content["measurements"]["temperature.mean"]
    series["anomaly"][1960 - series["first_year"]] = None
    site.replace("compare/KEN.json", content)
    answer = run(store, tools.compare_places, ["GRC", "KEN"], include_years=True, first_year=1960)
    assert answer["columns"] == ["year", "GRC", "KEN"]
    assert answer["rows"][0][0] == 1960 and answer["rows"][0][2] is None
    assert tools.EMPTY_CELL in answer["notes"]


def test_numbers_are_as_published(store):
    """A year or a place in the ranking is a whole number, not 2024.0."""
    text = (
        asyncio.run(
            call(build_server(store), "get_yearly_series", {"place": "GRC", "first_year": 2024})
        )
        .content[0]
        .text
    )
    assert "[2024,18.54," in text and '"normal":17,' in text
    ranking = asyncio.run(call(build_server(store), "rank_countries", {"limit": 1}))
    assert '[1,1,2,"GRC"' in ranking.content[0].text


def test_rain_gauges_are_named_with_the_land_they_stand_on(site, store):
    rain = "precipitation.total"
    index = site.index
    index["sources"].append({**index["sources"][1], "id": "gpcc"})
    site.index = index
    for path in ("series/XNE.json", "compare/GRC.json", "compare/WLD.json"):
        content = site.read(path)
        series = content["measurements"][rain]
        shares = [None if v is None else 0.95 for v in series["anomaly"]]
        series.pop("land_share", None)
        series.update(source="gpcc", gauged_share=shares)
        site.replace(path, content)

    answer = run(store, tools.get_yearly_series, "Northern Europe", rain)
    assert [s["id"] for s in answer["sources"]] == ["gpcc"]
    assert answer["rows"][-1][answer["columns"].index("gauged_share")] == 0.95
    assert tools.GAUGES in answer["notes"]
    assert tools.GAUGES in run(store, tools.get_trends, "Northern Europe", rain)["notes"]
    assert tools.GAUGES in run(store, tools.compare_places, ["GRC", "WLD"], rain)["notes"]
    assert tools.GAUGES not in run(store, tools.get_trends, "GRC", rain)["notes"]


def test_a_series_that_is_not_compared_says_so(store):
    with pytest.raises(
        ToolFailure, match="No comparison of 'Fossil CO2 emissions'.*get_yearly_series"
    ):
        run(store, tools.compare_places, ["GRC", "ISL"], "co2.emissions.fossil")


def test_a_country_without_a_gauge_series_is_told_why(site, store):
    rain = "precipitation.total"
    index = site.index
    index["sources"].append({**index["sources"][1], "id": "gpcc"})
    site.index = index
    path = "compare/GRC.json"
    content = site.read(path)
    del content["measurements"][rain]
    site.replace(path, content)

    with pytest.raises(ToolFailure, match="GPCC's rain gauges.*own weather station series"):
        run(store, tools.compare_places, ["GRC", "ISL"], rain)


def test_a_gauge_series_that_is_not_shown_says_why(site, store):
    rain = "precipitation.total"
    index = site.index
    index["sources"].append({**index["sources"][1], "id": "gpcc"})
    site.index = index
    path = "compare/GRC.json"
    content = site.read(path)
    content["measurements"][rain] = {"source": "gpcc", "status": "not_enough_data"}
    site.replace(path, content)

    notes = run(store, tools.compare_places, ["GRC", "ISL"], rain)["notes"]
    assert f"Greece: {tools.TOO_FEW_GAUGES}" in notes
    assert tools.GAUGES not in notes


def test_a_frost_free_season_that_does_not_apply_says_why():
    note = tools._status_note(
        {"status": "not_applicable", "source": "gsoy"}, "days.frost_free_season"
    )
    assert note == tools.FROST_FREE_NOT_APPLICABLE


def test_compared_years_the_wrong_way_round(store):
    with pytest.raises(ToolFailure, match="is after"):
        run(store, tools.compare_places, ["GRC", "ISL"], first_year=2000, last_year=1990)


def test_answers_without_values_say_their_terms_say_nothing(store):
    assert tools.NO_VALUES in run(store, tools.find_place, "greece")["notes"]
    assert tools.NO_VALUES in run(store, tools.list_measurements)["notes"]


def test_a_far_spelling_is_not_a_match(site, store):
    countries = site.read("countries.json")
    countries["ARM"] = {"name": "Armenia", "kind": "country", "stations": 0, "measurements": {}}
    site.replace("countries.json", countries)
    assert run(store, tools.find_place, "narnia")["matches"] == []


def test_the_share_of_land_burned_says_which_land_it_is_of(site, store):
    area, share = "fires.burned_area", tools.BURNED_SHARE
    infos = site.read("measurements.json")
    infos[share] = {**infos[area], "name": "Share of land burned by fires", "unit": "% of land"}
    site.replace("measurements.json", infos)
    greece = site.read("series/GRC.json")
    greece["measurements"][share] = greece["measurements"][area]
    site.replace("series/GRC.json", greece)

    notes = run(store, tools.get_yearly_series, "GRC", share)["notes"]
    assert tools.MAPPED_LAND in notes and tools.SMALL_FIRES in notes
    notes = run(store, tools.get_yearly_series, "GRC", area)["notes"]
    assert tools.MAPPED_LAND not in notes and tools.SMALL_FIRES in notes
    assert tools.SMALL_FIRES not in run(store, tools.get_yearly_series, "GRC")["notes"]


def test_the_fires_of_a_country_name_its_parts(site, store):
    path = "countries.json"
    countries = site.read(path)
    site.replace(path, {**countries, "SRB": {**countries["GRC"], "name": "Serbia"}})
    site.replace("series/SRB.json", site.read("series/GRC.json"))
    notes = run(store, tools.get_yearly_series, "SRB", "fires.burned_area")["notes"]
    assert tools.FIRE_PARTS["SRB"] in notes
    assert tools.FIRE_PARTS["SRB"] not in run(store, tools.get_yearly_series, "SRB")["notes"]
