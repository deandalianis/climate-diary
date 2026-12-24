# Architecture

Status: **accepted** by Dean on 2026-12-03 (CLIMATEDIARY-2).

This note fixes the shape of the rebuilt Climate Diary. Every build item from
CLIMATEDIARY-8 onwards follows it; a change to it is a new decision recorded below.
The reasons for leaving the 2023 stack are in
[the codebase review](../research/2026-12-03-codebase-review.md).

## What the system has to do

Climate Diary is read-only. It shows yearly climate values per country on a world map
and in charts, and it lets people download the numbers. The source, NOAA's Global
Summary of the Year (GSOY), changes at most a few times a month. Nothing a visitor does
changes any data.

It must cost nothing to run. Every service below is chosen from free tiers that a
public open-source repository gets: GitHub Actions on standard GitHub-hosted runners
(free for public repositories; larger runners are paid and not used), GitHub releases
for data files, and a static host's free plan. A choice that needs a paid plan is a
new decision. The one cost accepted so far is the yearly fee of the domain
([hosting](hosting.md)).

So the whole system is a batch job that turns the GSOY archive into files, and a site
built from those files. There is no database, no API server and no process that has
to stay alive between refreshes.

```mermaid
flowchart LR
  sources["Data sources<br/>NOAA GSOY, station inventory,<br/>country boundaries, later more"]
  pipeline["pipeline/<br/>Python: adapters, quality,<br/>aggregation, trends"]
  outputs["Published outputs<br/>JSON + Parquet, versioned<br/>GitHub releases"]
  web["web/ build<br/>Astro"]
  host["Static host<br/>HTTPS, CDN"]
  sources --> pipeline --> outputs --> web --> host
```

## Decisions

### 1. Pipeline: Python with uv and Polars

- **Choice.** `pipeline/` is a Python package managed with `uv` (lock file committed,
  Python version pinned in `.python-version`). Data work uses Polars. Linting and
  formatting with ruff, tests with pytest against small fixture archives.
- **Why.** The data is at most a few million station-year rows (CLIMATEDIARY-5
  measures it): one machine handles it in minutes, so no distributed tools are needed. Polars reads the GSOY CSVs, whose
  columns differ from station to station, and its transforms are plain functions that
  are easy to test one by one. Python keeps the climate method readable for people who
  check it, and has the geospatial tools for station-to-country assignment
  (shapely / geopandas or DuckDB spatial; CLIMATEDIARY-6 picks).
- **Main alternative.** DuckDB as the engine, with the method written in SQL. Equally
  fast and it writes Parquet natively, but long SQL is harder to unit-test and review
  step by step. DuckDB stays available for one-off analysis and for the spatial join
  if CLIMATEDIARY-6 finds it simpler.

### 2. Storage and output formats: files, versioned

- **Choice.** The pipeline keeps no state between runs except a download cache. Each
  run writes one output set:
  - `manifest.json`: output version, schema version, run time, the source archive's
    date and checksum, the pipeline commit, and the checksum of every file below;
  - small JSON files for the site (shapes in "How the site reads the outputs");
  - Parquet files with the full per-station and per-country tables, for downloads and
    analysis (CLIMATEDIARY-38).

  The schema of every output is written as JSON Schema in `pipeline/schema/`, and both
  projects test against it. Output sets are published as GitHub release assets, one
  release per data version (CLIMATEDIARY-18), never committed to the repository.
- **Why.** Files are the cheapest thing to host, cache and keep forever. Versioned
  releases make every number on the site traceable to a source archive and a pipeline
  commit, which the project's "traceable numbers" rule asks for. Parquet is the
  standard open format for tabular data; JSON is what the browser reads without extra
  code.
- **Main alternative.** A database (InfluxDB as in 2023, or Postgres) behind an API.
  It adds a server to run, secure and upgrade, for data that changes monthly and that
  every visitor reads in the same few shapes.

### 3. Site framework: Astro, TypeScript, no UI framework

- **Choice.** `web/` is an Astro site in strict TypeScript, built to static files. Each
  country and each measurement gets its own pre-rendered page. Interactive parts (the
  map, the time slider, chart tooltips) are small TypeScript islands written as plain
  scripts or custom elements, without React or another UI framework. npm is the
  package manager, Prettier formats, ESLint lints, Vitest runs unit tests, Playwright runs
  end-to-end tests ([end-to-end-tests.md](end-to-end-tests.md)).
- **Why.** Pre-rendered pages are what search engines and link previews read
  (review F27, F28), and they load fast on phones. Astro ships no JavaScript to a page
  unless an island needs it. The map and chart libraries below are framework-free, so
  a UI framework would only add weight and one more major version to keep up with
  (F24).
