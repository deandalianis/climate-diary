"""The boundary build: Natural Earth's ISO view with its blank areas filled by the agreed rule.

The features here are small squares standing in for Natural Earth's; the rule is in
docs/design/station-inventory.md.
"""

from pathlib import Path

import pytest
from shapely.geometry import Point, box

from climate_diary.assign.boundaries import (
    BuildError,
    Feature,
    build_boundaries,
    read_boundaries,
    write_boundaries,
)


def iso_feature(iso3: str, iso2: str, name: str, geometry, **fields: object) -> Feature:
    return Feature(
        {
            "ISO_A3_EH": iso3,
            "ISO_A2_EH": iso2,
            "NAME_EN": name,
            "NAME_LONG": name,
            "FIPS_10": "-99",
            **fields,
        },
        geometry,
    )


def default_feature(adm0: str, iso3: str, geometry) -> Feature:
    return Feature({"ADM0_A3": adm0, "ISO_A3_EH": iso3}, geometry)


# A row of 1° squares along the equator, one per country, and the pieces the ISO view
# leaves blank between them. 1° x 1° at the equator is about 12,300 km².
IND = box(0, 0, 1, 1)
CHN = box(1, 0, 2, 1)
RUS = box(2, 0, 3, 1)
UKR = box(3, 0, 4, 1)
ISR = box(4, 0, 5, 1)
SYR = box(5, 0, 6, 1)
MAR = box(6, 0, 7, 1)
ESH = box(7, 0, 8, 1)
CYP = box(8, 0, 9, 1)
EGY = box(9, 0, 10, 1)
PSE = box(4, -1, 5, 0)  # south of Israel

KASHMIR = box(0, 1, 1, 2)  # India's in the default file
CRIMEA = box(3, 1, 4, 2)  # Russia's in the default file, Ukraine's in the Ukraine view
KURILS = box(2, 1, 3, 2)  # Russia's in both
GOLAN = box(5, 1, 6, 2)  # Israel's in the default file, borders Syria
EAST_JERUSALEM = box(4.4, -1.2, 4.6, -1)  # Israel's in the default file, borders Palestine
AKROTIRI = box(8, 1, 9, 2)  # no ISO code in the default file
BIR_TAWIL = box(9, 1, 10, 2)  # no country
MOROCCAN_SAHARA = box(7, 1, 8, 2)  # Morocco's in the ISO view

ISO_VIEW = [
    iso_feature("IND", "IN", "India", IND, FIPS_10="IN"),
    iso_feature("CHN", "CN", "China", CHN, FIPS_10="CH"),
    iso_feature("RUS", "RU", "Russia", RUS, FIPS_10="RS"),
    iso_feature("UKR", "UA", "Ukraine", UKR, FIPS_10="UP"),
    iso_feature("ISR", "IL", "Israel", ISR, FIPS_10="IS"),
    iso_feature("SYR", "SY", "Syria", SYR, FIPS_10="SY"),
    iso_feature("MAR", "MA", "Morocco", MAR.union(MOROCCAN_SAHARA), FIPS_10="MO"),
    iso_feature("ESH", "EH", "Western Sahara", ESH, FIPS_10="WI"),
    iso_feature("CYP", "CY", "Cyprus", CYP, FIPS_10="CY"),
    iso_feature("EGY", "EG", "Egypt", EGY, FIPS_10="EG"),
    iso_feature("PSE", "PS", "Palestine", PSE),
]
DEFAULT_VIEW = [
    default_feature("IND", "IND", IND.union(KASHMIR)),
    default_feature("CHN", "CHN", CHN),
    default_feature("RUS", "RUS", RUS.union(CRIMEA).union(KURILS)),
    default_feature("UKR", "UKR", UKR),
    default_feature("ISR", "ISR", ISR.union(GOLAN).union(EAST_JERUSALEM)),
    default_feature("SYR", "SYR", SYR),
    default_feature("MAR", "MAR", MAR.union(MOROCCAN_SAHARA)),
    default_feature("SAH", "ESH", ESH),
    default_feature("CYP", "CYP", CYP),
    default_feature("WSB", "-99", AKROTIRI),
    default_feature("EGY", "EGY", EGY),
    default_feature("BRT", "-99", BIR_TAWIL),
    default_feature("PSX", "PSE", PSE),
]
UKRAINE_VIEW = [
    Feature({"ADM0_A3": "UKR"}, UKR.union(CRIMEA)),
    Feature({"ADM0_A3": "SAH"}, ESH.union(MOROCCAN_SAHARA)),
]


WITHOUT_EGYPT = [f for f in ISO_VIEW if f.fields["ISO_A3_EH"] != "EGY"]


def build(iso=ISO_VIEW, default=DEFAULT_VIEW, ukraine=UKRAINE_VIEW):
    return build_boundaries(iso, default, ukraine)


def country_at(countries, x: float, y: float) -> str | None:
    hits = [country.iso3 for country in countries if country.geometry.contains(Point(x, y))]
    assert len(hits) <= 1, hits
    return hits[0] if hits else None


