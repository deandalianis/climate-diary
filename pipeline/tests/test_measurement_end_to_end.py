"""GSOY measurements from the archive to the published set, through every stage.

DP1X, the days with at least 25.4 mm (1 inch) of precipitation, in four made-up stations
of one country; DX70, the days that reach 21.1 °C (70 °F), nearly all of them there; and the
frost-free season, from the dates of FZF5 and FZF0: docs/design/quality-rules.md,
country-yearly-series.md, published-outputs.md, frost-free-season.md.
"""

import csv
import io
import json
from collections.abc import Iterator
from pathlib import Path

import polars as pl
import pytest
from conftest import tar_entry, write_archive
from test_assign_run import COUNTRIES

import climate_diary.assign.run as assign_run
from climate_diary.aggregate.run import run as aggregate
from climate_diary.publish.run import run as publish
from climate_diary.publish.site import series_status
from climate_diary.quality.run import run as quality
from climate_diary.sources.ghcnm.run import run as ghcnm
from climate_diary.sources.gsoy.run import run as gsoy
from climate_diary.trends.run import run as trends

CODE, MEASUREMENT = "DP1X", "days.precipitation_at_least_25.4mm"
ALWAYS, NEARLY_ALWAYS = "DX70", "days.max_at_least_21.1c"
SEASON = "days.frost_free_season"
YEARS = range(1981, 2023)
# Longitude, latitude and the days of an ordinary year; the mean of the four is 11
STATIONS = {
    "SP000000001": (-4.5, 38.5, 5),
    "SP000000002": (-1.0, 38.5, 9),
    "SP000000003": (-4.5, 41.5, 13),
    "SP000000004": (-1.0, 41.5, 17),
}
WETTER_FROM = 2001  # every station has two more days a year from here on
IMPOSSIBLE = ("SP000000001", 1990, 400)  # more days than a year has
NO_AUTUMN_FREEZE = 2010  # in every station, so the season ends with the year
SYNOPTIC = ("SP000000002", 1991)  # summed from synoptic reports, dropped for precipitation


def days(station: str, year: int) -> int:
    if (station, year) == IMPOSSIBLE[:2]:
        return IMPOSSIBLE[2]
    return STATIONS[station][2] + (2 if year >= WETTER_FROM else 0)


def station_file(station: str) -> bytes:
    """A GSOY station file with the two measurements, laid out as NCEI's are."""
    longitude, latitude, _ = STATIONS[station]
    text = io.StringIO()
    writer = csv.writer(text, quoting=csv.QUOTE_ALL, lineterminator="\n")
    place = ["STATION", "DATE", "LATITUDE", "LONGITUDE", "ELEVATION", "NAME"]
    codes = [CODE, ALWAYS, "DT32", "FZF0", "FZF5"]
    writer.writerow([*place, *(name for code in codes for name in (code, f"{code}_ATTRIBUTES"))])
    for year in YEARS:
        flag = "S" if (station, year) == SYNOPTIC else "0"
        name = f"{station[-1]} TOWN, SP"
        value = f"{days(station, year):10d}"
        warm = f"{365 if year < WETTER_FROM else 352:10d}"  # days missing, not cooler ones
        # From 2 April to 31 October, and from 23 March where it is warmer: 213 and 223 days
        spring = ["-0.5", "0,0401" if year < WETTER_FROM else "0,0322"]
        autumn = ["", ""] if year == NO_AUTUMN_FREEZE else ["-1.0", "0,1101"]
        row = [station, year, latitude, longitude, "10.0", name, value, flag, warm, "0"]
        writer.writerow([*row, "        20", "0", *autumn, *spring])
    return text.getvalue().encode()


def monthly_archive(path: Path) -> Path:
    """GHCN-Monthly with one of the stations: the published set takes both station sources."""
    station = "SP000000001"
    longitude, latitude, _ = STATIONS[station]
    lines = [f"{station}{year}TAVG" + f"{1500:5d}  0" * 12 + "\n" for year in YEARS]
    place = f"{station} {latitude:8.4f} {longitude:9.4f} {10:6.1f} {'TOWN':<30}\n"
    stem = "ghcnm.v4.0.1.20261202/ghcnm.tavg.v4.0.1.20261202.qcf"
    return write_archive(
        path,
        [
            tar_entry(f"./{stem}.dat", "".join(lines).encode()),
            tar_entry(f"./{stem}.inv", place.encode()),
        ],
    )


@pytest.fixture(scope="module")
def stages(tmp_path_factory: pytest.TempPathFactory) -> Iterator[tuple[Path, Path]]:
    """The folder of the stages' outputs and the published set."""
    root = tmp_path_factory.mktemp("end-to-end")
    archive = write_archive(
        root / "gsoy-latest.tar.gz",
        [tar_entry(f"{station}.csv", station_file(station)) for station in STATIONS],
    )
    out = root / "out"
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(
            assign_run, "load_countries", lambda cache_dir, offline=False: (COUNTRIES, [], {})
        )
        gsoy(out_dir=out, archive=archive)
        ghcnm(out_dir=out, archive=monthly_archive(root / "ghcnm.tar.gz"))
        assign_run.run(out_dir=out, cache_dir=root / "cache")
        for source in ("gsoy", "ghcnm"):
            quality(out, source=source)
            aggregate(out, source=source)
            trends(out, source=source)
        publish(out, root / "publish", version="2026.11.28")
    yield out, root / "publish" / "2026.11.28"