- **Main alternative.** A React single-page app (Vite, as in 2023) or Next.js. Familiar
  from the old code, but a single-page app is what made the site unindexable, and a
  server-rendered framework brings back a server.

### 4. Map: MapLibre GL JS with Natural Earth boundaries

- **Choice.** The world map uses MapLibre GL JS. Country shapes come from Natural Earth
  Admin 0 at 1:10m, ISO point of view, with disputed areas filled as
  [the boundaries note](../research/boundaries.md) says, simplified with mapshaper to 2%
  (about 84 KiB gzip) and shipped as a static GeoJSON file (gzip/brotli by the host),
  loaded after first paint. Countries are keyed by ISO 3166-1 alpha-3, one entry per code
  (249). The pipeline uses the same file unsimplified. No third-party basemap tiles at
  launch: the map is the country layer on a plain background, so no visitor request
  leaves the site.
  Country outlines for page thumbnails and social images are drawn at build time with
  d3-geo.
- **Why.** WebGL keeps panning, zooming and recolouring smooth when the time slider
  plays, and it scales to the tens of thousands of station points CLIMATEDIARY-35 adds.
  Natural Earth is public domain and has the territory and dispute handling the old
  hand-written FIPS table lacked (F7). The simplified file is 250 KiB, a third of the
  753 KB the 2023 site bundled, and 84 KiB compressed (F20). Clicking a country already
  identifies it from the feature, so the Nominatim and restcountries calls go away (F13).
- **Main alternative.** An SVG map drawn with d3-geo. Lighter and renders without
  JavaScript, but zooming to small countries and showing many stations is slow in SVG.
  Leaflet (the 2023 library) is also possible, but it draws GeoJSON as SVG or canvas
  without WebGL and needs plugins for what MapLibre does natively.

### 5. Charts: Observable Plot, rendered at build time

- **Choice.** Country and measurement charts use Observable Plot. Each chart is
  rendered to SVG during the Astro build (Plot accepts a server-side `document`), so it
  shows without JavaScript; an island adds tooltips and range selection on top.
  Plot reaches the browser in one case only: a reader who chooses another reference
  period gets the country page's charts redrawn there, with Plot loaded then
  ([reference period](reference-period.md)).
- **Why.** Plot's grammar fits the charts this site needs (yearly series, trend lines,
  anomaly bars, warming stripes) in a few lines each. SVG output is crisp, styleable
  with CSS, readable by screen readers with titles and descriptions, and indexable.
  It replaces Grafana iframes, each of which loaded a whole Grafana app (F23).
- **Main alternative.** Apache ECharts: richer built-in interactions, but canvas
  output (no server rendering, weaker accessibility) and a much larger bundle.

### 6. Hosting: static files on a CDN

- **Choice.** The built site is static files served over HTTPS from a CDN-backed static
  host, with security headers (CSP, HSTS, Referrer-Policy) set in the host's config.
  Which host and which domain is decided in CLIMATEDIARY-4; Cloudflare Pages is the
  default proposal, GitHub Pages the fallback.
- **Why.** Nothing to keep alive or patch, so the site cannot silently die as the
  home-server version did. Free tiers cover the traffic, and a CDN keeps it fast
  worldwide.
- **Main alternative.** Keep self-hosting on the home server behind nginx. It costs
  maintenance, exposes the home network and depends on one machine being up.

### 7. Data refresh: scheduled GitHub Actions

- **Choice.** A scheduled GitHub Actions workflow (twice a week; CLIMATEDIARY-27,
  [data refresh](refresh.md)) checks each
  source's `Last-Modified`/ETag (GSOY's archive first). If any source changed, it runs the pipeline,
  validates the outputs against the schema and sanity checks (country count, year
  range, no large unexplained jumps from the last version), publishes a new release,
  rebuilds the site and deploys it. A failed check stops the deploy and the live site
  keeps the last good data. Pull requests run the pipeline on fixtures only.
  Each run fits a standard runner (6-hour job limit).
- **Storage between runs.** Raw downloads (and the CMIP6 answers and warming-level
  summaries) are kept in the free Actions cache, which may be evicted at any time and then
  costs only a new download; output sets are kept as release assets; nothing else is
  kept. The site shows the newest data release, so a new release needs no commit.
- **Staying alive.** GitHub disables scheduled workflows in a public repository after
  60 days without repository activity. The refresh workflow re-enables itself through
  the Actions API on every run (no commits), and the data-freshness check in
  CLIMATEDIARY-46 alerts when the published data is older than expected, so a stopped
  schedule cannot go unnoticed.
