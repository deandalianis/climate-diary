"""The weather station that answers for a town (docs/design/lifetime.md, "Towns")."""

import hashlib
import json
from importlib.resources import files
from pathlib import Path
from types import SimpleNamespace

import polars as pl
import pytest
from jsonschema import Draft202012Validator
from shapely.geometry import box

from climate_diary.assign.boundaries import Country, write_boundaries
from climate_diary.publish import lifetime, towns
from climate_diary.publish.towns import choices, load_rules, pairs_within, usable_records

read_snapshot = towns.read_snapshot  # the real one, before conftest.py replaces it
HOT, FROST, RAIN = "days.max_at_least_32.2c", "days.min_at_most_0c", "precipitation.total"
LAST = 2025
KM = 1 / 111.195  # degrees of latitude in a kilometre, near enough
SCHEMAS = {
    name: Draft202012Validator(
        json.loads((Path(__file__).parents[1] / f"schema/{name}.schema.json").read_text("utf-8"))
    )
    for name in ("towns", "town-stations")
}


def values(station: str, years, measurement: str = HOT, flag: str = "0") -> list[dict]:
    return [
        {
            "source": "gsoy",
            "station": station,
            "year": year,
            "measurement": measurement,
            "value": 10.04 + year % 3 + (year > 2000) * 5,
            "unit": "mm" if measurement == RAIN else "days",
            "quality": "used",
            "source_flag": flag,
            "attributes": flag,
        }
        for year in years
    ]


def station(id: str, km: float, *, elevation: float | None = 0.0, country="AAA") -> dict:
    """A station so many km north of the town at 0° N 10° E."""
    return {
        "source": "gsoy",
        "station": id,
        "name": f"{id} NAME",
        "latitude": km * KM,
        "longitude": 10.0,
        "elevation": elevation,
        "country_iso3": country,
    }


def town(id: int, *, km: float = 0.0, height: float = 0.0, code="AA", **more) -> dict:
    row = {
        "id": id,
        "name": f"Town {id}",
        "other_names": None,
        "latitude": km * KM,
        "longitude": 10.0,
        "height": height,
        "country": code,
        "region": None,
        "population": id,
    }
    return {**row, **more}


def build(tmp_path: Path, stations: list[dict], rows: list[dict], places: list[dict]) -> dict:
    """The documents by path, each checked against its schema."""
    paths = {name: tmp_path / name for name in ("quality", "inventory", "boundaries")}
    pl.DataFrame(rows).write_parquet(paths["quality"])
    pl.DataFrame(stations, infer_schema_length=None).write_parquet(paths["inventory"])
    write_boundaries(
        [
            Country("AAA", "AA", "A", None, box(0, -2, 20, 0.45)),
            Country("BBB", "BB", "B", None, box(0, 0.45, 20, 3)),
        ],
        paths["boundaries"],
    )
    inputs = SimpleNamespace(stations={"gsoy": {"quality": paths["quality"]}}, files=paths)
    info = {
        id: SimpleNamespace(unit=unit, decimals=1)
        for id, unit in ((HOT, "days"), (FROST, "days"), (RAIN, "mm"))
    }
    last_years = dict.fromkeys({row["measurement"] for row in rows}, LAST)
    snapshot = pl.DataFrame(places, schema=towns.TOWN_SCHEMA)
    built = {file.path: file for file in towns.town_files(inputs, info, last_years, snapshot)}
    for path, file in built.items():
        document = json.loads(json.dumps(file.document))
        assert [e.message for e in SCHEMAS[path.split("/")[0]].iter_errors(document)] == [], path
    return built


def listed(built: dict, id: int, measurement: str = HOT, code="AAA") -> list[list]:
    """The stations of a town by name: `[[station, km, metres above], ...]`."""
    document = built[f"town-stations/{code}/1.json"].document
    entries = document["towns"].get(str(id), {}).get(measurement, [])
    return [[document["stations"][index]["id"], *rest] for index, *rest in entries]


FULL = range(1950, LAST + 1)


def test_the_nearest_station_answers_within_the_limits(tmp_path: Path) -> None:
    built = build(
        tmp_path,
        [station("FAR", 60), station("NEAR", 20), station("HIGH", 5, elevation=201)],
        [row for id in ("FAR", "NEAR", "HIGH") for row in values(id, FULL)],
        [town(1)],
    )
    assert listed(built, 1) == [["NEAR", 20, 0]]


