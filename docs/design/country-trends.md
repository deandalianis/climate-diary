# Decadal values and trends of the country series

Design for CLIMATEDIARY-17, the stage after the [country yearly series](country-yearly-series.md).
It applies "Decades and trends" of [the methodology](methodology.md), so the site only draws
what the pipeline computed: in 2023, Grafana's Flux queries worked out decades and trend
lines on every page load.

## What the stage does

```mermaid
flowchart LR
  y["gsoy-country-yearly.parquet<br/>shown years, anomalies"] --> d["Decades and 30-year<br/>normal periods"]
  y --> t["Trends since 1971<br/>and over the record"]
  d --> o1["gsoy-country-decadal.parquet"]
  t --> o2["gsoy-country-trends.parquet"]
  d --> r["gsoy-country-trends-report.json"]
  t --> r
```

`uv run climate-diary trends --data-dir <dir>` runs it after `aggregate`; `--source` picks
another station source than `gsoy` (its `<source>-country-yearly.parquet`). It checks the
yearly table against the SHA-256 in `<source>-country-yearly-report.json` and stops if it differs
or is missing. The code is in `pipeline/src/climate_diary/trends/`; every number below is in
its `method.json`.

Only shown years count (the methodology's coverage and baseline rules decided which). Values
are the anomalies against 1991–2020, in the measurement's unit or, for precipitation, in
percent of normal, so a precipitation trend is in percentage points per decade.

Only the station-based GSOY series get decades and trends. The CO2 and sea ice series of the
common country-series table do not (Dean, 2026-12-03).

## Decadal values

- **Decades** run 1991–2000 style, from the decade of the series' first year to that of its
  last. A decade is given when at least **7 of its 10 years** are shown; `value` and
  `anomaly` are then the means of its shown years.
- **The two normal periods** 1961–1990 and 1991–2020 are given when at least **21 of their
  30 years** are shown (the 70 % rule). The 1991–2020 anomaly is zero, or 100 %, apart
  from years floored at zero for counts and totals.
- **`change`** is a period's anomaly minus that of the period of the same kind just before
  it, when both are given: the change from one decade to the next, and on the 1991–2020 row
  the change between the two normals, which the country page shows.

## Trends

For each series, two windows:

| `period` | Window |
|---|---|
| `since_1971` | 1971 to the last year shown in any country for the measurement (2025 in the first run). The same for every country, so the map compares like with like; a country whose series stops earlier fails the last-decade rule (Dean, 2026-12-03). |
| `record` | The series' first to last shown year. |

A trend is given only when the window passes every rule below; otherwise `reason` gives the
first that fails, and the rates are empty:

| `reason` | When |
|---|---|
| `no shown years` | No shown year in the window (or none in any country) |
| `no shown year in the first decade` | None in the window's first 10 years |
| `no shown year in the last decade` | None in its last 10 years |
| `under 70 % of the years shown` | Shown years under 70 % of the window's length |
| `fewer than 30 shown years` | Under 30 shown years |
| `too much year-to-year persistence for an interval` | n_eff − 2 is under 1 (below) |

The trend itself:

1. **OLS** slope of the shown anomalies against the year, times 10: `rate`, per decade.
2. **Residuals** from that line; their **lag-1 autocorrelation r1** uses only pairs of years
   exactly one apart, so years either side of a gap are not paired (Dean, 2026-12-03). The sum
   of the pairs' products is divided by the sum of squares of the years that belong to a pair:
   the usual estimate when there is no gap, never outside −1 to 1, and not diluted by years
   without a neighbour. Values on a straight line to rounding (residual sum of squares under
   10⁻²⁰ of that of the values) give that line with an interval of no width.
3. **Effective sample size** n_eff = n (1 − r1) / (1 + r1), at most n: a negative r1 counts as
   none (Santer et al. 2000).
4. **Interval**: the residual variance divided by n_eff − 2, the slope's standard error from
   it, and Student's t with n_eff − 2 degrees of freedom for 95 %: `rate_low`, `rate_high`.
   The t quantile is computed exactly from the incomplete beta function for any real number of
   degrees of freedom, without SciPy.
5. **Theil–Sen** slope (median of the slopes between all pairs of shown years), per decade:
   `theil_sen`, a robust check published in the downloads. The report lists the series whose
   Theil–Sen slope falls outside the OLS interval; the methodology calls such a gap a flag
   for review.

There are **no break points**: the methodology rules out automatic break points and
polynomial degrees, for the reasons in its "Decades and trends" section and in
[the `trend_fix` note](../research/2026-12-03-trend-fix-branch.md). The smoothed LOWESS line
the charts draw is CLIMATEDIARY-53.

## The tables

`gsoy-country-decadal.parquet`, sorted by country, measurement, kind and first year:

| Column | Type | Meaning |
|---|---|---|
| `source`, `country`, `measurement` | string | As in the yearly table |
| `kind` | string | `decade` or `normal` (30 years) |
| `first_year`, `last_year` | int16 | The period |
| `years` | int16 | Shown years in it |
| `value` | float64, null | Mean of the shown values, in `unit` |
| `unit` | string | Unit of the measurement |
| `anomaly` | float64, null | Mean of the shown anomalies, in `anomaly_unit` |
| `anomaly_unit` | string | As in the yearly table |
| `change` | float64, null | `anomaly` minus that of the period before, in `anomaly_unit` |
| `given` | bool | Whether the period has enough shown years |
| `reason` | string, null | `fewer than 7 of 10 years shown`, or `fewer than 21 of 30 years shown` |

`gsoy-country-trends.parquet`, sorted by country, measurement and period:

| Column | Type | Meaning |
|---|---|---|
| `source`, `country`, `measurement` | string | As in the yearly table |
| `period` | string | `since_1971` or `record` |
| `first_year`, `last_year` | int16, null | The window (empty when nothing is shown) |
| `years` | int16 | Shown years in the window |
| `anomaly_unit` | string | As in the yearly table; rates are this unit per decade |
| `rate`, `rate_low`, `rate_high` | float64, null | OLS rate per decade and its 95 % interval |
| `theil_sen` | float64, null | Theil–Sen rate per decade |
| `r1`, `n_eff` | float64, null | Lag-1 autocorrelation of the residuals and the effective sample size |
| `given` | bool | Whether the trend is given |
| `reason` | string, null | Why not, as above |

`gsoy-country-trends-report.json` has the input and its SHA-256, the method numbers, and per
measurement: the window's end year, the number of series, decades given, trends given per
period, trends not given per reason, and the series whose Theil–Sen slope is outside the
interval. Its `outputs` hold both tables' SHA-256. As in the other stages, the tables and
report are written to temporary files first; the old report is removed, and the new one moved
in last.
