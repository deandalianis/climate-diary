# Quality rules for station years

Design for CLIMATEDIARY-15, the stage after [the station adapter](station-observations.md).
It applies "Which station-years count" of [the methodology](methodology.md) and fixes review
finding F2 of [the 2023 codebase review](../research/2026-12-03-codebase-review.md) as far
as GSOY's yearly files allow: GSOY itself publishes no yearly mean, extreme or total for a
year with an incomplete month.

## What the stage does

```mermaid
flowchart LR
  obs["observations.parquet"] --> rules["Rules and thresholds<br/>quality/rules.json"]
  rules --> out["quality.parquet<br/>every observation<br/>with a quality status"]
  rules --> report["quality-report.json<br/>drops per rule<br/>and measurement"]
```

`uv run climate-diary quality --data-dir <dir>` reads `gsoy-observations.parquet` (or, with
`--source <source>`, another station source's table, such as [`ghcnm`](ghcnm.md)) from the
folder the `gsoy` command wrote, after checking it against the SHA-256 in
`gsoy-report.json`, and writes into the same folder:

- `gsoy-quality.parquet`: the observation table, every row and column in the same order,
  plus `quality`;
- `gsoy-quality-report.json`: the input's checksum and status, the counts, the current year
  and the SHA-256 of the table.

It prints how many values each rule dropped, per measurement. Nothing is removed or changed
here: later stages use the rows whose `quality` is `used`.

## The rules

They apply in this order, and a value gets the reason of the first one it fails.

| `quality` | Drops |
|---|---|
| `out_of_bounds` | A value below the lowest or above the highest plausible value of its measurement |
| `synoptic_source` | A precipitation total or precipitation day count with source flag `S` |
| `partial_year` | A count with no completeness rule (GSOY `DYTS`, `DYFG`, `DYHF`) in the current year |
| `implausible_zero` | A yearly precipitation total of 0.0 at a normally wet station, with the wettest day and the precipitation day counts of that station-year |
| `used` | Nothing: the value passed |

All thresholds, the measurement lists and the source flag are in
`pipeline/src/climate_diary/quality/rules.json`. Every measurement a station source writes
needs bounds there; the run fails on one without.

### Plausibility bounds

The bounds are meant to catch impossible values, not unusual ones. Limits are inclusive.

| Measurements | Lowest | Highest | Set from | Range in the 2026-11-28 archive |
|---|---|---|---|---|
| Highest and lowest temperature of the year | −89.2 °C | 56.7 °C | World records ([list](https://en.wikipedia.org/wiki/List_of_weather_records)) | −85.0 to 56.7 |
| Mean temperature | −70 °C | 42 °C | A margin beyond any yearly mean measured | −56.68 to 33.33 |
| Mean daily maximum | −70 °C | 46 °C | As above | −51.18 to 42.93 |
| Mean daily minimum | −70 °C | 40 °C | As above | −62.18 to 27.92 |
| Precipitation total | 0 mm | 26,470 mm | Just above the 12-month record, 26,461 mm at [Cherrapunji](https://en.wikipedia.org/wiki/Cherrapunji) | 0 to 18,805 |
| Wettest day | 0 mm | 1,825 mm | The 24-hour world record as commonly cited | 0 to 1,750 |
| Snowfall total | 0 mm | 31,500 mm | Above the largest season commonly cited | 0 to 28,079 |
| Snowiest day | 0 mm | 1,930 mm | The United States 24-hour record as commonly cited | 0 to 1,651 |
| Greatest snow depth | 0 mm | 11,820 mm | The greatest depth commonly cited | 0 to 8,900 |
| Day counts | 0 | 366 | Days in a year | 0 to 366 |
| Heating degree days | 0 | 30,000 | A margin beyond the archive | 0 to 27,137.8 |
| Cooling degree days | 0 | 7,000 | A margin beyond the archive | 0 to 5,460.2 |

The wettest-day and snow limits were not checked against an official record table. On that
archive the bounds drop nothing. They guard against later releases and sources.

### Zero precipitation totals

A total of 0.0, with or without the trace flag, is dropped when the **median of the same
station's other totals above zero is more than 100 mm**, taken from **at least 3 years**
that passed the rules above. Other zero years never lower that normal. Stations with a
normal of 100 mm or less, among them the Antarctic plateau and the driest deserts, keep
their zeros, as does a station with fewer than 3 other years, which cannot be judged.

The wettest day and the three precipitation day counts of a dropped station-year are
dropped with it: in the 2026-11-28 archive all 846 years with a dropped total report them
as zero too. A zero total already dropped as `synoptic_source` is judged the same way, so
its wettest day, which keeps source `S` values otherwise, goes as well (10 years).

### The current year

The current year is the latest year in the source's observation table, so the result does
not depend on when the pipeline runs. If a release held no row of the running year yet, the
last full year's thunder and fog counts would be left out as well. The adapter does not
read `DYTS`, `DYFG` or `DYHF` yet (CLIMATEDIARY-39 adds measurements), so on today's data
this rule drops nothing.

## What it drops today

On the 2026-11-28 archive (25,463,817 values): 57,452 `synoptic_source` (14,363 each of the
precipitation total and the three day counts), 4,240 `implausible_zero` (846 station-years
times five measurements, and 10 wettest days of synoptic zero years), nothing else.
