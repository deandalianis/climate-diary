"""Fossil CO2 emissions per country from the Global Carbon Budget, on Zenodo.

See docs/design/co2-emissions.md.
"""

SOURCE = "gcb_fossil_co2"
# The concept record: Zenodo answers it with the record of the newest edition
RECORD_URL = "https://zenodo.org/api/records/5569234"
FILE_URL = "https://zenodo.org/records/{record}/files/{name}?download=1"
LICENCE_ID = "cc-by-4.0"
LICENCE = "CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)"
CREDIT = (
    "Global Carbon Project: national fossil CO2 emissions and population of the Global Carbon "
    "Budget, by Robbie M. Andrew and Glen P. Peters, CICERO Center for International Climate "
    "Research; values per person are calculated by Climate Diary"
)
TOTAL = "co2.emissions.fossil"
PER_PERSON = "co2.emissions.fossil_per_person"
