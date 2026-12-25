# Changelog

Notable changes to Climate Diary are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

The revamp: a static site fed by a reproducible data pipeline replaces the 2023 stack.

### Changed

- Each [download table](docs/design/published-outputs.md#parquet-tables) holds one source
  and is named `<source>-<table>` (`gsoy-country-series`), so it carries that source's
  terms and no other's. The old names, and their "latest" links, are gone from the next
  data release on.
- GHCN-Monthly's [source collections](docs/research/ghcnm-source-terms.md) are published
  under their own terms: ECA&D's monthly series, HadISD, HISTALP and SACA&D values, and
  everything computed from them, are in the files marked restricted, and the other files
  made from GHCN-Monthly are no longer barred from commercial use.

### Added

- A [local MCP server](mcp-server/README.md) that lets your own AI assistant answer from the
  published data, run from a clone for now.
- [French and Greek](docs/design/translations.md): every page, at `/fr/` and `/el/`, with names,
  numbers and dates as each language writes them, and a language switch in the header.
- [Warm days and heavy rain days](docs/research/gsoy-archive.md#every-measurement-coverage-and-choice):
  the days a year that reach 21.1 °C (70 °F) and those with at least 25.4 mm (1 inch) of
  precipitation, as country series, maps and downloads. They appear with the next data release.
- [Frost-free days in a row around summer](docs/design/frost-free-season.md): the days between
  the last freeze of spring and the first of autumn, as country series, maps and downloads.
  They appear with the next data release.
- [Maximum and minimum temperature from ERA5](docs/design/era5-measurements.md) for countries
  whose weather stations make no series, for the world and for its regions, and ERA5's
  precipitation as a line beside a country's stations.
- [Comparing places](docs/design/compare.md): series for the world regions of the UN M49
  standard, a page that charts up to five countries or regions, a ranking of countries by
  warming with how sure each place is, and each country's trend beside its region's and the
  world's. The pages appear once a data release holds the new files.
- [Towns](docs/design/lifetime.md#towns) in weather in your lifetime: the comparison for a town, from
  the nearest weather station with a long enough record, with town names from GeoNames
  (`climate-diary towns`) and the new `towns/` and `town-stations/` files.
- [Glaciers](docs/design/glaciers.md) in the data: the yearly mass balance of the measured
  glaciers and its running total, from the World Glacier Monitoring Service
  (`climate-diary wgms-fog`). Once a data release holds them, a country page lists its glaciers
  and each has a [page of its own](docs/design/glaciers.md#the-pages).
- [Fires](docs/design/fires.md) in the data: the area that burned in each country since 2002,
  how much of it was cropland and how long the fire season lasted, from the Global Wildfire
  Information System (`climate-diary gwis-burned-area`). Once a data release holds them, each
  country page has a [Fires section](docs/design/fires.md#the-section) with a yearly chart,
  the worst years and a table, and the map shows the share of each country's land that burned.
- [Weather in your lifetime](docs/design/lifetime.md): a page that compares hot days, frost
  days and rain in a reader's first ten years with the latest ten, by birth year and
  country, from the new `lifetime/<CODE>.json` files.
- [CO2 emissions](docs/design/co2-emissions.md) of each country from the Global Carbon
  Project, in total and per person: `climate-diary gcb-fossil-co2` reads them, and the map
  and the country pages show them once a data release holds them.
- [Temperature projections](docs/design/country-projections.md) on the country pages:
  the CMIP6 range and median under three emission scenarios in four 20-year periods,
  after the observed years, where the data release holds them.
- The data refreshes on its own twice a week: when a source changed, a
  [scheduled workflow](docs/design/refresh.md) runs the pipeline, refuses a sudden drop
  from the live data, publishes a release and deploys the site from it.
- The smoothed (LOWESS) line of every shown station and ERA5 series in the
  [published outputs](docs/design/published-outputs.md#seriescodejson): in the series
  files, and in tables of its own, restricted where the series is.
- The CMIP6 projections, per scenario and at global warming levels, in the
  [published outputs](docs/design/published-outputs.md#projections) where they were made:
  a file per country and two tables, restricted where a country's offset comes from a
  restricted series.
- A [logo](docs/design/logo.md): a diary whose cover is the warming stripes, in the site
  header, the preview images, the README and every favicon, which a script now draws
  from the hand-written mark.
- A [Data page](docs/design/data-downloads.md) that lists every download with its size,
  licences and stable and versioned URLs, describes every column with its unit and says how
  to cite the data; CSV versions of the country series, decade, trend and smoothed-line tables; and a CSV
  of every country page's series.
- How the station and ERA5 mean temperature series of the reference countries compare, in
  the [published outputs](docs/design/published-outputs.md#comparison-era5json) and on the
  Methodology page.
- schema.org structured data for the site, the data version and every country page, and a
  [preview image](docs/design/structured-data.md) of every country for shared links,
  drawn at build time.
- [Warming stripes](docs/design/warming-stripes.md) on every country page with a mean
  temperature anomaly series, to download as SVG or PNG and to embed, on one colour
  scale for all countries.
- The site is built from the published data release and is open to search engines;
  its footer and Data page link the release and its tables
  ([how](docs/design/deploy.md#data)).
- ERA5 anomalies, decades, normals and trends in the
  [published outputs](docs/design/published-outputs.md): as the headline series where the
  stations give none, as a comparison line elsewhere, with the countries where the two
  trends differ marked.
- Visits counted with Google Analytics 4, only after consent, and a privacy and cookies
  page ([how](docs/design/analytics.md)).
- Values from ECA&D and from synoptic summaries of stations outside the United States, and
  every series computed from them, are published only in
  [files of their own](docs/design/published-outputs.md#restricted-values) under their
  non-commercial terms; the release notes name every station supplier with its terms.
- A [page for every country and region](docs/design/country-pages.md) of the new site,
  with its temperature trend in words and the latest values, and a searchable list.
- The site's About and Methodology pages, with every source credited, and rewritten
  READMEs.
- A review of the 2023 codebase and an accepted
  [architecture](docs/design/architecture.md) for the rebuild.
- The new `pipeline/` (Python) and `web/` (Astro) projects, with one command that
  runs every test suite.
- Tests, lint and builds run in GitHub Actions.
- Weekly dependency updates for the pipeline, the site and the workflows, through
  Dependabot.
- Shared editor settings, and formatting that CI checks: ruff for Python, Prettier for
  the rest of `pipeline/` and `web/`.
- Cloudflare Pages chosen to [host](docs/design/hosting.md) the new site.
- Contributing guide, code of conduct, security policy, data and licence notices,
  and issue and pull request templates.
- The first pipeline stage: `climate-diary gsoy` downloads NOAA's GSOY archive when it
  changes and writes every station's yearly values, from 1763 on, to
  [station tables](docs/design/station-observations.md).
- `climate-diary ghcnm` adds NOAA's homogenised monthly mean temperature
  ([GHCN-Monthly v4](docs/design/ghcnm.md)) as a second station source, which `quality`,
  `assign` and `aggregate` treat like GSOY (`--source ghcnm`).
- `climate-diary noaa-gml` adds yearly [atmospheric CO2](docs/design/atmospheric-co2.md),
  global and at Mauna Loa, from NOAA's Global Monitoring Laboratory.
- `climate-diary nsidc-sea-ice` adds yearly Arctic and Antarctic
  [sea ice extent](docs/design/sea-ice.md) from NSIDC's Sea Ice Index.
- `climate-diary quality` marks which station values are good enough to use, by
  [quality rules](docs/design/quality-rules.md) with their thresholds in a data file,
  and counts what each rule drops.
- `climate-diary assign` gives every station a country by its coordinates and Natural
  Earth's country boundaries, and writes the [station inventory](docs/design/station-inventory.md)
  with each station's years and ISO codes.
- `climate-diary aggregate` computes each country's
  [yearly series](docs/design/country-yearly-series.md) per measurement from its stations
  (fitted station normals, 2.5° grid boxes, coverage rules, 1991–2020 anomalies and an
  uncertainty band), keeping years that are not shown with the reason. Its test sample
  of real station values is not under the MIT licence (see [NOTICE.md](NOTICE.md)).
- `climate-diary trends` computes each country series'
  [decadal values and trends](docs/design/country-trends.md): decade and 30-year means of
  the shown years, and trends per decade since 1971 and over the whole record (least
  squares with a 95 % interval widened for persistence, and Theil–Sen), with the reason
  where a series is too short or sparse for one, and the smoothed (LOWESS) line the charts
  draw over each series.
- `climate-diary cckp-era5` adds yearly mean temperature for every country from the ERA5
  reanalysis, averaged over each country's shape ([how](docs/design/gridded-temperature.md)),
  and `climate-diary compare-era5` compares it with the station series. The
  [methodology](docs/design/methodology.md) says when the site shows it.
- `climate-diary trends --source cckp_era5` gives every country's ERA5 series its
  1991–2020 anomalies, decades, 30-year means,
  [trends](docs/design/country-trends.md#the-era5-series) and the smoothed line, by the
  station series' method.
- `climate-diary cckp-cmip6` adds CMIP6 temperature [projections](docs/design/projections.md)
  per country from the World Bank Climate Change Knowledge Portal, re-based to 1991–2020
  with the country's headline station series (GHCN-Monthly, or GSOY in its place), else
  ERA5; ERA5 also where that station series has too few years in 1995–2014.
- `climate-diary cckp-cmip6-levels` adds each country's temperature at +1.5, +2, +3 and
  +4 °C of global warming, from CCKP's per-model CMIP6 grids
  ([warming levels](docs/design/warming-levels.md)).
- `climate-diary publish` writes one versioned output set: a manifest with every
  source's version and every file's checksum, JSON files for the site (country index,
  one series file per country, one map file per measurement) and Parquet tables for
  downloads, rounded by unit and described by JSON Schema
  ([published outputs](docs/design/published-outputs.md)). `climate-diary release`
  publishes a set as a GitHub release.
- The published set holds the GHCN-Monthly series: for mean temperature it is the series
  the site shows, with GSOY as a comparison line, or GSOY in its place, with the reason,
  where only GSOY has enough years.
- The new site's [shell](docs/design/site-shell.md): header, navigation, footer with
  data credits and version, a light and dark theme, pages for the map, countries, about,
  methodology and data, and map links that keep the measurement and years. It builds
  from one output set, checked against its manifest and schemas, or from a made-up
  sample.

### Removed

- Leftover folders of the 2023 project that nothing used.
- The 2023 stack: the React frontend (`diary/`), the Flask API (`diary_api/`), the
  InfluxDB importer (`gsoy_importer/`), Grafana, nginx and the Docker Compose file.
  [The last commit with them](https://github.com/deandalianis/climate-diary/tree/2ed55da7d343cad3c1faae2cf2a804d47d7bd771)
  is the place to read them. They have known security holes
  ([review](docs/research/2026-12-03-codebase-review.md)), so do not deploy them.
