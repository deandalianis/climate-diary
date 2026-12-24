# Country yearly series from station data

Design for CLIMATEDIARY-16, the stage after [quality rules](quality-rules.md) and
[station inventory](station-inventory.md). It applies "Station normals and anomalies", "From
stations to a country" and "When a country-year is shown" of
[the methodology](methodology.md), and fixes review findings F1 and F2 of
[the 2023 codebase review](../research/2026-12-03-codebase-review.md): a country's value is
no longer one station, nor a plain mean of whichever stations report.

## What the stage does

```mermaid
flowchart LR
  q["gsoy-quality.parquet<br/>values marked used"] --> rec["Station records<br/>split at gaps of 10+ years"]
  inv["stations.parquet<br/>country, coordinates"] --> rec
  rec --> fit["Fit per country<br/>station normal + year effect"]
  bnd["boundaries.geojson"] --> box["2.5° boxes<br/>area inside each country"]
  fit --> agg["Box means, then<br/>area-weighted country mean"]
  box --> agg
  agg --> cov["Coverage rule,<br/>1991–2020 baseline,<br/>bootstrap band"]
  cov --> out["gsoy-country-yearly.parquet<br/>gsoy-country-yearly-report.json"]
```

`uv run climate-diary aggregate --data-dir <dir>` runs it after `gsoy`, `quality` and
`assign`. The same stage runs on another station source with `--source <source>` (for
[`ghcnm`](ghcnm.md)), writing tables under that source's name. It checks each input against the SHA-256 in the report that wrote it
(`gsoy-quality-report.json`; `stations-report.json` for the inventory and the boundary
file) and stops if one differs or is missing. The code is in
`pipeline/src/climate_diary/aggregate/`; every number below is in its `method.json`.

## Which measurements are combined

Those of the methodology's measurement table, each with how a station's value is compared
with its normal:

| How | Measurements |
|---|---|
| Difference (value − normal) | mean, maximum, minimum, highest and lowest temperature; the day counts DX90, DX70, DX32, DT32, DT00, DP01, DP10, DP1X; heating and cooling degree days |
| Ratio (value ÷ normal) | precipitation total, wettest day |

