# Projections at global warming levels

Design for CLIMATEDIARY-65. Dean chose in CLIMATEDIARY-56 to show each country's
temperature at +1.5, +2 and +3 °C of global warming beside the scenario values of
[the projections design](projections.md), computed from the World Bank CCKP's per-model
grids; the reasons, the method and a first check are in
[the warming-levels research](../research/warming-levels.md). This note says how the
pipeline makes the values. Publishing them is part of
[the published outputs](published-outputs.md#projections), drawing them is with the country
pages (CLIMATEDIARY-55).

## What the stage does

```mermaid
flowchart LR
  list["CCKP bucket listing<br/>one folder per model<br/>and scenario"] --> stream["Each yearly file:<br/>download, summarise,<br/>delete"]
  bounds["boundaries.geojson<br/>(assign)"] --> weights["Country cell weights<br/>(cell_weights, once)"]
  weights --> stream
  stream --> summary["Per file: global mean<br/>and country means<br/>per year (cached, small)"]
  summary --> cross["Per model and scenario:<br/>first 20 years at<br/>level − 0.85 °C"]
  cross --> pool["Country change per model,<br/>pooled over scenarios;<br/>p10, median, p90"]
  proj["cckp_cmip6-country-projections.parquet<br/>(offset per country)"] --> rebase["+ offset"]
  pool --> rebase
  rebase --> out["cckp_cmip6-warming-levels.parquet<br/>cckp_cmip6-warming-levels-report.json"]
```

`uv run climate-diary cckp-cmip6-levels --data-dir <dir>` runs it after `assign` and
`cckp-cmip6`. A first run downloads about 57 GB. The [data refresh](refresh.md) runs it
again, with `cckp-cmip6`, whenever the live release has projections: with the summaries in
its cache that reads only the bucket's listing and any new or changed grid. The code is in
`pipeline/src/climate_diary/sources/cckp_cmip6/levels/`.

## What is read

The public bucket `https://wbg-cckp.s3.amazonaws.com/` (no account) has one folder per
model, variant and experiment under `data/cmip6-x0.25/tas/`, such as
`canesm5-r1i1p1f1-ssp585/`. In each, the stage reads only the yearly mean file:

```text
timeseries-tas-annual-mean_cmip6-x0.25_<model>-<variant>-<experiment>_timeseries_mean_<years>.nc
```

1950–2014 for `historical` (270 MB) and 2015–2100 for each scenario (357 MB). They are
classic NetCDF on the 0.25° grid of the ERA5 file (721 × 1440 cells, centres from −90° to
90° and −180° to 179.75°), read with the `cckp_era5` reader. On 2026-12-03 the bucket had
30 models (the `ensemble-*` folders are not models and are skipped), but TaiESM1's
folders have no yearly file, which leaves 29. A model is used when it has a yearly
`historical` file and one for at least one scenario of SSP1-2.6, SSP2-4.5, SSP3-7.0 and
SSP5-8.5 (`--scenarios` can narrow this; SSP1-1.9 has no per-model files). The report
lists the folders without a yearly file and the models left out.

The folders are listed (S3 `ListObjectsV2`, one request each), so the run knows every
file's size and `ETag` before it downloads any. The listing is kept in the cache for
`--offline`.

### One file at a time

Each file is downloaded into the cache folder, checked to have arrived whole (its
`Content-Length` and the listing's size) and to be the version listed (its `ETag`),
summarised and deleted before the next one is fetched (with anything a killed run left
there); at most one file, under 400 MB, is on disk at a time. The summary is small:
the global mean and every country's mean for each year of the file. It is kept in the
cache (`cckp-cmip6-levels/<folder>.parquet` with a JSON file naming the file, its size,
`ETag` and SHA-256, the boundary file's SHA-256 and a version number of the way
summaries are made). A later run reuses a summary whose file has the same size and `ETag`
in the listing and whose boundaries and version are the same, so a run that stopped
part-way goes on where it stopped, and a run after a change of boundaries or of the
summaries' code (which raises the version) downloads everything again. `--offline` uses only the cached summaries and fails if one
is missing. `--files <folder>` reads the yearly files from a local folder laid out like
the bucket (`<folder>/<model>-<variant>-<experiment>/<file>`) and caches nothing.

At 3.7 MB/s (measured 2026-12-03) a full run takes about 4½ hours, nearly all of it
downloading.

## Per file: global and country means

- **Grid.** Cells are built from the latitude and longitude centres as for ERA5
  (`grid_from_centres`). Every file must have the same centres as the first one.
- **Country means.** The cell weights of each country of `boundaries.geojson` are computed
  once per run with `cell_weights` (CLIMATEDIARY-42), the area of each cell's part inside
  the country. A country's yearly mean is the area-weighted mean of its cells, kept only
  where none of them is missing.
- **Global mean.** The area-weighted mean of every cell with a value. CCKP's files have no
  value in a few cells nearest the poles (up to 0.07 % of the Earth's area, depending
  on the model); these are left out. The missing cells must be the same in every year of
  a file and cover the same share of the Earth in all files of a model, so that the
  global mean does not step where the scenario follows the historical run, and may
  cover at most 1 % of the Earth; the report gives each file's share.
- **Units and years.** Temperature in `degC` or `K`, time in days since a date of the
  standard calendar, as for ERA5. The historical file must have every year 1995–2014; the
  scenario file must start the year after the historical file ends and have every year to
  its end.

## Warming levels

For each model, and each scenario of it:

1. **Global change.** The yearly global mean of the historical and scenario files together,
   minus its 1995–2014 mean.
2. **Crossing.** The model is at level *L* in the first 20 consecutive years whose mean
   global change is at least *L* − 0.85 °C. The world was 0.85 °C above 1850–1900 in
   1995–2014 (IPCC AR6 WGI, Cross-Chapter Box 2.3), so this counts every model's warming
   from the observed 1995–2014, the period through which the scenario values are re-based,
   instead of from the model's own pre-industrial (the research, "The C3S Atlas dataset",
   point 3, says why). A scenario in which no window reaches it does not reach the level.
3. **Country change.** The country's mean over those 20 years minus its 1995–2014 mean in
   the same model. Both need all of their years.

Then, per country and level:

4. **Pooled per model.** A model's value is the mean of its country changes over the
   scenarios that reach the level, so each model counts once.
5. **Across models.** The 10th percentile, median and 90th percentile of the models' values
   (NumPy's linear interpolation between ranks, as `numpy.percentile` by default). A level
   needs at least 10 models with a value for the country; with fewer, the country gets no
   value at it and the report gives the number of models.
6. **Re-based to 1991–2020.** value = change + offset, with the country's offset from the
   scenario values (`cckp_cmip6-country-projections.parquet`: `offset`, `offset_source`,
   `offset_years`). The warming levels so take the same offset as the scenario values,
   from the series the site shows for the country, under whatever rule
   [the projections design](projections.md#re-base-to-19912020) sets. A country without
   a scenario value gets no warming level.

Levels are +1.5, +2, +3 and +4 °C; the site shows the first three and +4 °C goes to the
downloads (the research, "Method").

## When the run fails

Nothing is written, and the last outputs stay, if:

- the boundary file or the scenario table is missing or does not match its run report;
- the listing cannot be read or is truncated, or a model's folder has more than one yearly
  file;
- a file cannot be downloaded whole or changed since the listing, is not classic NetCDF,
  has a different grid, years that are not consecutive, miss part of 1995–2014 or do not
  follow the historical run, values outside −90 to 60 °C, a global
  mean outside 0 to 30 °C, missing cells that change from year to year, differ in share
  from the model's historical run or cover more than 1 % of the Earth;
- no model has a historical file and a scenario, or no country gets a value.

A file is checked as soon as it is summarised, so a broken one stops the run before the
rest is downloaded. Summaries of the files read before the failure stay in the cache, so
the next run does not download them again.

## Outputs

`cckp_cmip6-warming-levels.parquet`, sorted by country, level and percentile:

| Column | Type | Meaning |
|---|---|---|
| `source` | string | `cckp_cmip6` |
| `country` | string | ISO 3166-1 alpha-3 |
| `measurement` | string | `temperature.mean` |
| `level` | float64 | Global warming above 1850–1900, °C: 1.5, 2, 3 or 4 |
| `percentile` | string | `median`, `p10`, `p90`, across models |
| `value` | float64 | Anomaly against 1991–2020, in `unit` |
| `unit` | string | `°C` |
| `cckp_anomaly` | float64 | The change against the models' own 1995–2014 |
| `offset` | float64 | As in the scenario table |
| `offset_source` | string | As in the scenario table |
| `offset_years` | int16 | As in the scenario table |
| `model_count` | int16 | Models behind the value |
| `models` | list of string | Those models, as `<model>-<variant>` |

`cckp_cmip6-warming-levels-report.json` has the licence, credit and citations (CCKP CC BY
4.0, NEX-GDDP-CMIP6 and the CMIP6 acknowledgement, as for the scenario values, and the
ERA5 credit when ERA5 gave an offset); the inputs' SHA-256; the method's numbers (levels,
0.85 °C, 20 years, 10 models); every file read with its key, size, `ETag`, SHA-256 and
whether it came from the cache; the models used and those left out with the reason; every
crossing (model, scenario, level, first and last year, global change in the window); per
level the number of models that reach it; the countries without a value with the reason;
and the table's SHA-256. As in the other stages the table and report are written to
temporary files first, the old report is removed and the new one moved in last.

The crossing years are not in the table: they are dates from single models, which carry
the hot-model problem the scenarios answer better (the research, "Comparison with the
scenario values").

## First run

On 2026-12-03 the run read 138 files (about 57 GB, one at a time) in about 4½ hours of
downloading, resumed once from the cache. All 29 models reach +1.5, +2 and +3 °C; 21 reach
+4 °C. 244 countries have values; Antarctica, Western Sahara, the Falkland Islands, South
Georgia and Ireland have none, because the scenario table has no offset for them. That
table was made without GHCN-Monthly, so Ireland's offset had to come from its GSOY series,
which has only 12 shown years in 1995–2014. With GHCN-Monthly, which has all 20, Ireland
has an offset; Albania (12 shown years in GHCN-Monthly) takes ERA5's since
CLIMATEDIARY-77, and a rerun from the cache on that table gives 245 countries. Against the
research note's table (CCKP's anomaly against 1995–2014) the medians for Greece,
Argentina, Chad, Norway and India agree within 0.15 °C. The 10th and 90th percentiles
mostly agree within 0.2 °C; Norway's 90th percentile is up to 0.47 °C higher, as expected
from 29 models instead of the research's 20, which add more spread in the Arctic.

## Credit

As for [the scenario values](projections.md#credit): World Bank Climate Change Knowledge
Portal, CC BY 4.0, with the access date and the note that Climate Diary computed and
re-based the values; the WCRP CMIP6 acknowledgement; the NEX-GDDP-CMIP6 acknowledgement and
citation; and, where ERA5 gave a country's offset, the ERA5 credit and citation.

## Not done here

- The chart and wording on the country pages: CLIMATEDIARY-55.
- Other variables (hot days, precipitation), which the bucket also has.
