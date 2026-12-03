from climate_diary.headline import headline_source, series_source, station_order
from climate_diary.sources import STATION_SOURCES


def test_mean_temperature_comes_from_ghcnm_with_gsoy_as_comparison() -> None:
    assert station_order("temperature.mean") == ("ghcnm", "gsoy")


def test_every_other_measurement_comes_from_gsoy_alone() -> None:
    assert station_order("temperature.max") == ("gsoy",)
    assert station_order("precipitation.total") == ("gsoy",)


def test_every_listed_source_writes_station_tables() -> None:
    assert set(station_order("temperature.mean")) <= set(STATION_SOURCES)


def test_the_primary_source_is_the_headline_when_it_has_enough_years() -> None:
    assert headline_source("temperature.mean", {"ghcnm": 30, "gsoy": 80}) == "ghcnm"


def test_the_next_source_stands_in_when_the_primary_has_too_few_years() -> None:
    assert headline_source("temperature.mean", {"ghcnm": 29, "gsoy": 30}) == "gsoy"
    assert headline_source("temperature.mean", {"gsoy": 30}) == "gsoy"


def test_no_source_is_the_headline_when_none_has_enough_years() -> None:
    assert headline_source("temperature.mean", {"ghcnm": 29, "gsoy": 29}) is None
    assert headline_source("temperature.max", {"ghcnm": 80}) is None


def test_the_series_of_a_country_is_the_headline_source_where_one_has_enough_years() -> None:
    assert series_source("temperature.mean", {"ghcnm": 29, "gsoy": 30}) == "gsoy"


def test_a_country_without_enough_years_takes_the_first_source_with_a_series() -> None:
    assert series_source("temperature.mean", {"ghcnm": 0, "gsoy": 29}) == "ghcnm"
    assert series_source("temperature.mean", {"gsoy": 29}) == "gsoy"
    assert series_source("temperature.mean", {}) is None
