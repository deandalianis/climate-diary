"""The country a GHCN-Monthly station ID names: the FIPS 10-4 prefix, as in GSOY.

Both are GHCN station IDs, so GSOY's table is used.
"""

from climate_diary.sources.gsoy.countries import source_countries

__all__ = ["source_countries"]
