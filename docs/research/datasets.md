# Further datasets

Research for CLIMATEDIARY-40, checked on 2026-12-03 against the providers' own pages.

GitHub issue #14 and the 2023 About page planned more data than NOAA's Global Summary
of the Year (GSOY): historical and live CO2, live temperature, ice melt, air quality
and socioeconomic data. This note lists open sources for each topic and checks each
one against three rules:

- it fits the free-tier constraint and the scheduled refresh in
  [the architecture](../design/architecture.md) (decision 7);
- its licence allows us to publish derived per-country values on the site and in
  downloadable files;
- it can be written as a source adapter (decision 8).

It ends with a ranking and suggested follow-up items.

## How a new source fits the adapter model

Decision 8 has two common tables:

- **station observations**: one value per station and year, like GSOY;
- **country series**: one value per country and year.

Several of the best candidates fit neither table. They are a single global series
(atmospheric CO2, sea ice extent, ice sheet mass, global mean sea level) or a grid
that has to be averaged over country shapes. A grid ends up in the country-series
table after a zonal-statistics step that reuses the boundaries chosen in
CLIMATEDIARY-6.

For global series the simplest extension is to treat the world (and later regions,
CLIMATEDIARY-37) as rows of the country-series table with reserved area codes such as
`WLD` or `ARC`. This needs no third table. It is a decision for whoever builds the
first global source, recorded in `architecture.md`.

```mermaid
flowchart LR
  subgraph station["Station observations"]
    gsoy["NOAA GSOY (today)"]
    ghcnm["GHCN-Monthly v4"]
    ghcnd["GHCN-Daily"]
    psmsl["PSMSL tide gauges"]
    openaq["OpenAQ"]
    wgms["WGMS glaciers"]
  end
  subgraph grid["Gridded, averaged over country shapes"]
    era5["ERA5 / ERA5-Land"]
    crugrid["CRU TS"]
    cmip["CMIP6 (CDS, NEX-GDDP)"]
  end
  subgraph country["Already per country"]
    gcb["Global Carbon Budget CO2"]
    wdi["World Bank WDI"]
    cckp["World Bank CCKP<br/>(ERA5, CRU, CMIP6)"]
    crucy["CRU-CY"]
    gwis["GWIS burned area"]
  end
  subgraph global["Global or hemisphere series"]
    gml["NOAA GML CO2"]
    nsidc["NSIDC Sea Ice Index"]
    grace["GRACE ice sheet mass"]
    gmsl["NASA-SSH global sea level"]
  end
  station --> obs[("station observations")]
  grid -- "zonal statistics<br/>(CLIMATEDIARY-6 boundaries)" --> cs[("country series")]
  country --> cs
  global -- "reserved area code<br/>such as WLD" --> cs
```

## Licences: what the outputs inherit

The code is MIT, but published data files carry their sources' terms. Before a second
source lands, each release and the Data page (CLIMATEDIARY-38) should state the
licence of each file. The manifest already lists each source's licence (decision 8).

| Licence | Sources | What it means for us |
|---|---|---|
| Public domain / CC0 | NOAA GML, NASA (GRACE, NASA-SSH) | Credit asked, no conditions. Do not imply endorsement. |
| CC BY 4.0 | Global Carbon Budget (Zenodo), World Bank WDI and CCKP, ERA5 and all CDS data since 2 July 2025, CMIP6, WGMS, GWIS | Credit and note changes. Fine. |
| UK Open Government Licence | HadEX3 | Credit, with a usage statement on redistribution. Fine. |
| Cite, no named licence | NSIDC Sea Ice Index, PSMSL, NCEI products (GHCN) | Citation required. NOAA work is normally public domain, but no NCEI page could confirm it today (see "Open questions"). |
| ODbL (share-alike) | CRU TS, CRU-CY (including CRU values taken from CCKP) | Published derived databases must also be ODbL. Possible, but those files cannot be CC BY. |
| CC BY-NC 4.0 | Berkeley Earth | Non-commercial only. Not compatible with outputs anyone may reuse. |
| Per provider | OpenAQ | Each provider's terms differ. Store licence per provider and filter. |
| Public-health use only, revocable | WHO air quality database | Allowed for us, but WHO asks users not to rank cities or compare countries. |
| CC BY-NC-ND / IEA terms | EM-DAT, EDGAR CO2 (IEA-EDGAR) | No derivatives. Ruled out. |

## Candidates by topic

Sizes and URLs are as checked on 2026-12-03. File names that change with each release
are marked *(versioned)*: the adapter has to find the latest one, not hard-code it.

### Temperature: more stations and longer records

#### NOAA GHCN-Monthly v4

- **Publisher:** NOAA NCEI.
  [Product page](https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-monthly)
- **What:** monthly mean temperature at about 26,000 stations, some from the 18th
  century. It comes quality-controlled and homogenised (adjusted for station moves and
  instrument changes), which GSOY is not. Monthly precipitation is in a separate beta.
- **Updates and format:** frequent updates from operational stations. ASCII files over
  HTTPS from `https://www.ncei.noaa.gov/pub/data/ghcn/v4/`. No account.
- **Size:** not stated on the product page. The directory returned HTTP 503 today
  (NCEI is migrating to the cloud).
- **Licence:** not stated on the product page. Cite Menne et al. (2018),
  doi:10.1175/JCLI-D-18-0094.1.
- **Fit:** station observations. This is the natural second temperature source: the
  same kind of data as GSOY with better trend quality. CLIMATEDIARY-7 decides how
  adjusted and unadjusted series sit together.

#### NOAA GHCN-Daily

