[![CI](https://github.com/deandalianis/climate-diary/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/deandalianis/climate-diary/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/src/assets/logo/logo-dark.svg">
    <img src="web/src/assets/logo/logo.svg" alt="Climate Diary" height="56">
  </picture>
</h1>

Climate Diary turns public climate records into yearly values and trends for countries,
for anyone to read and check. A Python pipeline makes versioned data files; a static
site, in English, [French and Greek](docs/design/translations.md), shows what is in them and
works out no climate number itself.

**Being rebuilt.** The 2023 site is offline. The new one is deployed from `main` to
<https://climatediary.org> by a CI run that is started by hand (`gh workflow run ci.yml --ref main`)
or by the data refresh, never by a push or pull request, and built from a published
[data release](https://github.com/deandalianis/climate-diary/releases)
([how](docs/design/deploy.md)). With a Google Analytics ID set for the deploy, it counts
visits only for visitors who accept; a fork or a local build has no analytics
([how](docs/design/analytics.md)). A contact form is there in the same way, only in a deploy
that has its key ([how](docs/design/contact.md)).

![The new site, built from the made-up sample data](docs/images/site.png)

*The picture shows made-up sample data; its numbers are not climate records.*

## How it fits together

```mermaid
flowchart LR
  sources["Data sources"] --> pipeline["pipeline/<br/>Python"]
  pipeline --> outputs["Versioned outputs<br/>JSON, Parquet, CSV"]
  outputs --> web["web/<br/>Astro static site"]
  web --> host["Cloudflare Pages<br/>HTTPS, CDN"]
  host --> mcp["mcp-server/<br/>on your computer"]
```

| Folder | What it holds |
|---|---|
| [`pipeline/`](pipeline/README.md) | The data pipeline (Python, uv, Polars) and the JSON Schema of its outputs |
| [`web/`](web/README.md) | The static site (Astro, TypeScript): a full-page [world map](docs/design/world-map.md), a night globe, on the home page, and a [page for every country](docs/design/country-pages.md), with [charts of its series](docs/design/country-charts.md), [fires](docs/design/fires.md#the-section), [warming stripes](docs/design/warming-stripes.md) and [temperature projections](docs/design/country-projections.md), and a searchable list of them, and a page for each [glacier](docs/design/glaciers.md#the-pages) with enough measured years, and the [weather stations](docs/design/stations.md) behind the numbers on both; a page compares the [weather in a reader's lifetime](docs/design/lifetime.md), by birth year and country, or by town from its nearest weather station; others [compare countries, regions and the world and rank countries by warming](docs/design/compare.md); readers can compare with 1991–2020 or a [reference period of their choice](docs/design/reference-period.md) |
| [`mcp-server/`](mcp-server/README.md) | A local [MCP server](docs/design/mcp.md) (Python): read-only tools that let your own AI assistant answer from the published data. [How it is published](docs/design/mcp-publishing.md) |
| [`docs/design/`](docs/design/architecture.md) | How things are built and why; [the methodology](docs/design/methodology.md) says how the numbers are made |
| [`docs/research/`](docs/research/2026-12-03-codebase-review.md) | Findings, among them the review of the 2023 code |
| `tools/` | The test runner |

## Run the site

Needs the Node.js version in [`web/.nvmrc`](web/.nvmrc).

```sh
git clone https://github.com/deandalianis/climate-diary.git
cd climate-diary/web
npm ci
npm run dev
```

Open the address it prints. Without real data, the site shows a small made-up sample and
says so on every page; [how to use real data](web/README.md#data), a release's or your
own pipeline run's. CI also holds the built site to a
[performance budget](docs/design/performance.md).

## Run the pipeline on a sample

Needs [uv](https://docs.astral.sh/uv/), which installs the right Python itself. These
commands, from the repository folder, run the station stages on the six real GSOY station
files kept for the tests. Apart from uv's own installs, only `assign` goes online, for the
Natural Earth country shapes.

```sh
cd pipeline
mkdir data
tar -czf data/gsoy-sample.tar.gz -C tests/fixtures/gsoy RQC00664614.csv SFM00068591.csv USC00047866.csv USC00506672.csv USW00012953.csv USW00012979.csv
uv run climate-diary gsoy --archive data/gsoy-sample.tar.gz --out data/sample
uv run climate-diary quality --data-dir data/sample
uv run climate-diary assign --out data/sample
uv run climate-diary aggregate --data-dir data/sample
uv run climate-diary trends --data-dir data/sample
```

The tables and a report per stage are then in `pipeline/data/sample/`. Six stations are
too few for any country series to be shown; a full run on the real archives is in the
[pipeline README](pipeline/README.md).

## Ask your own assistant

[`mcp-server/`](mcp-server/README.md) is a small program you run on your own computer. It
gives an assistant app that speaks the
[Model Context Protocol](https://modelcontextprotocol.io/), such as Claude Desktop or
Claude Code, tools for the past climate, trends, comparisons and projections of countries,
read from the data the site serves. The site itself runs no AI. [Install it](mcp-server/README.md#install)
from PyPI, or in Claude Desktop with one file. The site's
["Use with AI" page](docs/design/use-with-ai.md) explains it to readers.

## Data and licences

| Data | Source |
|---|---|
| Station yearly values | NOAA NCEI, [Global Summary of the Year](https://doi.org/10.7289/JWPF-Y430) |
| Homogenised mean temperature | NOAA NCEI, [GHCN-Monthly v4](https://doi.org/10.7289/V5XW4GTH) |
| Gridded temperature, and precipitation beside the stations' | ERA5 (Copernicus), through the [World Bank Climate Change Knowledge Portal](https://climateknowledgeportal.worldbank.org) |
| Precipitation of the world and its regions | Deutscher Wetterdienst, [GPCC Precipitation Analysis](https://doi.org/10.5676/DWD_GPCC/MONTHLY_V2025_100), CC BY 4.0 |
| Temperature projections | CMIP6 models, through the same portal: per scenario, and at +1.5 to +4 °C of [global warming](docs/design/warming-levels.md) |
| CO2 emissions per country | Global Carbon Project, [national fossil CO2 emissions](https://doi.org/10.5281/zenodo.5569234), CC BY 4.0 |
| Burned area per country | European Commission, Joint Research Centre, [GWIS country profiles](https://gwis.jrc.ec.europa.eu/apps/country.profile/downloads), CC BY 4.0 |
| Mass balance of glaciers | World Glacier Monitoring Service, [Fluctuations of Glaciers database](https://wgms.ch/data_databaseversions/), open access with citation |
| Atmospheric CO2 | [NOAA Global Monitoring Laboratory](https://gml.noaa.gov/ccgg/trends/) |
| Sea ice extent | [NSIDC Sea Ice Index](https://nsidc.org/data/g02135/versions/4) |
| Town names and places | [GeoNames](https://www.geonames.org/), CC BY 4.0 |
| Country boundaries | [Natural Earth](https://www.naturalearthdata.com/) |
| World regions | UN Statistics Division, [M49 standard](https://unstats.un.org/unsd/methodology/m49/) |

The code is under the [MIT licence](LICENSE). The data is not: each published file follows
the terms of the sources it is made from, which `manifest.json` states file by file and the
release notes asset by asset; some may not be used commercially, and some not passed on
([how it is worked out](docs/design/published-outputs.md#licences)). Values from suppliers
whose terms forbid commercial use (ECA&D, HadISD, HISTALP, SACA&D, and synoptic summaries
of stations outside the United States) are only in files marked restricted. Credits and
terms are in [NOTICE.md](NOTICE.md). The data is published as
[releases](https://github.com/deandalianis/climate-diary/releases) named `data-<version>`;
the site shows the newest. They are refreshed twice a week by a
[scheduled workflow](docs/design/refresh.md), and a
[daily check](docs/design/hosting.md#monitoring-and-alerts) fails, and so sends an email,
when the live site does not answer or its data falls behind the sources.
The site's [Data page](https://climatediary.org/data/) lists every file, Parquet, CSV
and JSON, with its terms and columns; `https://climatediary.org/data/latest/<asset>`
always leads to that release asset of the version the site shows
([how](docs/design/data-downloads.md)). `https://climatediary.org/data/latest/index.json`
lists the single JSON files a program can read from the site
([addresses](docs/design/data-downloads.md#addresses-programs-depend-on)).

## Contributing

`python tools/run_tests.py` runs every test suite (`--list` shows which; run `npm ci` and
`npx playwright install --only-shell chromium` in `web/` first). See [CONTRIBUTING.md](CONTRIBUTING.md), the
[code of conduct](CODE_OF_CONDUCT.md), the [security policy](SECURITY.md) and the
[changelog](CHANGELOG.md).
