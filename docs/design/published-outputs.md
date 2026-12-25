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
  dec["&lt;station source&gt;-country-decadal.parquet,<br/>-trends and -smoothed.parquet"] --> pub
  quality["&lt;station source&gt;-quality.parquet"] --> pub
  inv["stations.parquet<br/>boundaries.geojson"] --> pub
  other["&lt;source&gt;-country-series.parquet<br/>(NOAA GML, NSIDC, ERA5, Global Carbon Budget, GWIS)"] --> pub
  era5["cckp_era5-country-yearly.parquet,<br/>-decadal, -trends and -smoothed,<br/>cckp_era5-comparison.json"] --> pub
  gpcc["gpcc-country-yearly.parquet,<br/>-decadal, -trends and -smoothed<br/>(if made)"] --> pub
  proj["cckp_cmip6-country-projections.parquet<br/>and -warming-levels.parquet<br/>(if made)"] --> pub
  glac["wgms_fog-glaciers.parquet<br/>and -glacier-balance.parquet<br/>(if made)"] --> pub
  pub["climate-diary publish<br/>check, round, shape"] --> set["data/publish/&lt;version&gt;/<br/>manifest, JSON, Parquet"]
  set --> rel["climate-diary release<br/>GitHub release data-&lt;version&gt;"]
```

`uv run climate-diary publish` reads `data/out/` (`--data-dir`) after the other stages and
writes `data/publish/<version>/` (`--out`). Every input is checked against the SHA-256 in
the report of the stage that wrote it, as the other stages do; a missing or changed input
stops the run and nothing is written. The set is written to a temporary folder and moved
into place last, so a folder named after a version is always complete. The code is in
`pipeline/src/climate_diary/publish/`.

Where there is an ERA5 country series, the run also needs `trends --source cckp_era5` and
`compare-era5` (CLIMATEDIARY-61). The ERA5 yearly, decadal, trend and smoothed tables are
checked against that trends report (as the station sources' decadal, trend and smoothed
tables are against theirs), and the report must name this series table and the station
trends table its window since 1971 ends with. `cckp_era5-comparison.json` has no report of
its own: the SHA-256 of its `inputs` must be those of the series, yearly and trends tables
this run reads.

A GPCC country series ([GPCC precipitation](gpcc-precipitation.md)) needs `trends --source gpcc`
in the same way. A run without one publishes no precipitation for the world and the regions.

The CMIP6 projections are there only when they were made ("Projections" below): without
them the set is published as before, and with them they are checked like every other input.
So are the [glaciers](glaciers.md), which must also have been matched to these boundaries.

At the end the run prints every file with its size and gzip size, largest last. It fails
if the largest map file is over 300 KB gzipped (the budget the site loads whole when a
visitor picks a measurement).

## Data version

A data version names one output set and its release (Dean, 2026-12-03):

- It is the date of the newest source file in the set, `YYYY.MM.DD` (`2026.11.28`), taken
  from each source's `Last-Modified` in its run report. The same inputs always give the
  same version. The boundaries and the CCKP projections have no such date and do not
  count, so adding or refetching projections alone needs a version given by hand.
- A rerun that changes the outputs without a new source file (a pipeline change) is given
  its version by hand: `--version 2026.11.28.1`, then `.2` and so on.
- A source read from a local file has no `Last-Modified`; then the run needs `--version`.
- The release tag is `data-<version>`; the site builds from the newest one
  ([deploy](deploy.md), "Data").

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
| million tonnes | 3 | CO2 emissions of a country |
| hectares | 0 | area burned by fires |
| % of land | 6 | share of the land burned by fires (so that one pixel of a large country is not 0) |
| months | 0 | length of the fire season |
| m w.e. | 3 | mass balance of glaciers, in metres of water equivalent |
| tonnes per person | 3 | CO2 emissions per person |

- Trend rates and their bounds (per decade) and `mean_anomaly` have one decimal more than
  their unit; `mean_year` has 2.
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
  may carry other licences than another file of the same source.
- A file that holds **restricted values** of a station source, or is computed from one,
  lists that source in `restricted` and carries its `restricted_licences` as well
  ("Restricted values" below).

| Licence ID | Sources carrying it | Commercial use |
|---|---|---|
| `ncei` (no licence stated) | `gsoy`, `ghcnm` | yes |
| `ecad` (non-commercial research and education; flag `E`) | restricted values of `gsoy`, `ghcnm` | no |
| `ncei-synoptic` (WMO Resolution 40 notice: not for commercial use or passing on; GSOY flags `S` and `2`, GHCN-Monthly flag `S`, stations outside the United States) | restricted values of `gsoy`, `ghcnm` | no |
| `ecad-monthly` (ECA&D's monthly series, non-commercial; GHCN-Monthly flag `k`) | restricted values of `ghcnm` | no |
| `hadisd` (Non-Commercial Government Licence, with its statement of usage; flag `]`) | restricted values of `ghcnm` | no |
| `histalp` (CC BY-NC 4.0; flag `h`) | restricted values of `ghcnm` | no |
| `sacad` (non-commercial research and education; flag `:`) | restricted values of `ghcnm` | no |
| `eccc` (Environment Canada end-use licence; GSOY flag `C`, GHCN-Monthly `C` and `8`) | `gsoy`, `ghcnm` | yes |
| `cocorahs` (CC BY 4.0; flag `N`) | `gsoy`, `ghcnm` | yes |
| `wmo` (WMO climate reports; GHCN-Monthly flags `P` `,` `3` `\|` `}` `&`) | `ghcnm` | yes |
| `metno` (NLOD and CC BY 4.0; `=`), `dwd` (CC BY 4.0; `?`), `jma` (Public Data License 1.0; `;`), `ukmo` (Open Government Licence; `<`), `meteoswiss` (CC BY 4.0; `d`), `smhi` (CC BY 4.0 SE; `5`), `scar-reader` (Open Government Licence v3.0; `*`), `amrc` (CC BY 4.0; `#` `$`), `nsidc-central-asia` (citation required; `@`) | `ghcnm` | yes |
| `noaa-gml` (public domain) | `noaa_gml` | yes |
| `nsidc` (citation required) | `nsidc_sea_ice` | yes |
| `cc-by-4.0` | `cckp_era5`, `cckp_cmip6`, `gpcc`, `gcb_fossil_co2`, `gwis_burned_area`, `geonames` | yes |
| `wgms` (citation required) | `wgms_fog` | yes |
| `natural-earth` (public domain) | `naturalearth` | yes |

