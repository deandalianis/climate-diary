"""The station rule on synthetic countries. Real places are in test_assign_places.py."""

import math

import polars as pl
import pytest
from shapely.geometry import box

from climate_diary.assign.boundaries import Country
from climate_diary.assign.stations import STATION_COLUMNS, assign_stations

# Squares near the equator, where 0.1° is about 11 km.
COUNTRIES = [
    Country("AAA", "AA", "Aland", "AA", box(1, 1, 2, 2)),
    Country("BBB", "BB", "Bland", "BB", box(2, 1, 3, 2)),  # shares the edge x = 2 with AAA
    Country("CCC", "CC", "Cland", "CC", box(-2, 1, -1, 2)),  # AAA mirrored in longitude
    Country("DDD", "DD", "Dland", "DD", box(179.5, 1, 180, 2)),  # east of the 180th meridian
    Country("EEE", "EE", "Eland", "EE", box(-180, 5, -179.5, 6)),  # west of it
    Country("ATA", "AQ", "Antarctica", "AY", box(-10, -80, 10, -70)),
    # At 60° N a degree of longitude is half a degree of latitude on the ground.
    Country("FFF", "FF", "Fland", "FF", box(10.4, 59.5, 11, 60.5)),  # 0.4° east of (10, 60)
    Country("GGG", "GG", "Gland", "GG", box(9.5, 60.3, 10.5, 61)),  # 0.3° north of it
]


def station(
    station: str,
    latitude: float | None,
    longitude: float | None,
    source_iso3: str | None = None,
) -> dict[str, object]:
    return {
        "source": "test",
        "station": station,
        "name": station.lower(),
        "latitude": latitude,
        "longitude": longitude,
        "elevation": 10.0,
        "source_country_code": None if source_iso3 is None else source_iso3[:2],
        "source_country_iso3": source_iso3,
    }


def assign(*rows: dict[str, object]) -> dict[str, dict[str, object]]:
    table = pl.DataFrame(list(rows), schema=STATION_COLUMNS)
    result = assign_stations(table, COUNTRIES)
    return {row["station"]: row for row in result.iter_rows(named=True)}


def test_a_station_inside_a_country_gets_that_country() -> None:
    row = assign(station("S1", 1.5, 1.5, "AAA"))["S1"]
    assert (row["country_iso3"], row["country_iso2"], row["country_name"]) == ("AAA", "AA", "Aland")
    assert row["distance_km"] == 0
    assert row["offshore"] is False
    assert row["coordinates_corrected"] is None
    assert row["unassigned_reason"] is None
    assert (row["latitude"], row["longitude"]) == (1.5, 1.5)
    assert (row["published_latitude"], row["published_longitude"]) == (1.5, 1.5)


def test_a_station_just_off_the_coast_gets_the_nearest_country() -> None:
    row = assign(station("S1", 1.5, 3.05, "BBB"))["S1"]  # about 5.6 km east of BBB
    assert row["country_iso3"] == "BBB"
    assert row["distance_km"] == pytest.approx(5.57, abs=0.05)
    assert row["offshore"] is False


def test_a_station_far_out_is_flagged_offshore() -> None:
    row = assign(station("S1", 1.5, 3.5, "BBB"))["S1"]  # about 56 km out
    assert row["country_iso3"] == "BBB"
    assert row["offshore"] is True
    assert row["distance_km"] > 25


def test_the_nearest_country_is_found_by_geodesic_distance() -> None:
    # GGG is nearer in degrees, FFF on the ground (22 km against 33 km).
    row = assign(station("S1", 60.0, 10.0))["S1"]
    assert row["country_iso3"] == "FFF"
    assert row["distance_km"] == pytest.approx(22.3, abs=0.2)


def test_a_point_on_a_shared_border_takes_the_first_country() -> None:
    assert assign(station("S1", 1.5, 2.0))["S1"]["country_iso3"] == "AAA"


def test_a_flipped_longitude_is_corrected_when_the_source_country_proves_it() -> None:
    # Published in CCC, but the ID says AAA and -lon lies inside AAA.
    row = assign(station("S1", 1.5, -1.5, "AAA"))["S1"]
    assert row["country_iso3"] == "AAA"
    assert row["coordinates_corrected"] == "longitude"
    assert (row["latitude"], row["longitude"]) == (1.5, 1.5)
    assert (row["published_latitude"], row["published_longitude"]) == (1.5, -1.5)


def test_a_flipped_latitude_is_corrected() -> None:
    row = assign(station("S1", -1.5, 1.5, "AAA"))["S1"]
    assert row["coordinates_corrected"] == "latitude"
    assert row["latitude"] == 1.5


def test_no_correction_within_25_km_of_the_source_country() -> None:
    # Just across the border in BBB, with AAA's ID: border precision, not a sign error.
    row = assign(station("S1", 1.5, 2.1, "AAA"))["S1"]
    assert row["country_iso3"] == "BBB"
    assert row["coordinates_corrected"] is None
    assert row["source_country_km"] == pytest.approx(11.1, abs=0.1)


def test_no_correction_when_the_flipped_point_is_not_in_the_source_country() -> None:
    row = assign(station("S1", 1.5, -1.5, "BBB"))["S1"]
    assert row["country_iso3"] == "CCC"
    assert row["coordinates_corrected"] is None
    assert row["source_country_km"] > 25


def test_antarctic_stations_are_never_flipped() -> None:
    row = assign(station("S1", -75.0, -5.0, "ATA"))["S1"]
    assert row["coordinates_corrected"] is None
    assert row["longitude"] == -5.0


def test_a_station_without_a_source_country_is_assigned_without_the_check() -> None:
    row = assign(station("S1", 1.5, -1.5))["S1"]
    assert row["country_iso3"] == "CCC"
    assert row["source_country_km"] is None


@pytest.mark.parametrize(
    ("latitude", "longitude"), [(None, 1.5), (1.5, None), (None, None), (math.nan, 1.5)]
)
def test_a_station_without_coordinates_is_not_assigned(
    latitude: float | None, longitude: float | None
) -> None:
    row = assign(station("S1", latitude, longitude, "AAA"))["S1"]
    assert row["country_iso3"] is None
    assert row["unassigned_reason"] == "no coordinates"
    assert row["offshore"] is False
    assert row["distance_km"] is None


def test_the_nearest_country_can_be_across_the_180th_meridian() -> None:
    # At -179.9 the nearest land is DDD, 0.1° away across the meridian, not EEE.
    row = assign(station("S1", 1.5, -179.9))["S1"]
    assert row["country_iso3"] == "DDD"
    assert row["distance_km"] == pytest.approx(11.1, abs=0.1)


def test_the_table_keeps_every_station_in_order() -> None:
    rows = assign(station("S2", 1.5, 1.5), station("S1", None, None), station("S3", 1.5, 2.5))
    assert list(rows) == ["S2", "S1", "S3"]
