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
| `implausible_amounts` | A very low precipitation total made of a normal number of rain days that each brought far too little (such as a unit error), with the wettest day and the precipitation day counts of that station-year |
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
| Day counts and the [frost-free season](frost-free-season.md) | 0 | 366 | Days in a year | 0 to 366 |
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

No day is missing in those five years and no value has a quality flag. It is not a drought
and not missing days counted as dry: nearly every amount is about a tenth of what fell, as a
unit error leaves it, until normal amounts are back in 2000. Two wet spells of 1995 (April,
with a day of 20.0 mm, and July) have near-normal amounts, so that year is mixed. Larissa in
Greece, 200 km away, had 349–513 mm in each of the five years, its usual amounts.

The daily values of six other stations the rule marks (in Brazil, France, India, Malaysia,
Norway and the United States) show the same: in and around the marked years the amount
reached on one rain day in ten is 4 to 23 times smaller, on 60 to 165 % of the usual number of
rain days. The cause is not proven to be the unit everywhere: at Catus in France large
amounts are cut far more than small ones. So the rule rests on what the values show, amounts
too small for their days, not on one factor.

**What tells it from a drought.** In a drought it rains on fewer days, and the days that
remain bring somewhat less. Where the amounts are wrong, the days stay and the amounts collapse. GSOY
gives both: the total, and the days with at least 0.25 mm. So the rule looks at the **amount
per rain day**, total ÷ those days, and compares it with the station's own.

A used total above zero is dropped when all of these hold. Every median is the station's own,
over all its years with a used total above zero and a used, non-zero count of rain days, the
judged year included; that can only make the rule drop less.

1. **It can be judged**: there are at least 10 such years, and the median total is over
   100 mm (as for zeros).
2. **The total is very low**: at most 0.3 of the median total.
3. **It rained on a fair number of days**: at least 0.4 of the median count. A tenfold error
   takes the days of 0.25 to 2.5 mm below the count's threshold, which leaves about half
   (0.45 to 0.62 at Prilep).
4. **The amount per rain day collapsed**: at most 0.25 of the median amount. A tenfold error
   gives about 0.2, not 0.1, because the smallest days leave the count.
5. **It is far outside what the station does by itself**: the logarithm of that share is at
   least 6 robust standard deviations below zero. The robust standard deviation is 1.4826
   times the median absolute value of that logarithm over the station's years. This protects
   arid and cyclone-fed stations, where a few storms make the year and the amount per rain
   day swings widely: at a middling station (0.16) it asks for a share of 0.38 or less, at one
   of the most variable twentieth (0.35 or more) for 0.12.

An error rarely starts on 1 January. So a year whose amount is at most 0.4 of the median, and
that meets every other condition, is dropped too when an unbroken run of such **calendar
years** joins it to a year at 0.25 or less. That is what takes Prilep's mixed 1995 (0.31).

The wettest day and the three precipitation day counts of a dropped station-year go with it.
A total dropped as `synoptic_source` is not judged: it is often a sum of part of the days.

**How common it is.** Measured on the archive of 2026-12-06 (release `data-2026.12.24`),
at stations with at least 10 years as in condition 1 and a median over 100 mm (years without a
used, non-zero count of rain days are left out):

| Totals above zero, at most | Station-years | Stations | Countries | In runs of 2 years or more | Neighbours under half their normal |
|---|---|---|---|---|---|
| 0.1 of the median | 575 | 456 | 20 | 99 (41 stations, 6 countries) | 154 of 553 |
| 0.2 | 2,107 | 1,494 | 38 | 342 (129 stations, 11 countries) | 859 of 2,017 |
| 0.3 | 5,935 | 3,762 | 53 | 812 (298 stations, 18 countries) | 2,832 of 5,699 |

*Neighbours* is the median, over the other stations within 150 km that have at least 10 totals
(at least 3 stations, or the year cannot be checked), of the same year's total ÷ station
median. Nearly half of the totals under 0.2 are shared by the neighbours, so most of those
were probably real droughts. A low total alone, or a run of them, cannot be the rule.

The rule drops **218 station-years at 150 stations in 12 countries** (1,090 values): Mexico
106, Brazil 47, India 31, United States 7, France 6, Australia, Malaysia and North Macedonia 5
each, Norway and South Africa 2 each, Algeria and Sweden 1 each. In 209 the amount is at most
0.25 of the median; 9 are years next to those. Examples:

| Station | Years | Totals | Median | Amount per rain day ÷ median | Neighbours |
|---|---|---|---|---|---|
| Prilep, North Macedonia | 1995–1999 | 45–102 mm | 532 mm | 0.18–0.31 | none in 150 km |
| Catus, France | 1936–1939, 1941–1942 | 135–212 mm | 818 mm | 0.24–0.31 | too few |
| Bintulu, Malaysia | 1971, 1972, 1974 | 292–421 mm | 3,585 mm | 0.15–0.17 | none |
| Villanueva, New Mexico | 1982, 1983 | 24, 35 mm | 346 mm | 0.06, 0.09 | 1.17, 0.94 |
| Mykland, Norway | 1898, 1899 | 87, 92 mm | 1,155 mm | 0.13, 0.15 | 0.87, 0.74 |
| Greenup, Illinois | 1998 | 237 mm | 1,020 mm | 0.20 | 1.12 |

**Does it drop real droughts?** The neighbours are not part of the rule, so they can check it:

