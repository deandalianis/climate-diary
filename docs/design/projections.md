# Projections per country from CCKP

Design for CLIMATEDIARY-54; the re-base with ERA5 is CLIMATEDIARY-60. The choice of
published CMIP6 projections over forecasts of our own, the scenarios, the wording and the
re-base rule are Dean's decision in CLIMATEDIARY-43, written up in
[the projections research](../research/projections.md). The API and its licence are in
[the datasets research](../research/datasets.md). This note says how the pipeline gets the
values and writes them. Drawing them is CLIMATEDIARY-55.

## What the stage does

```mermaid
flowchart LR
  api["CCKP API<br/>CMIP6 tas anomalies<br/>against 1995–2014"] -->|"one call per period,<br/>all countries"| cache["Download cache"]
  yearly["gsoy- and cckp_era5-country-yearly.parquet<br/>anomalies against 1991–2020"] --> offset["Offset per country:<br/>mean anomaly 1995–2014<br/>of the series shown"]
  cache --> rebase["value = CCKP anomaly<br/>+ offset"]
  offset --> rebase
  rebase --> out["cckp_cmip6-country-projections.parquet<br/>cckp_cmip6-report.json"]
```

`uv run climate-diary cckp-cmip6 --data-dir <dir>` runs it after `aggregate` and
[`trends --source cckp_era5`](country-trends.md#the-era5-series). It is run by
hand when needed, not by the scheduled refresh: CCKP changes only when the World Bank
publishes a new version. The code is in `pipeline/src/climate_diary/sources/cckp_cmip6/`.

It is a source adapter (architecture, decision 8) with a table of its own: a projection
has a scenario, a 20-year period and a percentile, which the two common tables have no
columns for, and it must never be read as an observed value.

## What is fetched

Four calls to `https://cckpapi.worldbank.org/cckp/v1/<path>?_format=json`, one per
period, with `<path>`:

```text
cmip6-x0.25_climatology_tas_anomaly_annual_<period>_median,p10,p90_ssp119,ssp126,ssp245,ssp370,ssp585_ensemble_all_mean/all_countries
```

- Collection `cmip6-x0.25`, mean temperature `tas`, 20-year `climatology` `anomaly`,
  annual, all models (`ensemble_all`).
- Periods 2020–2039, 2040–2059, 2060–2079 and 2080–2099.
- All five scenarios (SSP1-1.9, SSP1-2.6, SSP2-4.5, SSP3-7.0, SSP5-8.5); the median and
  the 10th and 90th percentile across models.

The answer is `data.<percentile>.<scenario>.<code>.{"<first year>-07": value}`, in °C
against 1995–2014 (checked in the research).

The API refuses (HTTP 403) the name Python's HTTP client sends by default, so the pipeline
names itself `climate-diary/<version>`.

Each answer is kept in the download cache with its SHA-256 and the time it was fetched.
The API sends it in chunks, without a length, and without `ETag` or `Last-Modified`, so
every online run fetches all four again. `--offline` uses the cached answers, and
`--files <folder>` reads saved ones named `tas-anomaly-<period>.json`.

## When the run fails

Nothing is written, and the last outputs stay, if any answer:

- cannot be fetched completely;
- is not a successful JSON answer, or has empty `data` (CCKP answers an unknown variable
  or area with HTTP 200, `success` and an empty `data`);
- lacks a percentile, a scenario or the period asked for, or does not have the same
  countries everywhere, in one answer and across the four;
- has a value that is not a finite number between −10 and 25 °C, or a 10th percentile
  above the median, or a median above the 90th percentile.

It also fails if the station table or the ERA5 yearly table is missing or does not match
its run report, if the ERA5 yearly table is older than the ERA5 series table, or if no
country gets a projection.

## Country codes

CCKP uses ISO 3166-1 alpha-3, except `KSV` for Kosovo. The pipeline writes it as `XKX`,
the user-assigned code the World Bank's other data uses. Natural Earth's ISO view, our
boundary file, counts Kosovo within Serbia, so no station series is under `XKX`: Kosovo
gets no projection until one is.

## Re-base to 1991–2020

CCKP's anomalies are against 1995–2014, our series against 1991–2020. For each country:

> value = CCKP anomaly + offset

where the offset is the mean of the shown `temperature.mean` anomalies (against
1991–2020) of the years 1995–2014. It needs at least 14 of those 20 years (the 70 % rule
of [the methodology](methodology.md)). The same offset is added to every
scenario, period and percentile of the country: moving the baseline does not change the
spread between models.

The offset comes from the series the site shows for the country
([methodology](methodology.md#mean-temperature-from-era5)), so that the projection joins
the line drawn beside it (Dean, CLIMATEDIARY-60):

| The country's station series | Offset from |
|---|---|
| Has a country page series (at least 30 shown years) | The station series |
| Has none, and ERA5 has the country | ERA5 |
| Has none, and ERA5 does not have the country | The station series, as the site shows no other |

The station series is meant to be the one the site shows: that of the primary
mean-temperature source, GHCN-Monthly, or GSOY where it stands in
([methodology](methodology.md), "When two sources give the same measurement"). The stage
still takes GSOY unless `--source` names another station source; until CLIMATEDIARY-64
moves it to each country's headline series, its offsets do not all match the shown line.
The ERA5 offset is from our country average over the Natural Earth shapes, the series the
site draws.

The two are never swapped: a country that shows a station series with too few years in
1995–2014 gets no projection, even though ERA5 has them. A country without an offset gets
no projection. The report lists each such country with the series looked at (`series`,
empty where there is none) and one reason:

| Reason | When |
|---|---|
| `no mean temperature series` | Neither table has a mean-temperature row for it |
| `no shown years` | It has rows, but none is shown (for example no 1991–2020 baseline) |
| `fewer than 14 shown years in 1995–2014` | Too little of the CCKP baseline period; the count is given |

Countries that have an offset but that CCKP does not give are listed too.

## Outputs

`cckp_cmip6-country-projections.parquet`, sorted by country, scenario, period and
percentile:

| Column | Type | Meaning |
|---|---|---|
| `source` | string | `cckp_cmip6` |
| `country` | string | ISO 3166-1 alpha-3 (`XKX` for Kosovo) |
| `measurement` | string | `temperature.mean` |
| `scenario` | string | `ssp119`, `ssp126`, `ssp245`, `ssp370`, `ssp585` |
| `period` | string | `2020-2039` and so on |
| `first_year`, `last_year` | int16 | The period's years |
| `percentile` | string | `median`, `p10`, `p90`, across models |
| `value` | float64 | Anomaly against 1991–2020, in `unit` |
| `unit` | string | `°C` |
| `cckp_anomaly` | float64 | CCKP's anomaly against 1995–2014 |
| `offset` | float64 | Mean anomaly of 1995–2014 against 1991–2020 in the series shown |
| `offset_source` | string | The series that gave the offset: the station source (`gsoy`) or `cckp_era5` |
| `offset_years` | int16 | Shown years behind the offset |
| `cckp_path` | string | The CCKP dataset path the value came from |

`cckp_cmip6-report.json` has the source's licence, credit (with ERA5's where it gave an
offset) and citation (likewise); the station source and both yearly tables' SHA-256
(`inputs`); the number of countries per offset series (`offset_sources`); each answer's
path, SHA-256 and time fetched (`files`); the date fetched (empty with `--files`); counts;
the countries without a projection; and the table's SHA-256 (`outputs`). As in the other stages, the new table and
report are written to temporary files first; the old report is then removed, and the new
one moved in last.

## First run

On 2026-12-03, with the station and ERA5 series of that day: CCKP gave 246 areas; 244 got
a projection (14,640 values), 45 re-based with the station series and 199 with ERA5.
Ireland shows its station series, which has 12 shown years in 1995–2014; Kosovo is in
neither series. The ERA5 offsets of all countries run from −0.20 to +0.18 °C. In the 45
countries re-based with stations, ERA5's offset would differ by 0.03 °C in the median
and 0.26 °C at most.

## Credit

World Bank Climate Change Knowledge Portal, CC BY 4.0, with the access date and the note
that Climate Diary re-based the values; the World Climate Research Programme's CMIP6
acknowledgement; and the NEX-GDDP-CMIP6 acknowledgement. The text is in the adapter's
`__init__.py` and in the report. Where ERA5 gave a country's offset, the report adds the
Copernicus credit of the ERA5 run and the ERA5 citation.

## Not done here

- Publishing the table in the versioned outputs, and the chart: with the country pages
  (CLIMATEDIARY-55).
- Other measurements (`tasmax`, `tasmin`, `pr`) and indices: later; precipitation needs
  the percent-of-normal re-base the research describes.