A station source carries the licence of every supplier whose terms were read and whose
values it may hold ([station source terms](../research/station-source-terms.md),
[GHCN-Monthly source terms](../research/ghcnm-source-terms.md)); `cocorahs` and `smhi` are
listed for GHCN-Monthly though an earlier full run held none of their values. In
GHCN-Monthly, flag `S` is the Global Summary of the Day as in GSOY (NCEI's
`ghcnm-flags.txt`), so its non-US values carry the synoptic notice too, while its flag `2`
is an Argentine collection, not a synoptic one, and some other letters differ too (`1`
Brazil, `d` MeteoSwiss, `m` ISTI Mexico, `8` raw Canadian data). Suppliers whose own terms
were not found carry no licence of their own: GSOY's are published on NOAA's statement,
GHCN-Monthly's (Australia, `a`, and the 50 flags the research leaves unsettled) on NCEI's
distribution of GHCN-Monthly, both under `ncei`, and `suppliers.json` names them and says
so. `publish/suppliers.json` names each of the 91 flags of NCEI's list.

The release notes give each source's citation beside its licence, since several licences
ask for one, and name every supplier of a station source with its terms.

### Restricted values

Values from suppliers whose terms forbid commercial use (ECA&D, HadISD, HISTALP, SACA&D,
and synoptic summaries of stations outside the United States) are
published, but only in files of their own under their own terms, never in a file that
holds none ([methodology](methodology.md), "Station sources and their terms"; Dean,
CLIMATEDIARY-52). The code is `publish/restricted.py`.

- **Which values.** `publish/suppliers.json` lists the suppliers of each station source
  by source flag, with their licences and terms in words (the manifest's `suppliers`).
  Publishing stops, naming the flag, when a quality table holds a source flag that no
  supplier of its source lists (a blank flag is allowed), so a flag NCEI adds later is
  never published as free for commercial use.
  A supplier marked `restricted` makes a value restricted `everywhere` (ECA&D, flag `E`;
  in GHCN-Monthly also `k`, `]`, `h` and `:`) or at stations `outside_us` (synoptic
  summaries: GSOY `S` and `2`, GHCN-Monthly `S`).
  A station is in the United States when its GHCN ID starts with `US` (the 50 states;
  territories such as Puerto Rico have codes of their own and count as outside). A
  GHCN-Monthly value is flagged when any of its twelve months has such a flag; a value
  without a flag is not. GSOY gives one flag per value, the most frequent among the
  days behind it ([station source terms](../research/station-source-terms.md)), so a
  value flagged otherwise may still hold some ECA&D days. So **every value of a station
  and measurement with one flagged value is restricted**, whatever its own flag. A
  [frost-free season](frost-free-season.md) counts as flagged when the freeze data of any of its station's
  years are, also of a year without a season.
- **Which series.** A station-derived country series combines its source's used values
  at the stations assigned to the country, so a series with one used restricted value is
  restricted as a whole: every year of it, its decades, normals, trends and
  smoothed line. There is no second series without those stations. A restricted value the
  quality rules dropped, or at a station with no country, restricts no series, but its
  station-year row is restricted. The world's station series (`WLD`, a mean of country
  series; [world series](world-series.md)) is restricted when any country series of its
  source and measurement is, a region's when one of its own countries is
  ([comparing places](compare.md)).
