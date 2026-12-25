"""Comparisons of countries with their regions and the world, and the ranking by warming
(docs/design/compare.md)."""

import json
import math
from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from pathlib import Path

import polars as pl
import pytest
from jsonschema import Draft202012Validator
from publish_fixtures import write_stage_outputs

from climate_diary import regions as m49
from climate_diary.country_series import WORLD
from climate_diary.publish import compare, ranking, restricted, site
from climate_diary.publish.compare import Areas, Line, comparison, difference
from climate_diary.publish.run import run
from climate_diary.publish.tables import COUNTRY_SERIES_SCHEMA
from climate_diary.regions import CONTINENT, SUBREGION, Region
from climate_diary.trends.stats import ols_trend, trend_p_value

SCHEMA_DIR = Path(__file__).parents[1] / "schema"
END = 2025


def anomalies(slope: float, first: int = 1961, last: int = END, wobble: float = 0.0) -> dict:
    """A yearly line of `slope` a decade, with weather of its own."""
    return {
        year: round(slope * (year - 1990) / 10 + wobble * math.sin(year * 1.7), 2)
        for year in range(first, last + 1)
    }


def line(values: Mapping[int, float], status: str = site.SHOWN, source: str = "gsoy") -> Line:
    years = sorted(values)
    rows = pl.DataFrame(
        {"year": years, "anomaly": [values[y] for y in years], "shown": [True] * len(years)}
    ).with_columns(source=pl.lit(source))
    return Line(rows, status, {"last_year": END})


NORTH = Region("XNN", "900", "North", SUBREGION, "XTT", frozenset({"AAA", "BBB"}))
AREAS = Areas({"AAA": 300.0, "BBB": 100.0, "CCC": 600.0}, {"XNN": NORTH})


# The trend of the difference


def test_the_difference_uses_only_the_years_both_have_since_1971() -> None:
    here, there = anomalies(0.5), anomalies(0.2, first=1980, last=2020)
    found = difference(here, there, END, 3)
    assert (found["first_year"], found["last_year"], found["years"]) == (1980, 2020, 41)
    assert found["rate"] == pytest.approx(0.5, abs=0.002)
    assert found["other_rate"] == pytest.approx(0.2, abs=0.002)
    assert found["difference"] == pytest.approx(found["rate"] - found["other_rate"], abs=1e-9)
    assert found["low"] <= found["difference"] <= found["high"]
    assert found["result"] == compare.HIGHER
    assert difference(there, here, END, 3)["result"] == compare.LOWER


def test_weather_both_share_does_not_hide_a_difference() -> None:
    """Both intervals overlap widely, but the years that are warm in one are in the other."""
    here, there = (anomalies(slope, wobble=1.0) for slope in (0.30, 0.25))
    fits = [ols_trend(sorted(v), [v[y] for y in sorted(v)]) for v in (here, there)]
    assert fits[0].low < fits[1].high
    assert difference(here, there, END, 3)["result"] == compare.HIGHER


def test_no_clear_difference_and_too_few_years() -> None:
    noisy = {year: value + (0.8 if year % 3 else -0.8) for year, value in anomalies(0.2).items()}
    assert difference(noisy, anomalies(0.2), END, 3)["result"] == compare.UNCLEAR

    short = difference(anomalies(0.5, first=1985), anomalies(0.2), END, 3)
    assert short["result"] == compare.NO_TREND and short["reason"]
    assert short["difference"] is None and short["years"] == 41
    none = difference(anomalies(0.5, last=1970), anomalies(0.2), END, 3)
    assert (none["result"], none["first_year"], none["years"]) == (compare.NO_TREND, None, 0)


def test_years_in_which_the_region_is_that_country_alone_are_left_out() -> None:
    places = {
        "AAA": line(anomalies(0.5)),
        "BBB": line(anomalies(0.1, first=1975)),
        "XNN": line(anomalies(0.4)),
    }
    found = comparison("AAA", "XNN", places, AREAS, 3)
    assert (found["years_alone"], found["first_year"]) == (4, 1975)
    assert found["share"] == 0.75  # of the land behind the mean

    del places["BBB"]
    assert comparison("AAA", "XNN", places, AREAS, 3) == {"with": "XNN", "result": "alone"}


def test_the_share_is_of_the_land_behind_the_world_mean() -> None:
    places = {c: line(anomalies(0.2)) for c in ("AAA", "BBB", WORLD)}
    assert comparison("BBB", WORLD, places, AREAS, 3)["share"] == 0.25  # CCC has no series


def test_a_region_without_a_shown_series_gives_no_comparison() -> None:
    places = {"AAA": line(anomalies(0.5)), "XNN": line(anomalies(0.5), site.NOT_ENOUGH_DATA)}
    expected = {"with": "XNN", "result": compare.NO_SERIES}
    assert comparison("AAA", "XNN", places, AREAS, 3) == expected
    assert comparison("AAA", WORLD, places, AREAS, 3)["result"] == compare.NO_SERIES