@pytest.mark.parametrize(
    ("km", "elevation", "answers"),
    [
        (74.5, 0, True),
        (75.5, 0, False),
        (10, 200, True),
        (10, -200, True),
        (10, 200.4, False),
        (10, None, False),
    ],
)
def test_the_limits_of_distance_and_height(tmp_path: Path, km, elevation, answers) -> None:
    stations = [station("S", km, elevation=elevation), station("OTHER", 150)]
    rows = values("S", FULL) + values("OTHER", FULL)
    built = build(tmp_path, stations, rows, [town(1), town(2, km=150)])
    part = built["towns/AAA.json"].document["towns"]
    assert dict(zip(part["id"], part["part"], strict=True)) == {2: 1, 1: 1}
    assert bool(listed(built, 1)) is answers


def test_a_farther_station_is_listed_only_for_birth_years_the_nearer_lacks(tmp_path) -> None:
    built = build(
        tmp_path,
        [station("A", 1), station("B", 2), station("C", 3)],
        values("A", range(1980, 2026)) + values("B", range(1985, 2026)) + values("C", FULL),
        [town(1)],
    )
    assert [entry[0] for entry in listed(built, 1)] == ["A", "C"]
    births = built["town-stations/AAA/1.json"].document["stations"][0]["records"][HOT]["births"]
    assert births["birth_year"][0] == 1977  # 1980 to 1986 are seven of its ten years
    assert births["birth_year"][-1] == 2006


def test_choices_keep_the_nearest_for_every_birth_year() -> None:
    assert choices([(7, 0b0011), (8, 0b0010), (9, 0b0110), (4, 0b0000)]) == [7, 9]


def test_a_station_over_the_border_answers_and_names_its_country(tmp_path: Path) -> None:
    built = build(tmp_path, [station("S", 55, country="BBB")], values("S", FULL), [town(1)])
    assert built["town-stations/AAA/1.json"].document["stations"][0]["country"] == "BBB"
    assert "towns/BBB.json" not in built  # it has no town


def usable(years) -> dict:
    rows = pl.DataFrame(values("S", years)).with_columns(restricted=False)
    return usable_records(rows, {HOT: LAST}, load_rules(), lifetime.load_rules()).get(HOT, {})


def test_a_record_needs_thirty_values_and_seven_of_the_latest_ten() -> None:
    assert "S" in usable(range(1996, 2026))
    assert "S" not in usable(range(1997, 2026))
    assert "S" in usable(range(1950, 2023))
    assert "S" not in usable(range(1950, 2022))


def test_only_the_record_after_a_gap_of_ten_years_counts() -> None:
    joined = usable([*range(1940, 1960), *range(1969, 2026)])["S"]  # nine missing years
    assert min(joined.values) == 1940
    split = usable([*range(1940, 1960), *range(1970, 2026)])["S"]
    assert min(split.values) == 1970


def test_a_town_goes_to_its_country_by_code_else_by_place(tmp_path: Path) -> None:
    """Kosovo's code is in GeoNames only; a town in no country of the site is left out."""
    built = build(
        tmp_path,
        [station("S", 40)],
        values("S", FULL),
        [town(1), town(2, code="XK"), town(3, km=60), town(4, code="ZZ", longitude=-50.0)],
    )
    assert built["towns/AAA.json"].document["towns"]["id"] == [3, 2, 1]
    assert list(built) == ["town-stations/AAA/1.json", "towns/AAA.json"]


def test_a_part_is_restricted_where_a_record_is_and_the_list_never(tmp_path: Path) -> None:
    rows = values("S", FULL) + values("S", FULL, RAIN, flag="E")
    built = build(tmp_path, [station("S", 1)], rows, [town(1)])
    part = built["town-stations/AAA/1.json"]
    records = part.document["stations"][0]["records"]
    assert (records[HOT]["restricted"], records[RAIN]["restricted"]) == (False, True)
    assert part.restricted == {"gsoy"}
    assert built["towns/AAA.json"].restricted == set()