def test_one_country_per_iso_code_with_codes_and_names_from_the_iso_view() -> None:
    countries, _ = build()
    assert [(c.iso3, c.iso2, c.name, c.fips) for c in countries[:3]] == [
        ("IND", "IN", "India", "IN"),
        ("CHN", "CN", "China", "CH"),
        ("RUS", "RU", "Russia", "RS"),
    ]
    assert len(countries) == len(ISO_VIEW)


def test_blank_areas_go_to_the_administering_country() -> None:
    countries, _ = build()
    assert country_at(countries, 0.5, 1.5) == "IND"  # Kashmir
    assert country_at(countries, 2.5, 1.5) == "RUS"  # Kurils


def test_crimea_goes_to_ukraine_and_golan_to_syria() -> None:
    countries, _ = build()
    assert country_at(countries, 3.5, 1.5) == "UKR"
    assert country_at(countries, 5.5, 1.5) == "SYR"


def test_east_jerusalem_goes_to_palestine() -> None:
    countries, _ = build()
    assert country_at(countries, 4.5, -1.1) == "PSE"


def test_a_blank_part_of_israel_bordering_neither_neighbour_fails_the_build() -> None:
    stray = box(4.2, 3, 4.3, 3.1)  # north of Israel, away from Syria and Palestine
    default = [
        default_feature("ISR", "ISR", ISR.union(GOLAN).union(stray))
        if f.fields["ADM0_A3"] == "ISR"
        else f
        for f in DEFAULT_VIEW
    ]
    with pytest.raises(BuildError, match="borders neither"):
        build(default=default)


def test_western_sahara_is_the_whole_territory() -> None:
    countries, _ = build()
    assert country_at(countries, 7.5, 1.5) == "ESH"
    assert country_at(countries, 6.5, 0.5) == "MAR"


def test_areas_without_an_iso_code_follow_the_listed_owner_or_stay_blank() -> None:
    countries, _ = build()
    assert country_at(countries, 8.5, 1.5) == "CYP"  # Akrotiri
    assert country_at(countries, 9.5, 1.5) is None  # Bir Tawil


def test_every_filled_piece_is_logged_with_its_owner_and_area() -> None:
    _, pieces = build()
    by_feature = {(p["feature"], p["owner"]): p["km2"] for p in pieces}
    assert set(by_feature) == {
        ("IND", "IND"),
        ("RUS", "UKR"),
        ("RUS", "RUS"),
        ("ISR", "SYR"),
        ("ISR", "PSE"),
        ("MAR", "ESH"),
        ("WSB", "CYP"),
        ("BRT", None),
    }
    assert 12_000 < by_feature[("RUS", "UKR")] < 12_700


def test_a_blank_piece_without_a_rule_fails_the_build() -> None:
    unknown = default_feature("XYZ", "-99", box(0, 5, 1, 6))
    with pytest.raises(BuildError, match="XYZ"):
        build(default=[*DEFAULT_VIEW, unknown])


def test_slivers_are_left_blank() -> None:
    sliver = default_feature("XYZ", "-99", box(0, 5, 0.0001, 5.0001))  # about 0.0001 km²
    countries, pieces = build(default=[*DEFAULT_VIEW, sliver])
    assert country_at(countries, 0.00005, 5.00005) is None
    assert "XYZ" not in {p["feature"] for p in pieces}


@pytest.mark.parametrize(("field", "cyprus"), [("ISO_A3_EH", "CYP"), ("ISO_A2_EH", "CY")])
def test_missing_or_repeated_codes_fail_the_build(field: str, cyprus: str) -> None:
    broken = [*WITHOUT_EGYPT, iso_feature("EGY", "EG", "Egypt", EGY, **{field: "-99"})]
    with pytest.raises(BuildError, match=field):
        build(iso=broken)
    repeated = [*WITHOUT_EGYPT, iso_feature("EGY", "EG", "Egypt", EGY, **{field: cyprus})]
    with pytest.raises(BuildError, match=field):
        build(iso=repeated)


def test_svalbard_and_jan_mayen_takes_its_long_name() -> None:
    sjm = Feature(
        {
            "ISO_A3_EH": "SJM",
            "ISO_A2_EH": "SJ",
            "NAME_EN": "Jan Mayen",
            "NAME_LONG": "Svalbard and Jan Mayen",
            "FIPS_10": "JN",
        },
        box(20, 70, 21, 71),
    )
    countries, _ = build(iso=[*ISO_VIEW, sjm])
    assert countries[-1].name == "Svalbard and Jan Mayen"


def test_boundaries_survive_a_round_trip_through_geojson(tmp_path: Path) -> None:
    countries, _ = build()
    path = write_boundaries(countries, tmp_path / "boundaries.geojson")
    again = read_boundaries(path)
    assert [(c.iso3, c.iso2, c.name, c.fips) for c in again] == [
        (c.iso3, c.iso2, c.name, c.fips) for c in countries
    ]
    assert all(a.geometry.equals(b.geometry) for a, b in zip(again, countries, strict=True))
