# Projections per country from CCKP

Design for CLIMATEDIARY-54. The choice of published CMIP6 projections over forecasts of
our own, the scenarios, the wording and the re-base rule are Dean's decision in
CLIMATEDIARY-43, written up in [the projections research](../research/projections.md).
The API and its licence are in [the datasets research](../research/datasets.md). This note
says how the pipeline gets the values and writes them. Drawing them is CLIMATEDIARY-55.

## What the stage does

```mermaid
flowchart LR
  api["CCKP API<br/>CMIP6 tas anomalies<br/>against 1995–2014"] -->|"one call per period,<br/>all countries"| cache["Download cache"]
  yearly["gsoy-country-yearly.parquet<br/>anomalies against 1991–2020"] --> offset["Offset per country:<br/>mean anomaly 1995–2014"]
  cache --> rebase["value = CCKP anomaly<br/>+ offset"]
  offset --> rebase
  rebase --> out["cckp_cmip6-country-projections.parquet<br/>cckp_cmip6-report.json"]
```

`uv run climate-diary cckp-cmip6 --data-dir <dir>` runs it after `aggregate`. It is run by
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

It also fails if the station table is missing or does not match its run report, or if no
country gets a projection.

## Country codes

CCKP uses ISO 3166-1 alpha-3, except `KSV` for Kosovo. The pipeline writes it as `XKX`,
the user-assigned code the World Bank's other data uses. Natural Earth's ISO view, our
boundary file, counts Kosovo within Serbia, so no station series is under `XKX`: Kosovo
gets no projection until one is.

## Re-base to 1991–2020

CCKP's anomalies are against 1995–2014, our series against 1991–2020. For each country:

> value = CCKP anomaly + offset

where the offset is the mean of our shown `temperature.mean` anomalies (against
1991–2020) of the years 1995–2014. It needs at least 14 of those 20 years (the 70 % rule
of [the methodology](../design/methodology.md)). The same offset is added to every
scenario, period and percentile of the country: moving the baseline does not change the
spread between models.

The series is that of the primary mean-temperature source, today GSOY
([methodology](methodology.md), "When two sources give the same measurement");
`--source` names another station source.

A country without an offset gets no projection. ERA5's offset is not used in its place
(CLIMATEDIARY-54). The report lists each such country with one reason:

| Reason | When |
|---|---|
| `no mean temperature series` | The station table has no mean-temperature row for it |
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
| `offset` | float64 | Our observed mean anomaly of 1995–2014 against 1991–2020 |
| `offset_years` | int16 | Shown years behind the offset |
| `cckp_path` | string | The CCKP dataset path the value came from |

`cckp_cmip6-report.json` has the source's licence, credit and citation; the station source
and the station table's SHA-256 (`inputs`); each answer's path, SHA-256 and time fetched
(`files`); the date fetched (empty with `--files`); counts; the countries without a
projection; and the table's SHA-256 (`outputs`). As in the other stages, the new table and
report are written to temporary files first; the old report is then removed, and the new
one moved in last.

## First run

On 2026-12-03, with the station series of that day: CCKP gave 246 areas; 45 got a
projection (2,700 values). 119 had station rows but no shown year, 80 no mean-temperature
row (Kosovo among them) and 2 too few shown years in 1995–2014. Coverage follows the
station series: a homogenised station source or an ERA5 offset would raise it.

## Credit

World Bank Climate Change Knowledge Portal, CC BY 4.0, with the access date and the note
that Climate Diary re-based the values; the World Climate Research Programme's CMIP6
acknowledgement; and the NEX-GDDP-CMIP6 acknowledgement. The text is in the adapter's
`__init__.py` and in the report.

## Not done here

- Publishing the table in the versioned outputs, and the chart: with the country pages
  (CLIMATEDIARY-55).
- Other measurements (`tasmax`, `tasmin`, `pr`) and indices: later; precipitation needs
  the percent-of-normal re-base the research describes.
