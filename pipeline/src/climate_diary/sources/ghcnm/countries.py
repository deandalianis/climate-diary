"""The country a GHCN-Monthly station ID names: the FIPS 10-4 prefix, as in GSOY.

Both are GHCN station IDs, so GSOY's table is used. GHCN-Monthly also has two prefixes
that name no single country; their stations are placed by coordinates alone.
"""

from collections.abc import Sequence

from climate_diary.assign.boundaries import Country
from climate_diary.sources.gsoy import countries as gsoy_countries

# In GHCN-Monthly's ghcnm-countries.txt: the former Netherlands Antilles (since divided)
# and "Unknown" (islands, ocean weather ships and buoys).
NO_COUNTRY = ("NT", "XX")


def source_countries(
    stations: Sequence[str], countries: Sequence[Country]
) -> list[tuple[str, str | None]]:
    """(FIPS prefix, ISO alpha-3 or None) for each station; UnknownPrefix as for GSOY."""
    named = [
        station for station in stations if gsoy_countries.fips_prefix(station) not in NO_COUNTRY
    ]
    found = dict(zip(named, gsoy_countries.source_countries(named, countries), strict=True))
    return [found.get(station, (gsoy_countries.fips_prefix(station), None)) for station in stations]