def test_the_numbers_are_those_of_the_countries_method(tmp_path: Path) -> None:
    built = build(tmp_path, [station("S", 1)], values("S", FULL), [town(1)])
    record = built["town-stations/AAA/1.json"].document["stations"][0]["records"][HOT]
    assert record["first_year"] == 1950 and len(record["values"]) == 76
    given = {row["year"]: round(row["value"], 1) for row in values("S", FULL)}
    assert record["values"] == list(given.values())
    expected = lifetime.comparison(given, LAST, "days", lifetime.load_rules())
    at = record["births"]["birth_year"].index(1975)
    row = next(row for row in expected["births"] if row["birth_year"] == 1975)
    assert {name: column[at] for name, column in record["births"].items()} == row
    assert record["latest"]["value"] == expected["latest"]["value"]


def test_a_large_country_is_cut_into_parts_of_enough_towns(tmp_path, monkeypatch) -> None:
    small = load_rules().__class__(75, 200, 30, 10, part_bytes=1, min_part_towns=3)
    monkeypatch.setattr(towns, "load_rules", lambda: small)
    places = [town(i, km=i / 10) for i in range(1, 10)]
    places += [town(i, km=10 * i - 60) for i in range(20, 24)]  # too far from the station
    built = build(tmp_path, [station("S", 1)], values("S", FULL), places)
    listing = built["towns/AAA.json"].document["towns"]
    parts: dict[int, list[int]] = {}
    for id, part in zip(listing["id"], listing["part"], strict=True):
        parts.setdefault(part, []).append(id)
    # From south to north, along which they lie
    cut = [[1, 2, 3], [4, 5, 6], [7, 8, 9], [20, 21, 22, 23]]
    assert sorted(map(sorted, parts.values())) == cut
    assert list(built["town-stations/AAA/1.json"].document["towns"]) == ["1", "2", "3"]
    assert built["town-stations/AAA/4.json"].document["towns"] == {}
    assert built["town-stations/AAA/4.json"].document["stations"] == []


def test_every_town_has_a_part_so_that_the_request_does_not_name_it(tmp_path: Path) -> None:
    """One town of two with a station: both ask for the same file."""
    built = build(tmp_path, [station("S", 1)], values("S", FULL), [town(1), town(2, km=-150)])
    assert built["towns/AAA.json"].document["towns"]["part"] == [1, 1]
    assert list(built["town-stations/AAA/1.json"].document["towns"]) == ["1"]


def test_towns_of_one_name_and_region_are_told_apart_by_a_larger_one_near(tmp_path) -> None:
    places = [
        town(1, name="Preston", population=50, km=0),
        town(2, name="Preston", population=60, km=-100),
        town(3, name="Preston", population=60, km=-50, region="Elsewhere"),
        town(8, name="Big", population=500, km=10),
        town(9, name="Port", population=100, km=-90),
        town(7, name="Hamlet", population=10, km=1),
    ]
    built = build(tmp_path, [station("S", 1)], values("S", FULL), places)
    assert built["towns/AAA.json"].document["near"] == {"1": "Big", "2": "Port"}


def test_no_station_no_files(tmp_path: Path) -> None:
    assert build(tmp_path, [station("S", 1)], values("S", range(2000, 2026)), [town(1)]) == {}


def test_distances_hold_across_the_180th_meridian() -> None:
    here = pl.DataFrame({"latitude": [0.0], "longitude": [179.9]})
    there = pl.DataFrame({"latitude": [0.0, 0.0], "longitude": [-179.9, 170.0]})
    i, j, km = pairs_within(here, there, 75)
    assert (i.tolist(), j.tolist()) == ([0], [0])
    assert km[0] == pytest.approx(22.26, abs=0.01)


def test_the_snapshot_of_the_repository_is_the_one_its_report_names() -> None:
    folder = files("climate_diary.publish")
    report = json.loads(folder.joinpath("towns.json").read_text("utf-8"))
    data = folder.joinpath("towns.tsv.xz").read_bytes()
    assert hashlib.sha256(data).hexdigest() == report["sha256"]
    listed = read_snapshot()
    assert listed.height == report["towns"]
    assert listed["id"].is_unique().all()
    for name in ("name", "latitude", "longitude", "height", "country", "population"):
        assert listed[name].null_count() == 0, name
    athens = listed.row(by_predicate=pl.col("id") == 264371, named=True)
    assert athens["name"] == "Athens" and athens["region"] == "Attica"
    assert {"el:Αθήνα", "fr:Athènes"} <= set(athens["other_names"].split("|"))
