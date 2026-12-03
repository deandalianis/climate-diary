# Climate Diary pipeline

Turns climate records into the versioned data files the site reads. The design is in
[../docs/design/architecture.md](../docs/design/architecture.md).

## Setup

Needs [uv](https://docs.astral.sh/uv/). uv installs the Python version in
`.python-version` on its own.

```sh
uv sync                     # create .venv with the pipeline and its dev tools
uv run climate-diary --version
uv run pytest               # tests
uv run ruff check           # lint
uv run ruff format          # format Python
```

## Running it

```sh
uv run climate-diary gsoy       # NOAA GSOY station data into data/out/
uv run climate-diary ghcnm      # NOAA GHCN-Monthly adjusted mean temperature into data/out/
uv run climate-diary noaa-gml   # NOAA GML atmospheric CO2 into data/out/
uv run climate-diary nsidc-sea-ice  # NSIDC sea ice extent into data/out/
uv run climate-diary quality    # mark which station values in data/out/ to use (--source)
uv run climate-diary assign     # a country for every station: the station inventory
uv run climate-diary aggregate  # each country's yearly series from its stations (--source)
uv run climate-diary trends     # decades, trends and smoothed lines of those series (--source)
# run quality, aggregate and trends with --source ghcnm too: the stages below need both sources
uv run climate-diary cckp-era5  # ERA5 yearly temperature averaged over each country
uv run climate-diary trends --source cckp_era5  # ERA5 anomalies, decades, trends, smoothed lines
uv run climate-diary compare-era5  # compare the station and ERA5 temperature series
uv run climate-diary cckp-cmip6  # CMIP6 temperature projections per country (on demand)
uv run climate-diary publish    # one versioned output set into data/publish/<version>/
uv run climate-diary release data/publish/<version>  # publish it as a GitHub release
```

The `gsoy` command downloads NOAA's Global Summary of the Year archive into `data/cache/`
only when NCEI has changed it (conditional request on `ETag` and `Last-Modified`), reads it
in memory without extracting it, and writes to `data/out/`:

- `gsoy-observations.parquet`: one row per station, year and measurement, with the value,
  its unit and the GSOY attributes (trace flag, data source, date of an extreme);
- `gsoy-stations.parquet`: one row per station, with name, coordinates and elevation;
- `gsoy-report.json`: the archive version (ETag, SHA-256), counts, and every rejected file
  with its line and reason.

A rejected file contributes no rows. The run fails (exit code 1) and writes nothing if more
than `--max-failed-share` of the archive's files are rejected (default 0.001); below that
it writes the outputs, says so and exits with code 2. Other options:
`--archive <file>` reads a local archive, `--offline` uses the cache without asking NCEI,
`--out` and `--cache-dir` change the folders. `data/` is not committed.

The measurements read are listed in `src/climate_diary/measurements.json` (IDs, names,
units) and `src/climate_diary/sources/gsoy/measurements.json` (which GSOY column maps to
which ID). The tables and the failure rules are in
[../docs/design/station-observations.md](../docs/design/station-observations.md).

The `ghcnm` command downloads the adjusted (homogenised) mean temperature of NOAA's
GHCN-Monthly version 4 (again only when changed) and writes `ghcnm-observations.parquet`
(one row per station and year with all twelve months), `ghcnm-stations.parquet` and
`ghcnm-report.json` (version, checksum, licence, citation and counts). If anything in the
archive cannot be read, nothing is written (exit code 1). `--archive`, `--offline`, `--url`,
`--out` and `--cache-dir` work as for `gsoy`. The rules are in
[../docs/design/ghcnm.md](../docs/design/ghcnm.md). The `quality` and `aggregate` commands
run on these tables with `--source ghcnm`.

The `quality` command reads the observations the `gsoy` command wrote and writes
`gsoy-quality.parquet`, the same rows with a `quality` column (`used`, or the rule that
dropped the value), and `gsoy-quality-report.json`. It prints how many values each rule
dropped, per measurement. `--data-dir` changes the folder. It exits with code 1 and writes
nothing if the input is missing or does not match its report, and with code 2 if the
`gsoy` run that wrote it was partial. The thresholds are in
`src/climate_diary/quality/rules.json`; the rules are in
[../docs/design/quality-rules.md](../docs/design/quality-rules.md).

The `noaa-gml` command downloads NOAA's yearly global marine-surface and Mauna Loa CO2
files (again only when changed) and writes `noaa_gml-country-series.parquet` (one row per
series and year, in ppm, under the area code `WLD`) and `noaa_gml-report.json` (file
versions, licence, credit and citation). If either file cannot be read, nothing is
written (exit code 1). `--files <folder>` reads local copies; `--offline`, `--out` and
`--cache-dir` work as above. The table and the rules are in
[../docs/design/atmospheric-co2.md](../docs/design/atmospheric-co2.md).

The `nsidc-sea-ice` command downloads the 24 monthly extent files of the NSIDC Sea Ice
Index (only when changed) and writes `nsidc_sea_ice-country-series.parquet` (for each year
with all twelve months: mean, lowest and highest monthly extent, in million km², under the
area codes `XAR` for the Arctic and `XAN` for the Antarctic) and
`nsidc_sea_ice-report.json` (file versions, licence, citation and the years left out). If
any file cannot be read, nothing is written (exit code 1). `--files <folder>` reads local
copies; `--offline`, `--out` and `--cache-dir` work as above. The rules are in
[../docs/design/sea-ice.md](../docs/design/sea-ice.md).

The `assign` command reads the station tables of every station source in `data/out/`, builds the country
boundaries from Natural Earth 5.1.1 (three files pinned by SHA-256, downloaded once into
`data/cache/naturalearth/`) and writes:

- `stations.parquet`: the station inventory, one row per source and station, with its first and last
  year, its country (ISO alpha-3, alpha-2 and name) and how it was assigned (distance,
  `offshore`, corrected coordinates);
- `boundaries.geojson`: the 249 countries, unsimplified;
- `stations-report.json`: counts, the stations without a country and why, corrected
  coordinates, offshore stations, and stations far from the country their ID names.

It prints the number of stations without a country last. `--offline` uses only the cached
Natural Earth files. The rule is in
[../docs/design/station-inventory.md](../docs/design/station-inventory.md).

The `aggregate` command reads the quality table, the station inventory and the boundary
file in `data/out/` (each checked against its run report) and writes
`gsoy-country-yearly.parquet`: one row per country, measurement and year with a used
value, giving the country value, its anomaly against 1991–2020 (percent of normal for
precipitation), a 95 % bootstrap band, the country normal, the number of stations and
2.5° grid boxes behind it, and whether the site shows it (`shown`, with a `reason` when
not). `gsoy-country-yearly-report.json` has the inputs, the method's numbers and counts per
measurement. `--data-dir` changes the folder; it exits with code 1 and writes nothing if
an input is missing or does not match its report. The method's numbers and the combined
measurements are in `src/climate_diary/aggregate/method.json`; the steps are in
[../docs/design/country-yearly-series.md](../docs/design/country-yearly-series.md).

The `trends` command reads `gsoy-country-yearly.parquet` (checked against its report) and
writes `gsoy-country-decadal.parquet`, the decade and 30-year means of each series' shown
years with the number of years behind each, and `gsoy-country-trends.parquet`, each series'
trend per decade since 1971 and over its whole shown record with a 95 % interval and the
Theil–Sen slope, or the reason it has none. It also writes `gsoy-country-smoothed.parquet`,
the smoothed (LOWESS) line charts draw over each series, one row per shown year (empty
where a stretch is too short for a line).
`gsoy-country-trends-report.json` has the input,
the method's numbers (`src/climate_diary/trends/method.json`) and counts per measurement.
`--data-dir` changes the folder and `--source` the source (default `gsoy`; for `cckp_era5`
see below); it
exits with code 1 and writes nothing if the input is
missing or does not match its report. The method is in
[../docs/design/country-trends.md](../docs/design/country-trends.md).

The `cckp-era5` command lists the World Bank Climate Change Knowledge Portal's public
ERA5 folder on AWS, downloads the newest yearly mean temperature grid (0.25°, 1950 to the
last full year, about 315 MB; only when changed) and averages it over every country of
the `assign` run's `boundaries.geojson`, each cell weighted by its area inside the
country. It writes `cckp_era5-country-series.parquet` (measurement `temperature.mean`, in
°C) and `cckp_era5-report.json` (file version, licence, credit, citation). It exits with
code 1 and writes nothing if the file cannot be read or the boundary file does not
match its report. `--file <file>` reads a local copy; `--offline`, `--data-dir` and
`--cache-dir` work as above.

`trends --source cckp_era5` then writes that series' anomalies against 1991–2020
(`cckp_era5-country-yearly.parquet`) and its decades, trends and smoothed line
(`cckp_era5-country-decadal.parquet`, `cckp_era5-country-trends.parquet`,
`cckp_era5-country-smoothed.parquet` and their report),
by the same method as for the stations, with the window since 1971 ending where the trends
of the primary station source, GHCN-Monthly, end, so `trends --source ghcnm` must have run
first. The `compare-era5` command compares the ERA5 series with each country's headline
station series (GHCN-Monthly, or GSOY where it stands in), for every country that has both,
and writes `cckp_era5-comparison.json`. It needs `aggregate` and `trends` of both station
sources, and checks each input against its report. The grid and the comparison are
described in
[../docs/design/gridded-temperature.md](../docs/design/gridded-temperature.md).

The `cckp-cmip6` command asks the World Bank Climate Change Knowledge Portal's API for the
CMIP6 mean temperature anomalies of every country (four 20-year periods, five scenarios,
median and 10th and 90th percentile across models), re-bases them from 1995–2014 to
1991–2020 with the mean of the series each country shows: its headline station series
(`ghcnm-country-yearly.parquet`, or `gsoy-country-yearly.parquet` where GSOY stands in),
else `cckp_era5-country-yearly.parquet` from `trends --source cckp_era5` (all three checked
against their reports) and writes `cckp_cmip6-country-projections.parquet` and
`cckp_cmip6-report.json` (dataset paths, date fetched, licence, credit, and the countries
without a projection with the reason). It is run on demand. It exits with code 1 and
writes nothing if an answer is empty, incomplete or implausible. `--files <folder>` reads
saved answers; `--offline`, `--data-dir` and `--cache-dir` work as above. The rules are in [../docs/design/projections.md](../docs/design/projections.md).

The `publish` command reads the outputs of the stages above in `data/out/` (each checked
against its run report, and against the reports of the stages before it), including the
GSOY and GHCN-Monthly series with their decadal values and trends (run `quality`,
`aggregate` and `trends` with each `--source`), and writes `data/publish/<version>/`: `manifest.json` (data
version, the licences, sources with their versions and licences, measurements, and every
file's size, SHA-256, sources and licences), `measurements.json`, `countries.json`, `series/<CODE>.json`,
`map/<measurement>.json` and the Parquet tables in `tables/`. The version is the date of the
newest source file (`2026.11.28`); `--version` sets it, and is needed when a source was read
from local files. Values are rounded by unit (`src/climate_diary/publish/precision.json`).
It prints every file's size and gzip size, and fails (exit code 1, nothing written) on a
missing or changed input, or if a map file is over 300 KB gzipped. Two runs on the same
inputs give the same bytes, apart from `generated_at` in the manifest. The JSON Schema of
every JSON file is in [`schema/`](schema/README.md); the contract is
[../docs/design/published-outputs.md](../docs/design/published-outputs.md).

The `release` command checks a set against its manifest, packs its JSON files into
`site-data.zip` and creates the GitHub release `data-<version>` with the GitHub CLI (`gh`,
signed in), with `manifest.json`, the zip and the Parquet tables as assets. If the release
exists with the same data it does nothing; with other data it fails and asks for a new
`--version`. `--dry-run` prints the release instead; `--repo OWNER/REPO` picks the
repository.

The JSON, YAML and Markdown files here (not test fixtures) are formatted by Prettier:
`npm run format` in [`../web/`](../web/README.md).