def test_what_a_country_is_compared_with() -> None:
    assert AREAS.of("AAA") == ["XNN", WORLD]
    assert AREAS.of("CCC") == [WORLD]  # in no region, as Antarctica


def test_gpccs_world_is_all_land_but_antarctica() -> None:
    """Also the land of countries that have no line of their own to compare."""
    places = {c: line(anomalies(0.2), source="gpcc") for c in ("AAA", WORLD)}
    areas = Areas({**AREAS.land_km2, "ATA": 5000.0}, AREAS.regions)
    found = comparison("AAA", WORLD, places, areas, 3)
    assert (found["share"], found["years_alone"]) == (0.3, 0)


def test_the_source_of_every_comparison() -> None:
    assert compare.source_of("temperature.mean") == "cckp_era5"
    assert compare.source_of("precipitation.total") == "gpcc"
    assert compare.source_of("days.min_at_most_0c") == "gsoy"


# Places


def test_the_p_value_agrees_with_the_interval() -> None:
    for slope in (0.0, 0.05, 0.1, 0.2, 0.4):
        values = anomalies(slope, wobble=0.9)
        fit = ols_trend(sorted(values), [values[y] for y in sorted(values)])
        found, p = trend_p_value(sorted(values), [values[y] for y in sorted(values)])
        assert found == fit.slope
        assert (p < 0.05) == (fit.low > 0 or fit.high < 0)
    assert trend_p_value([1, 2, 3], [1.0, 2.0, 3.0]) == (1.0, 0.0)
    assert trend_p_value([1, 2, 3], [0.0, 0.0, 0.0]) == (0.0, 1.0)


def test_the_range_of_places() -> None:
    """D is clearly slower than the rest; A, B and C cannot be told apart."""

    def weather(slope: float, step: int) -> dict[int, float]:
        noise = [0.5, -0.4, 0.1, -0.6, 0.4]
        return {y: slope * (y - 1990) / 10 + noise[(y * step) % 5] for y in range(1971, 2026)}

    values = {"A": weather(0.32, 1), "B": weather(0.31, 2), "C": weather(0.31, 3)}
    values["D"] = weather(-0.5, 4)
    rates = {"A": 0.32, "B": 0.31, "C": 0.31, "D": -0.5}
    found = ranking.places(rates, values, 0.95)
    assert {c: (p.place, p.best, p.worst) for c, p in found.items()} == {
        "A": (1, 1, 3),
        "B": (2, 1, 3),
        "C": (2, 1, 3),  # an equal rate shares the place
        "D": (4, 4, 4),
    }


def test_more_countries_need_stronger_evidence(monkeypatch: pytest.MonkeyPatch) -> None:
    """A p-value of 0.03 counts between two countries, not among three (0.05 / 2)."""
    values = {code: {year: 0.0 for year in range(1971, 2026)} for code in "ABC"}
    monkeypatch.setattr(ranking, "trend_p_value", lambda *_: (0.1, 0.03))
    two = ranking.places({"A": 0.2, "B": 0.1}, values, 0.95)
    assert (two["A"].worst, two["B"].best) == (1, 2)
    three = ranking.places({"A": 0.3, "B": 0.2, "C": 0.1}, values, 0.95)
    assert all((p.best, p.worst) == (1, 3) for p in three.values())


def test_a_year_without_stations_counts_as_none() -> None:
    rows = pl.DataFrame({"year": [1971, 1972], "stations": [4, None]})
    assert ranking._in_window(rows, "stations", 1971, 1974) == [4, 0, 0, 0]


# Terms


def test_a_region_is_restricted_by_its_own_countries_only(monkeypatch) -> None:
    south = Region("XSS", "901", "South", SUBREGION, "XTT", frozenset({"CCC"}))
    monkeypatch.setattr(m49, "load_regions", lambda: {"XNN": NORTH, "XSS": south})
    rows = [
        {"source": "gsoy", "country": code, "measurement": "precipitation.total", "stations": 3}
        for code in ("AAA", "CCC", "XNN", "XSS", WORLD)
    ]
    series = pl.DataFrame(rows, schema_overrides={"stations": COUNTRY_SERIES_SCHEMA["stations"]})
    keys = pl.DataFrame(
        [("gsoy", "AAA", "precipitation.total"), ("gsoy", "AAA", "temperature.max")],
        schema=restricted.EMPTY_KEYS,
        orient="row",
    )
    found = restricted.with_areas(keys, series)
    assert set(found.filter(pl.col("country") != "AAA")["country"]) == {"XNN", WORLD}
    assert set(found.filter(pl.col("country") == "XNN")["measurement"]) == {"precipitation.total"}


# The published files, from the real stages with a made-up grouping


REGIONS = {
    "XTT": Region("XTT", "902", "Tiny continent", CONTINENT, None, frozenset({"BIG", "SML"})),
    "XNN": Region("XNN", "900", "North", SUBREGION, "XTT", frozenset({"BIG", "SML"})),
}


