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
States (its source flag `S`), under the same terms as those in GSOY. The terms of the
collections it takes from the ISTI databank have not been checked yet, and some may be for
non-commercial research only, so values from GHCN-Monthly are not offered for commercial
use until they are.

The test sample in `pipeline/tests/fixtures/reference/` holds GSOY values that GHCN-Daily
takes mostly from the European Climate Assessment & Dataset (ECA&D). It is not under the
MIT licence: it may be used for non-commercial research and education only, with the
citations its [README](pipeline/tests/fixtures/reference/README.md) gives.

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

Gridded mean temperature is ERA5 from the Copernicus Climate Change Service (ECMWF,
Copernicus Climate Data Store, https://cds.climate.copernicus.eu), accessed through the [World Bank Climate Change Knowledge Portal](https://climateknowledgeportal.worldbank.org)
([CC BY 4.0](https://datacatalog.worldbank.org/search/dataset/0065626)). Contains
modified Copernicus Climate Change Service information 2026. Neither the European
Commission nor ECMWF is responsible for any use that may be made of the Copernicus
information or data it contains. Country averages are calculated by Climate Diary over
Natural Earth country shapes; they are not World Bank products, and the World Bank does
not endorse Climate Diary. Cite:

> Hersbach, H. et al. (2020). The ERA5 global reanalysis. *Q. J. R. Meteorol. Soc.*
> 146, 1999–2049. [doi:10.1002/qj.3803](https://doi.org/10.1002/qj.3803)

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

## Country boundaries

Country shapes come from [Natural Earth](https://www.naturalearthdata.com/), which is
in the [public domain](https://www.naturalearthdata.com/about/terms-of-use/). Made
with Natural Earth. The new site's map draws a simplified copy of the pipeline's boundary
file, `web/public/boundaries/` ([how](docs/design/world-map.md)).

The map data of the 2023 site, `diary/src/utils/geoData.js`, is derived from Natural
Earth Admin 0 countries with changes, described in
[this note](docs/research/2026-12-03-geodata-cleaner.md).

## Map library

The new site's map is drawn with [MapLibre GL JS](https://maplibre.org/), which is under
the [BSD 3-Clause licence](https://github.com/maplibre/maplibre-gl-js/blob/main/LICENSE.txt);
its licence banner ships in the built map worker. It loads no map tiles or fonts from other
sites. The site's About page lists it and the packages it depends on, each with its licence
text.

## Logo and icon of the 2023 site

The origin of the logo (`diary/src/components/Logo.jsx`) and the icon
(`diary/favicon.ico`) is not recorded. They are not offered under the MIT licence and
will be removed with the 2023 site.

## Services used by the 2023 site

The 2023 frontend in `diary/` loads these at run time; none of their data is stored
in this repository:

- Map tiles: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors,
  © [CARTO](https://carto.com/attributions).
- Reverse geocoding: [Nominatim](https://nominatim.org/), with OpenStreetMap data
  under the [ODbL](https://opendatacommons.org/licenses/odbl/).
- Country details and flags: [REST Countries](https://restcountries.com/).
- An embedded video on the About page: [YouTube](https://www.youtube.com/).