- **Publisher:** NOAA NCEI. GSOY is computed from it.
  [Product page](https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily)
- **What:** daily max and min temperature, precipitation and snow, at more than 100,000
  stations in 180 countries and territories.
- **Updates:** updated daily and rebuilt every weekend.
- **Access:** NOAA's open-data bucket `https://noaa-ghcn-pds.s3.amazonaws.com/` needs no
  account. It has CSV per year (`csv/by_year/{YYYY}.csv`) and Parquet per station.
- **Size:** about 114 GB uncompressed. Recent years are 1.1–1.4 GB each. The
  `csv.gz/` copy stopped in 2022, so don't use it.
- **Licence:** as GHCN-Monthly (not stated). Cite Menne et al. (2012).
- **Fit:** station observations. Too big to hold on one runner's disk (about 14 GB),
  but it can be streamed one year at a time. Its value is extremes indices (hot
  days, heavy-rain days) that GSOY does not have. See "Extreme events".

#### Berkeley Earth

- **Publisher:** Berkeley Earth. [Data page](https://berkeleyearth.org/data/)
- **What:** gridded mean, max and min temperature.
  - The public grids are 1° (about 430 MB) and 5° (about 18 MB). The 0.25° grid is on
    request only.
  - The legacy product was "no longer updated as of Q2 2025".
  - Per-country series are on request only.
- **Licence:** CC BY-NC 4.0, non-commercial only.
- **Fit:** not recommended. The non-commercial licence would spread to our outputs,
  and the per-country data is not openly downloadable.

#### CRU TS v4.10 and CRU-CY country averages

- **Publisher:** Climatic Research Unit, University of East Anglia.
  [Index](https://crudata.uea.ac.uk/cru/data/hrg/)
- **What:** ten variables, including temperature (mean, max, min), precipitation, frost
  days and wet days.
  - Coverage: a 0.5° land grid (no Antarctica), monthly, 1901–2025.
  - CRU-CY is the same data already averaged per country: monthly, seasonal and annual
    values for 292 countries, one small text file per country and variable.
- **Updates:** about once a year. v4.10 came out in June 2026, so the data runs to the
  previous year.
- **Format and access:** HTTPS, no account.
  - The grids are NetCDF, about 425 MB per variable.
  - CRU-CY files: `.../cru_ts_4.10/crucy.<run-id>.v4.10/countries/{var}/crucy.v4.10.1901.2025.{Country}.{var}.per`
    *(versioned: the run-id and version change each release)*.
- **Licence:** Open Database License. Attribute "Climatic Research Unit, University of
  East Anglia" and cite Harris et al. (2020), doi:10.1038/s41597-020-0453-3.
  Share-alike applies to published derived databases.
- **Caveat:** the CRU-CY readme warns that missing observations are filled with the
  1961–90 climatology, so data-sparse countries can show flat stretches.
- **Fit:** country series, with almost no processing. A strong cross-check and a
  gap-filler for CLIMATEDIARY-42, provided the ODbL files are kept apart.

#### ERA5 and ERA5-Land monthly means (Copernicus)

- **Publisher:** ECMWF for the Copernicus Climate Change Service (C3S).
  - [ERA5 monthly](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-monthly-means?tab=overview)
  - [ERA5-Land monthly](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-land-monthly-means?tab=overview)
- **What:** reanalysis, gridded with no gaps, including 2 m temperature and
  precipitation.
  - ERA5: 0.25°, global, monthly from 1940.
  - ERA5-Land: 0.1°, land only, from 1950.
- **Updates:** monthly.
  - ERA5 monthly means appear about 5 days after the month ends. The last three months
    are preliminary (ERA5T) and are replaced about two months later, so the adapter must
    re-fetch them.
  - ERA5-Land lags 2–3 months.
- **Size:** estimated from the grid sizes, not stated by the provider. About 2 GB per
  variable for the full ERA5 record. ERA5-Land is 3–12 GB per variable, so it would
  need year-by-year chunks reduced to country values as they go.
- **Access:** a free CDS account and a personal access token, used through
  `cdsapi`.
  - The token fits a GitHub Actions secret.
  - Each dataset's terms must be accepted once, by hand, in the browser.
  - Requests are queued, with no published fixed quota.
- **Licence:** CC BY 4.0 since 2 July 2025
  ([announcement](https://forum.ecmwf.int/t/cc-by-licence-to-replace-licence-to-use-copernicus-products-on-02-july-2025/13464)).
  - Credit: "Contains modified Copernicus Climate Change Service information [year]",
    plus the ECMWF/EC disclaimer
    ([how to cite](https://confluence.ecmwf.int/display/CKB/How+to+acknowledge+and+cite+a+Climate+Data+Store+%28CDS%29+catalogue+entry+and+the+data+published+as+part+of+it)).
  - Dataset DOI: 10.24381/cds.f17050d7.
- **Fit:** grid, then zonal statistics, then the country series. This is the best
  source for countries with few stations (CLIMATEDIARY-42), and the newest month
  doubles as "live temperature".

#### Global temperature series (context)

- **NOAAGlobalTemp v6.1** ([product page](https://www.ncei.noaa.gov/products/land-based-station/noaa-global-temp)):
  a 5° grid of anomalies from 1850. The files returned 503 today.
- **NASA GISTEMP v4** ([page](https://data.giss.nasa.gov/gistemp/)): updated around
  the 10th of each month. Credit NASA GISS.

Both are too coarse for small countries, but either gives a world line to compare
against (CLIMATEDIARY-37).

### Live temperature

"Live" for a site that refreshes weekly means the latest complete month.

- **ERA5 monthly means** (above) arrive about 5 days after each month ends. This is the
  practical live source, per country.
- **C3S monthly climate bulletin**
  ([October 2026](https://climate.copernicus.eu/surface-air-temperature-october-2026)):
  publishes small CSVs for the global, European and sea-surface series. It has nothing
  per country, and the bulletin pages state no licence.
- **CDS dataset `ecv-for-climate-change`:** the gridded data behind the bulletin.
  - Monthly anomalies against 1991–2020 since 1979.
  - CC BY 4.0, doi:10.24381/7470b643.
  - Same CDS token as ERA5.
  - It saves computing anomalies ourselves, but it is still a grid.
- **GSOY itself** is yearly, so the current year shows only once it is complete.

### CO2: per country (feeds CLIMATEDIARY-41)

#### Global Carbon Budget 2026, national fossil CO2

- **Publisher:** Global Carbon Project; the national data is by Andrew & Peters
  (CICERO).
  - [Zenodo record](https://zenodo.org/records/23667912) (version 2026v11, published
    2026-10-26)
  - [GCB data hub](https://globalcarbonbudget.org/data-hub/the-latest-gcb-data-2026/)
- **What:** fossil CO2 emissions in MtCO2, 1750–2025.
  - 227 countries with ISO 3166-1 alpha-3 and UN M49 codes.
  - Split by coal, oil, gas, cement, flaring and other.
  - Separate per-capita and population files.
- **Format and access:** flat CSVs, about 3 MB for emissions and 16 MB in all. No key.
  - Download URL: `https://zenodo.org/records/23667912/files/GCB2026v11_MtCO2_flat.csv?download=1`
    *(versioned: a new record each year, around October–November)*.
- **Licence:** CC BY 4.0 on Zenodo. Cite Friedlingstein et al. (2026), ESSD, and the
  Zenodo DOI. Acknowledge the Global Carbon Project.
- **Clean-up:** drop the rows for global (`WLD`), international aviation (`XIA`),
  international shipping (`XIS`), and three without ISO codes (Kuwaiti oil fires and
  two historical island groups).
- **Fit:** country series, directly. The first choice for CLIMATEDIARY-41.

#### Our World in Data CO2 and greenhouse gas data

- **Publisher:** Our World in Data.
  - [GitHub repository](https://github.com/owid/co2-data): no longer updated after the
    GCB 2026 release.
  - New home: `https://catalog.ourworldindata.org/emissions/owid_co2/owid_co2.csv`,
    with a codebook and a readme alongside.
- **What:** 79 columns over about 56,000 country-years.
  - CO2 per capita, cumulative and consumption-based, other greenhouse gases, GDP,
    population and energy.
- **Licence:** OWID's own work is CC BY. Bundled third-party data (Energy Institute,
  Maddison and others) keeps its own terms, which the OWID pages do not spell out.
- **Fit:** country series. Easier than GCB for extra columns such as
  consumption-based CO2 or methane, but mixed licences. Use GCB directly for CO2, and
  take an OWID column only after checking its upstream licence.

#### EDGAR (European Commission JRC)

- [EDGAR 2026 GHG](https://edgar.jrc.ec.europa.eu/dataset_ghg2026): per country,
  1970–2025, all greenhouse gases.
- The CO2 series is IEA-EDGAR data under CC BY-NC-ND 4.0. "No derivatives" rules out
  publishing derived values.
- Avoid for CO2. Methane and N2O may be CC BY, but that is not confirmed.

### CO2: atmosphere, historical and live

#### NOAA GML (Mauna Loa and the global marine-surface mean)

- **Publisher:** NOAA Global Monitoring Laboratory. The Mauna Loa record is shared with
  Scripps.
  - [Mauna Loa data](https://gml.noaa.gov/ccgg/trends/data.html)
  - [Global mean data](https://gml.noaa.gov/ccgg/trends/gl_data.html)
- **What:** atmospheric CO2 in ppm, as monthly and yearly means.
  - Mauna Loa: from 1958.
  - Global marine-surface mean: from 1979.
- **Format and access:** CSV files of a few KB, with no key.
  - Mauna Loa: `https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_annmean_mlo.csv`
  - Global mean: `.../co2_annmean_gl.csv`
  - Monthly files (`co2_mm_*.csv`) are alongside.
- **Updates:** monthly. Values can be revised, so re-fetch the whole file each time.
- **Licence:** public domain ([disclaimer](https://gml.noaa.gov/about/disclaimer.html)).
  - Credit "NOAA Global Monitoring Laboratory, Boulder, Colorado, USA".
  - Global series citation: Lan, Tans & Thoning, doi:10.15138/9N0H-ZH07.
  - For Mauna Loa, credit NOAA GML and Scripps.
- **Fit:** a global series. It is the canonical "CO2 is rising" chart and the easiest
  source on this list.

### Ice melt: historical and live

#### NSIDC Sea Ice Index (G02135 v4)

- **Publisher:** National Snow and Ice Data Center.
  [Dataset page](https://nsidc.org/data/g02135/versions/4)
- **What:** Arctic and Antarctic sea ice extent and area since October 1978.
- **Updates:** daily. The data runs to 2026-12-01.
- **Format and access:** CSV over HTTPS with no login, from
  `https://noaadata.apps.nsidc.org/NOAA/G02135/{north|south}/{daily|monthly}/data/`.
  - The daily file is about 1.9 MB; the monthly files are a few KB each.
- **Licence:** citation required ("As a condition of using these data, you must
  cite"): Fetterer et al. (2025), doi:10.7265/a98x-0f50. No other limits are stated
  ([data use](https://nsidc.org/about/data-use-and-copyright)).
- **Flag:** NSIDC has moved the dataset to a "Basic" level of service because of
  funding.
- **Fit:** a global series, per hemisphere. Very low effort, and live.

#### NASA GRACE/GRACE-FO ice sheet mass

- **Publisher:** NASA JPL via PO.DAAC.
- **What:** monthly mass change of the Greenland and Antarctic ice sheets since April
  2002. Each is one text file of about 10 KB, with a lag of a few months.
- **Access:** needs a free NASA Earthdata login, which fits a GitHub Actions secret.
  - Find the latest file *(versioned)* through the public
    [CMR API](https://cmr.earthdata.nasa.gov/search/collections.umm_json?short_name=GREENLAND_MASS_TELLUS_MASCON_CRI_TIME_SERIES_RL06.3_V4).
- **Licence:** CC0 under
  [NASA's data policy](https://www.earthdata.nasa.gov/engage/open-data-services-software-policies/data-use-guidance).
  - Citation strongly encouraged. Greenland: doi:10.5067/TEMSC-GT634. Antarctica:
    doi:10.5067/TEMSC-AT634.
- **Fit:** a global series.

#### WGMS glacier mass balance

- **Publisher:** World Glacier Monitoring Service.
  [Database versions](https://wgms.ch/data_databaseversions/)
- **What:** length, area and mass balance per glacier, with a country code on each
  glacier. Yearly statistics come from about 60 reference glaciers.
- **Format and access:** one zip of 39 MB with 12 CSV tables (869 MB unpacked, nearly all
  of it satellite elevation changes), no account. *Corrected on 2026-12-24: 868 MB was
  the unpacked size.*
  - URL: `https://wgms.ch/downloads/DOI-WGMS-FoG-2026-02-10.zip` *(versioned)*.
- **Updates:** a versioned release about once a year. Preliminary values are in it, marked
  only in free-text remarks.
- **Licence:** citation required, which WGMS says
  [corresponds to CC BY 4.0](https://wgms.ch/data_policy/).
- **Fit:** per glacier, with tables of its own ([glaciers](../design/glaciers.md)). 512
  glaciers in 36 countries have yearly values, so it is a feature for those country
  pages, not for the world map.

### Sea level

#### PSMSL tide gauges

- **Publisher:** Permanent Service for Mean Sea Level.
  [Data](https://psmsl.org/data/obtaining/complete.php)
- **What:** annual and monthly mean sea level at about 1,600 tide gauges, each with a
  country field.
  - Use the RLR series: PSMSL says its metric annual means "have no application".
  - Values include local land movement.
- **Format and access:** stable zip downloads, no account.
  - Annual: `https://psmsl.org/data/obtaining/rlr.annual.data/rlr_annual.zip`
    (about 16 MB).
- **Licence:** none stated on the download pages.
  - Cite Holgate et al. (2013) and "PSMSL (year), Tide Gauge Data" with the extraction
    date ([referencing](https://psmsl.org/data/obtaining/reference.php)).
  - Some stations carry their own CC BY 4.0 terms.
- **Fit:** station observations for coastal countries. Ask PSMSL before publishing
  derived files.

#### Global mean sea level from satellite altimetry

- **NASA-SSH GMSL indicator** (doi:10.5067/NSIND-GMSV1):
  - From 1993 in 7-day steps, updated within days; one file of about 70 KB.
  - Needs an Earthdata login. CC0.
- **Older series:** NASA GMSL v5.2 has not been updated since mid-2025, and NOAA's
  altimetry lab marks its CSVs "for experimental use only". Avoid both.
- **Fit:** a global series.

### Air quality

#### OpenAQ

- **Publisher:** OpenAQ. [Docs](https://docs.openaq.org/)
- **What:** PM2.5, PM10, NO2, O3 and more, mostly hourly, at stations worldwide.
- **Access:**
  - The API v3 needs a free API key, limited to 60 requests a minute and 2,000 an
    hour.
  - For yearly bulk work, the [public S3 archive](https://docs.openaq.org/aws/about)
    `s3://openaq-data-archive` is better. It needs no account and has one gzipped CSV
    per location per day, written 72 hours after the day ends.
- **Licence:** varies by data provider. Credit OpenAQ, and follow each provider's terms
  ([licences](https://docs.openaq.org/resources/licenses)).
- **Fit:** station observations. The adapter would have to:
  - compute yearly means from hourly data, with completeness rules;
  - store and filter licences per provider;
  - cope with stations whose coverage changes from year to year.

  High effort.

#### WHO Ambient Air Quality Database

- **Publisher:** World Health Organization.
  [Database page](https://www.who.int/data/gho/data/themes/air-pollution/who-air-quality-database)
- **What:** annual mean PM2.5, PM10 and NO2 for 8,023 settlements in 127 countries,
  2010–2024 (version 8.0, June 2026).
- **Format and updates:** one Excel file, updated every 2–3 years *(versioned)*.
- **Licence:** [WHO data terms](https://www.who.int/about/policies/publishing/data-policy/terms-and-conditions)
  allow use "for public health purposes", and WHO can end the licence at any time.
  WHO asks users not to rank cities or compare countries with it.
- **Fit:** station observations (city as station). Low effort, but the terms limit
  how the site may present it.

### Socioeconomic

#### World Bank World Development Indicators

- **Publisher:** World Bank.
  [Catalog](https://datacatalog.worldbank.org/search/dataset/0037712/world-development-indicators)
- **What:** more than 1,500 indicators for more than 200 economies, 1960–2025.
  Population (`SP.POP.TOTL`) and GDP (`NY.GDP.MKTP.CD`) are the ones that matter here.
- **Access:** JSON API, with
  [no key needed](https://datahelpdesk.worldbank.org/knowledgebase/articles/889392).
  - Example: `https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json&per_page=20000`.
  - The bulk zip is 269 MB *(versioned)*.
- **Licence:** CC BY 4.0. Some indicators come from third parties; check each one used.
- **Clean-up:** 79 of the 296 entries are aggregates such as regions and income groups.
  Drop them using the `/v2/country` list. Kosovo is `XKX`, which is not an ISO code.
- **Fit:** country series. Used for per-capita and per-GDP values next to CO2. GCB's
  own population file covers per-capita CO2, so this is only needed for more than that.

### Future projections (feeds CLIMATEDIARY-43)

#### World Bank Climate Change Knowledge Portal (CCKP)

Licence and API checked for CLIMATEDIARY-48 on 2026-12-03.

- **Publisher:** World Bank.
- **What:** ready-made per-country values.
  - CMIP6 projections (0.25° downscaled data, from NASA NEX-GDDP-CMIP6) by SSP
    scenario, as ensemble median and 10th and 90th percentiles: yearly series for
    2015–2100, 20-year periods and anomalies.
  - Per-country ERA5 history (from 1950) and CRU TS history (from 1901).
- **Size:** a few KB per country and series; about 2 MB for all countries, two
  scenarios and three percentiles of one yearly series.

**Licence**

- The World Bank Data Catalog entries say "Creative Commons Attribution 4.0":
  [CMIP6 0.25°](https://datacatalog.worldbank.org/search/dataset/0042297),
  [ERA5 0.25°](https://datacatalog.worldbank.org/search/dataset/0065626) and
  [CRU TS 0.5°](https://datacatalog.worldbank.org/search/dataset/0040276). All three
  point to CCKP's download page and API for country values. So derived per-country
  values may be republished, on the site and in files, with credit and a note of
  changes.
- CC BY 4.0 is the [Data Catalog default](https://datacatalog.worldbank.org/public-licenses).
  Its extra terms there are a dispute procedure (mediation, then arbitration).
- The [World Bank terms](https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets)
  (amended 25 July 2025) give Data Catalog datasets their own terms; the
  non-commercial, no-derivatives rule on that page is for "the remainder of the
  Materials". They forbid implying that the World Bank endorses the use, or using its
  logos.
- **Other labels seen.** The
  [AWS registry entry](https://registry.opendata.aws/wbg-cckp/) for the gridded files
  says "World Bank Open Database License (ODbL)" but links to the CC BY 4.0 deed. The
  [documentation site](https://worldbank.github.io/climateknowledgeportal/README.html)
  is under the Mozilla Public License, which we read as covering the documentation.
- **Upstream terms still apply.**
  - CMIP6: the attributes of CCKP's files (printed in the
    [CMIP6 notebook](https://worldbank.github.io/climateknowledgeportal/notebooks/cmip6-x0.25.html))
    say derivatives stay under the CMIP6 terms of use, with the licence recorded per
    file.
  - ERA5: Copernicus data, CC BY 4.0, credited as in the ERA5 entry above.
  - CRU TS: CRU publishes it under ODbL (see above), whatever the catalogue says. To
    be safe, treat CCKP's CRU values as ODbL, or leave them out.

**Attribution to show**

- "World Bank Climate Change Knowledge Portal:
  https://climateknowledgeportal.worldbank.org" (the citation in the file attributes),
  with the access date, "CC BY 4.0" and a note of any changes.
- For projections, add the acknowledgements from the same attributes: the WCRP CMIP6
  statement, and "Climate scenarios used were from the NEX-GDDP-CMIP6 dataset,
  prepared by the Climate Analytics Group and NASA Ames Research Center using the NASA
  Earth Exchange and distributed by the NASA Center for Climate Simulation (NCCS)."

**API**

- The [download page](https://climateknowledgeportal.worldbank.org/download-data)
  documents the API. It refuses automated fetches (HTTP 403), so the template below
  was read from a web search index of that page and then confirmed with live calls.
- Template:

  ```text
  https://cckpapi.worldbank.org/cckp/v1/{collection}_{type}_{variable}_{product}_{aggregation}_{period}_{percentile}_{scenario}_{model}_{model-calculation}_{statistic}/{geocode}?_format=json
  ```

  The same paths answer under `https://datacatalogapi.worldbank.org/ddhxext/v3/cckp/`,
  the host the indexed page showed. `format=xlsx` is offered for Excel output.
- Calls that worked (HTTP 200, JSON, no key):
  - CMIP6 yearly series:
    `cmip6-x0.25_timeseries_tas_timeseries_annual_2015-2100_median_ssp245_ensemble_all_mean/GRC`
  - CMIP6 20-year anomaly, several values per segment separated by commas:
    `cmip6-x0.25_climatology_tas_anomaly_annual_2040-2059_median,p10,p90_ssp245_ensemble_all_mean/GRC,FRA`
  - ERA5:
    `era5-x0.25_timeseries_tas_timeseries_annual_1950-2025_mean_historical_era5_x0.25_mean/GRC`
  - CRU TS:
    `cru-x0.5_timeseries_tas_timeseries_annual_1901-2025_mean_historical_cru_ts4.10_mean/GRC`
- Allowed codes are listed per collection in the documentation:
  [CMIP6](https://worldbank.github.io/climateknowledgeportal/docs/collections/cmip6-x0.25.html)
  (variables, SSPs, models, periods),
  [ERA5](https://worldbank.github.io/climateknowledgeportal/docs/collections/era5-x0.25.html),
  [CRU TS](https://worldbank.github.io/climateknowledgeportal/docs/collections/cru-x0.5.html).
  Those pages describe the gridded files and lag the API: they stop at ERA5 2022 and
  CRU TS 4.07.
- **Geocodes:** ISO 3166-1 alpha-3, or `all_countries` (246 countries and
  territories). Kosovo is `KSV` here, not the WDI's `XKX`.
- **Errors:** an unknown variable or area code still returns HTTP 200 with
  `"status": "success"` and empty `data`. The adapter must treat empty data as a
  failure.
- **Key and limits:** no key. No numeric rate limit was found and the responses carry
  no rate-limit headers. The World Bank terms forbid use that "exceeds reasonable
  request volume", judged by the World Bank. A weekly refresh using `all_countries`
  is a handful of requests.
- **One clause to know:** the API section of the terms also asks API users not to
  "facilitate access to Materials by using our APIs" without agreements binding their
  users, and routes API use for Data Catalog datasets to those datasets' terms. We
  read CC BY 4.0 as governing, and the site would publish static files, not pass
  calls through to the API. The World Bank's contact for API questions is
  data@worldbankgroup.org.
- **Stability:** the path carries `v1`, and the terms warn that new API versions may
  not be compatible. Dataset versions are part of the path (`cru_ts4.10`), so the
  adapter has to pin them. The gridded files are also on AWS
  (`s3://wbg-cckp/`, no account) as a fallback that needs zonal statistics.
- **Fit:** country series, directly. By far the cheapest way to projections and to
  ERA5 per country.

#### CMIP6 on the Copernicus CDS, the IPCC AR6 Atlas data, and NASA NEX-GDDP-CMIP6

- **CDS `projections-cmip6`:** model grids. Licence CC BY 4.0 under the
  [CMIP6 terms](https://pcmdi.llnl.gov/CMIP6/TermsOfUse/TermsOfUse6-2.html). The CDS
  warned on 2026-11-26 that some request combinations will be removed.
- **CDS `projections-climate-atlas`** (IPCC AR6 Interactive Atlas): 1° multi-model
  grids, CC BY 4.0, frozen.
- **NEX-GDDP-CMIP6** ([NCCS](https://www.nccs.nasa.gov/services/data-collections/land-based-products/nex-gddp-cmip6)):
  daily, 0.25°, CC0, 38 TB on AWS. Too big except as a one-off subset job.
- **Fit:** grids, then zonal statistics, then the country series.

All three need the same zonal-statistics step as ERA5. Projections also bring
scenario and ensemble dimensions that the country-series table does not have yet,
which CLIMATEDIARY-43 has to design.

### Extreme events

- **EM-DAT** ([licence](https://doc.emdat.be/docs/legal/database-license-agreement/)):
  disaster events since 1900.
  - It needs an account, and outputs may not redistribute a substantial part of the
    database.
  - Copies on HDX are CC BY-NC-ND.
  - Ruled out.
- **HadEX3** ([Met Office](https://www.metoffice.gov.uk/hadobs/hadex3/)): more than 80
  gridded extremes indices under the Open Government Licence, but it stops in 2018.
  Useful only as a historical check.
- **Compute our own:**
  - GSOY already carries some extremes counts, such as days at or above 90 °F and
    days at or below 32 °F (CLIMATEDIARY-39 adds the remaining GSOY measurements).
  - Standard ETCCDI indices (hottest day, warm nights, heavy-precipitation days) can be
    computed from GHCN-Daily, streamed one year at a time from NOAA's S3 bucket.
  - This is the only path that is open, current and per station.

### Fire

Checked for CLIMATEDIARY-115 on 2026-12-24.

The two sources measure different things. GWIS gives **burned area**. FIRMS gives
**active fire detections**: points where a satellite saw heat when it passed over, which
are not an area.

#### GWIS burned area (MODIS MCD64A1)

- **Publisher:** European Commission Joint Research Centre, Global Wildfire Information
  System (GWIS). Country profiles
  [user guide](https://data.effis.emergency.copernicus.eu/apps/country.profile/user_guide_2025.pdf)
  (version 2025, October 2026) and
  [downloads page](https://gwis.jrc.ec.europa.eu/apps/country.profile/downloads).
- **What:** burned area in hectares per country and first-level region, split into
  forest, savannas, shrublands and grasslands, croplands and other. The same pages offer
  fire perimeters (GlobFire, from which the number of fires comes) and emissions.
- **Years and step:** monthly, 2002–2025. A VIIRS series (VNP64A1) covers 2013–2025.
- **Format and access:** one zipped CSV over HTTPS, no account or key.
  - `https://data.effis.emergency.copernicus.eu/apps/country.profile/MCD64A1_burned_area_full_dataset_2002_2025.zip`
    *(versioned: the years are in the name)*.
  - Columns, read from the start of the file: `year, month, gid_0, country, gid_1,
    region, forest, savannas, shrublands_grasslands, croplands, other`. A country is
    the sum of its regions.
  - The app also calls a JSON API at `https://cprof.effis.emergency.copernicus.eu/api/v3/`
    (`banf?level=ADM0&value=GRC&...`). No documentation was found for it, so the adapter
    should not depend on it.
  - A separate weekly API
    (`https://api2.effis.emergency.copernicus.eu/statistics/v2/gwis/weekly?country=GRC&year=2026`)
    has the current year. Its 2025 total for Greece (42,189 ha) differs from the
    country profile's (49,565 ha), and no description of its method was found. Do not
    mix the two.
- **Size:** 12.4 MB zipped, 65.7 MB unzipped (VIIRS: 11.2 MB zipped).
- **Updates:** the file holds complete years; it was last changed on 2026-08-25. No
  release schedule was found. The underlying product is
  [about two months behind](https://gwis.jrc.ec.europa.eu/about-gwis/technical-background/burnt-areas).
  Past values can change when the product is reprocessed.
- **Licence:** CC BY 4.0 for content the EU owns
  ([GWIS data licence](https://gwis.jrc.ec.europa.eu/about-gwis/data-license)), and the
  [data and services page](https://gwis.jrc.ec.europa.eu/applications/data-and-services)
  applies it to the data provided. Give credit and indicate changes.
  - Suggested credit: "Burned area: Global Wildfire Information System, European
    Commission Joint Research Centre (CC BY 4.0), from NASA MODIS MCD64A1. Summed per
    country and year by Climate Diary."
  - The CSV carries no licence text of its own.
  - GWIS draws countries with
    [GADM 3.6](https://data.effis.emergency.copernicus.eu/apps/country.profile/user_guide_2025.pdf),
    whose [licence](https://gadm.org/license.html) forbids redistribution and commercial
    use without permission. We would publish GWIS's totals, never GADM shapes. Whether
    GADM's terms reach totals computed with its shapes could not be confirmed; we rely
    on the licence the JRC gives.
- **Small fires:** the guide reports a global omission error of 72.6% and a commission
  error of 40.2% for the Collection 6 product, so much burning is missed. A pixel is
  about 21 ha; burns much smaller than that are likely to be missed (our reading). The
  [fire perimeters](https://data.effis.emergency.copernicus.eu/apps/country.profile/GF_README.txt)
  drop fires under four pixels (about 86 ha), so fire counts miss more than burned area
  does.
- **Farm burning:** included, in the `croplands` column, so it can be shown apart. The
  class includes mixed cropland and natural vegetation.
- **Satellite breaks:** MCD64A1 combines the Terra and Aqua satellites.
  [NASA set 1 December 2026 as Terra's last day of science data](https://science.nasa.gov/blogs/science-news/2026/11/17/nasas-terra-mission-to-end/),
  so months after it should not be compared without a check. What the product will be built
  from after that, and whether GWIS will move to another satellite, could not be
  confirmed. The VIIRS series does not solve it: its satellite, Suomi NPP,
  [was due to stop delivering on 2 November 2026](https://firms.modaps.eosdis.nasa.gov/content/notifications/firms/news.html).
  MODIS and VIIRS totals differ (Greece 2025: 49,565 against 50,939 ha), so they must
  not be joined.
- **Season length:** yes, in months. GWIS defines the fire season as
  [the months that make up 80% of the year's burned area](https://data.effis.emergency.copernicus.eu/apps/country.profile/user_guide_2025.pdf).
- **Country codes:** GADM's `gid_0`, mostly ISO 3166-1 alpha-3, with its own codes for
  some areas (Kosovo `XKO`, Akrotiri and Dhekelia `XAD`).
- **Fit:** country series, directly: sum regions and months. No zonal statistics. The
  API answers zero for countries with no burned area (Malta, Singapore); whether the CSV
  lists those rows was not checked, and the adapter must not read a missing row as zero
  without confirming it.

#### NASA FIRMS active fire detections

- **Publisher:** NASA, Fire Information for Resource Management System (FIRMS).
  [Country summaries](https://firms.modaps.eosdis.nasa.gov/country/)
- **What:** one row per detection, with position, date, time, confidence, fire radiative
  power and, in the yearly files, a `type` (vegetation fire, volcano, other static
  source, offshore). Not burned area.
- **Years and step:** dated detections. Yearly country files cover MODIS 2000–2025,
  VIIRS on Suomi NPP 2012–2025 and VIIRS on NOAA-20 2018–2025; none for NOAA-21 or 2026.
- **Format and access:** CSV per country and year, and one zip of all countries per
  sensor and year, no account. A country with no detections has no file.
  - `https://firms.modaps.eosdis.nasa.gov/data/country/zips/modis_2025_all_countries.zip`
  - The [API](https://firms.modaps.eosdis.nasa.gov/api/) needs a free `MAP_KEY`, and its
    country endpoints are marked unavailable.
- **Size:** 65 MB for MODIS 2025, about 330 MB for each VIIRS sensor in 2025.
- **Updates:** the 2025 files are dated 2026-10-10. No schedule was found.
- **Licence:** NASA
  [promotes full and open sharing](https://firms.modaps.eosdis.nasa.gov/data/country/AttributesReadme.txt)
  and asks anyone who passes the data on to follow the citation guidelines and copy or
  link the disclaimer. No restriction on republishing was found.
- **Small fires:** MODIS
  [routinely detects fires of about 1,000 m²](https://modis-fire.umd.edu/files/MODIS_C6_C6.1_Fire_User_Guide_1.0.pdf),
  but only while they burn at an overpass and are not hidden by cloud, smoke or canopy.
  The VIIRS minimum was not confirmed.
- **Farm burning:** included among vegetation fires; there is no separate class.
- **Satellite breaks:** counts depend on the sensor, so MODIS and VIIRS are separate
  series. NASA announced the end of Terra (MODIS) for 1 December 2026 and of Suomi NPP
  (VIIRS) for 2 November 2026, which leaves NOAA-20 from 2018 as the VIIRS record that continues. Aqua's end
  date was not confirmed.
- **Country codes:** files are named by English country name. Which boundaries place a
  detection in a country could not be confirmed.
- **Season length:** yes, to the day, from the detection dates.
- **Fit:** country series after counting detections per country and year. Low licence
  risk, but large downloads and no area.

#### Recommendation and choice

**Use GWIS burned area from MODIS MCD64A1. Do not use FIRMS.**

Chosen on 2026-12-24 as a delegated decision, not yet reviewed by Dean, who can change
it.

| Value per country and complete year | Unit | From |
|---|---|---|
| Burned area, all land cover | hectares | sum of all columns, regions and months |
| of which on cropland | hectares | the `croplands` column |
| Fire season length | months | fewest months that hold 80% of the year's burned area |

- A visitor asks how much burned. Only burned area answers that; a detection count
  depends on the sensor and on when it passed over.
- MODIS has 24 complete years against VIIRS's 13, and the guide gives its error rates.
- The total keeps farm burning, and the cropland value shows how much of it there is.
- Publish 2002–2025. Add 2026 and later only once GWIS says how it treats the end of
  Terra.
- Publish no number of fires (the perimeters drop small fires and were rebuilt in a way
  that [must not be mixed with the old release](https://data.effis.emergency.copernicus.eu/apps/country.profile/GF_README.txt)),
  no emissions and no FIRMS counts.
- The season rule is a method choice for CLIMATEDIARY-118, which also has to decide
  what to show when a year burns too little for a season to mean anything.

## Ranking

Value is to a visitor of a per-country climate site. Effort is for a new adapter,
given the pipeline as designed.

| Rank | Source | Topic | Value | Effort | Main risk |
|---|---|---|---|---|---|
| 1 | Global Carbon Budget (Zenodo) | CO2 per country | High | Low | New record each year |
| 2 | NOAA GML CO2 | Atmospheric CO2 | High | Very low | Needs the global-series convention |
| 3 | ERA5 monthly via CDS | Temperature for sparse countries, live temperature | High | Medium-high | Account and token; zonal statistics; queue times |
| 4 | NSIDC Sea Ice Index | Ice, live | Medium | Very low | Reduced service level |
| 5 | World Bank CCKP | Projections, ERA5 per country | High | Low | API documented only briefly; no stated rate limit |
| 6 | GHCN-Monthly v4 | Temperature (homogenised) | Medium-high | Medium | NCEI outage today; licence wording |
| 7 | World Bank WDI | Population, GDP | Medium | Low | Aggregate rows; per-indicator terms |
| 8 | CRU-CY | Temperature and rain per country | Medium | Low | ODbL share-alike |
| 9 | GRACE ice sheets, NASA-SSH sea level | Ice, sea level | Medium | Low-medium | Earthdata login secret |
| 10 | Extremes from GHCN-Daily | Extreme events | Medium-high | High | 114 GB streamed; method work |
| 11 | WGMS glaciers | Ice | Medium (36 countries) | Medium | Yearly versioned zip, 39 MB |
| 12 | PSMSL tide gauges | Sea level | Medium | Medium | No stated licence |
| 13 | OpenAQ | Air quality | Medium | High | Per-provider licences, hourly volume |
| 14 | WHO air quality database | Air quality | Low-medium | Low | Restrictive, revocable terms |
| — | Berkeley Earth, EDGAR CO2, EM-DAT | — | — | — | Licence rules them out |
| — | HadEX3, NOAA altimetry CSVs, NASA GMSL v5.2 | — | — | — | Stale |

The top four together cover CO2 (country and atmosphere), better temperature coverage
and one live ice signal. Three of them need no account. The fifth, CCKP, makes
CLIMATEDIARY-43 cheap: its licence allows reuse (see above). CLIMATEDIARY-42 should
weigh its ready-made ERA5 country values before computing them itself.

## Suggested follow-up items

On 2026-12-03 Dean picked items 2, 4, 5 and 7, which became CLIMATEDIARY-47
(atmospheric CO2), CLIMATEDIARY-50 (sea ice), CLIMATEDIARY-48 (CCKP check) and
CLIMATEDIARY-49 (data licence per file). Items 1 and 3 carry the recommendations as
comments on CLIMATEDIARY-41 and CLIMATEDIARY-42, and CLIMATEDIARY-43 has a comment on
CCKP. Items 6 and 8 stay ideas for later.

1. **CO2 emissions per country** is CLIMATEDIARY-41, which exists: build it on the GCB
   Zenodo CSV. Population comes from GCB's own file.
2. **Global series: atmospheric CO2.** A NOAA GML adapter, plus the convention for
   world and region rows in the country series (an `architecture.md` addition).
3. **Gridded temperature for countries with few stations** is CLIMATEDIARY-42, which
   exists: build it on ERA5 monthly means, with CRU-CY as a cross-check. It shares a
   zonal-statistics step that projections reuse.
4. **Sea ice extent.** An NSIDC adapter; depends on item 2's convention.
5. **Confirm the CCKP licence and API** (a small research item), then use it in
   CLIMATEDIARY-43.
6. **GHCN-Monthly v4 as a second temperature source**, after CLIMATEDIARY-7 says how
   homogenised and raw series sit together.
7. **State a data licence for each output file** on the Data page and in releases
   (part of CLIMATEDIARY-38, or a new item).
8. Later: ice sheets and global sea level (one Earthdata login), extremes indices from
   GHCN-Daily, glaciers, tide gauges, air quality.

## Open questions

- **NCEI licence wording.** No NCEI page confirmed it today: the product pages state
  none, and the metadata pages timed out during the outage. NOAA data is normally US
  public domain. Re-check when NCEI is back. This also affects GSOY (CLIMATEDIARY-5).
- **CCKP API stability and limits:** no numeric limit or change policy was found.
- **PSMSL redistribution terms:** ask PSMSL before building an adapter.
- **CDS queue limits:** check by running one real ERA5 request in CLIMATEDIARY-42.
