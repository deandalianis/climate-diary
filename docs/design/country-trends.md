# Decadal values, trends and the smoothed line of the country series

Design for CLIMATEDIARY-17, extended to the ERA5 series by CLIMATEDIARY-57 and with the
smoothed line by CLIMATEDIARY-53. The stage runs after the
[country yearly series](country-yearly-series.md).
It applies "Decades and trends" of [the methodology](methodology.md), so the site only draws
what the pipeline computed: in 2023, Grafana's Flux queries worked out decades and trend
lines on every page load.

## What the stage does

```mermaid
flowchart LR
  y["gsoy-country-yearly.parquet<br/>shown years, anomalies"] --> d["Decades and 30-year<br/>normal periods"]
  y --> t["Trends since 1971<br/>and over the record"]
  y --> s["Smoothed (LOWESS) line"]
  d --> o1["gsoy-country-decadal.parquet"]
  t --> o2["gsoy-country-trends.parquet"]
  s --> o3["gsoy-country-smoothed.parquet"]
  d --> r["gsoy-country-trends-report.json"]
  t --> r
  s --> r
```

`uv run climate-diary trends --data-dir <dir>` runs it after `aggregate`; `--source` picks
another station source than `gsoy` (its `<source>-country-yearly.parquet`), or
[the ERA5 series](#the-era5-series). It checks the
yearly table against the SHA-256 in `<source>-country-yearly-report.json` and stops if it differs
or is missing. The code is in `pipeline/src/climate_diary/trends/`; every number below is in
its `method.json`.

Only shown years count (the methodology's coverage and baseline rules decided which). Values
are the anomalies against 1991–2020, in the measurement's unit or, for precipitation, in
percent of normal, so a precipitation trend is in percentage points per decade.

The station-based series (GSOY and [GHCN-Monthly](ghcnm.md)) and the
[ERA5 series](#the-era5-series) get decades, trends and a smoothed line. The CO2 and sea
ice series of the common country-series table do not (Dean, 2026-12-03).

## The ERA5 series

`uv run climate-diary trends --source cckp_era5 --data-dir <dir>` does the same for
[ERA5 mean temperature](gridded-temperature.md) and its
[maximum and minimum](era5-measurements.md). The site shows it as the headline series for
countries without a station series and as a comparison line elsewhere
([methodology](methodology.md#mean-temperature-from-era5)), so it needs anomalies, decades
and trends from the pipeline too (CLIMATEDIARY-57).

```mermaid
flowchart LR
  s["cckp_era5-country-series.parquet<br/>absolute °C"] --> y["Anomalies against<br/>1991–2020"]
  y --> oy["cckp_era5-country-yearly.parquet"]
  y --> c["Decades, 30-year means,<br/>trends and smoothed line"]
  g["ghcnm-country-trends<br/>run: end of the window"] --> c
  c --> o["cckp_era5-country-decadal.parquet<br/>cckp_era5-country-trends.parquet<br/>cckp_era5-country-smoothed.parquet<br/>cckp_era5-country-trends-report.json"]
```

The country-series table holds only values, so the stage first makes the yearly table:

- **Anomaly** = value − the country's mean over 1991–2020, the country's `normal`. The base
  period and the least number of its years, 21 of 30, are the station series' own
  (`aggregate/method.json`). The CCKP grid has every year, so every country has all 30.
- **Shown**: ERA5 has no coverage rule; a year is shown whenever its series has a baseline.
  A series without one keeps its values, with no anomaly, `shown = false` and the reason
  `no 1991–2020 baseline`, as a station series does.
- A year the series does not have stays absent; nothing is filled.
- **Precipitation** gets this yearly table alone, its anomaly in percent of its own 1991–2020 mean. It
  gets no decades, trends or smoothed line, because its long-term change is unreliable
  ([more from ERA5](era5-measurements.md#precipitation)).

Decades, normal periods, trends and the smoothed line then follow the rules below
unchanged. The `since_1971` window ends in the **same year as the headline station series'
trends**: the last year shown in any country by the measurement's primary station source
(`station_choice.json`; GHCN-Monthly for mean temperature, CLIMATEDIARY-64), so that
station and ERA5 lines and countries compare like with like. Where GSOY stands in for
GHCN-Monthly, its trends end where GSOY's own do (the same year, 2025, on the data of
2026-12-03). A row's `last_year` is the end of that window, which can be later than the
series' last year of data. The run therefore needs `trends --source ghcnm` first.
`compare-era5` computes its ERA5 trend with the same code, and gets the same numbers where
its station series' window ends in the same year.

`cckp_era5-country-yearly.parquet`, sorted by country, measurement and year:

| Column | Type | Meaning |
|---|---|---|
| `source`, `country`, `measurement` | string | `cckp_era5`, ISO alpha-3, one of the four measurements from ERA5 |
| `year` | int16 | |
| `value` | float64 | As in the series table, in `unit` (absolute; not comparable with station values) |
| `unit` | string | `°C`, or `mm` for precipitation |
| `anomaly` | float64, null | Against the series' own 1991–2020 mean, in `anomaly_unit` |
| `anomaly_unit` | string | `°C`, or `% of normal` for precipitation |
| `normal` | float64, null | That mean, in `unit` |
| `shown` | bool | Whether the series has a baseline |
| `reason` | string, null | `no 1991–2020 baseline` |

The decadal, trends and smoothed tables have the layout below, with `source` =
`cckp_era5`. The report's `inputs` hold the SHA-256 of the series table and of the station
trends table the window came from, `window_end_from` names that source per measurement,
`baseline` gives the base period, and `outputs` all four tables.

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
6. **Where the line sits** (CLIMATEDIARY-72): `mean_year` and `mean_anomaly`, the means of
   the shown years and of their anomalies. Least squares puts the line through that point, so
   with `rate` it gives the whole line, and the edges of the interval (`rate_low`,
   `rate_high`) are turned about the same point. The site draws from it and never writes it
   on a page. Both are empty where the rates are.

There are **no break points**: the methodology rules out automatic break points and
polynomial degrees, for the reasons in its "Decades and trends" section and in
[the `trend_fix` note](../research/2026-12-03-trend-fix-branch.md).

## The smoothed line

Charts draw it over the yearly anomalies as a guide for the eye; no number is read from it.
The [published outputs](published-outputs.md#seriescodejson) carry it.
It is LOWESS (W. S. Cleveland, "Robust locally weighted regression and smoothing
scatterplots", *JASA* 74, 1979): at each shown year, a straight line fitted by least squares
to the shown anomalies around it, with tricube weights (1 − (d / h)³)³ for a year d years
away and nothing at h or beyond, and evaluated at that year. Dean decided the three points
the methodology left open (2026-12-03):

- **Span: 20 calendar years**, not a number of shown years. h is 10, so 10 years either
  side. Within 9 years of the line's first or last year, h grows by the years missing on
  that side, up to 19 at the end itself, so that the window still covers 20 years (on a line
  shorter than that, a year near both ends takes the larger of the two). On a series without
  gaps this is LOWESS with the nearest 20 points; a gap never stretches the window.
- **Gaps:** up to **5 years** not shown are bridged. A longer gap ends the line, and each
  line is smoothed from its own years only, its ends being ends as above. A stretch with
  **under 10 shown years** gets no line.
- **No robustness iterations:** every shown year counts. The usual extra passes that
  down-weight outlying years would make the line largely ignore unusually wet, dry, hot or
  cold years.

Only shown years get a value: nothing is filled in for the others, and a chart joins the
points of one line across a bridged gap. Where the line of a count or total would pass
below a value of zero (the measurements the yearly series floors at zero), it is held
there.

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
| `mean_year`, `mean_anomaly` | float64, null | The point the trend line passes through, `mean_anomaly` in `anomaly_unit` |
| `r1`, `n_eff` | float64, null | Lag-1 autocorrelation of the residuals and the effective sample size |
| `given` | bool | Whether the trend is given |
| `reason` | string, null | Why not, as above |

`gsoy-country-smoothed.parquet`, one row per shown year with an anomaly, sorted by country,
measurement and year:

| Column | Type | Meaning |
|---|---|---|
| `source`, `country`, `measurement` | string | As in the yearly table |
| `year` | int16 | The year |
| `anomaly_smooth` | float64, null | The smoothed anomaly, in `anomaly_unit` |
| `anomaly_unit` | string | As in the yearly table |
| `line` | int16, null | Which of the series' lines the year is on, from 1: join only years of the same line. Empty, like the value, in a stretch too short for a line |

`gsoy-country-trends-report.json` has the input and its SHA-256, the method numbers, and per
measurement: the window's end year, the number of series, decades given, trends given per
period, trends not given per reason, the series whose Theil–Sen slope is outside the
interval, and the years with and without a smoothed value. Its `outputs` hold the SHA-256
of the tables the run wrote. As in the other stages, the tables and
report are written to temporary files first; the old report is removed, and the new one moved
in last.
