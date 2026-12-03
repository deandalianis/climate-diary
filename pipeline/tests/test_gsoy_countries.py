import pytest
from shapely.geometry import box

from climate_diary.assign.boundaries import Country
from climate_diary.sources.gsoy.countries import UnknownPrefix, fips_to_iso3, source_countries

SQUARE = box(0, 0, 1, 1)
COUNTRIES = [
    Country("NOR", "NO", "Norway", "NO", SQUARE),
    Country("SJM", "SJ", "Svalbard and Jan Mayen", "JN", SQUARE),
    Country("SXM", "SX", "Sint Maarten", "NT", SQUARE),
    Country("CUW", "CW", "Curaçao", "NT", SQUARE),
    Country("ISR", "IL", "Israel", None, SQUARE),
    Country("UMI", "UM", "United States Minor Outlying Islands", None, SQUARE),
    Country("ATF", "TF", "French Southern and Antarctic Lands", "FS", SQUARE),
]


def test_natural_earth_codes_and_the_listed_extras() -> None:
    lookup = fips_to_iso3(COUNTRIES)
    assert lookup["NO"] == "NOR"
    assert lookup["JN"] == "SJM"
    assert lookup["SV"] == "SJM"  # Svalbard: not in Natural Earth, listed in fips.json
    assert lookup["IS"] == "ISR"
    assert lookup["WQ"] == "UMI"


def test_a_code_natural_earth_gives_two_countries_is_not_guessed() -> None:
    assert "NT" not in fips_to_iso3(COUNTRIES)


def test_stations_get_their_prefix_and_its_iso_code() -> None:
    assert source_countries(["NOM00001001", "SV000001008"], COUNTRIES) == [
        ("NO", "NOR"),
        ("SV", "SJM"),
    ]


def test_an_unknown_prefix_fails_and_names_an_example() -> None:
    with pytest.raises(UnknownPrefix, match=r"NT, XX \(for example NTM00000001, XX000000001\)"):
        source_countries(["NOM00001001", "XX000000001", "NTM00000001"], COUNTRIES)