def read(stages: tuple[Path, Path], path: str) -> dict:
    return json.loads((stages[1] / path).read_text("utf-8"))


def test_the_quality_rules_judge_it(stages: tuple[Path, Path]) -> None:
    table = pl.read_parquet(stages[0] / "gsoy-quality.parquet")
    rejected = table.filter((pl.col("measurement") == MEASUREMENT) & (pl.col("quality") != "used"))
    assert rejected.select("station", "year", "value", "quality").sort("station").rows() == [
        (*IMPOSSIBLE, "out_of_bounds"),
        (*SYNOPTIC, 9, "synoptic_source"),
    ]


def test_the_published_set_describes_it(stages: tuple[Path, Path]) -> None:
    paths = {file["path"] for file in read(stages, "manifest.json")["files"]}
    assert {
        f"map/{MEASUREMENT}.json",
        "series/ESP.json",
        f"stations/ESP/{MEASUREMENT}/1981.json",
        f"station-counts/{MEASUREMENT}.json",
    } <= paths
    described = read(stages, "measurements.json")[MEASUREMENT]
    assert described["name"] == "Days with 25.4 mm of precipitation or more"
    assert (described["unit"], described["anomaly_unit"]) == ("days", "days")
    assert described["map"] is True
    assert described["sources"] == ["gsoy"]


def test_the_country_series_is_right(stages: tuple[Path, Path]) -> None:
    index = read(stages, "countries.json")["ESP"]["measurements"][MEASUREMENT]
    assert (index["status"], index["shown_years"]) == ("shown", 42)
    series = read(stages, "series/ESP.json")["measurements"][MEASUREMENT]
    assert series["unit"] == "days"
    by_year = dict(zip(YEARS, zip(series["value"], series["anomaly"], strict=True), strict=True))
    # Ten years of 1991-2020 lie before the step of two days, twenty after it. The boxes in
    # the south weigh a little more than the wetter ones in the north: under 11 days.
    assert by_year[1995] == (10.9, -1.3)
    assert by_year[2010] == (12.9, 0.7)
    # The rejected values are missing, and the other stations' own normals fill the gap
    assert by_year[1990] == by_year[1991] == by_year[1995]
    assert series["stations"][1989 - YEARS[0] : 1993 - YEARS[0]] == [4, 3, 3, 4]


def test_the_map_file_holds_it(stages: tuple[Path, Path]) -> None:
    coloured = read(stages, f"map/{MEASUREMENT}.json")
    assert coloured["unit"] == "days"
    assert list(coloured["countries"]) == ["ESP"]
    assert coloured["countries"]["ESP"]["anomaly"][-1] == 0.7


def test_a_threshold_reached_nearly_every_day_is_not_shown(stages: tuple[Path, Path]) -> None:
    index = read(stages, "countries.json")["ESP"]["measurements"][NEARLY_ALWAYS]
    assert (index["status"], index["shown_years"]) == ("not_applicable", 0)
    series = read(stages, "series/ESP.json")["measurements"][NEARLY_ALWAYS]
    assert set(series["reason"]) == {"threshold reached nearly every day"}
    assert read(stages, f"map/{NEARLY_ALWAYS}.json")["countries"] == {}


def test_the_frost_free_season_is_published(stages: tuple[Path, Path]) -> None:
    described = read(stages, "measurements.json")[SEASON]
    assert described["name"] == "Frost-free days in a row around summer"
    assert (described["unit"], described["anomaly_unit"]) == ("days", "days")
    assert (described["map"], described["sources"]) == (True, ["gsoy"])
    index = read(stages, "countries.json")["ESP"]["measurements"][SEASON]
    assert (index["status"], index["shown_years"]) == ("shown", 42)
    series = read(stages, "series/ESP.json")["measurements"][SEASON]
    by_year = dict(zip(YEARS, series["value"], strict=True))
    assert (by_year[1995], by_year[2009]) == (213, 223)
    assert by_year[NO_AUTUMN_FREEZE] == 284  # 23 March to 31 December: a value, not a gap
    assert list(read(stages, f"map/{SEASON}.json")["countries"]) == ["ESP"]


def test_a_season_cut_off_most_years_does_not_apply() -> None:
    reason = "most years have no freeze before or after summer"
    rows = pl.DataFrame(
        {"stations": [3] * 2, "shown": [False] * 2, "reason": [reason] * 2, "normal": [330.0] * 2}
    )
    assert series_status(rows) == "not_applicable"
