"""ERA5 yearly mean temperature, from the World Bank Climate Change Knowledge Portal's grid.

See docs/design/gridded-temperature.md.
"""

SOURCE = "cckp_era5"
BUCKET_URL = "https://wbg-cckp.s3.amazonaws.com/"
PREFIX = "data/era5-x0.25/tas/era5-x0.25-historical/"
# The yearly file; its name carries the last year, which grows once a year.
FILE_NAME = (
    r"timeseries-tas-annual-mean_era5-x0\.25_era5-x0\.25-historical_timeseries_mean_"
    r"1950-(?P<last>[0-9]{4})\.nc"
)
VARIABLE = "timeseries-tas-annual-mean"
LICENCE = (
    "CC BY 4.0 (World Bank Data Catalog, dataset 0065626; Copernicus data are CC BY 4.0 "
    "since 2 July 2025)"
)
CREDIT = (
    "Contains modified Copernicus Climate Change Service information {year}. Neither the "
    "European Commission nor ECMWF is responsible for any use that may be made of the "
    "Copernicus information or data it contains. ERA5 from ECMWF, Copernicus Climate Data "
    "Store (https://cds.climate.copernicus.eu), accessed through the World Bank Climate "
    "Change Knowledge Portal (https://climateknowledgeportal.worldbank.org), "
    "{accessed}; averaged over Natural Earth country shapes by Climate Diary."
)
CITATION = (
    "Hersbach, H. et al. (2020), The ERA5 global reanalysis, Q. J. R. Meteorol. Soc. 146, "
    "1999-2049, doi:10.1002/qj.3803"
)