Snowfall, snow depth and the snow day counts are not combined; they stay station values. Why
these and no others of GSOY's 105:
[every measurement](../research/gsoy-archive.md#every-measurement-coverage-and-choice).

## Steps, for one country and one measurement

1. **Values.** Every `used` value of a station assigned to the country. Stations without a
   country are not used.
2. **Records.** A station's years are split where 10 or more years in a row are missing;
   each piece is a record with its own normal (the methodology's gap rule).
3. **Which records take part.** A record needs at least 10 values. For a ratio
   measurement a record whose values are all zero has no normal to divide by and is left
   out. The remaining records are joined into groups that share at least one year,
   directly or through other records; only the group with the most values takes part, so
   every normal is tied to the others. A country with one record takes part with it.
4. **Normals.** By alternating means, starting from each record's mean, until the error
   left is within 10⁻⁶ in two rounds running, estimated from how fast the steps shrink
   from the second round on (a small step alone is not enough: records chained by single
   shared years close in slowly). A series whose normals do not settle within 100,000
   rounds is marked, not the whole run failed:
   - difference: value = normal + year effect; the normal is the mean of (value − year
     effect) over the record's years, the year effect the mean of (value − normal) over
     the records of that year;
   - ratio: value = normal × year factor; the normal is the record's sum of values divided
     by the sum of the year factors of its years (so a year with all stations at zero
     does not divide by zero), the year factor the mean of value ÷ normal. This is
     alternating means of ratios, not least squares.
5. **Station anomaly**: value − normal, or value ÷ normal.
6. **Grid boxes.** 2.5° × 2.5° boxes from −180° and −90°. A box's weight for a country is
   the geodesic area of the part of the box inside the country (WGS84), which is the
   box's cos-latitude area times its share inside the country. A station whose box has
   no part in its country (an island station placed by the nearest-country rule) counts
   in the country's box nearest to it.
7. **Country anomaly** for a year: the mean anomaly of the records in each box, then the
   mean of the boxes weighted by their weight. A box counts once whatever its number of
   stations.
8. **Coverage.** `boxes` is the number of boxes with a value that year, `boxes_ever` the
   number of boxes any taking-part record ever falls in, `coverage` their ratio. The year
   meets the rule when coverage is at least one half and at least 3 stations report, or
   1 station for a country of at most 150,000 km² (geodesic area of the boundary file).
9. **Baseline.** If at least 21 of the years 1991–2020 meet the coverage rule, the
   anomalies are shifted (difference) or scaled (ratio) so the mean of those years is
   zero, or 100 % for a ratio. Otherwise the series is not shown; its anomalies are still
   shifted to the 1991–2020 years that have a value, so the downloads keep them. A series
   with no value in 1991–2020 at all has no anomaly, band or normal, only its values
   (Dean, 2026-12-03).
10. **Country normal and value.** The country normal is the weighted mean, over the
    `boxes_ever`, of the mean normal of the records in each box, referred to 1991–2020.
    `value` is normal + anomaly (difference) or normal × anomaly ÷ 100 (ratio), in the
    measurement's unit; it does not depend on the baseline. When only some stations
    report, normal + anomaly can fall below zero for a count or total (a single station
    far under its own normal). For the measurements `method.json` lists under
    `never_below_zero` (precipitation, day counts, degree days) the value and the band are
    floored at zero and the anomaly at −normal, or 0 % of normal (Dean, 2026-12-03). A day
    count passes the other end in the same way, so it is held at the 365 or 366 days of its
    year.
11. **Uncertainty band.** 200 resamples of the taking-part stations, drawn with
    replacement (fixed seed, so runs repeat), with the normals and the baseline held
    fixed. Resamples with no station in a year are left out for that year. A resample often
    loses a box that has one station, which pulls the resamples towards the densely
    observed boxes; so the band is the spread of the resamples around their own mean (its
    2.5th and 97.5th percentile minus that mean), put around the estimate (Dean,
    2026-12-03). Plain percentiles missed the estimate in 265 of the 63,226 shown rows of
    the first run, all in Canada, the United States, Russia and Australia. A year with
    one station reporting has no band: there is nothing to resample.

## When a row is shown

Every country, measurement and year with a `used` value has a row, so nothing is dropped
silently. `shown` is true only when the year meets the coverage rule and the series has a
baseline. Otherwise `reason` says why, the first that applies:

| `reason` | When |
|---|---|
| `threshold never reached` | A day count whose values in the country are all zero (DT00 in the tropics) |
| `threshold reached nearly every day` | A day count with a country normal over 350 days (`count_max_normal`; DX70 in the tropics); without a 1991–2020 normal, the weighted mean of the station normals (step 10) is judged. It can only fall, by days its stations miss, so its changes say nothing about the weather. The rows keep their values |
| `most years have no freeze before or after summer` | The [frost-free season](frost-free-season.md) of a country where the end of the year cuts off more than half (`count_max_limit_share`) of the station-years of 1991–2020, or of all years where there are none. The rows keep their values |
| `no station takes part` | No record of the country passed step 3; `value` and `anomaly` are empty |
| `station normals did not settle` | Step 4 did not settle; `value` and `anomaly` are empty |
| `no station takes part this year` | Records take part, but none reports this year |
| `too few stations` | Fewer than 3 stations (1 for a small country) |
| `too few boxes` | Coverage under one half |
| `no 1991–2020 baseline` | The year meets the coverage rule, but fewer than 21 years of 1991–2020 do |

## The world's rows

After the country series, the stage adds the world's series (`country` = `WLD`) of every
measurement it combines except mean, maximum and minimum temperature, whose world series are ERA5's: the
land-area-weighted mean of the shown anomalies of the countries the map colours, shown when
they cover at least a quarter of the world's land, else with the reason `too little land
covered` ([world series](world-series.md)). Those rows have no `value`, `normal` or band;
`stations`, `boxes` and `boxes_ever` are summed over the countries, and `coverage` is the
share of the world's land. The report gives each measurement's `world_shown_years`.

## The table

`gsoy-country-yearly.parquet`, sorted by country, measurement and year:

| Column | Type | Meaning |
|---|---|---|
| `source` | string | The station source, `gsoy` or `ghcnm` |
| `country` | string | ISO 3166-1 alpha-3 |
| `measurement` | string | Measurement ID |
| `year` | int16 | Year |
| `value` | float64, null | Country value in `unit` (country normal + anomaly) |
| `unit` | string | Unit of the measurement |
| `anomaly` | float64, null | Against 1991–2020, in `anomaly_unit` |
| `anomaly_unit` | string | The measurement's unit, or `% of normal` for a ratio |
| `anomaly_low`, `anomaly_high` | float64, null | The 95 % bootstrap band of `anomaly` |
| `normal` | float64, null | The country's 1991–2020 normal, in `unit` |
| `stations` | int32 | Stations taking part with a value this year |
| `boxes`, `boxes_ever` | int32 | Boxes with a value this year; boxes ever used |
| `coverage` | float64 | `boxes / boxes_ever`, 0 when there are none |
| `shown` | bool | Whether the site shows the value |
| `reason` | string, null | Why not, as above |

`gsoy-country-yearly-report.json` has the inputs and their SHA-256, the method numbers,
and per measurement: countries with rows, country-years, country-years shown, countries
with at least 30 shown years (the methodology's minimum for a country page series), and
records left out by step 3 and why, and the countries whose normals did not settle. Its
`outputs` holds the table's SHA-256. As in the other stages, the new table and report are
written to temporary files first; the old report is then removed, and the new one moved in
last.

## Run time

The first full run (2026-11-28 archive, 201 countries, the 15 measurements of then) took about nine
minutes on one machine, most of it in the United States, Canada and Russia.

## The three reference countries

The test `test_aggregate_reference.py` runs the stage on a saved sample of the real GSOY
mean temperature of Greece, Argentina and Chad (`pipeline/tests/fixtures/reference/`:
station-years, station coordinates and the countries' box weights, all from a real run).
Berkeley Earth's values cannot be kept in the repository (CC BY-NC), so, as Dean decided
on 2026-12-03, the test checks the trend: the 1971–2020 OLS trend of our shown years must
agree with the Berkeley Earth trend recorded in the methodology within the sum of the two
95 % intervals, the rule the methodology uses to flag a country for review. Chad must not
be shown.
