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
| `implausible_amounts` | A very low precipitation total made of a normal number of rain days that each brought far too little (a unit error), with the wettest day and the precipitation day counts of that station-year |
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

### Precipitation amounts recorded too small

CLIMATEDIARY-143. A station can report rain on as many days as ever, but with every amount
several times too small. Its yearly total then looks like a drought.

**The cause, at the station that showed it.** Prilep (MKE00100915) is the only station
behind North Macedonia's precipitation series. Its daily values in GHCN-Daily, which GSOY is
made from:

| | 1995–1999 | The 12 years either side |
|---|---|---|
| Days with rain in a year (over 0 mm) | 93 | 112 |
| Rain on a middling rain day | 0.3 mm | 1.9 mm |
| Rain on one rain day in ten, or more | 1.5 mm | 11.4 mm |
| Yearly total | 45–102 mm | 281–748 mm |

No day is missing in those five years, no value has a quality flag, and larger amounts are
missing in all months. It is not a drought and not missing days counted as dry: the amounts
are in the wrong unit, about a tenth of what fell. The normal amounts are back in 2000. Two
wet spells of 1995 (April, with a day of 20.0 mm, and July) have near-normal amounts, so that
year is mixed. Larissa in Greece, 200 km away, had 349–513 mm in each of the five years, its
usual amounts. The same shift shows in the daily values of the seven other stations looked at
(in Brazil, France, India, Malaysia, Mexico, Norway and the United States): the middling rain
day is 2 to 30 times smaller in the marked years, on 60 to 165 % of the usual number of rain
days.

**What tells it from a drought.** In a drought it rains on fewer days, and the days that
remain bring somewhat less. In a unit error the days stay and the amounts collapse. GSOY
gives both: the total, and the days with at least 0.25 mm. So the rule looks at the **amount
per rain day**, total ÷ those days, and compares it with the station's own.

A used total above zero is dropped when all of these hold:

1. **It can be judged**: the station has at least 10 years with a used total above zero and
   a used, non-zero count of rain days, and its median total is over 100 mm (as for zeros).
2. **The total is very low**: at most 0.3 of the station's median total.
3. **It rained on a fair number of days**: at least 0.4 of the station's median count.
   A tenfold error takes the days of 0.25 to 2.5 mm below the count's threshold, which leaves
   about half (0.45 to 0.62 at Prilep).
4. **The amount per rain day collapsed**: at most 0.25 of the station's median amount. A
   tenfold error gives about 0.2, not 0.1, because the smallest days leave the count.
5. **It is far outside what the station does by itself**: the logarithm of that share is at
   least 6 robust standard deviations below zero. The robust standard deviation is 1.4826
   times the median absolute deviation of the logarithm of the amount per rain day. This is
   what protects arid and cyclone-fed stations, where a few storms make the year and the
   amount per rain day swings widely.

An error rarely starts on 1 January, so a **year next to a dropped year** (and the next, and
so on) is dropped with a wider fourth limit, at most 0.4 of the median amount, and without
the third; the others stay as they are. That is what takes Prilep's mixed 1995 (0.31).

The wettest day and the three precipitation day counts of a dropped station-year go with it.
A total dropped as `synoptic_source` is not judged: it is often a sum of part of the days.

**How common it is.** Measured on the archive of 2026-12-06 (release `data-2026.12.24`),
at stations with at least 10 totals and a median over 100 mm:

| Totals above zero but under | Station-years | Stations | Countries | In runs of 2 years or more | Neighbours also under half their normal |
|---|---|---|---|---|---|
| 0.1 of the median | 575 | 456 | 20 | 99 (41 stations, 6 countries) | 154 of 553 |
| 0.2 | 2,106 | 1,493 | 38 | 342 (129 stations, 11 countries) | 858 of 2,016 |
| 0.3 | 5,932 | 3,760 | 53 | 812 (298 stations, 18 countries) | 2,831 of 5,696 |

*Neighbours* is the median, over at least 3 stations within 150 km, of the same year's total
÷ station median. Nearly half of the totals under 0.2 are shared by the neighbours: real
droughts. So a low total alone, or a run of them, cannot be the rule.

The rule drops **223 station-years at 150 stations in 12 countries**: Mexico 110, Brazil 48,
India 31, United States 7, France 6, Australia, Malaysia and North Macedonia 5 each, Norway
and South Africa 2 each, Algeria and Sweden 1 each. 209 pass the main test and 14 are years
next to one. Examples:

| Station | Years | Totals | Median | Amount per rain day ÷ median | Neighbours |
|---|---|---|---|---|---|
| Prilep, North Macedonia | 1995–1999 | 45–102 mm | 532 mm | 0.18–0.31 | none in 150 km |
| Catus, France | 1936–1939, 1941–1942 | 135–212 mm | 818 mm | 0.24–0.31 | too few |
| Bintulu, Malaysia | 1971, 1972, 1974 | 292–421 mm | 3,585 mm | 0.15–0.17 | none |
| Villanueva, New Mexico | 1982, 1983 | 24, 35 mm | 346 mm | 0.06, 0.09 | 1.17, 0.94 |
| Mykland, Norway | 1898, 1899 | 87, 92 mm | 1,155 mm | 0.13, 0.15 | 0.87, 0.74 |
| Greenup, Illinois | 1998 | 237 mm | 1,020 mm | 0.20 | 1.12 |

**Does it drop real droughts?** The neighbours are not part of the rule, so they can check it.
204 of the 223 dropped years have at least 3; their median year was 0.98 of normal, and in 2
of the 204 it was under half: a mis-scaled year can also be a dry one. Those 2 are the only
ones dropped among the 6,939 station-years under 0.4 of the median whose neighbours were
under half their normal. Real dry years that are kept, though their total is as low: Port
Hedland, Australia, 1944 (44 mm against 310, neighbours 0.17) and Ojai, California, 2013
(116 against 462, neighbours 0.34).

**Alternatives rejected**

- *Drop totals under a share of the median, alone or in runs*: takes real droughts, as above.
- *Compare with neighbours or with ERA5*: Prilep has no neighbour within 150 km, and the
  countries that rest on one station are where the error does harm. ERA5 starts in 1950,
  would make the station series depend on the series it is compared with, and is poor for
  precipitation. Neighbours stay the check of the rule, not the rule.
- *List the stations by hand*: it would need a new look at every release, and the 150
  stations show it is not one station's problem.
- *Multiply by ten*: the factor differs between stations, 1995 is mixed, and the rounding has
  lost the small amounts. The project does not repair values.
- *Read GHCN-Daily*: the daily values show the error best, but are gigabytes more to fetch.
- *Limits without the station's own spread* (condition 5): the main test then
  takes 469 station-years instead of 209, and 53 of the 444 with neighbours had neighbours
  under half their normal, instead of 1 of 195. At Karkaralinsk, Kazakhstan, it
  would drop the right years, because most of that station's years are too *high*.
- *Require at least two years in a row*: loses most of the single years, whose neighbours
  were just as normal.
- *Require a small wettest day too*: spares 33 checkable years, all with normal neighbours;
  one day in the right unit is enough to hide the rest.

**What it misses**

- Low totals with few rain days, such as missing days entered as dry: 256 station-years
  under 0.1 of the median, not dropped, have neighbours at 0.7 of normal or more. Yearly
  values cannot tell them from a drought without neighbours.
- Errors by a smaller factor, amounts that are too large, stations whose wrong years are
  the majority or make their spread wide, stations with under 10 years or a median of 100 mm
  or less, and years without a count of rain days.
- A mis-scaled year in which part of the months are right, unless it is next to a dropped one.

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