@pytest.fixture(scope="module")
def published(tmp_path_factory: pytest.TempPathFactory) -> Path:
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(m49, "load_regions", lambda: REGIONS)
        stages = write_stage_outputs(tmp_path_factory.mktemp("stages") / "out", since_given=True)
        out = tmp_path_factory.mktemp("publish")
        run(stages, out, now=lambda: datetime(2026, 12, 3, tzinfo=UTC))
    return out / "2026.11.28"


@pytest.fixture(scope="module")
def read(published: Path) -> Callable[[str], dict]:
    return lambda path: json.loads((published / path).read_text("utf-8"))


def test_the_files_match_their_schemas(published: Path, read: Callable[[str], dict]) -> None:
    paths = [p.relative_to(published).as_posix() for p in published.glob("compare/*.json")]
    assert {"compare/BIG.json", "compare/XNN.json", "compare/WLD.json"} <= set(paths)
    for path in (*paths, "regions.json", "ranking.json", "countries.json", "series/XNN.json"):
        name = path.split("/")[0].removesuffix(".json")
        schema = json.loads((SCHEMA_DIR / f"{name}.schema.json").read_text("utf-8"))
        errors = [e.message for e in Draft202012Validator(schema).iter_errors(read(path))]
        assert errors == [], path


def test_regions_are_listed_with_their_countries(read: Callable[[str], dict]) -> None:
    regions = read("regions.json")["regions"]
    assert set(regions) == {"XTT", "XNN"}
    assert regions["XNN"]["countries"]["BIG"] > 0.5
    assert sum(regions["XNN"]["countries"].values()) == pytest.approx(1, abs=0.002)
    entry = read("countries.json")["XNN"]
    assert (entry["name"], entry["kind"], entry["stations"]) == ("North", "region", 0)


def test_a_regions_series_says_how_much_land_is_behind_it(read: Callable[[str], dict]) -> None:
    share = read("regions.json")["regions"]["XNN"]["countries"]["BIG"]
    ice = read("series/XNN.json")["measurements"]["days.max_at_most_0c"]
    assert ice["status"] == "shown"
    assert ice["land_share"][0] == pytest.approx(share, abs=0.001)
    assert "land_share" not in read("series/BIG.json")["measurements"]["days.max_at_most_0c"]


def test_a_country_beside_its_region_and_the_world(read: Callable[[str], dict]) -> None:
    measurements = read("compare/BIG.json")["measurements"]
    heat = measurements["temperature.mean"]
    assert heat["source"] == "cckp_era5" and "land_share" not in heat
    beside = {c["with"]: c for c in heat["comparisons"]}
    assert beside["XNN"] == {"with": "XNN", "result": "no_series"}  # the fixture has no such rows
    assert beside["WLD"]["result"] == "unclear"  # both rise by 0.03 a year
    assert beside["WLD"]["difference"] == 0
    ice = {c["with"]: c for c in measurements["days.max_at_most_0c"]["comparisons"]}
    assert ice["XNN"]["result"] == ice["WLD"]["result"] == "alone"  # only BIG has it


def test_a_comparison_carries_the_terms_of_every_series_in_it(read: Callable[[str], dict]) -> None:
    files = {file["path"]: file for file in read("manifest.json")["files"]}
    big = files["compare/BIG.json"]
    assert (big["restricted"], big["commercial_use"]) == (["gsoy"], False)
    assert files["compare/NON.json"]["restricted"] == []
    assert files["compare/XNN.json"]["restricted"] == ["gsoy"]
    assert files["regions.json"]["sources"] == ["naturalearth"]


def test_the_ranking_shows_the_records_behind_each_country(read: Callable[[str], dict]) -> None:
    ranked = read("ranking.json")
    assert (ranked["first_year"], ranked["source"]) == (1971, "cckp_era5")
    rows = {row["code"]: row for row in ranked["rows"]}
    assert set(rows) == {"BIG", "NON"}  # a country with an ERA5 trend, never an area
    assert {row["place"] for row in rows.values()} == {1}  # equal rates
    assert rows["BIG"]["region"] == "XNN" and rows["NON"]["region"] is None
    station = rows["BIG"]["station"]
    assert (station["source"], station["stations"]) == ("ghcnm", 3)
    assert 0 < station["land_share"] <= 1
    assert station["less_era5"]["result"] in ("higher", "lower", "unclear")
    assert rows["NON"]["station"] == {
        "status": "no_stations",
        "stations": 0,
        "land_share": 0.0,
        "years": 0,
    }


def test_a_comparison_without_values_brings_no_terms() -> None:
    def found(result: str) -> set[str]:
        against = {"with": "XNN", "result": result}
        entry = {"source": "gsoy", "comparisons": [against]}
        document = {"code": "NON", "measurements": {"days.max_at_most_0c": entry}}
        return compare.restricted_sources(document, lambda _s, code, _m: code == "XNN")

    assert found("unclear") == {"gsoy"}
    assert found("no_series") == found("alone") == set()
