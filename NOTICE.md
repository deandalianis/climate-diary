# Licences and attributions

## Code

The code in this repository is released under the [MIT licence](LICENSE),
Copyright (c) 2023 Dean Dalianis. Dependencies installed by the package managers keep
their own licences. The MIT licence does not apply to the third-party material below.

## Climate data

The published data files are not under the MIT licence: each follows the terms of the
sources it is made from. A data release's notes and its `manifest.json` give the licences
of every file ([published outputs](docs/design/published-outputs.md#licences)).

Climate Diary uses the Global Summary of the Year from the NOAA National Centers for
Environmental Information (NCEI):

> Lawrimore, Jay; Ray, Ron; Applequist, Scott; Korzeniewski, Bryant; Menne,
> Matthew J. (2016). Global Summary of the Year (GSOY), Version 1. NOAA National
> Centers for Environmental Information.
> [doi:10.7289/jwpf-y430](https://doi.org/10.7289/jwpf-y430)

Anyone showing or sharing this data should credit NOAA NCEI as the source and must
not suggest that NOAA endorses or is affiliated with their work. Charts, country
values and trends are calculated by Climate Diary and are not NOAA products.

GSOY merges values from many suppliers, and some set their own terms. Values from the
European Climate Assessment & Dataset (ECA&D), most of Europe among them, are for
[non-commercial research and education only](https://www.ecad.eu/documents/ECAD_datapolicy.pdf),
and NCEI says that its
[synoptic summaries](https://www.ncei.noaa.gov/data/global-summary-of-the-day/doc/readme.txt)
of stations outside the United States, and products derived from them, are not to be
passed on to other users. Values from the Community Collaborative Rain, Hail
and Snow Network are [CC BY 4.0](https://www.cocorahs.org/Content.aspx?page=datausagepolicy)
(credit: CoCoRaHS), and those from Environment Canada are used under its
[end-use licence](https://eccc-msc.github.io/open-data/licence/readme_en)
(Data Source: Environment and Climate Change Canada). Every supplier and what was read of
its terms is in [the station source research](docs/research/station-source-terms.md).
Climate Diary publishes ECA&D values and synoptic summaries of stations outside the United
States, and everything computed from them, only in files of their own marked restricted,
under those terms ([published outputs](docs/design/published-outputs.md#restricted-values)).

Homogenised mean temperature comes from NOAA NCEI's Global Historical Climatology Network
Monthly, version 4, adjusted. NCEI states no licence for it and asks for this citation:

> Menne, Matthew J.; Gleason, Byron E.; Lawrimore, Jay; Rennie, Jared; Williams, Claude N.
> (2017). Global Historical Climatology Network - Monthly Temperature, mean temperature,
> adjusted (QCF), version 4. NOAA National Centers for Environmental Information.
> [doi:10.7289/V5XW4GTH](https://doi.org/10.7289/V5XW4GTH)

GHCN-Monthly also holds ECA&D values and synoptic summaries of stations outside the United
States (its source flag `S`), under the same terms as those in GSOY, and values of four
more collections for non-commercial use only: ECA&D's monthly series (flag `k`; that it is
ECA&D is inferred), [HISTALP](https://www.zamg.ac.at/histalp/datasets.php) (`h`; cite Auer
et al., 2007, *Int. J. Climatol.* 27, 17-46),
[SACA&D](https://web.archive.org/web/20250329060416id_/https://sacad.bmkg.go.id/documents/SACAD_DataPolicy.pdf)
(`:`) and the Met Office's HadISD (`]`). For HadISD: it is distributed under the
[Non-Commercial Government Licence](https://www.nationalarchives.gov.uk/doc/non-commercial-government-licence/version/2/);
the data are available for non-commercial use with attribution to the data providers; some
may be governed by WMO Resolution 40 or carry restrictions of their owners; and any
redistribution should be accompanied by a similar
[statement of usage policy](https://www.metoffice.gov.uk/hadobs/hadisd/terms_and_conditions.html).
British Crown Copyright, Met Office. These values, and everything computed from them, are
only in the files marked restricted.

Other values of GHCN-Monthly under open terms are United States government data or are
credited to: Environment and Climate Change Canada (Data Source: Environment and Climate
Change Canada), CoCoRaHS (CC BY 4.0), the Norwegian
Meteorological Institute (MET Norway; CC BY 4.0), Deutscher Wetterdienst (CC BY 4.0), the
Japan Meteorological Agency (source: JMA website; edited by Climate Diary), the Met Office
(Open Government Licence), MeteoSwiss (CC BY 4.0), SMHI (CC BY 4.0 SE), SCAR READER (Open
Government Licence v3.0), the Antarctic Meteorological Research and Data Center (CC BY
4.0), WMO members' climate reports, and the National Snow and Ice Data Center: Williams,
M. W. & Konovalov, V. G. (2008), Central Asia Temperature and Precipitation Data,
1879-2003 (G02174, Version 1), [doi:10.7265/N5NK3BZ8](https://doi.org/10.7265/N5NK3BZ8).
The terms of its remaining collections were not found; their values are published on NCEI's
distribution of GHCN-Monthly
([what was read](docs/research/ghcnm-source-terms.md); the links to each set of terms are
in `pipeline/src/climate_diary/publish/licences.json`).

The test sample in `pipeline/tests/fixtures/reference/` holds GSOY values that GHCN-Daily
takes mostly from the European Climate Assessment & Dataset (ECA&D). It is not under the
MIT licence: it may be used for non-commercial research and education only, with the
citations its [README](pipeline/tests/fixtures/reference/README.md) gives.

CO2 emissions per country are the Global Carbon Project's national fossil CO2 emissions,
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Emissions per person are
calculated by Climate Diary from the emissions and the population of the data set; the
authors do not endorse Climate Diary. Once the site's data holds them,
the data page names the edition. Cite:

> Andrew, R. M. & Peters, G. P. (2026). The Global Carbon Project's fossil CO2 emissions
> dataset [Data set]. Zenodo.
> [doi:10.5281/zenodo.5569234](https://doi.org/10.5281/zenodo.5569234)

The test files in `pipeline/tests/fixtures/gcb_fossil_co2/` are a few countries of its
2026v11 edition, under the same licence; their
[README](pipeline/tests/fixtures/gcb_fossil_co2/README.md) says what was changed.

Burned area per country is from the country profiles of the Global Wildfire Information
System (GWIS) of the European Commission's Joint Research Centre, made from NASA's burned
area product MCD64A1, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Climate Diary adds up the regions and months of each country and works out the share of its
land that burned and the length of the fire season; the Commission does not endorse Climate
Diary. Cite:

> European Commission, Joint Research Centre (2026). GWIS Country Profile: MODIS Global
> Monthly Burned Area, 2002–2025 [Data set]. Global Wildfire Information System.

> Giglio, L., Boschetti, L., Roy, D. P., Humber, M. L. & Justice, C. O. (2018). The
> Collection 6 MODIS burned area mapping algorithm and product. Remote Sensing of
> Environment 217, 72–85.
> [doi:10.1016/j.rse.2018.08.005](https://doi.org/10.1016/j.rse.2018.08.005)

The test file in `pipeline/tests/fixtures/gwis_burned_area/` is a small part of it, under the
same licence; its [README](pipeline/tests/fixtures/gwis_burned_area/README.md) says what was
changed.

The yearly mass balance of glaciers is from the Fluctuations of Glaciers database of the World
Glacier Monitoring Service (WGMS), which gives
[open access under the requirement of correct citation](https://wgms.ch/data_policy/). Climate
Diary adds up the running totals, marks single years and chooses the glaciers. Cite the version
used, which `manifest.json` names, such as:

> WGMS (2026): Fluctuations of Glaciers (FoG) Database. World Glacier Monitoring Service (WGMS),
> Zurich, Switzerland.
> [doi:10.5904/wgms-fog-2026-02-10](https://doi.org/10.5904/wgms-fog-2026-02-10)

The test files in `pipeline/tests/fixtures/wgms_fog/` are a small part of it, under the same
terms; their [README](pipeline/tests/fixtures/wgms_fog/README.md) says what was changed.

Atmospheric CO2 comes from the NOAA Global Monitoring Laboratory, Boulder, Colorado,
USA; the Mauna Loa record is shared with the Scripps Institution of Oceanography. The
data are in the [public domain](https://gml.noaa.gov/about/disclaimer.html), with
credit asked; the credit must not suggest that NOAA endorses Climate Diary. For the global marine-surface mean, cite:

> Lan, Tans & Thoning, [doi:10.15138/9N0H-ZH07](https://doi.org/10.15138/9N0H-ZH07)

Sea ice extent comes from the National Snow and Ice Data Center (NSIDC), Boulder,
Colorado, USA. Citing the data set is a
[condition of use](https://nsidc.org/about/data-use-and-copyright):

> Fetterer, F., Knowles, K., Meier, W. N., Savoie, M., Windnagel, A. K. & Stafford, T.
> (2025). Sea Ice Index (G02135, Version 4) [Data set]. National Snow and Ice Data
> Center, Boulder, Colorado, USA.
> [doi:10.7265/a98x-0f50](https://doi.org/10.7265/a98x-0f50)

Yearly values are calculated by Climate Diary from NSIDC's monthly extents.

Gridded temperature and precipitation are ERA5 from the Copernicus Climate Change Service (ECMWF,
Copernicus Climate Data Store, https://cds.climate.copernicus.eu), accessed through the [World Bank Climate Change Knowledge Portal](https://climateknowledgeportal.worldbank.org)
([CC BY 4.0](https://datacatalog.worldbank.org/search/dataset/0065626)). Contains
modified Copernicus Climate Change Service information 2026. Neither the European
Commission nor ECMWF is responsible for any use that may be made of the Copernicus
information or data it contains. Country averages are calculated by Climate Diary over
Natural Earth country shapes; they are not World Bank products, and the World Bank does
not endorse Climate Diary. Cite:

> Hersbach, H. et al. (2020). The ERA5 global reanalysis. *Q. J. R. Meteorol. Soc.*
> 146, 1999–2049. [doi:10.1002/qj.3803](https://doi.org/10.1002/qj.3803)

Precipitation of the world, its regions and the compared countries is based on data from
Deutscher Wetterdienst (DWD), Global Precipitation Climatology Centre (GPCC)
([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Averages over areas and years are
calculated by Climate Diary; DWD does not endorse it. Cite:

> Rustemeier, E., Finger, P., Schirmeister, Z. & Ziese, M. (2025). GPCC Precipitation Analysis
> Monthly Version 2025 at 1.0°: Monthly Land-Surface Precipitation Analysis for every Month from
> Rain-Gauges built on GTS-based and Historical Data.
> [doi:10.5676/DWD_GPCC/MONTHLY_V2025_100](https://doi.org/10.5676/DWD_GPCC/MONTHLY_V2025_100)

Temperature projections are from the
[World Bank Climate Change Knowledge Portal](https://climateknowledgeportal.worldbank.org)
(CC BY 4.0), from NASA NEX-GDDP-CMIP6 and the CMIP6 models; Climate Diary re-bases them to
1991–2020, and the World Bank does not endorse it. We acknowledge the World Climate
Research Programme, which, through its Working Group on Coupled Modelling, coordinated and
promoted CMIP6. We thank the climate modeling groups for producing and making available
their model output, the Earth System Grid Federation (ESGF) for archiving the data and
providing access, and the multiple funding agencies who support CMIP6 and ESGF. Climate
scenarios used were from the NEX-GDDP-CMIP6 dataset, prepared by the Climate Analytics
Group and NASA Ames Research Center using the NASA Earth Exchange and distributed by the
NASA Center for Climate Simulation (NCCS). Cite:

> Thrasher, B. et al. (2022). NASA Global Daily Downscaled Projections, CMIP6.
> *Sci. Data* 9, 262. [doi:10.1038/s41597-022-01393-4](https://doi.org/10.1038/s41597-022-01393-4)

The saved answers in `pipeline/tests/fixtures/cckp_cmip6/` are CCKP data under the same
terms.

## Towns

The towns a reader can choose on the lifetime page come from
[GeoNames](https://www.geonames.org/), under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
([readme of the files](https://download.geonames.org/export/dump/readme.txt)): places with
1,000 people or more, with their names, position, height, region and population. The snapshot is
`pipeline/src/climate_diary/publish/towns.tsv.xz`; `towns.json` beside it says which files it
was made from. Climate Diary changed the data: it keeps only the names in the languages of the
site and of each country, leaves out places that are gone, and adds the weather stations near
each town. GeoNames does not endorse it.

## Country boundaries

Country shapes come from [Natural Earth](https://www.naturalearthdata.com/), which is
in the [public domain](https://www.naturalearthdata.com/about/terms-of-use/). Made
with Natural Earth. The new site's map draws a simplified copy of the pipeline's boundary
file, `web/public/boundaries/` ([how](docs/design/world-map.md)).

## World regions

Which country is in which region follows the
[M49 standard](https://unstats.un.org/unsd/methodology/m49/) of the United Nations Statistics
Division. The groups are for statistical convenience and imply no view on the political or other
affiliation of countries or territories. The means of the regions are Climate Diary's, not the
United Nations'.

## Names in French and Greek

The names of countries and territories in French and Greek follow the
[Unicode CLDR](https://cldr.unicode.org/), version 48, © Unicode, Inc., under the
[Unicode License v3](https://www.unicode.org/license.txt), with changes. The French names of the
world regions follow the United Nations'.

## Map library

The new site's map is drawn with [MapLibre GL JS](https://maplibre.org/), which is under
the [BSD 3-Clause licence](https://github.com/maplibre/maplibre-gl-js/blob/main/LICENSE.txt);
its licence banner ships in the built map worker. It loads no map tiles or fonts from other
sites. The site's About page lists it and the packages it depends on, each with its licence
text.

## Font

The new site sets its text in [Inter](https://rsms.me/inter/) by Rasmus Andersson, under
the [SIL Open Font License 1.1](https://openfontlicense.org/). The site serves its font
files itself, from the `@fontsource/inter` package; the About page names it with the
licence text. The logo's wordmark and the preview images are drawn from Inter too.
