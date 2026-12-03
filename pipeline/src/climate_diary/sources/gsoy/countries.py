"""The country a GSOY station ID names: its FIPS 10-4 prefix, as an ISO 3166-1 code.

Used only to check coordinates (the sign check and the review list); the country
itself comes from the coordinates. See docs/design/station-inventory.md.
"""

import json
from collections import Counter
from collections.abc import Sequence
from functools import cache
from importlib.resources import files

from climate_diary.assign.boundaries import Country


class UnknownPrefix(ValueError):
    """Station IDs start with FIPS codes that neither Natural Earth nor fips.json knows."""


def fips_prefix(station: str) -> str:
    return station[:2]


@cache
def _extra() -> dict[str, str]:
    """FIPS codes Natural Earth lacks or gives to more than one country."""
    raw = json.loads(files(__package__).joinpath("fips.json").read_text("utf-8"))
    return {code: entry["iso3"] for code, entry in raw.items()}


def fips_to_iso3(countries: Sequence[Country]) -> dict[str, str]:
    """FIPS 10-4 code to ISO alpha-3: Natural Earth's FIPS_10, then fips.json."""
    codes = {country.iso3 for country in countries}
    counts = Counter(country.fips for country in countries if country.fips)
    lookup = {c.fips: c.iso3 for c in countries if c.fips and counts[c.fips] == 1}
    for code, iso3 in _extra().items():
        if iso3 not in codes:
            raise ValueError(f"fips.json: {code} -> {iso3}, which is not in the boundary file")
        if code in lookup:
            raise ValueError(f"fips.json: {code} is already {lookup[code]} in Natural Earth")
        lookup[code] = iso3
    return lookup


def source_countries(
    stations: Sequence[str], countries: Sequence[Country]
) -> list[tuple[str, str]]:
    """(FIPS prefix, ISO alpha-3) for each station; UnknownPrefix if any prefix is unknown."""
    lookup = fips_to_iso3(countries)
    prefixes = [fips_prefix(station) for station in stations]
    unknown = sorted(set(prefixes) - lookup.keys())
    if unknown:
        examples = {p: next(s for s in stations if fips_prefix(s) == p) for p in unknown}
        raise UnknownPrefix(
            f"no ISO code for the FIPS prefixes {', '.join(unknown)} "
            f"(for example {', '.join(examples.values())}); add them to sources/gsoy/fips.json"
        )
    return [(prefix, lookup[prefix]) for prefix in prefixes]
