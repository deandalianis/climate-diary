"""The station rule on real places, against Natural Earth cut down to boxes around them.

The cases are the ones docs/research/boundaries.md names, with the coordinates their GSOY
files publish. tests/fixtures/boundaries/make_places.py makes the fixture.
"""

from pathlib import Path

import polars as pl
import pytest

from climate_diary.assign.boundaries import read_boundaries
from climate_diary.assign.run import inventory_report
from climate_diary.assign.stations import STATION_COLUMNS, assign_stations

PLACES = read_boundaries(Path(__file__).parent / "fixtures" / "boundaries" / "places.geojson")

# station, name, published latitude and longitude, country of the ID's FIPS prefix
STATIONS = [
    ("SP000008416", "VALENCIA, SP", 39.4806, 0.3664, "ESP"),
    ("ROE00100903", "DROBETA TURNU SEVERIN, RO", 44.6331, 22.6331, "ROU"),
    ("SV000001008", "SVALBARD AIRPORT, SV", 78.25, 15.4667, "SJM"),
    ("NOE00134778", "NY ALESUND, NO", 78.923, 11.9331, "NOR"),
    ("UKE00105880", "JERSEY AIRPORT, UK", 49.2167, -2.2, "GBR"),
    ("BOM00026701", "BALTIJSK, BO", 54.65, 19.9, "BLR"),
    ("NLE00155454", "P11 B, NL", 52.3667, 3.35, "NLD"),
    ("NLE00101879", "PETTEN, NL", 52.7667, 4.65, "NLD"),
    ("UPM00033946", "SIMFEROPOL, UP", 44.7, 34.1331, "UKR"),
    ("IN008010200", "SRINAGAR, IN", 34.083, 74.833, "IND"),
    ("RQC00664614", "HUMACAO NATURAL RESERVE, PR US", 18.1505, -65.7719, "PRI"),
    ("XXX00000001", "NO COORDINATES", None, None, "ESP"),
]


@pytest.fixture(scope="module")
def assigned() -> pl.DataFrame:
    rows = [
        {
            "source": "gsoy",
            "station": station,
            "name": name,
            "latitude": latitude,
            "longitude": longitude,
            "elevation": None,
            "source_country_code": station[:2],
            "source_country_iso3": iso3,
        }
        for station, name, latitude, longitude, iso3 in STATIONS
    ]
    return assign_stations(pl.DataFrame(rows, schema=STATION_COLUMNS), PLACES)


def row(assigned: pl.DataFrame, station: str) -> dict[str, object]:
    return assigned.filter(pl.col("station") == station).row(0, named=True)


def test_inside_a_country(assigned: pl.DataFrame) -> None:
    valencia = row(assigned, "SP000008416")
    assert (valencia["country_iso3"], valencia["country_iso2"]) == ("ESP", "ES")
    assert valencia["country_name"] == "Spain"
    assert valencia["distance_km"] == 0


def test_a_flipped_longitude_is_corrected(assigned: pl.DataFrame) -> None:
    # Published in the Mediterranean, 58 km off Valencia.
    valencia = row(assigned, "SP000008416")
    assert valencia["coordinates_corrected"] == "longitude"
    assert valencia["longitude"] == -0.3664
    assert valencia["published_longitude"] == 0.3664


def test_a_station_on_a_border_follows_its_coordinates(assigned: pl.DataFrame) -> None:
    # Romanian ID, 360 m inside Serbia: border precision, not corrected.
    drobeta = row(assigned, "ROE00100903")
    assert drobeta["country_iso3"] == "SRB"
    assert drobeta["coordinates_corrected"] is None
    assert drobeta["source_country_km"] == pytest.approx(0.36, abs=0.02)


def test_a_coastal_station_just_outside_gets_the_nearest_country(assigned: pl.DataFrame) -> None:
    petten = row(assigned, "NLE00101879")
    assert petten["country_iso3"] == "NLD"
    assert petten["distance_km"] == pytest.approx(0.69, abs=0.01)
    assert petten["offshore"] is False


def test_an_offshore_platform_is_flagged(assigned: pl.DataFrame) -> None:
    platform = row(assigned, "NLE00155454")
    assert platform["country_iso3"] == "NLD"
    assert platform["offshore"] is True
    assert platform["distance_km"] == pytest.approx(61.90, abs=0.01)  # to the Hook of Holland


@pytest.mark.parametrize(
    ("station", "iso3", "iso2", "name"),
    [
        ("SV000001008", "SJM", "SJ", "Svalbard and Jan Mayen"),
        ("NOE00134778", "SJM", "SJ", "Svalbard and Jan Mayen"),
        ("UKE00105880", "JEY", "JE", "Jersey"),
        ("RQC00664614", "PRI", "PR", "Puerto Rico"),
    ],
)
def test_territories_are_their_own_countries(
    assigned: pl.DataFrame, station: str, iso3: str, iso2: str, name: str
) -> None:
    territory = row(assigned, station)
    assert (territory["country_iso3"], territory["country_iso2"]) == (iso3, iso2)
    assert territory["country_name"] == name


@pytest.mark.parametrize(
    ("station", "iso3"),
    [
        ("UPM00033946", "UKR"),  # Simferopol, Crimea: the UN has ruled
        ("IN008010200", "IND"),  # Srinagar, Kashmir: the administering country
    ],
)
def test_disputed_areas_as_decided(assigned: pl.DataFrame, station: str, iso3: str) -> None:
    assert row(assigned, station)["country_iso3"] == iso3


def test_a_wrong_prefix_does_not_move_a_station(assigned: pl.DataFrame) -> None:
    baltijsk = row(assigned, "BOM00026701")  # Kaliningrad, with Belarus's prefix
    assert baltijsk["country_iso3"] == "RUS"
    assert baltijsk["coordinates_corrected"] is None


def test_a_station_without_coordinates_is_reported(assigned: pl.DataFrame) -> None:
    missing = row(assigned, "XXX00000001")
    assert missing["country_iso3"] is None
    assert missing["unassigned_reason"] == "no coordinates"


def test_the_report_lists_unassigned_corrected_offshore_and_review(
    assigned: pl.DataFrame,
) -> None:
    inventory = assigned.with_columns(
        pl.lit(None, pl.Int16).alias("first_year"), pl.lit(None, pl.Int16).alias("last_year")
    )
    report = inventory_report(inventory, PLACES)
    assert report["counts"] == {
        "stations": 12,
        "inside": 8,
        "within_25_km": 2,  # Petten, Svalbard Airport
        "offshore": 1,
        "unassigned": 1,
        "coordinates_corrected": 1,
        "review": 3,
        "countries": len(PLACES),
        "countries_with_stations": 9,
    }
    assert report["unassigned"] == [
        {
            "source": "gsoy",
            "station": "XXX00000001",
            "name": "NO COORDINATES",
            "reason": "no coordinates",
        }
    ]
    assert [r["station"] for r in report["coordinates_corrected"]] == ["SP000008416"]
    assert report["coordinates_corrected"][0]["published"] == [39.4806, 0.3664]
    assert [r["station"] for r in report["offshore"]] == ["NLE00155454"]
    # More than 25 km from the ID's country: Svalbard and Jersey (territories the prefix
    # does not separate) and Baltijsk (wrong prefix). Drobeta is border precision.
    assert {r["station"] for r in report["review"]} == {"NOE00134778", "UKE00105880", "BOM00026701"}
