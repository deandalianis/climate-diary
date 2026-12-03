"""CMIP6 temperature projections per country, from the World Bank Climate Change Knowledge
Portal (CCKP).

See docs/design/projections.md.
"""

SOURCE = "cckp_cmip6"
API_URL = "https://cckpapi.worldbank.org/cckp/v1/"
LICENCE = (
    "CC BY 4.0 (World Bank Data Catalog, CCKP collections; the CMIP6 models under the CMIP6 "
    "terms of use; NEX-GDDP-CMIP6 CC0)"
)
CREDIT = (
    "Projections: World Bank Climate Change Knowledge Portal "
    "(https://climateknowledgeportal.worldbank.org), {accessed}, CC BY 4.0, from NASA "
    "NEX-GDDP-CMIP6 and the CMIP6 models (WCRP). Re-based to 1991–2020 by Climate Diary. "
    "We acknowledge the World Climate Research Programme, which, through its Working Group "
    "on Coupled Modelling, coordinated and promoted CMIP6. We thank the climate modeling "
    "groups for producing and making available their model output, the Earth System Grid "
    "Federation (ESGF) for archiving the data and providing access, and the multiple "
    "funding agencies who support CMIP6 and ESGF. Climate scenarios used were from the "
    "NEX-GDDP-CMIP6 dataset, prepared by the Climate Analytics Group and NASA Ames Research "
    "Center using the NASA Earth Exchange and distributed by the NASA Center for Climate "
    "Simulation (NCCS)."
)
CITATION = (
    "Thrasher, B. et al. (2022), NASA Global Daily Downscaled Projections, CMIP6, "
    "Sci. Data 9, 262, doi:10.1038/s41597-022-01393-4"
)
