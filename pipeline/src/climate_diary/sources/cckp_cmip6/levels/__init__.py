"""CMIP6 temperature per country at global warming levels, from the World Bank CCKP's
per-model yearly grids.

See docs/design/warming-levels.md.
"""

LEVELS = (1.5, 2.0, 3.0, 4.0)  # °C above 1850–1900
OBSERVED_WARMING = 0.85  # °C, 1850–1900 to 1995–2014 (IPCC AR6 WGI, Cross-Chapter Box 2.3)
BASELINE = (1995, 2014)  # the models' own reference, as CCKP's anomalies
WINDOW_YEARS = 20
MIN_MODELS = 10
SCENARIOS = ("ssp126", "ssp245", "ssp370", "ssp585")
HISTORICAL = "historical"
PREFIX = "data/cmip6-x0.25/tas/"
FILE_PREFIX = "timeseries-tas-annual-mean_"
OUTPUT = "cckp_cmip6-warming-levels.parquet"
REPORT = "cckp_cmip6-warming-levels-report.json"
LEVELS_NOTE = (
    "Values at global warming levels computed by Climate Diary from CCKP's per-model yearly grids."
)
