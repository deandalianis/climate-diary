"""Yearly mass balance of the measured glaciers, from the Fluctuations of Glaciers database
of the World Glacier Monitoring Service (WGMS).

See docs/design/glaciers.md.
"""

SOURCE = "wgms_fog"
PAGE_URL = "https://wgms.ch/data_databaseversions/"
DOWNLOADS_URL = "https://wgms.ch/downloads/"
ZIP_NAME = "DOI-WGMS-FoG-{version}.zip"

UNIT = "m w.e."
USAGE_TERMS = "Open access under the requirement of correct citation"  # as the file says it
LICENCE = (
    "Open access under the requirement of correct citation, which WGMS says corresponds to "
    "CC BY 4.0 (https://wgms.ch/data_policy/)"
)
CREDIT = (
    "World Glacier Monitoring Service (WGMS), Fluctuations of Glaciers database, and the "
    "observers and agencies who measure the glaciers; the running totals, the marks on single "
    "years and the choice of glaciers are by Climate Diary"
)

GLACIERS = f"{SOURCE}-glaciers.parquet"
BALANCE = f"{SOURCE}-glacier-balance.parquet"
REPORT = f"{SOURCE}-report.json"

MIN_YEARS = 10  # without a gap and measured one by one, for a glacier to be on the site
