# Data downloads

Design for CLIMATEDIARY-38: the Data page, the files people can download and the URLs they
live at. In 2023 the Flask API was the only way to get the numbers; it has been removed
(CLIMATEDIARY-32). Published files do the same job for free: they can be cached, cited and
listed by dataset search engines. The set itself is described in
[published outputs](published-outputs.md); this note adds what people download.

## What can be downloaded

```mermaid
flowchart LR
  pub["climate-diary publish"] --> set["Output set<br/>JSON, Parquet, CSV"]
  set --> rel["GitHub release data-&lt;version&gt;<br/>versioned URLs, kept"]
  rel --> site["Site build"]
  site --> page["/data/<br/>every file, columns, terms"]
  site --> latest["/data/latest/&lt;asset&gt;<br/>302 to the release"]
  site --> csv["/data/latest/country/&lt;code&gt;.csv<br/>what a country page shows"]
```

| Download | Made by | Holds |
|---|---|---|
| `manifest.json` | publish | The version, sources, licences and every file with its checksum |
| `site-data.zip`, `site-data-restricted.zip` | release | The JSON files the site reads, restricted ones apart; the restricted zip also holds `LICENCES.md`, their terms |
| `<source>-<table>.parquet` and `-restricted.parquet` | publish | The tables of [published outputs](published-outputs.md#parquet-tables) |
| `<source>-<table>.csv` and `-restricted.csv` | publish | CSV versions of the country series, decadal, trend and smoothed-line tables, and of the two [glacier](glaciers.md) tables (below) |
| `country/<code>.csv` | site build | One country's series as its page shows them (below) |

### CSV tables

The publish stage writes a CSV version beside each `country-series`, `country-decadal`,
`country-trends` and `country-smoothed` table of every source, `-restricted` ones included,
and beside `wgms_fog-glaciers` and `wgms_fog-glacier-balance`,
from the same rows, so the two hold the same numbers
([names](published-outputs.md#parquet-tables)). The station tables stay Parquet only: the
`station-years` tables are about 70 MB compressed together and would pass a gigabyte as
CSV, and their readers are those who can read Parquet. So do the CMIP6 projection tables
(`cckp_cmip6-country-projections`, `cckp_cmip6-warming-levels`, CLIMATEDIARY-59): they are
not among the country tables this item puts in CSV, and the warming levels' `models`
column is a list, which CSV has no form for, so both stay with the format that holds them
whole.

- **Format**: RFC 4180, except for `\n` line endings: a header row, UTF-8 without a byte
  order mark, comma separated, fields quoted only where they must be. An empty field is a
  missing value; booleans are `true` and `false`; numbers are written as rounded in the
  table ([rounding](published-outputs.md#rounding)), never in exponent form.
- **Same rows, same order** as the Parquet table, and the same columns in the same order.
- **Terms**: a CSV file carries the sources, `restricted` and licences of its Parquet
  partner in the manifest; a `-restricted` CSV holds exactly the restricted rows. A CSV
  has no place for metadata, so its terms are stated by the manifest, the release notes
  and the Data page, not in the file.
- **Release**: each CSV is a release asset of its own, like the Parquet tables. The release
  refuses a free table, Parquet or CSV, that lists a source in `restricted`.

Until a release with CSV tables is published, the Data page lists only the files its
manifest has: the CSV tables appear with the first release made after this change.

### Country CSV

Each country page links `/data/latest/country/<code>.csv` (lower-case code), or
`<code>-restricted.csv` where its series file holds restricted values: the series that page
shows, built by the site from `series/<CODE>.json`. It reshapes published values,
it computes none, so every number in it is the number in the JSON file. One row per
measurement, line and year:

| Column | Meaning |
|---|---|
| `country` | ISO 3166-1 alpha-3, `WLD`, `XAR`, `XAN`, or a world region of `regions.json` |
| `measurement` | Measurement ID |
| `line` | `shown` for the series the page shows; `comparison` for a comparison line drawn with it |
| `source` | Source ID of the line |
| `year` | Year |
| `value`, `unit` | Value in `unit`; empty on comparison lines and where the year is not shown |
| `anomaly`, `anomaly_low`, `anomaly_high`, `anomaly_unit` | Anomaly against 1991–2020 and its 95 % band, in `anomaly_unit` |
| `uncertainty` | The source's own uncertainty (NOAA GML), else empty |
| `stations`, `boxes` | Stations and grid boxes behind the value (station-derived series) |
| `reason` | Why a year of a station-derived or GPCC series is not shown |
| `land_share` | Means of the countries with records only (`WLD` and the regions): the share of the area's land they cover ([world series](world-series.md), [compare](compare.md)) |
| `gauged_share` | GPCC series only: the share of the area's land in grid cells with a rain gauge ([GPCC precipitation](gpcc-precipitation.md)) |

Only measurements whose series is shown are in it; the tables have the others. The file
is the series file's: its licences and `restricted` are those of `series/<CODE>.json` in
the manifest. Since a CSV cannot state its terms inside, a file with restricted values says
so in its name, like the restricted tables, and the country page and the Data page mark it
"Not for commercial use" and list its licences and size. Its address changes only when a
country's series gain or lose restricted values.
It belongs to the version the site is built from, so it has no versioned URL of its own:
the same numbers stay in that version's release (`<source>-country-series.csv` and
the series file in its zip).

## Column documentation

`pipeline/schema/tables.json` describes every table of the release: its files, what a row
is, its key, and each column with its type, unit and meaning. It is the one place those
columns are explained (the country CSV, made by the site, is described in
`web/src/lib/downloads.ts`, `COUNTRY_CSV_COLUMNS`):

- The pipeline tests check it against the tables: every table of a published set has an
  entry, and each entry's columns are exactly those the stage writes, in order
  (`COUNTRY_SERIES_SCHEMA`, the trends stage's `DECADAL_SCHEMA` and `TRENDS_SCHEMA`, the
  inventory's `ASSIGNED_COLUMNS`, the observations' `OBSERVATIONS_SCHEMA` and `quality`).
  A new table or column fails the tests until it is described.
- The Data page reads it at build time, as the site reads the JSON Schemas.

Units differ by row in most tables (a mean temperature is in °C, a total in mm), so a
column's unit is often "in `unit`" or "in `anomaly_unit` per decade"; the Data page lists
the measurements with their units from the manifest beside the columns.

The JSON files are documented by their JSON Schemas in `pipeline/schema/`, which the Data
page links at the pipeline commit of the set, and by [published outputs](published-outputs.md).

## URLs

- **Versioned.** Every file of a version is a release asset at
  `https://github.com/deandalianis/climate-diary/releases/download/data-<version>/<asset>`.
  A release that went out is never deleted or replaced: a correction is a new version
  (`<version>.1`), so a versioned URL keeps serving the same bytes.
- **Latest.** `https://climatediary.org/data/latest/<asset>` redirects (302) to the
  same asset of the version the site is built from (the newest data release). The build
  writes these rules to `dist/_redirects`, one per asset of the manifest, so the link
  moves with each deploy and never points at an asset the release does not have.
- **Country CSV.** `/data/latest/country/<code>.csv` (or `<code>-restricted.csv`) is a
  file of the site itself.

A 302, not a 301, because the target changes with every release and must not be cached
as permanent.

### Addresses programs depend on

The [local MCP server](mcp.md) reads two more, which the site's build writes
(CLIMATEDIARY-139):

- **The index.** `/data/latest/index.json`: the current data version, its sources and
  licences, and the size, SHA-256 and terms of every file under its `base`
  ([fields](mcp.md#the-index), schema
  [`web/schema/set-index.schema.json`](../../web/schema/set-index.schema.json)). No rule of
  `_headers` covers it, so it is sent with an `ETag` and `max-age=0, must-revalidate`.
- **The files.** `/files/<version>/set/<path>`: `series/`, `projections/`, `compare/`,
  `countries.json`, `measurements.json`, `regions.json` and `ranking.json`, those the
  version has, byte for byte under the path the manifest gives them. Restricted files are
  among them, marked in the index. Only the current version is served; older ones stay in
  their releases.

**Installed programs depend on both addresses**, so they are promises: a file may gain
fields, but a removed or changed one needs a new `format` or `schema_version`, and neither
address may move. The daily [monitor](hosting.md#monitoring-and-alerts) asks for both.

## The Data page

`/data/` shows, from the manifest and `tables.json`:

1. The version, its publication date (UTC), the pipeline version and commit.
2. How to cite the data, and that the code is MIT while each file keeps the terms of its
   sources; a link to the [Methodology](methodology.md) page.
3. Downloads: every release asset with its format, what it holds, its size, licences, a
   "Not for commercial use" mark where it applies, and its versioned and latest URL. A zip
   shows the size of the JSON files it holds, since the manifest has no size for a zip;
   the SHA-256 of every file is in `manifest.json`, which the page links. The country CSVs
   are listed in one folded list.
4. Columns: each table with its columns, types, units and meaning; the measurements with
   their units and decimals; the JSON files with links to their schemas.
5. Sources and licences, as before (CLIMATEDIARY-49).

The citation names Climate Diary, the data version and the year it was published, and the
release URL:

> Climate Diary (2026). Climate Diary data, version 2026.12.03. https://github.com/deandalianis/climate-diary/releases/tag/data-2026.12.03

followed by "Cite the sources as well, as their terms ask", with the source citations
listed under Sources.

## Decisions

- 2026-12-03, CLIMATEDIARY-38: CSV versions of the country tables are made by the publish
  stage and released beside the Parquet tables; the station tables stay Parquet only. The
  country CSV is built by the site from the series file. Latest URLs are redirects of the
  site to the release; versioned URLs are the release's, which is never replaced. Columns
  are described once, in `pipeline/schema/tables.json`, and checked by the tests.
