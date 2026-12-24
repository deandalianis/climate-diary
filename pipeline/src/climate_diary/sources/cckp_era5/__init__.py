"""ERA5 yearly temperatures and precipitation, from the World Bank Climate Change Knowledge
Portal's grids.

See docs/design/gridded-temperature.md and docs/design/era5-measurements.md.
"""

SOURCE = "cckp_era5"
BUCKET_URL = "https://wbg-cckp.s3.amazonaws.com/"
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
