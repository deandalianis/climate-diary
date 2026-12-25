# Climate Diary pipeline

Turns climate records into the versioned data files the site reads. The design is in
[../docs/design/architecture.md](../docs/design/architecture.md).

## Setup

Needs [uv](https://docs.astral.sh/uv/). uv installs the Python version in
`.python-version` on its own.

```sh
uv sync                     # create .venv with the pipeline and its dev tools
uv run pytest               # tests
uv run ruff check           # lint
uv run ruff format          # format Python
```

The JSON, YAML and Markdown files here (not test fixtures) are formatted by Prettier:
`npm run format` in [`../web/`](../web/README.md).

## A full run

In this order, from this folder:

```sh
uv run climate-diary gsoy       # NOAA GSOY station data into data/out/
uv run climate-diary ghcnm      # NOAA GHCN-Monthly adjusted mean temperature
uv run climate-diary noaa-gml   # NOAA GML atmospheric CO2
uv run climate-diary nsidc-sea-ice  # NSIDC sea ice extent
uv run climate-diary quality    # mark which GSOY values to use
uv run climate-diary quality --source ghcnm
uv run climate-diary assign     # a country for every station: the station inventory
uv run climate-diary aggregate  # each country's yearly series from its stations
uv run climate-diary aggregate --source ghcnm
uv run climate-diary trends     # decades, trends and smoothed lines of those series
uv run climate-diary trends --source ghcnm
uv run climate-diary cckp-era5  # ERA5 temperature and precipitation averaged over each country
uv run climate-diary trends --source cckp_era5  # ERA5 anomalies, decades, trends
uv run climate-diary compare-era5  # compare the station and ERA5 series
uv run climate-diary gpcc       # GPCC precipitation of the world, regions and compared countries
uv run climate-diary trends --source gpcc
uv run climate-diary gcb-fossil-co2  # fossil CO2 emissions per country
uv run climate-diary gwis-burned-area  # burned area and fire season per country
uv run climate-diary wgms-fog  # yearly mass balance of the measured glaciers
uv run climate-diary cckp-cmip6  # CMIP6 temperature projections per country (on demand)
uv run climate-diary cckp-cmip6-levels  # CMIP6 at global warming levels (on demand, ~57 GB streamed)
uv run climate-diary towns      # renew the town list kept in this repository (by hand, rarely)
uv run climate-diary publish    # one versioned output set into data/publish/<version>/
uv run climate-diary release data/publish/<version>  # publish it as a GitHub release
```

The [data refresh](../docs/design/refresh.md) runs these on a schedule, with two checks of
its own: `check-sources` (did a source file change since the live release?) and
`check-drop` (is the new set short of the live one?).

The source commands download into `data/cache/`, so the first run takes a while and
needs room: each of the four ERA5 grids is about 315 MB, read one at a time and then deleted, and `aggregate` takes some minutes on
GSOY. `data/` is not committed. Each stage writes a run report beside its outputs and
checks its inputs against the reports of the stages before it; a missing or changed input
stops it with exit code 1 and nothing written. Exit code 2 from `gsoy`, or from
`quality` and `aggregate` after it, means that a few station files were rejected and left
out, below the limit; `publish` publishes such a partial run and lists the rejected files in
`manifest.json` (`rejected`).
`uv run climate-diary <command> --help` lists a command's options, such as the output
folder, `--offline` and reading a local copy of a source.

`publish` includes the CMIP6 projections where `cckp-cmip6` (and `cckp-cmip6-levels`) have
written them into the same folder. After new station or ERA5 tables, run `cckp-cmip6` again
(`--offline` if CCKP has not changed), and `cckp-cmip6-levels` after it, or `publish` stops
([published outputs](../docs/design/published-outputs.md#projections)).

## Where each stage is described

| Command                     | Note                                                                                                                |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `gsoy`                      | [station observations](../docs/design/station-observations.md)                                                      |
| `ghcnm`                     | [GHCN-Monthly](../docs/design/ghcnm.md)                                                                             |
| `noaa-gml`                  | [atmospheric CO2](../docs/design/atmospheric-co2.md)                                                                |
| `nsidc-sea-ice`             | [sea ice](../docs/design/sea-ice.md)                                                                                |
| `quality`                   | [quality rules](../docs/design/quality-rules.md)                                                                    |
| `assign`                    | [station inventory](../docs/design/station-inventory.md)                                                            |
| `aggregate`                 | [country yearly series](../docs/design/country-yearly-series.md)                                                    |
| `trends`                    | [decadal values and trends](../docs/design/country-trends.md)                                                       |
| `cckp-era5`, `compare-era5` | [gridded temperature](../docs/design/gridded-temperature.md), [more from ERA5](../docs/design/era5-measurements.md) |
| `gpcc`                      | [GPCC precipitation](../docs/design/gpcc-precipitation.md)                                                          |
| `gcb-fossil-co2`            | [CO2 emissions](../docs/design/co2-emissions.md)                                                                    |
| `gwis-burned-area`          | [fires](../docs/design/fires.md)                                                                                    |
| `wgms-fog`                  | [glaciers](../docs/design/glaciers.md)                                                                              |
| `cckp-cmip6`                | [projections](../docs/design/projections.md)                                                                        |
| `cckp-cmip6-levels`         | [warming levels](../docs/design/warming-levels.md)                                                                  |
| `towns`                     | [towns in weather in your lifetime](../docs/design/lifetime.md#towns)                                               |
| `publish`, `release`        | [published outputs](../docs/design/published-outputs.md), with [the schemas](schema/README.md)                      |

The measurements and their units are listed in `src/climate_diary/measurements.json`;
each source's own mapping, thresholds and method numbers are JSON files beside its code.
