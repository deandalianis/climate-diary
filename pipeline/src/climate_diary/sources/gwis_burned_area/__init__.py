"""Burned area per country, its share of the land and the length of the fire season, from
GWIS (MODIS MCD64A1).

See docs/design/fires.md.
"""

SOURCE = "gwis_burned_area"
CSV_NAME = "MCD64A1_burned_area_full_dataset_2002_2025.csv"
ZIP_NAME = "MCD64A1_burned_area_full_dataset_2002_2025.zip"
URL = f"https://data.effis.emergency.copernicus.eu/apps/country.profile/{ZIP_NAME}"
# No later year, whatever the file holds: the Terra satellite ended, and GWIS has not said
# what it makes later years from (the design note, "The satellites")
LAST_YEAR = 2025

LICENCE = "CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)"
CREDIT = (
    "Burned area: Global Wildfire Information System (GWIS), European Commission Joint Research "
    "Centre, from NASA's MODIS burned area product MCD64A1; summed per country and year, and its "
    "share of the land and the length of the fire season worked out, by Climate Diary"
)
CITATION = (
    "European Commission, Joint Research Centre (2026). GWIS Country Profile: MODIS Global "
    "Monthly Burned Area, 2002–2025 [Data set]. Global Wildfire Information System. From: "
    "Giglio, L., Boschetti, L., Roy, D. P., Humber, M. L. & Justice, C. O. (2018). The Collection "
    "6 MODIS burned area mapping algorithm and product. Remote Sensing of Environment 217, "
    "72–85. doi:10.1016/j.rse.2018.08.005"
)

BURNED_AREA = "fires.burned_area"
CROPLAND = "fires.burned_area.cropland"
SHARE = "fires.burned_share"
SEASON = "fires.season_length"
