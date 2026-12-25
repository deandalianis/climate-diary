"""The station files of the published set (docs/design/stations.md)."""

import json
from datetime import UTC, datetime
from pathlib import Path

import polars as pl
import pytest
from publish_fixtures import write_stage_outputs

from climate_diary.publish import stations
from climate_diary.publish.run import run


@pytest.fixture(scope="module")
def stage(tmp_path_factory: pytest.TempPathFactory) -> Path:
    return write_stage_outputs(tmp_path_factory.mktemp("stages") / "out")


@pytest.fixture(scope="module")
def published(stage: Path, tmp_path_factory: pytest.TempPathFactory) -> Path:
    out = tmp_path_factory.mktemp("publish")
    run(stage, out, now=lambda: datetime(2026, 12, 3, tzinfo=UTC))
    return out / "2026.11.28"


def read(folder: Path, path: str) -> dict:
    return json.loads((folder / path).read_text("utf-8"))


def terms(folder: Path, path: str) -> dict:
    return next(f for f in read(folder, "manifest.json")["files"] if f["path"] == path)


def test_a_country_lists_each_of_its_stations_once(published: Path) -> None:
    big = read(published, "stations/BIG.json")
    listed = big["stations"]
    assert listed["id"] == ["B1", "B2", "B3"]
    assert listed["name"] == ["BIG CITY", "BIG HILL", "BIG BAY"]  # GSOY's, not GHCN-Monthly's
    assert listed["elevation"] == [340.5, None, 0.0]
    assert (listed["first_year"][0], listed["last_year"][0], listed["years"][0]) == (1961, 2020, 60)
    assert len(listed["id"]) == read(published, "countries.json")["BIG"]["stations"]


def test_a_country_without_stations_has_no_file(published: Path) -> None:
    assert not (published / "stations/NON.json").exists()


def test_a_series_without_enough_data_keeps_its_stations(published: Path) -> None:
    measurement = "degree_days.heating"
    series = read(published, "countries.json")["BIG"]["measurements"][measurement]
    assert series["status"] == "not_enough_data"
    big = read(published, "stations/BIG.json")
    bit = 1 << [m["id"] for m in big["measurements"]].index(measurement)
    assert any(measured & bit for measured in big["stations"]["measured"])


def test_values_are_those_of_the_series_source(published: Path) -> None:
    sources = {
        code: {
            m["id"]: m["source"] for m in read(published, f"stations/{code}.json")["measurements"]
        }
        for code in ("BIG", "SML")
    }
    assert sources["BIG"]["temperature.mean"] == "ghcnm"
    assert sources["BIG"]["precipitation.total"] == "gsoy"
    # GHCN-Monthly is too short for Small's page series, so GSOY stands in
    assert sources["SML"]["temperature.mean"] == "gsoy"
    big = read(published, "stations/BIG/temperature.mean/1961.json")
    assert big["source"] == "ghcnm"
    assert big["values"][0][0] == 10.51  # GHCN-Monthly's B1; GSOY has 10.01


def test_measured_says_which_measurements_a_station_has(published: Path) -> None:
    small = read(published, "stations/SML.json")
    ids = [m["id"] for m in small["measurements"]]
    assert small["stations"]["measured"] == [(1 << len(ids)) - 1]
    assert "snowfall.total" not in ids  # it has no map


def test_a_dropped_value_is_no_value(published: Path) -> None:
    small = read(published, "stations/SML/temperature.mean/1961.json")
    assert small["last_year"] == 2020  # 2021 was out of bounds
    assert read(published, "stations/SML.json")["stations"]["last_year"] == [2020]


def test_restricted_values_mark_the_file_and_the_station(published: Path) -> None:
    path = "stations/BIG/precipitation.total/1961.json"
    assert read(published, path)["restricted"] == [0]
    entry = terms(published, path)
    assert entry["restricted"] == ["gsoy"]
    assert entry["commercial_use"] is False
    assert "ecad" in entry["licences"]
    free = "stations/BIG/temperature.mean/1961.json"
    assert read(published, free)["restricted"] == []
    assert terms(published, free)["restricted"] == []
    for path in ("stations/BIG.json", "station-counts/precipitation.total.json"):
        assert terms(published, path)["restricted"] == []


def test_counts_agree_with_the_values(published: Path) -> None:
    counts = read(published, "station-counts/temperature.mean.json")
    assert counts["countries"]["BIG"]["stations"] == 3
    assert counts["countries"]["BIG"]["reported"] == [3] * 60
    assert set(counts["countries"]) == {"BIG", "SML"}


def test_every_value_file_is_listed_by_its_country(published: Path) -> None:
    listed = {
        stations.values_path(code, m["id"], first)
        for code in ("BIG", "SML")
        for m in read(published, f"stations/{code}.json")["measurements"]
        for first, _ in m["files"]
    }
    on_disk = {
        p.relative_to(published).as_posix() for p in (published / "stations").rglob("*/*/*.json")
    }
    assert listed == on_disk


def _years(first: int, last: int, stations_each: int) -> pl.DataFrame:
    return pl.DataFrame(
        [(i, y) for y in range(first, last + 1) for i in range(stations_each)],
        schema={"index": pl.Int64, "year": pl.Int16},
        orient="row",
    )


@pytest.mark.parametrize(
    ("limit", "starts"),
    [(1000, [1985]), (20, [1985, 1991, 2001]), (10, [1985, 1986, 1991, 1996, 2001])],
)
def test_many_values_are_cut_into_runs_of_years(limit: int, starts: list[int]) -> None:
    rows = _years(1985, 2003, 2)
    parts = list(stations.cut(rows, limit))
    assert [part["year"].min() for part in parts] == starts
    assert sum(part.height for part in parts) == rows.height


def test_a_gap_stays_a_gap_and_values_start_at_the_first_year() -> None:
    from climate_diary.publish.site import MeasurementInfo

    info = MeasurementInfo("x.y", "X", "mm", None, 1, None, 1, ("gsoy",), "ratio", True)
    rows = pl.DataFrame(
        {
            "index": [4, 4, 7],
            "year": [1990, 1992, 1991],
            "value": [1.5, 2.5, 3.0],
            "restricted": [False, False, True],
        }
    )
    document = stations._values_document("BIG", info, "gsoy", rows)
    assert document["stations"] == [4, 7]
    assert document["first_years"] == [1990, 1991]
    assert document["values"] == [[1.5, None, 2.5], [3.0]]
    assert document["restricted"] == [7]
