"""The station and ERA5 mean temperature comparison of the reference countries, as the set
publishes it (docs/design/published-outputs.md, "`comparison-era5.json`").

The figures are those `compare-era5` wrote (docs/design/gridded-temperature.md); only the
reference countries it lists are published.
"""

from collections.abc import Mapping

from climate_diary.publish import licences
from climate_diary.publish.restricted import Keys
from climate_diary.sources.cckp_era5 import SOURCE as ERA5

FILE = "comparison-era5.json"
CARRIED = ("station_source", "all_years", "shown_years", "trend_since_1971", "trends_differ")


def _unsigned_zeros(value: object) -> object:
    """−0 written as 0, as everywhere in the set."""
    if isinstance(value, dict):
        return {key: _unsigned_zeros(item) for key, item in value.items()}
    return value + 0.0 if isinstance(value, float) else value


def document(
    report: Mapping[str, object],
    names: Mapping[str, str],
    unit: str,
    schema_version: int,
    version: str,
) -> dict[str, object] | None:
    """`report`: the mean temperature part of `cckp_era5-comparison.json`. None
    where it compares no reference country."""
    countries = []
    for code in report["reference_countries"]:
        result = report["countries"].get(code)
        if result is None:  # too few years in common
            continue
        countries.append(
            {
                "code": code,
                "name": names[code],
                "trend_end_year": report["trend_window"]["last"][result["station_source"]],
                **{key: _unsigned_zeros(result[key]) for key in CARRIED},
            }
        )
    if not countries:
        return None
    return {
        "schema_version": schema_version,
        "data_version": version,
        "measurement": report["measurement"],
        "unit": unit,
        "source": ERA5,
        "trend_first_year": report["trend_window"]["first"],
        "countries": countries,
    }


def file_sources(document: Mapping[str, object]) -> set[str]:
    stations = {country["station_source"] for country in document["countries"]}
    return stations | {ERA5, licences.BOUNDARIES}


def restricted_sources(document: Mapping[str, object], keys: Keys) -> set[str]:
    """The station sources whose restricted series a row is computed from."""
    return {
        country["station_source"]
        for country in document["countries"]
        if keys(country["station_source"], country["code"], document["measurement"])
    }
