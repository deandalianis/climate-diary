"""The town list from GeoNames, kept in the repository as a snapshot.

See docs/design/lifetime.md, "How a town is found".
"""

SOURCE = "geonames"
BASE_URL = "https://download.geonames.org/export/dump/"
TOWNS = "cities1000.zip"  # 1,000 people or more, or the seat of a district
NAMES = "alternateNamesV2.zip"
REGIONS = "admin1CodesASCII.txt"
COUNTRIES = "countryInfo.txt"  # for the languages of each country
FILES = (TOWNS, NAMES, REGIONS, COUNTRIES)
SITE_LANGUAGES = ("en", "fr", "el")
SNAPSHOT = "towns.tsv.xz"
SNAPSHOT_REPORT = "towns.json"