- **Projections.** A country's projections are its CCKP values plus an offset, the mean
  of 1995–2014 in one series ([projections](projections.md#re-base-to-19912020)). Where
  that series (`offset_source`, mean temperature) is restricted, so are the country's
  scenario values and warming levels: they are computed from it. An offset from ERA5 never
  restricts them.
- **Tables.** Each station source's table of values has a restricted counterpart,
  `<source>-<table>-restricted.parquet`, with the same columns: `station-years` row by row;
  `country-series`, `country-decadal`, `country-trends` and `country-smoothed` series by
  series. The two projection tables have one too, country by country (by the series that
  gave the offset). The free table holds none of those rows. Both are written even where
  one is empty. Tables of the other sources never hold restricted values and have no
  counterpart; nor has `<source>-stations.parquet`, which holds names, places and year
  ranges, no values.
  Every table states its terms in its Parquet key-value metadata, so a download read
  without the manifest still says them: `climate_diary.licences`,
  `climate_diary.commercial_use`, `climate_diary.restricted` and `climate_diary.terms`
  (each licence's name, URL and conditions, ECA&D's citation and HadISD's statement of
  usage among them).
- **Site files.** The site reads one file per country and measurement map, so these are
  not split: a series file that shows a restricted series, a comparison line of one or
  the shown years of a missing primary series, the facts of a station series ERA5 stands in
  for (`station_series`), a map with a country whose series is
  restricted, a file of station values with a restricted value in it (which also names the
  stations it is of; [stations](stations.md), "Restricted values"),
  `comparison-era5.json` where a row compares a restricted station series,
  and `countries.json` (statuses and shown years) when any series it
  describes is restricted, list the sources in `restricted`. `measurements.json` and the
  station lists and counts hold no values and are never restricted. The site can tell these files apart by `restricted`
  or by their licences; it shows them as before. The release packs them apart: the
  restricted JSON files in `site-data-restricted.zip`, with `LICENCES.md` giving their
  terms ("The release"), the others in `site-data.zip`.
- **Licences.** `sources.json` gives each station source `licences`, which every file of
  it carries, and `restricted_licences` (`ecad`, `ncei-synoptic`; `ghcnm` also
  `ecad-monthly`, `hadisd`, `histalp`, `sacad`), which only files that
  list it in `restricted` carry. So the restricted tables of GSOY carry GSOY's two and not
  GHCN-Monthly's. A file lists the restricted licences of every station
  source in its `restricted`, not only those of the suppliers it holds. The release
  refuses a manifest where a table without `-restricted` in its name lists a source in
  `restricted`.

On the GSOY archive of 2026-11-28 about 2.6 million values are flagged `E` and most of
Europe's series rest on some ([station source terms](../research/station-source-terms.md)),
so most European series are restricted, and so is every map that shows one of them.

The sources of a file:

| File | Made from |
|---|---|
| `series/<CODE>.json` | The source of every series in it, of its comparison lines, of `primary_missing` and of `station_series`; `naturalearth` for a country, and for a region with station-derived, ERA5 or GPCC series |
| `map/<measurement>.json` | The source of every country on it (for an empty map, of the measurement's station series), and `naturalearth` |
| `countries.json` | The sources of the series the site shows, the station sources (station counts), `cckp_era5` where a country has `trends_differ`, and `naturalearth` |
| `comparison-era5.json` | The station source of each row, `cckp_era5` and `naturalearth` |
| `stations/<CODE>.json`, `station-counts/<measurement>.json` | The station sources whose stations they list or count, and `naturalearth` |
| `stations/<CODE>/<measurement>/<first year>.json` | The station source of its values, and `naturalearth` |
| `lifetime/<CODE>.json` | The source of every series it compares, and `naturalearth` |
| `towns/<CODE>.json`, `town-stations/<CODE>/<part>.json` | `gsoy`, `geonames` and `naturalearth` |
| `compare/<CODE>.json`, `ranking.json` | The source of every series behind them, and `naturalearth` |
| `regions.json` | `naturalearth` (the land areas) |
| `measurements.json` | Every source with a country series |
| `tables/<station source>-stations.parquet`, `-country-series`, `-country-decadal`, `-country-trends`, `-country-smoothed` and the `-restricted` of the last four | That station source and `naturalearth` |
| `tables/<station source>-station-years.parquet` and `-restricted` | That station source |
| `tables/cckp_era5-country-series`, `-country-decadal`, `-country-trends`, `-country-smoothed` | `cckp_era5` and `naturalearth` |
| `tables/gpcc-country-series`, `-country-decadal`, `-country-trends`, `-country-smoothed` | `gpcc` and `naturalearth` |
| `tables/<other source>-country-series` | The source, and `naturalearth` where it has rows of countries (`gcb_fossil_co2` and `gwis_burned_area`, not the world's and polar `noaa_gml` and `nsidc_sea_ice`) |
| `projections/<CODE>.json` | `cckp_cmip6`, the source that gave the country's offset, and `naturalearth` |
| `tables/cckp_cmip6-country-projections.parquet`, `cckp_cmip6-warming-levels.parquet` and their `-restricted` | `cckp_cmip6`, every source that gave an offset in the table, and `naturalearth` |
| `glaciers/<CODE>.json`, `tables/wgms_fog-glaciers`, `tables/wgms_fog-glacier-balance` | `wgms_fog` and `naturalearth` |

`manifest.json` itself is the list of the set and has no entry in it.

The site's Data page lists the manifest's `licences` and, for each download, its entry's
`licences`, looked up by ID, with `commercial_use` false marked "Not for commercial use"
(`web/src/lib/data/licences.ts`; [data downloads](data-downloads.md)). A CSV table has the
sources, `restricted` and licences of its Parquet partner.

## The output set

```
data/publish/2026.11.28/
  manifest.json
  measurements.json
  countries.json
  series/<CODE>.json        one per country or region with a series
  map/<measurement>.json    one per measurement with country values
  lifetime/<CODE>.json      one per country with a shown series of one of its measurements
  towns/<CODE>.json         one per country with a town that has a weather station near
  town-stations/<CODE>/<part>.json   the stations of those towns and their comparisons
  regions.json              the UN M49 regions and their countries
  compare/<CODE>.json       one per country, region and the world with a series to compare
  ranking.json              countries by their ERA5 warming since 1971
  comparison-era5.json      only when a reference country has both series
  stations/<CODE>.json      one per country with stations (stations.md)
  stations/<CODE>/<measurement>/<first year>.json   their values, for a run of years
  station-counts/<measurement>.json   stations with a value, per country and year
  tables/<source>-<table>.parquet, -restricted.parquet and .csv   ("Parquet tables")
  projections/<CODE>.json   one per country with projections; only when they were made
  tables/cckp_cmip6-country-projections.parquet
  tables/cckp_cmip6-country-projections-restricted.parquet
  tables/cckp_cmip6-warming-levels.parquet              only when they were made
  tables/cckp_cmip6-warming-levels-restricted.parquet
  glaciers/<CODE>.json      one per country with a glacier of 10 years in a row (glaciers.md)
```

Codes are ISO 3166-1 alpha-3 for countries and the reserved codes for areas that are not
countries: `WLD` (the world), `XAR` (Arctic), `XAN` (Antarctic) and the UN M49 regions in `regions.json` (`XUE`, Southern Europe). `WLD` holds CO2 and sea
ice, ERA5's mean, maximum and minimum temperature over all land, and, for the other mapped measurements, a mean of
the countries with records ([world series](world-series.md)); a region holds the same two kinds ([compare](compare.md)), and no map
holds any of them. Every JSON file is UTF-8,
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
| `sources` | One entry per source: `id`, `name`, `licence` (its terms in words), `licences` (IDs), `restricted_licences` (IDs carried only by files holding its restricted values), `suppliers` (station sources: `name`, `flags`, `restricted`, `licences`, `terms` of each supplier, "None found" where none were; empty for other sources), `credit`, `citation` (or `null`), `date` (`YYYY-MM-DD` of its newest file, or `null`), and `files`: each file's name, URL, `last_modified`, `etag`, size and SHA-256 as its run report gives them. `rejected` (only a station source whose run rejected some archive files, below its limit: "Partial source runs") gives `entries`, the archive's entry count, and `files`, one item per error of the run report, so per rejected entry (a station whose file appears twice gives two): `name`, `line` (or `null`) and `reason`. `fetched` (only `cckp_cmip6`, "Projections") is the day its files were fetched |
| `measurements` | Every measurement in the set: `id`, `name`, `unit`, `anomaly_unit` (`null` when there are no anomalies), and `decimals`, `anomaly_decimals` and `trend_decimals` as in "Rounding" |
| `files` | Every other file of the set: `path` (relative, `/` separators), `bytes`, `sha256`, `sources` (IDs it is made from), `restricted` (IDs whose restricted values it holds or is computed from; empty for none), `licences` (IDs that apply to it) and `commercial_use`, sorted by path |

Sources are the station sources `gsoy` (NOAA NCEI GSOY) and `ghcnm` (NOAA NCEI
GHCN-Monthly), both required, every source with a `<source>-country-series.parquet`
(now `noaa_gml`, `nsidc_sea_ice`, `cckp_era5`, `gpcc`, `gcb_fossil_co2` and `gwis_burned_area`) and `naturalearth` (the boundaries the
station assignment used); `geonames` (the town list of the
repository); `cckp_cmip6` where there are projections and `wgms_fog` where there are glaciers. Licence, credit and citation come from `publish/sources.json`,
or from the source's run report where that file has none; they are those of `NOTICE.md`.
`licences` come from `publish/sources.json` alone.
The site's credits come from this list (architecture, decision 8).

### `measurements.json`

An object keyed by measurement ID. Each entry has `name`, `unit`, `anomaly_unit`,
`decimals`, `anomaly_decimals` and `trend_decimals` (so the site formats numbers without its
own copy of the rounding table), `sources` (every source with a series of it), `kind` (`difference`, `ratio` or `count` for station-derived country series, as in
`aggregate/method.json`; `series` for a source's own series) and `map` (whether a map file
exists: for station-derived country series, and for a source's own series of countries, not
for one of the world or a polar region only). `kind` describes the station-derived series; a series entry whose own
`anomaly_unit` is `null` (a source's own series without anomalies, such as ERA5 for now) has
no anomalies, and the site draws its values instead.

### `countries.json`

An object keyed by code. Each entry has `name`, `kind` (`country` or `region`), `stations`
(distinct station IDs assigned to it, since the station sources share many; 0 for
regions) and `measurements`: for each
measurement with rows, `source` (of the series the site shows, as in the series file),
`status`, `shown_years`, and `first_year` and `last_year` of the shown years (`null` when
none), all of the series the site shows. `trends_differ` is there, and `true`, only where
that is a station series whose trend since 1971 differs from ERA5's (the ERA5 line,
below): these are the countries where the two disagree.

`status` says what the site does with a series:

| `status` | When | Site |
|---|---|---|
| `shown` | At least 30 shown years (methodology, "When a country-year is shown"); a source's own series with any shown year | Chart and map |
| `not_enough_data` | Fewer than 30 shown years; a source's own series with none (ERA5 without a 1991–2020 baseline) | "Not enough data"; the country page lists stations instead |
| `not_applicable` | Every row's reason is `threshold never reached` (DT00 in the tropics), or every row's is `threshold reached nearly every day` (DX70 there) or `most years have no freeze before or after summer` (the [frost-free season](frost-free-season.md) in Greece) | "Not applicable", not a flat zero line |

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
   one (ERA5 mean, maximum and minimum temperature, the headline where the station series has too little data
   or none); otherwise the station series, whose page says why it is not shown.

Two sources besides the station series for one code and measurement stop the run. Every
series of every source stays in its source's `country-series` table.

So **ERA5 is the headline** of a country where the entry's `source` is `cckp_era5`, and
**a comparison line** where `cckp_era5` is in the entry's `comparison`. Its anomalies,
normals, decades and trends are those the trends stage wrote
([decadal values and trends](country-trends.md#the-era5-series)). Where it is the
headline, `station_series` keeps the station years that exist and why they are not shown.
Each entry:

| Field | Meaning |
|---|---|
| `source` | Source ID |
| `status` | As in `countries.json` |
| `station_series` | Only on a source's own series, where the code has station rows of the measurement: `{source, status, shown_years, first_year, stations, boxes, reason}` of the station series it stands in for (the headline source's, else the first with any rows). No values: the downloads have them |
| `unit`, `anomaly_unit` | As in `measurements.json` |
| `normal` | The 1991–2020 country normal in `unit`, or `null` |
| `first_year` | Year of the first array entry |
| `value` | Country value in `unit`; `null` where the year is not shown |
| `anomaly`, `anomaly_low`, `anomaly_high` | Anomaly against 1991–2020 and its 95 % band, in `anomaly_unit`; `null` where not shown or not available |
| `anomaly_smooth`, `smooth_line` | Station-derived, ERA5 and GPCC series: the [smoothed line](country-trends.md#the-smoothed-line) the trends stage wrote for the entry's own `source`, in `anomaly_unit` and rounded as anomalies are, and the number of the line each year belongs to; a chart joins the points of one number only. Both `null` where the year is not shown or is in no line (a stretch too short for one), and throughout for a series whose status is not `shown`. The CO2 and sea ice series do not have the two fields, and comparison lines carry none |
| `uncertainty` | Source series only: the source's own uncertainty (NOAA GML), or `null` |
| `stations`, `boxes` | Station-derived only: stations and grid boxes behind each year, also where not shown (the bar under the chart) |
| `reason` | Station-derived and GPCC series only: why a year is not shown, one of the reasons in [country yearly series](country-yearly-series.md), or for `WLD` and the regions `too little land covered` ([world series](world-series.md), [compare](compare.md)) (the schema lists them, and a test keeps the list equal to the aggregate stage's), `null` where shown |
| `land_share` | Station-derived series of `WLD` and the regions only: the share of the area's land (0 to 1, three decimals) in the countries its mean is made of, each year. Its `value`, `normal` and band are `null`: a mean of country anomalies has no absolute value |
| `gauged_share` | GPCC series only: the share of the area's land (0 to 1, three decimals) in grid cells with a rain gauge in at least six months of the year ([GPCC precipitation](gpcc-precipitation.md)). A year not shown for it has the reason `too few rain gauges` |
| `primary_missing` | Only where the series is not of the measurement's primary station source: `{source, shown_years, reason}` of that source. `reason` is why it has no series (one of the reasons above), `null` where it only has fewer than 30 shown years. The site shows this series under its own name and says why |
| `comparison` | Only beside a shown station series: `[{source, first_year, anomaly}]`, the other station sources whose own series has at least 30 shown years, then ERA5 where it has the code (its precipitation beside countries only), as anomaly lines, each against its own 1991–2020 mean. The ERA5 line has more, below |
| `decades` | `[{first_year, last_year, years, value, anomaly, change}]`: the decades (1991–2000 style) with at least 7 shown years; `change` is the anomaly minus the decade before's |
| `normals` | The same for the normal periods 1961–1990 and 1991–2020 with at least 21 shown years; `change` on 1991–2020 is the change between the two normals |
| `trends` | `[{period, first_year, last_year, years, rate, rate_low, rate_high, mean_year, mean_anomaly, reason}]` for `record` and `since_1971`, per decade in `anomaly_unit`; `rate` and its bounds `null` with a `reason` when the trend is not given. `mean_year` (2 decimals) and `mean_anomaly` (in `anomaly_unit`, with the decimals of the rate) are the point the trend line passes through, `null` with the rate |

The ERA5 comparison line also has its own `normal`, `decades`, `normals` and `trends`
(shaped as the entry's), so that no number is taken from a mix of the two series, and
`trends_differ`: whether the trends since 1971 of the station series shown and of ERA5
differ by more than the sum of the half widths of their intervals, `null` where one of the
two has no such trend. It is the result of `compare-era5`
([gridded temperature](gridded-temperature.md)), which takes both trends over the window
of that station source. Where GSOY stands in for GHCN-Monthly that is GSOY's window, while
the ERA5 line's own `trends` end where GHCN-Monthly's do; the two are the same year unless
the sources' latest complete years differ ([decadal values and trends](country-trends.md#the-era5-series)).

ERA5's **precipitation** line has none of these, since its long-term change is unreliable. It has
`correlation` instead: how closely it follows the station series over the years shown there, from
`compare-era5`, `null` where they share too few
([more from ERA5](era5-measurements.md#what-is-published)).

Arrays cover the years from the first to the last row of the series. For a series whose
status is not `shown` the value arrays are all `null` (the downloads keep the numbers);
`stations`, `boxes` and `reason` stay, so the page can say why. Decades, normals and
trends come from the trends stage ([decadal values and trends](country-trends.md)), always
of the entry's own `source`, never of another series: station-derived and ERA5 series have
them, the CO2 and sea ice series none.

### `map/<measurement>.json`

One per measurement that has station-derived country series, or a source's own series of
countries ([CO2 emissions](co2-emissions.md), the share of the land burned by [fires](fires.md)),
unless the pipeline's `measurements.json` says `"map": false` for it (the other fire
measurements). `measurement`, `unit`, `anomaly_unit`, `data_version`, `first_year`, `last_year`, and `countries`: for every
country whose status is `shown` and whose shown series has anomalies, that series (as in
its series file), a station series or ERA5 (or, where the measurement itself has no
anomalies and `anomaly_unit` is `null`, any shown series, with its values): `source`, and `anomaly` and `value` arrays from
`first_year` to `last_year` of the file (`null` where not shown). An ERA5 country has its
anomalies only, and `value` `null` throughout: ERA5 is the mean over the whole area of a
country, and its absolute values are not mixed with the stations' (methodology). Its series
file and the tables have them. A shown series without
anomalies is not on the map of a measurement that has them, since absolute values of two kinds of series are not mixed;
the map colours such a country "no map value" from its `source` in `countries.json`. An
ERA5 headline is on the map, and its `source` tells the map to mark it. Countries without
a shown series and the reserved codes are left out; the map colours them "not enough data"
from `countries.json`.

### `comparison-era5.json`

How the station and ERA5 mean temperature series of the reference countries compare, for
the site's Methodology page (CLIMATEDIARY-70). The figures are those of
`cckp_era5-comparison.json` ([gridded temperature](gridded-temperature.md#comparison-with-the-station-series)),
as `compare-era5` wrote them: correlations, differences and trends to 3 decimals. It holds
`schema_version`, `data_version`, `measurement`, `unit` (of the differences, and of the
trends per decade), `source` (`cckp_era5`), `trend_first_year` and `countries`: one row per
reference country that has both series, in the order the methodology names them, each with
`code`, `name`, `station_source`, `all_years` and `shown_years` (`years`, `first_year`,
`last_year`, `correlation`, `rms_difference`, `mean_offset`; `shown_years` is `null` where
fewer than 10), `trend_end_year`, `trend_since_1971` (`station` and `era5`, each
`per_decade`, `low` and `high`, or `null`) and `trends_differ`. The file is optional: a set
without an ERA5 series, or whose comparison has none of the reference countries, has none.

### `lifetime/<CODE>.json`

Hot days, frost days and rain in the first ten years of life of every birth year against the
latest ten ([weather in your lifetime](lifetime.md), which has the fields, the interval and
the words). Its numbers follow from the rounded values of `series/<CODE>.json`. The code is
`publish/lifetime.py`; the run's output names the countries with too few of the latest ten
years.

### `regions.json`, `compare/<CODE>.json` and `ranking.json`

The world regions, the like-for-like series and tested comparisons of every place, and the
countries by warming ([comparing places](compare.md), which has the rules). Their numbers follow
from the rounded values of `series/<CODE>.json`, but for the ranking's shares of land. The code is
`publish/compare.py` and `publish/ranking.py`; the schemas describe every field.

### `towns/<CODE>.json` and `town-stations/<CODE>/<part>.json`

The towns a reader of the lifetime page can choose, and the weather stations that answer for
them ([weather in your lifetime](lifetime.md#towns), which has the rules and why the files are
cut this way). The first lists the country's towns, the largest first, one list per field:
`id` (GeoNames), `name`, `other_names`, `region` (an index into `regions`, or `null`) and
`part`, the file for it, also where no station can answer; and, for towns that share both name
and region, `near`, the nearest larger town by ID. The second has:

| Field | Content |
|---|---|
| `measurements` | By measurement: `source`, `unit`, and the `first_year` and `last_year` of the latest ten |
| `towns` | By town ID and measurement, only towns with a station: `[station index, km, metres above the town]`, the nearest first; the first with a row for the birth year answers |
| `stations` | `id`, `name`, `country`, `elevation` and `records` by measurement: `restricted`, `first_year` and `values` of the record, `latest`, and `births`, the rows of `lifetime/<CODE>.json` as one list per field, comparable birth years only |

A part is restricted where one of its records is ("Restricted values"); the town list holds no
climate values. The towns come from a snapshot in the repository (`publish/towns.tsv.xz`,
written by `climate-diary towns`), so its date does not count for the data version. The code
is `publish/towns.py`, the limits are in `publish/town-rules.json`.

### Parquet tables

For downloads and analysis ([data downloads](data-downloads.md)). Each table holds the
rows of **one source** and is named after it, `tables/<source>-<table>.parquet`
(`gsoy-country-series`, `ghcnm-station-years-restricted`, `cckp_era5-country-trends`), so a
file carries the licences of that source (and of the boundaries) and no other's (the
projection tables aside, below). All are
sorted by their key and rounded as above. The rows of a station source that hold or are
computed from restricted values are in the `-restricted` table of the same columns
("Restricted values"). The country series, decadal, trend and smoothed-line tables, and those
of the glaciers, also have a CSV version of the same rows (`.csv`), and `pipeline/schema/tables.json` describes
every column of every table.

| `<table>` | Sources | Rows | Columns |
|---|---|---|---|
| `stations` | Station sources | One per station (the sources share many IDs, so join on source and station) | The station inventory as `assign` writes it ([station inventory](station-inventory.md)) |
| `station-years` | Station sources | One per station, year and measurement | The source's value with its attributes and the `quality` status: `used`, or the rule that dropped it ([quality rules](quality-rules.md)) |
| `country-series` | Every source with a country series | One per code, measurement and year | `source`, `country`, `measurement`, `year`, `value`, `unit`, `uncertainty`, `anomaly`, `anomaly_unit`, `anomaly_low`, `anomaly_high`, `normal`, `stations`, `boxes`, `boxes_ever`, `coverage`, `station_land_share`, `shown`, `reason`. Station-derived rows as in [country yearly series](country-yearly-series.md); source series have the station columns empty and `shown` true, except an ERA5 series without a baseline; ERA5's anomalies and normal are those of `cckp_era5-country-yearly.parquet`, the CO2 and sea ice series have none. `WLD`'s station-derived rows are a mean of country series ([world series](world-series.md)): no `value`, `normal` or band, `stations`, `boxes` and `boxes_ever` summed over its countries, `coverage` the share of the world's land they cover; a region's the same for its own countries. The rows of areas overlap those of countries, so leave them out of a sum or mean. `station_land_share`: the share of a country's land in boxes with a station that year |
| `country-decadal` | Station sources and ERA5 | One per code, measurement and period (decade or 30-year normal), given or not | As the trends stage writes it ([decadal values and trends](country-trends.md)): `kind`, `first_year`, `last_year`, `years`, `value`, `anomaly`, `change`, `given`, `reason` |
| `country-trends` | Station sources and ERA5 | One per code, measurement and period (`since_1971`, `record`) | As the trends stage writes it: the OLS `rate` per decade with its 95 % interval, `theil_sen`, `mean_year` and `mean_anomaly` (where the line sits), `r1`, `n_eff`, `given`, `reason` |
| `country-smoothed` | Station sources and ERA5 | One per code, measurement and shown year with an anomaly | As the trends stage writes it ([the smoothed line](country-trends.md#the-tables)): `year`, `anomaly_smooth` (rounded as anomalies are), `anomaly_unit`, `line`, both values empty where the year is in no line |
| `glaciers`, `glacier-balance` | WGMS | One per glacier; one per glacier and year with a value | As the `wgms-fog` stage writes them ([glaciers](glaciers.md#a-table-of-its-own)) |

The names are the release's asset names, so they must be unique there; a source ID has
underscores only, so `<source>-<table>` splits at the first hyphen. The folder `tables/`
stays flat: a folder per source would not reach the asset names. A new source adds its own
files and leaves the others and their terms as they were.

The projection tables are named `cckp_cmip6-…` already and are not split further. Their
rows are CMIP6 values; the series that gave each country's offset is named in
`offset_source` and adds its licences, so the tables list those too. The restricted offsets
are apart, as above.

## Projections

The CMIP6 projections ([scenario values](projections.md), CLIMATEDIARY-54; [global
warming levels](warming-levels.md), CLIMATEDIARY-65) are first made by hand, so a set may
be published without them (CLIMATEDIARY-59); once the live release has them, the
[data refresh](refresh.md) makes them again whenever it publishes a new set. They are
mean temperature in °C against 1991–2020, never observed values, and are kept in files of
their own, apart from the series. The code is `publish/projections.py`.

### Inputs

| Present in `data/out/` | The run |
|---|---|
| Neither `cckp_cmip6` table nor report | Publishes without projections |
| `cckp_cmip6-country-projections.parquet` with `cckp_cmip6-report.json` | Publishes the scenario values |
| Also `cckp_cmip6-warming-levels.parquet` with `cckp_cmip6-warming-levels-report.json` | Publishes both |
| Warming levels without scenario values | Fails |

The run fails, and writes nothing, where one of a table and its report is there without
the other or the table does not match the report's SHA-256; where the projections were
not computed from the yearly tables of every station source of mean temperature and of
ERA5 that this run reads (their offsets would then not be those of the series published
beside them: rerun `cckp-cmip6`, `--offline` if CCKP has not changed); where the warming
levels were not computed from this scenario table and these boundaries, or left out one of
the four scenarios of the levels (rerun `cckp-cmip6-levels`); and where a country lacks one of the five scenarios, four periods or
three percentiles, has more than one offset, or its warming levels take another offset.

### Manifest

The source `cckp_cmip6` is listed with its licence, its credit and citation as the run
report gives them (with the warming levels, a sentence saying that Climate Diary computed
them and when their grids were fetched), `fetched`, the day its files were fetched (the
earliest; `null` where all were read from local files), and each file read: the four CCKP
API answers and, with warming levels, every per-model grid, each with its SHA-256. CCKP
gives no `Last-Modified`, so the source has no `date`.

### `projections/<CODE>.json`

One per country with projections (`projections.schema.json`). The site learns which exist
from the manifest.

| Field | Meaning |
|---|---|
| `schema_version`, `data_version`, `code`, `name` | As in a series file |
| `source` | `cckp_cmip6` |
| `measurement`, `unit` | `temperature.mean`, `°C` |
| `baseline` | `[1991, 2020]`: every value is an anomaly against it |
| `offset` | `{source, years, value}`: the series whose 1995–2014 mean anomaly was added to CCKP's values, the shown years behind it and the offset |
| `periods` | `[{first_year, last_year}]`, the four 20-year periods |
| `scenarios` | Per scenario (`ssp119`, `ssp126`, `ssp245`, `ssp370`, `ssp585`), `median`, `p10` and `p90` across models, each an array with one value per entry of `periods` |
| `warming_levels` | Only when they were made and the country has any: `[{level, median, p10, p90, model_count}]` by `level` (global warming above 1850–1900, °C) |

All scenarios and levels are published; which of them the site shows is the page's choice
([projections research](../research/projections.md)).

### Tables

`cckp_cmip6-country-projections.parquet` and `cckp_cmip6-warming-levels.parquet` have the
columns their stages write ([scenario values](projections.md#outputs), [warming
levels](warming-levels.md#outputs)), with `value`, `cckp_anomaly` and `offset` rounded as
°C (each on its own, so `value` can differ from the rounded sum of the other two by 0.01).

## Reproducible

Two runs on the same inputs with the same pipeline give byte-identical files, except
`generated_at` in the manifest: rows are sorted, JSON keys are sorted, floats are written
by Python's shortest round-trip form, the Parquet writer's settings are fixed, and the
release zip has fixed timestamps. A test runs the stage twice and compares every byte.

### Partial source runs

A station source run that rejects some archive files, but fewer than its limit, writes its
outputs with status `partial` and exits with code 2 ([station observations](station-observations.md);
GSOY: at most 0.1 % of its entries). `publish` publishes such a run and says so: the
manifest's entry for that source lists the rejected files in `rejected`, and the release
notes give their number. A run past the limit writes nothing and fails, so it is never
published. Before CLIMATEDIARY-105 a partial run was refused, so one malformed file at
NCEI (`US1INHN0011.csv`, 2026-12-07, an empty latitude) stopped every refresh.

## The release

`uv run climate-diary release data/publish/<version>` publishes one set as the GitHub
release `data-<version>`, with the GitHub CLI (`gh`, signed in with permission to create
releases). It:

1. checks every file against the manifest, and refuses a manifest whose licences, or the
   source names, licence texts, credits and citations `publish/sources.json` gives, are not
   those this pipeline states now (`publish/sources.json` and `publish/licences.json`), or
   whose file licences do not follow from the files' sources;
2. packs the JSON files into two zips: `site-data.zip` (the manifest and every file that
   holds no restricted value) and `site-data-restricted.zip` (the others, and `LICENCES.md`
   with the names, links and conditions of the licences of its files and the terms of the
   sources and suppliers whose restricted values it holds, written from the manifest),
   entries sorted, fixed timestamps, so the same set gives the same zips;
3. looks for the tag: if a release exists whose manifest has the same files, licences and
   sources, it says so and stops (nothing to do); if one exists with other data, it fails and asks for a new
   `--version`; any other `gh` error stops it, so a failed lookup is never taken for a
   missing release;
4. refuses a set built from uncommitted pipeline changes (`dirty`), since the release is
   tagged at the manifest's commit, which must be on GitHub;
5. creates the release with the assets `manifest.json`, the two zips and each Parquet and
   CSV table, and notes listing the sources and their versions, the licences of each asset
   (a zip those of all its JSON files), which assets are not for commercial use
   and which hold restricted values, every supplier of the station sources with its
   terms, how many archive files a partial source run rejected, and what each licence asks.
   The notes go to `gh` in a file (`--notes-file`, `release-notes.md` in the work folder
   `data/publish/.<version>.release`): as an argument they outgrow the longest command line
   Windows takes.

`--dry-run` does steps 1 to 3, then prints the assets and notes it would release and
creates nothing; the work folder stays, with the notes file in it. Release
assets are limited to 2 GiB each, with no stated limit on total size or bandwidth
([hosting](hosting.md)).

The site build (CLIMATEDIARY-19) downloads `manifest.json` and both zips of the
newest data release, checks each JSON file against the manifest and fails on
a mismatch or an unsupported `schema_version`. Downloads link the Parquet and CSV assets of
the release. A release that went out is never deleted or replaced, so its asset URLs stay
valid ([data downloads](data-downloads.md), "URLs").

## Decisions

- 2026-12-25, CLIMATEDIARY-157: the share of each country's land that burned
  (`fires.burned_share`, [fires](fires.md)) has a map file, with values and no anomalies.
  `schema_version` stays 1.
- 2026-12-24, CLIMATEDIARY-114: the [glaciers](glaciers.md) have two tables and a file per
  country of their own. They are optional, so `schema_version` stays 1.
- 2026-12-24, CLIMATEDIARY-118: a source's own series of countries can go without a map file,
  as the areas and the season of the [fires](fires.md) do: a total of hectares mostly tells how large
  a country is.
  `schema_version` stays 1.
- 2026-12-24, CLIMATEDIARY-74 (made by the session; Dean can change it): every table with
  a `source` column is split into one file per source, named `<source>-<table>`, so each
  file carries only its own source's licences. Before, GSOY's values came with the terms of
  GHCN-Monthly's suppliers and of ERA5, the CO2, sea ice and emissions series. Chosen over
  moving only GHCN-Monthly out, which would have left the other sources mixed, and over
  folders per source, which release asset names cannot hold. The old names
  (`country-series.parquet` and so on) are not published again: their "latest" links stop,
  their versioned links keep working. `schema_version` stays 1, since no file the site
  reads changes.
- 2026-12-24, CLIMATEDIARY-41: a source's own series of countries
  ([CO2 emissions](co2-emissions.md)) has a map file, with values and no anomalies.
  `schema_version` stays 1.
- 2026-12-10, CLIMATEDIARY-105: Dean decided that a station source run that is partial but
  within its limit is published, with its rejected files listed in the manifest's
  optional `rejected` and counted in the release notes, so one bad file at NCEI no longer
  stops the refresh. `schema_version` stays 1.
- 2026-12-03, CLIMATEDIARY-70: the comparison of the reference countries is published in
  `comparison-era5.json`, only where there is one. The new file is optional and
  `schema_version` stays 1.
- 2026-12-03, CLIMATEDIARY-63: the smoothed lines of the trends stage are published, in
  the series files and in tables of their own, split and licensed as the decades and trends
  are. A series file carries the line of its shown series only, not of comparison lines.
  The new fields are optional and `schema_version` stays 1.
- 2026-12-03, CLIMATEDIARY-59: the CMIP6 scenario values and warming levels are published
  in files of their own, only when they were made; a country whose offset comes from a
  restricted series has its projections in the restricted files. The new files and the
  manifest's `fetched` are optional and `schema_version` stays 1.
- 2026-12-03, CLIMATEDIARY-80: Dean's CLIMATEDIARY-68 decision applied: GHCN-Monthly's
  flags `k` `]` `h` `:` are restricted, its open collections carry their terms, the others
  are named as published on NCEI's distribution, and `ghcnm-unchecked` is removed. A file
  of GHCN-Monthly without restricted values is now free for commercial use. A file listing
  `ghcnm` in `restricted` carries all six of its restricted licences, so HadISD's statement
  is on each. `schema_version` stays 1.
- 2026-12-03, CLIMATEDIARY-38: the country series, decadal, trend and smoothed-line tables get CSV versions,
  released beside the Parquet tables; `manifest.json` lists them (its `path` pattern takes
  `.csv`, an optional widening that leaves `schema_version` at 1). Their columns, and those
  of every table, are described in `pipeline/schema/tables.json`.
- 2026-12-03, CLIMATEDIARY-61: ERA5's anomalies, decades and trends are published. Its
  decades and trends get tables of their own under CC BY 4.0; its comparison line carries
  its own trends and `trends_differ`. The new fields are optional and `schema_version`
  stays 1.
- 2026-12-03, CLIMATEDIARY-62: restricted values (ECA&D, non-US synoptic summaries) and
  every series computed from one go to `-restricted` tables and `site-data-restricted.zip`,
  and site files that hold them say so in `restricted`; a series with one such value is
  restricted as a whole, and so is every value of a station and measurement with one
  (flags are coarse). Tables state their terms in their own metadata.
  The new manifest fields leave `schema_version` at 1: no release is published. The
  release `data-2026.12.02` was deleted before this split, and its tag remains, so the
  next release takes another version.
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
- 2026-12-24, CLIMATEDIARY-94: ERA5 has `temperature.max` and `temperature.min` too, for countries,
  the world and the regions, and `precipitation.total` as a comparison line with `correlation`
  ([more from ERA5](era5-measurements.md)). The field is optional, so `schema_version` stays 1.
- 2026-12-24, CLIMATEDIARY-121: the set holds the towns of the lifetime page and their
  weather stations ([weather in your lifetime](lifetime.md#towns)). The files are optional, so
  `schema_version` stays 1.
- 2026-12-24, CLIMATEDIARY-116: the set holds a comparison for every birth year and country
  ([weather in your lifetime](lifetime.md)). The files are optional, so `schema_version`
  stays 1.
- 2026-12-23, CLIMATEDIARY-35: the set holds station files for the site, cut by country,
  measurement and years ([stations](stations.md)). They are optional, so `schema_version`
  stays 1.