- 199 of the 218 dropped years can be checked. Their neighbours' median was 0.98 of normal,
  and in 1 of the 199 it was under half (Hanover, South Africa, 1903, 0.42). So up to about 3 %
  of the dropped years may be droughts (the upper 95 % limit for 1 in 199).
- The risk is highest where it rains on few days. At stations with a median of 40 rain days or
  fewer, neighbours were under 0.7 of normal in 8 of the 46 checkable years; elsewhere in 9 of
  153.
- The limit of 6 deviations was chosen with this check, so the check is not independent of
  it: at 5 the main test has 8 such dry years, at 4 it has 20.
- Nothing nearby confirms the 19 years with too few neighbours: Prilep 5, Catus 6, Bintulu
  3, Sandakan (Malaysia) 1970 and 1972, Tébessa (Algeria) 1927, Huichapan 1921 and Ciudad del
  Maíz 1931 (Mexico). The first three are 7.5 to 19 deviations out; the others 6.0 to 6.8, so
  they are less certain.

Real dry years that are kept, though their total is as low: Port Hedland, Australia, 1944
(44 mm against 310, neighbours 0.17) and Ojai, California, 2013 (116 against 462, neighbours
0.34).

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
  takes 469 station-years instead of 209, and 53 of the 444 that can be checked had
  neighbours under half their normal, instead of 1 of 195. At Karkaralinsk, Kazakhstan, it
  would drop years that are right, because most of that station's years are too *high*.
- *Require at least two years in a row*: loses most of the single years, whose neighbours
  were just as normal.
- *Require a small wettest day too*: spares 33 checkable years, all with normal neighbours;
  one day in the right unit is enough to hide the rest.
- *Take years next to a dropped one whatever their number of rain days*: 5 more years, one of
  them with 3 rain days and dry neighbours, as in a drought.

**What it misses**

- Low totals with few rain days, such as missing days entered as dry: 260 station-years
  at or under 0.1 of the median, not dropped, have neighbours at 0.7 of normal or more. Yearly
  values cannot tell them from a drought without neighbours.
- Long errors. The wrong years widen the station's own spread, so the rule finds fewer of
  them the more there are: in a simulated tenfold error, 59 % of the wrong years when a tenth
  of the years are wrong, 22 % when three in ten are and almost none from four in ten. At El
  Aguajito, Mexico (MXN00003009), 1961 to 1967 are all 6 to 37 mm against a median of 172, and
  only 1964 is dropped.
- Errors by a smaller factor, amounts that are too large, stations with under 10 years or a
  median of 100 mm or less, and years without a count of rain days.
- A year in which part of the months are right, unless it is next to a dropped one.

**What it changes on the site.** Measured by running the aggregation and the trends on the
station values of release `data-2026.12.24` with and without the rule, for the 12 countries,
the regions and the world. The change reaches the site with the first data release made after
it.

| North Macedonia, precipitation total | Before | After |
|---|---|---|
| Years shown | 71 | 66, a gap from 1995 to 2000 (GSOY has no total for 2000) |
| 1991–2020 normal | 453 mm (29 years) | 535 mm (24 years) |
| Decade 1991–2000 | 206 mm, 46 % of normal | not given, 4 years |
| Change between the normals 1961–1990 and 1991–2020 | −21 points | −3 points |
| Trend since 1971, points per decade | −0.2 (−22.1 to 21.8) | 0.6 (−5.6 to 6.7) |
| Trend of the whole record | −2.8 (−11.9 to 6.2) | −0.5 (−3.8 to 2.7) |

Neither trend was ever clear; what was wrong was the false drought, a normal 15 % too low,
which put every other year too high against it, and an interval more than three times too
wide. Its smoothed line now ends in 1994 and starts again in 2001, the chart leaves a gap and
the table says "Not shown" for those years. The wettest day and the day counts lose the same
five years: days with 2.5 mm or more go from −0.5 to −0.1 days per decade since 1971.

| Others, precipitation total | Largest change in a shown year | Trends |
|---|---|---|
| France | 4.9 points (1942: 88 to 93 % of normal), 3 to 5 in 1936–1938 | record 0.03 to −0.05 points per decade, no clear trend before or after |
| Mexico | 0.9 points (1966) | change under 0.005 |
| Sweden | 0.4 (1966) | change under 0.005 |
| Australia | 0.2 (1976) | change under 0.01 |
| The world | 0.06 (1937) | change under 0.005 |
| Algeria, Brazil, India, Malaysia, Norway, South Africa, United States | under 0.05, or only years that are not shown | change under 0.001, or none given |

France's wettest day changes by up to 5.4 points (1938) and its days with 2.5 mm or more by up
to 4.1 days (1942). Regions follow their countries (Southern Europe up to 3.9 points in 1996,
Western Europe 2.4 in 1942). No other country loses or gains a shown year, and no trend in any
country, region or the world becomes clear or stops being clear.

A country whose only station loses years loses those years, nothing fills them, and the
rules of [the yearly series](country-yearly-series.md) and [the trends](country-trends.md)
still decide what can be said: under 21 years of 1991–2020 there is no baseline and the
series is not shown, and under 70 % of a window's years there is no trend, each with its
reason.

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

`implausible_amounts` came later (CLIMATEDIARY-143): on the archive of 2026-12-06 it drops
1,090 values (218 station-years times five measurements).
