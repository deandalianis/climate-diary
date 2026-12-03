# Published outputs: the data contract

Design for CLIMATEDIARY-18, the last pipeline stage. It turns the stage outputs in
`data/out/` into one versioned output set: the only files the site
([architecture](architecture.md), "How the site reads the outputs") and the data
downloads (CLIMATEDIARY-38) read. In 2023 every page load ran about 43 Flux queries for
data that changes at most twice a month (review finding F22); now the site reads a few
small precomputed files.

The JSON files are described by JSON Schema in `pipeline/schema/`; the tests validate the
outputs against it, and `web/` takes its types from the same files (CLIMATEDIARY-19).
This note is the reference for everything the schemas cannot say: meaning, rounding,
versions and the release.

## What the stage does

```mermaid
flowchart LR
  yearly["&lt;station source&gt;-country-yearly.parquet<br/>(gsoy, ghcnm)"] --> pub
  dec["&lt;station source&gt;-country-decadal.parquet<br/>and -trends.parquet"] --> pub
  quality["&lt;station source&gt;-quality.parquet"] --> pub
  inv["stations.parquet<br/>boundaries.geojson"] --> pub
  other["&lt;source&gt;-country-series.parquet<br/>(NOAA GML, NSIDC)"] --> pub
  pub["climate-diary publish<br/>check, round, shape"] --> set["data/publish/&lt;version&gt;/<br/>manifest, JSON, Parquet"]
  set --> rel["climate-diary release<br/>GitHub release data-&lt;version&gt;"]
```

`uv run climate-diary publish` reads `data/out/` (`--data-dir`) after the other stages and
writes `data/publish/<version>/` (`--out`). Every input is checked against the SHA-256 in
the report of the stage that wrote it, as the other stages do; a missing or changed input
stops the run and nothing is written. The set is written to a temporary folder and moved
into place last, so a folder named after a version is always complete. The code is in
`pipeline/src/climate_diary/publish/`.

At the end the run prints every file with its size and gzip size, largest last. It fails
if the largest map file is over 300 KB gzipped (the budget the site loads whole when a
visitor picks a measurement).

## Data version

A data version names one output set and its release (Dean, 2026-12-03):

- It is the date of the newest source file in the set, `YYYY.MM.DD` (`2026.11.28`), taken
  from each source's `Last-Modified` in its run report. The same inputs always give the
  same version.
- A rerun that changes the outputs without a new source file (a pipeline change) is given
  its version by hand: `--version 2026.11.28.1`, then `.2` and so on.
- A source read from a local file has no `Last-Modified`; then the run needs `--version`.
- The release tag is `data-<version>`; `web/data-version.txt` names the version the site
  builds from.

The **schema version** (`schema_version`, an integer, now `1`) is separate: it changes only
when a file's shape changes in a way an older site build cannot read (a field removed,
renamed or its meaning changed). Adding an optional field does not change it. The site
fails its build on a schema version it does not support.

## Rounding

No method note fixed a precision before this one. Values are rounded by unit, in the JSON
files and the Parquet tables alike, so the site and the downloads show the same numbers
(Dean, 2026-12-03). The table is `publish/precision.json`; a unit missing from it fails
the run, so a new source must add its unit.

| Unit | Decimals | Applies to |
|---|---|---|
| °C | 2 | temperatures: values, anomalies, bands, normals |
| mm | 1 | precipitation and snow |
| days | 1 | day counts (country values are means, so not whole days) |
| % of normal | 1 | precipitation anomalies |
| °C days | 0 | heating and cooling degree days |
| ppm | 2 | CO2 concentration |
| million km² | 3 | sea ice extent |

- Trend rates and their bounds (per decade) have one decimal more than their unit.
- `coverage` and `r1` have 3 decimals, `n_eff` 1; station and box counts are whole
  numbers.
- Station coordinates and elevations in the downloads are kept as the source gives them.
- Polars rounds every value once (half to even); the JSON files are written from the
  rounded tables, so both hold the same numbers. −0 is written as 0.
- Values with 0 decimals are written as whole numbers in JSON (`2731`, not `2731.0`).

The rounded values are display precision, not a claim of accuracy: the bands and the
station counts say how far a value can be trusted.

## Licences

The code is MIT; the data is not. Each file keeps the terms of the sources it is made
from ([datasets](../research/datasets.md), "Licences: what the outputs inherit";
[station source terms](../research/station-source-terms.md)), and the manifest states them
for every file (CLIMATEDIARY-49).