- **Why.** The refresh is visible (every run has a log), reproducible (pinned
  dependencies, recorded source checksum) and needs no machine of our own. It replaces
  the cron container whose script no longer exists (F3).
- **Main alternative.** A cron job on a server or a cloud function. Either brings back
  a machine or a cloud account to maintain, for a job that runs a few times a month.

### 8. Data sources: one adapter per source, one common model

- **Choice.** NOAA GSOY is the first source, not a fixed part of the design. Each
  source is an adapter in `pipeline/src/climate_diary/sources/<source>/` that
  downloads its data, records the source version and checksum, and writes it into
  one of two common tables:
  - **station observations**: source, station, year, measurement, value, unit, and the
    quality attributes the source has (days missing, flags), with each station's
    location in a companion stations table
    ([station-observations.md](station-observations.md));
  - **country series**: source, country, year, measurement, value, uncertainty (empty
    when the source gives none), unit, for sources that already come per country or as
    grids aggregated to countries (CO2 emissions in CLIMATEDIARY-41, gridded
    temperature in CLIMATEDIARY-42), and for global and region series. Those have a
    reserved code in the country column, `WLD` for the world; only areas get codes, so
    a single site that stands for the world (Mauna Loa CO2) is its own measurement
    under `WLD` ([atmospheric CO2](atmospheric-co2.md), added 2026-12-03 by
    CLIMATEDIARY-47).

  Everything after the adapters (quality rules, station-to-country assignment,
  aggregation, trends, publishing) works on the common tables only and never on a
  source's own format. Measurements have source-independent IDs (for example
  `temperature.mean`) defined in `measurements.json`, with each source mapping its own
  codes (GSOY's `TAVG`) to them. Every published value carries its source, the
  manifest lists every source with its version and licence, and the site credits
  sources from that list.
- **What this covers.** Adding a source is a new adapter plus its measurement mapping;
  the site needs no change unless the source brings a new kind of chart. Replacing
  NOAA is a new adapter and switching off the old one; output schemas and the site
  stay the same. When two sources give the same measurement for the same country,
  `methodology.md` says which one the site shows (CLIMATEDIARY-7); the other stays in
  the downloads.
- **Main alternative.** Write the pipeline directly against GSOY and generalise when
  a second source arrives. Less code now, but GSOY's column names and station-ID
  rules would spread through every step and the output files, and the first new
  source would mean rewriting the pipeline and the site's data loading.

### 9. MCP server: a program on the reader's computer

- **Choice.** `mcp-server/` is a Python package that people install to ask their own AI
  assistant about the data ([the local MCP server](mcp.md)). It runs on their computer,
  reads the published files from the site and keeps a copy of those it has read. The
  site's build serves the files it needs and an index of them. It shares files with the
  pipeline and the site, no code.
- **Why.** It keeps the system as it is: files on a static host, nothing of ours that has
  to stay alive, no cost and no usage data. No AI runs on the site.
- **Main alternative.** A hosted server, which assistants on the web need. It may come
  later (CLIMATEDIARY-134), beside the static site and with the same tools.

## Folder layout

```
pipeline/            Python package (uv)
  src/climate_diary/   sources/<source>/ adapters, then quality, assign, aggregate, publish
  schema/              JSON Schema for every output file
  tests/               pytest, with fixture archives in tests/fixtures/
web/                 Astro site (npm)
  src/pages/           [...lang]/: the pages, in every language (translations.md); data files, images
  src/messages/        the texts, one folder per language
  src/islands/         map, time slider, chart interactions
  src/lib/             data loading and types, checked against pipeline/schema
  public/              boundaries, icons
  tests/               Vitest; e2e/ for Playwright
mcp-server/          MCP server people install (Python, uv; planned, see mcp.md)
docs/design/         decisions (this note, methodology, data contract notes)
docs/research/       findings
tools/               repository tooling (run_tests.py)
.github/workflows/   CI, refresh, deploy and monitoring
```

`tools/run_tests.py` already finds `pipeline/tests`, and `web`'s `npm test` and
`npm run test:e2e`, on its own.

## How the site reads the outputs

The site never computes a climate number; it only displays what the pipeline wrote.

1. **At build time** the site reads one output set: a local folder in development
   (`DATA_DIR`, written by a local pipeline run), or the newest GitHub data release in
   CI. The build fails if the manifest's schema version is
   not one the site supports or a file's checksum does not match.
2. **Pages** are rendered from `countries.json` (the country index with names, ISO
   codes and coverage), `series/<ISO3>.json` (every measurement's yearly and decadal
   values, trends and station counts for one country) and `measurements.json`
   (names, units, descriptions).
3. **The map** fetches `map/<measurement>.json` from the site itself when a visitor
   picks a measurement: one country-by-year table per measurement, small enough to
   load whole, so the slider never waits on the network.
4. The **Data** page links to the Parquet files and the release they come from.

Exact file shapes are in `pipeline/schema/`, described in
[published outputs](published-outputs.md) (CLIMATEDIARY-18). A release holds
`manifest.json`, the site's JSON files in `site-data.zip` and `site-data-restricted.zip`,
and each Parquet table.

## What was removed, and when

| Part | Replaced by | Removed |
|---|---|---|
| InfluxDB 2 and Flux queries | pipeline output files | CLIMATEDIARY-32 |
| `diary_api/` (Flask, Flask-RESTX) | static JSON files | CLIMATEDIARY-32 |
| Grafana and its dashboards | Observable Plot charts | CLIMATEDIARY-32 |
| `gsoy_importer/` and its cron container | `pipeline/` and the refresh workflow | CLIMATEDIARY-32 |
| `nginx/` | the static host's config | CLIMATEDIARY-32 |
| `docker-compose.yml` and the Dockerfiles | nothing (no services to run) | CLIMATEDIARY-32 |
| `diary/` (React, Mantine, Leaflet) | `web/` | CLIMATEDIARY-32 |
| `flow_chart/`, `proposal/`, `geoDataCleaner/` | nothing | CLIMATEDIARY-10 |

The 2023 stack stayed in the repository, unchanged and without new features, until the
new site was deployed (CLIMATEDIARY-28). CLIMATEDIARY-32 then removed it in one change;
older commits still hold it.

## Decision

- 2026-12-03, CLIMATEDIARY-2: Dean accepted this architecture as written, after asking
  for two additions that are part of it: the free-tier constraint and data-source
  adapters (decision 8).
- 2026-12-03, CLIMATEDIARY-4: decision 6 settled. The host is Cloudflare Pages at its
  free `pages.dev` address, since CLIMATEDIARY-124 at `climatediary.org`
  ([hosting](hosting.md)).
- 2026-12-03, CLIMATEDIARY-6: decision 4 settled. Boundaries are Natural Earth 1:10m
  (ISO view), not 1:50m, and stations are assigned by coordinates
  ([boundaries](../research/boundaries.md)).
- 2026-12-03, CLIMATEDIARY-47: decision 8 extended. Global and region series are rows of
  the country-series table under reserved codes (`WLD`), a world-standing site is a
  measurement of its own, and the table has an `uncertainty` column
  ([atmospheric CO2](atmospheric-co2.md)).
- 2026-12-03, CLIMATEDIARY-50: the polar regions have the reserved codes `XAR` (Arctic)
  and `XAN` (Antarctic) ([sea ice](sea-ice.md)).
- 2026-12-03, CLIMATEDIARY-54: decision 8 extended. Projections are not observations, so
  their adapter writes a table of its own beside the two common ones
  ([projections](projections.md)).

- 2026-12-03, CLIMATEDIARY-18: decision 2 made concrete in
  [published outputs](published-outputs.md). A data version is the date of the newest
  source file (`2026.11.28`, with `.1` for a rerun without new source data), values are
  rounded by unit in JSON and Parquet alike, and a release holds the manifest, the site's
  JSON files in one zip, and each Parquet table.

- 2026-12-03, CLIMATEDIARY-27: decision 7 made concrete in [data refresh](refresh.md).
  The refresh runs twice a week and stores downloads in the Actions cache and output sets
  as releases; the site builds from the newest data release (Dean), so no pinned version
  and no workflow commits.

- 2026-12-24, CLIMATEDIARY-116: decision 5 has one exception, the small charts of
  [weather in your lifetime](lifetime.md): the reader's birth year makes them, so the page
  draws them itself as simple SVG instead of loading Plot.

- 2026-12-24, CLIMATEDIARY-37: the UN M49 regions have reserved codes too (`XUE`), and the
  [compare page](compare.md) is a second exception to decision 5, as a reader chooses its lines.

- 2026-12-24, CLIMATEDIARY-114: decision 8 extended. A glacier's year is not a calendar year
  and its running total has no place in the common tables, so the glaciers have two tables of
  their own ([glaciers](glaciers.md)).

- 2026-12-24, CLIMATEDIARY-132: decision 9 added. Dean chose a local MCP server first; its
  design is in [the local MCP server](mcp.md).

Later changes are added here with their date and work item.