- A **licence** is one set of terms: `publish/licences.json` gives each an ID, a name, the
  URL of its text, whether it allows commercial use and what it asks, in words.
- A **source** carries the licences of its values (`publish/sources.json`, `licences`). A
  source with none stops the run, so a new source must say what its terms are.
- A **file** names the sources it is made from and carries every licence of those
  sources; all of them apply. `commercial_use` is false as soon as one of them forbids it.
  The manifest holds these on the file's entry, not only on its sources, so that a file
  may carry other licences than another file of the same source: CLIMATEDIARY-62 puts the
  ECA&D and non-US synoptic values in files of their own.

| Licence ID | Sources carrying it | Commercial use |
|---|---|---|
| `ncei` (no licence stated) | `gsoy`, `ghcnm` | yes |
| `ecad` (non-commercial research and education; flag `E`) | `gsoy`, `ghcnm` | no |
| `ncei-synoptic` (WMO Resolution 40 notice: not for commercial use or passing on; GSOY flags `S` and `2`, GHCN-Monthly flag `S`, stations outside the United States) | `gsoy`, `ghcnm` | no |
| `ghcnm-unchecked` (GHCN-Monthly collections whose terms have not been checked) | `ghcnm` | no |
| `eccc` (Environment Canada end-use licence; flag `C`) | `gsoy`, `ghcnm` | yes |
| `cocorahs` (CC BY 4.0; flag `N`) | `gsoy` | yes |
| `noaa-gml` (public domain) | `noaa_gml` | yes |
| `nsidc` (citation required) | `nsidc_sea_ice` | yes |
| `cc-by-4.0` | `cckp_era5` | yes |
| `natural-earth` (public domain) | `naturalearth` | yes |

The set does not yet keep the restricted values apart ([methodology](methodology.md),
"Station sources and their terms"), so until CLIMATEDIARY-62 every file made from GSOY or
GHCN-Monthly carries the non-commercial licences, also a country's file that happens to
hold no such value. No data release goes out before then.

A station source carries the licence of every supplier whose terms were read and whose
values it holds ([station source terms](../research/station-source-terms.md)): in
GHCN-Monthly, flag `S` is the Global Summary of the Day as in GSOY (NCEI's
`ghcnm-flags.txt`), so its non-US values carry the synoptic notice too, while its flag `2`
is an Argentine collection, not a synoptic one; an earlier full run held no CoCoRaHS
(`N`) values in GHCN-Monthly. GSOY suppliers whose terms were not found carry no licence of
their own: they are published on NOAA's statement (`ncei`).

GHCN-Monthly's other collections have not been checked the way GSOY's were: NCEI's
`ghcnm-flags.txt` names 91 source flags, and those that do not come from GHCN-Daily, most
of them from the ISTI databank, carry no researched terms. Some letters also mean another
collection than in GHCN-Daily (`1` Brazil, `m` ISTI Mexico, `8` raw Canadian data). Some may
be for non-commercial research only (SACA&D, flag `:`, is), so until CLIMATEDIARY-68 checks
them, `ghcnm` carries `ghcnm-unchecked`, which forbids commercial use. It keeps every
GHCN-Monthly file restricted even once CLIMATEDIARY-62 has moved the ECA&D and synoptic
values out.

The release notes give each source's citation beside its licence, since several licences
ask for one.

The sources of a file:

| File | Made from |
|---|---|
| `series/<CODE>.json` | The source of every series in it, of its comparison lines and of `primary_missing`; `naturalearth` for a country, and for a region with station-derived or ERA5 series |
| `map/<measurement>.json` | The source of every country on it (for an empty map, of the measurement's station series), and `naturalearth` |
| `countries.json` | The sources of the series the site shows, the station sources (station counts) and `naturalearth` |
| `measurements.json` | Every source with a country series |
| `tables/station-years.parquet` | The station sources |
| `tables/stations.parquet`, `country-decadal.parquet`, `country-trends.parquet` | The station sources and `naturalearth` |
| `tables/country-series.parquet` | Every source with a country series, and `naturalearth` |

`manifest.json` itself is the list of the set and has no entry in it.

The site's Data page lists the manifest's `licences` and, for each download, its entry's
`licences`, looked up by ID, with `commercial_use` false marked "Not for commercial use"
(`web/src/lib/data/licences.ts`). CLIMATEDIARY-38, which builds the full Data page, keeps
that.

## The output set

```
data/publish/2026.11.28/
  manifest.json
  measurements.json
  countries.json
  series/<CODE>.json        one per country or region with a series
  map/<measurement>.json    one per measurement with country values
  tables/stations.parquet
  tables/station-years.parquet
  tables/country-series.parquet
  tables/country-decadal.parquet
  tables/country-trends.parquet
```

Codes are ISO 3166-1 alpha-3 for countries and the reserved codes for areas that are not
countries: `WLD` (the world), `XAR` (Arctic), `XAN` (Antarctic). Every JSON file is UTF-8,
keys sorted, no extra spaces; `manifest.json` alone is indented, for people who open it.
Years are plain integers, never dates.

### Series arrays

Yearly values are columns, not one object per year, to keep the files small: a series has
`first_year` and arrays that hold one entry per year from `first_year` on, `null` where
that year has no value to show. The year of entry `i` is `first_year + i`.

Each series and map file carries `schema_version` and `data_version`, so a single file
still says which set it belongs to.

### `manifest.json`

| Field | Meaning |
|---|---|
| `schema_version` | Integer, see "Data version" |
| `data_version` | `2026.11.28` |
| `generated_at` | UTC time of the run, `2026-12-03T10:15:00Z`; the only field that differs between two runs on the same inputs |
| `pipeline` | `version` (the package's), `commit` (Git commit, `null` if unknown) and `dirty` (uncommitted changes under `pipeline/`) |
| `licences` | Every licence the sources carry: `id`, `name`, `url`, `commercial_use` and `conditions` ("Licences") |
| `sources` | One entry per source: `id`, `name`, `licence` (its terms in words), `licences` (IDs), `credit`, `citation` (or `null`), `date` (`YYYY-MM-DD` of its newest file, or `null`), and `files`: each file's name, URL, `last_modified`, `etag`, size and SHA-256 as its run report gives them |
| `measurements` | Every measurement in the set: `id`, `name`, `unit`, `anomaly_unit` (`null` when there are no anomalies), and `decimals`, `anomaly_decimals` and `trend_decimals` as in "Rounding" |
| `files` | Every other file of the set: `path` (relative, `/` separators), `bytes`, `sha256`, `sources` (IDs it is made from), `licences` (IDs that apply to it) and `commercial_use`, sorted by path |

Sources are the station sources `gsoy` (NOAA NCEI GSOY) and `ghcnm` (NOAA NCEI
GHCN-Monthly), both required, every source with a `<source>-country-series.parquet`
(now `noaa_gml`, `nsidc_sea_ice` and `cckp_era5`) and `naturalearth` (the boundaries the
station assignment used). Licence, credit and citation come from `publish/sources.json`,
or from the source's run report where that file has none; they are those of `NOTICE.md`.
`licences` come from `publish/sources.json` alone.
The site's credits come from this list (architecture, decision 8).

### `measurements.json`

An object keyed by measurement ID. Each entry has `name`, `unit`, `anomaly_unit`,
`decimals`, `anomaly_decimals` and `trend_decimals` (so the site formats numbers without its
own copy of the rounding table), `sources` (every source with a series of it), `kind` (`difference`, `ratio` or `count` for station-derived country series, as in
`aggregate/method.json`; `series` for a source's own series) and `map` (whether a map file
exists). `kind` describes the station-derived series; a series entry whose own
`anomaly_unit` is `null` (a source's own series without anomalies, such as ERA5 for now) has
no anomalies, and the site draws its values instead.

### `countries.json`

An object keyed by code. Each entry has `name`, `kind` (`country` or `region`), `stations`
(distinct station IDs assigned to it, since the station sources share many; 0 for
regions) and `measurements`: for each
measurement with rows, `source` (of the series the site shows, as in the series file),
`status`, `shown_years`, and `first_year` and `last_year` of the shown years (`null` when
none), all of the series the site shows.

`status` says what the site does with a series:

| `status` | When | Site |
|---|---|---|
| `shown` | At least 30 shown years (methodology, "When a country-year is shown"); every source series | Chart and map |
| `not_enough_data` | Fewer than 30 shown years | "Not enough data"; the country page lists stations instead |
| `not_applicable` | Every row's reason is `threshold never reached` (DT00 in the tropics) | "Not applicable", not a flat zero line |

The 249 countries of the boundary file are all listed, with an empty `measurements` object
when they have no rows, so the site can name every country on the map.

### `series/<CODE>.json`

One file per code with at least one series row. `code`, `name`, `kind`, `data_version`, and
`measurements`, keyed by ID. Each measurement has one series here, the one the site shows
(methodology, "Which series the site shows"):

1. Of the station-derived series, the **headline source's**: the first in the
   measurement's order in `climate_diary/station_choice.json` with at least 30 shown years
   (GHCN-Monthly, then GSOY, for mean temperature; GSOY alone for everything else), else
   the first with any rows. A station source the file does not list for a measurement
   stops the run.
2. That series where its status is `shown`; otherwise a source's own series where there is
   one (ERA5 mean temperature, the headline where the station series has too little data
   or none); otherwise the station series, whose page says why it is not shown.

Where ERA5 is the headline, the station series' years (and why they are not shown) are in
`country-series.parquet` only for now; the site JSON gets them with CLIMATEDIARY-61. Two
sources besides the station series for one code and measurement stop the run. Every series
of every source stays in `country-series.parquet`. The trends stage writes ERA5's
anomalies, decades and trends (`cckp_era5-country-yearly`, `-decadal`, `-trends`); this
set does not read them yet. They, and ERA5 as a comparison line beside a shown station
series, come with CLIMATEDIARY-61: optional fields, so `schema_version` stays 1. Each
entry:

| Field | Meaning |
|---|---|
| `source` | Source ID |
| `status` | As in `countries.json` |
| `unit`, `anomaly_unit` | As in `measurements.json` |
| `normal` | The 1991–2020 country normal in `unit`, or `null` |
| `first_year` | Year of the first array entry |
| `value` | Country value in `unit`; `null` where the year is not shown |
| `anomaly`, `anomaly_low`, `anomaly_high` | Anomaly against 1991–2020 and its 95 % band, in `anomaly_unit`; `null` where not shown or not available |
| `uncertainty` | Source series only: the source's own uncertainty (NOAA GML), or `null` |
| `stations`, `boxes` | Station-derived only: stations and grid boxes behind each year, also where not shown (the bar under the chart) |
| `reason` | Station-derived only: why a year is not shown, one of the reasons in [country yearly series](country-yearly-series.md) (the schema lists them, and a test keeps the list equal to the aggregate stage's), `null` where shown |
| `primary_missing` | Only where the series is not of the measurement's primary station source: `{source, shown_years, reason}` of that source. `reason` is why it has no series (one of the reasons above), `null` where it only has fewer than 30 shown years. The site shows this series under its own name and says why |
| `comparison` | Only beside a shown station series: `[{source, first_year, anomaly}]`, the other station sources whose own series has at least 30 shown years, as anomaly lines against 1991–2020 |
| `decades` | `[{first_year, last_year, years, value, anomaly, change}]`: the decades (1991–2000 style) with at least 7 shown years; `change` is the anomaly minus the decade before's |
| `normals` | The same for the normal periods 1961–1990 and 1991–2020 with at least 21 shown years; `change` on 1991–2020 is the change between the two normals |
| `trends` | `[{period, first_year, last_year, years, rate, rate_low, rate_high, reason}]` for `record` and `since_1971`, per decade in `anomaly_unit`; `rate` and its bounds `null` with a `reason` when the trend is not given |

Arrays cover the years from the first to the last row of the series. For a series whose
status is not `shown` the value arrays are all `null` (the downloads keep the numbers);
`stations`, `boxes` and `reason` stay, so the page can say why. Decades, normals and
trends come from CLIMATEDIARY-17 ([decadal values and trends](country-trends.md)), always
of the entry's own `source`, never of another series; only station-derived series have
them in this set.

### `map/<measurement>.json`

One per measurement that has station-derived country series. `measurement`, `unit`,
`anomaly_unit`, `data_version`, `first_year`, `last_year`, and `countries`: for every
country whose status is `shown` and whose shown series has anomalies, that series (as in
its series file): `source`, and `anomaly` and `value` arrays from `first_year` to
`last_year` of the file (`null` where not shown). A shown series without anomalies (ERA5
until CLIMATEDIARY-61) is not on the map, since absolute values of two kinds of series are
not mixed; the map colours such a country "no map value" from its `source` in
`countries.json`. Countries without a shown series and the reserved codes are left out; the map colours them "not enough data" from `countries.json`.

### Parquet tables

For downloads and analysis (CLIMATEDIARY-38). All are sorted by their key and rounded as
above.

| File | Rows | Columns |
|---|---|---|
| `stations.parquet` | One per source and station (join on both: the station sources share many IDs) | The station inventory as `assign` writes it ([station inventory](station-inventory.md)) |
| `station-years.parquet` | One per source, station, year and measurement | The source's value with its attributes and the `quality` status: `used`, or the rule that dropped it ([quality rules](quality-rules.md)) |
| `country-series.parquet` | One per source, code, measurement and year | `source`, `country`, `measurement`, `year`, `value`, `unit`, `uncertainty`, `anomaly`, `anomaly_unit`, `anomaly_low`, `anomaly_high`, `normal`, `stations`, `boxes`, `boxes_ever`, `coverage`, `shown`, `reason`. Station-derived rows as in [country yearly series](country-yearly-series.md); source series have `shown` true and the station columns empty |
| `country-decadal.parquet` | One per station source, code, measurement and period (decade or 30-year normal), given or not | As the trends stage writes it ([decadal values and trends](country-trends.md)): `kind`, `first_year`, `last_year`, `years`, `value`, `anomaly`, `change`, `given`, `reason` |
| `country-trends.parquet` | One per station source, code, measurement and period (`since_1971`, `record`) | As the trends stage writes it: the OLS `rate` per decade with its 95 % interval, `theil_sen`, `r1`, `n_eff`, `given`, `reason` |

## Reproducible

Two runs on the same inputs with the same pipeline give byte-identical files, except
`generated_at` in the manifest: rows are sorted, JSON keys are sorted, floats are written
by Python's shortest round-trip form, the Parquet writer's settings are fixed, and the
release zip has fixed timestamps. A test runs the stage twice and compares every byte.

## The release

`uv run climate-diary release data/publish/<version>` publishes one set as the GitHub
release `data-<version>`, with the GitHub CLI (`gh`, signed in with permission to create
releases). It:

1. checks every file against the manifest, and refuses a manifest whose licences, or the
   source names, licence texts, credits and citations `publish/sources.json` gives, are not
   those this pipeline states now (`publish/sources.json` and `publish/licences.json`), or
   whose file licences do not follow from the files' sources;
2. packs the JSON files (manifest included) into `site-data.zip`: entries sorted, fixed
   timestamps, so the same set gives the same zip;
3. looks for the tag: if a release exists whose manifest has the same files, licences and
   sources, it says so and stops (nothing to do); if one exists with other data, it fails and asks for a new
   `--version`; any other `gh` error stops it, so a failed lookup is never taken for a
   missing release;
4. refuses a set built from uncommitted pipeline changes (`dirty`), since the release is
   tagged at the manifest's commit, which must be on GitHub;
5. creates the release with the assets `manifest.json`, `site-data.zip` and each Parquet
   table, and notes listing the sources and their versions, the licences of each asset
   (`site-data.zip` those of all its JSON files), which assets are not for commercial use,
   and what each licence asks.

`--dry-run` does steps 1 to 3 and prints the `gh` command instead of running it. Release
assets are limited to 2 GiB each, with no stated limit on total size or bandwidth
([hosting](hosting.md)).

The site build (CLIMATEDIARY-19) downloads `manifest.json` and `site-data.zip` of the
version in `web/data-version.txt`, checks each JSON file against the manifest and fails on
a mismatch or an unsupported `schema_version`. Downloads link the Parquet assets of the
release.

## Decisions

- 2026-12-03, CLIMATEDIARY-49: the manifest states the licences of every file, derived
  from the file's sources. Adding these fields leaves `schema_version` at 1: no release
  had been published. Dean decided that GHCN-Monthly carries `ghcnm-unchecked` (not for
  commercial use) until CLIMATEDIARY-68 has read the terms of its collections.
- 2026-12-03, CLIMATEDIARY-51: GHCN-Monthly is published beside GSOY. For mean
  temperature it is the headline station series, with GSOY as the comparison line; Dean
  decided that where only GSOY has 30 or more shown years the country shows GSOY,
  labelled, with the reason (`primary_missing`).
- 2026-12-03, CLIMATEDIARY-18: Dean decided the data version is the date of the newest
  source file, with a numbered suffix for a rerun without new source data; values are
  rounded by unit in the JSON and the Parquet files alike; a release holds the manifest,
  each Parquet table, and the site's JSON files in one zip.
