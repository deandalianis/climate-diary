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
| `known_error` | The precipitation values of a station's years on a short [list of proven errors](#totals-that-only-the-neighbours-show-to-be-wrong) |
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

The figures for the regions' and the world's precipitation totals, here and in the table, were
measured when those were means of countries with station records. Since CLIMATEDIARY-141 they
are [GPCC's](gpcc-precipitation.md), and this rule does not change them.

A country whose only station loses years loses those years, nothing fills them, and the
rules of [the yearly series](country-yearly-series.md) and [the trends](country-trends.md)
still decide what can be said: under 21 years of 1991–2020 there is no baseline and the
series is not shown, and under 70 % of a window's years there is no trend, each with its
reason.

### Totals that only the neighbours show to be wrong

CLIMATEDIARY-146. Two kinds of wrong totals pass the rules above, because the station's own
yearly values look possible: very low totals with few rain days, and stations whose totals are
far too high for many of their years. Comparing each station with its neighbours finds both.

**Decision: no neighbour rule. The years of stations whose daily values prove the error are
listed instead**, in `rules.json` under `known_errors`, each with its years and its reason:
seven stations from this search, and [Sonnblick](#sonnblick-frontera-amatenango-and-yigo)
from CLIMATEDIARY-151.
Their precipitation total, wettest day and three day counts of those years get `known_error`.
This happens before the two rules above, so the wrong years do not count in the station's
median.

**How it was measured.** On the station values of release `data-2026.12.24`, with the rules
above applied. A station's *share* is a year's total ÷ its median total, at stations with at
least 10 totals and a median over 100 mm. *Neighbours* is the median share of the other
stations within 150 km (the nearest 60 at most) in the same year, from at least 3 of them. 95 %
of the 2,233,308 station-years can be judged this way.

| Station-years, neighbours near normal | Station-years | Stations | Countries |
|---|---|---|---|
| Share at most 0.1, neighbours at least 0.7 | 253 | 213 | 14 |
| Share at most 0.2, neighbours at least 0.7 | 712 | 526 | 19 |
| Share at most 0.3, neighbours at least 0.7 | 1,592 | 1,141 | 28 |
| Share at least 3, neighbours at most 1.3 | 165 | 125 | 10 |
| Share at least 4, neighbours at most 1.3 | 45 | 32 | 8 |

Most are in Mexico, Brazil, India and Australia, which have hundreds or thousands of stations.
(The 260 station-years that CLIMATEDIARY-143 counted are the first row, with every neighbour
within 150 km.)

**What such a rule would change on the site.** The country series and trends were computed
again with the pipeline's own code, without the station-years of each row. No country gains or
loses a shown year.

| Left out | Shown country-years of the total that change by 5 points or more | Trends that become clear or stop being clear |
|---|---|---|
| Share at most 0.1 (253) | 2: Belgium 1958 (30 points), Austria 1945 (12) | none |
| A careful rule: share at most 0.2, 5 neighbours at 0.7 or more, 6 robust deviations below the station's usual gap to them (471) | the same 2 | 1: Mexico's days with 2.5 mm or more, −0.37 days per decade both times, its limit moves from just above to just below zero |
| Share at most 0.3 (1,592) | the same 2 and Guam 1993 (11) | the same 1 |
| Share at least 3 (165) | none | none |

Everywhere else the largest change is 2.4 points, in Mexico. So a rule would drop hundreds of
values to correct two years, each made by one station-year.

**Where one station-year matters.** A wrong value matters where few stations carry a country,
and there a rule often has too few neighbours to work with. So the influence of every
station-year was computed, whatever its neighbours: the change in the shown country value when
it is left out, with the normals held. Canada and the United States, where thousands of
stations share each year, were left out of this. In 1,394 station-years (137 stations, 30
countries) it is 5 points or more. Another 839 are the only station of a shown year, so their
influence cannot be given.

Most of that influence is no error. Two searches looked for the errors in it.

*Months entered as dry.* In GHCN-Daily, which GSOY is made from, some months without data hold
0.0 on every day. The daily values of all these stations, the only stations of a year included,
were searched for such months. A month is **false** when it has 0.0 on every day measured (at
least 15), the station's median for that month of the year is 8 mm or more, and at least two of
the nearest six stations within 150 km measured the whole month and every one of those had 20
mm or more. Many dry months turned out to be real, such as April 1955 in Lugano and November
2011 in Marienberg. No year with a single station has a month that meets the test, but only few
of those stations have neighbours to compare.

14 station-years have a false month. The rain it left out was estimated from the station's
usual amount in that month and the neighbours' share of theirs. Putting that rain back gives a
repaired value to compare with, if the rest of the station's year is right:

| Country and year | Station and false months | Rain left out, % of a normal year | Country as it is | Repaired | Year left out |
|---|---|---|---|---|---|
| Belgium 1958 | Kapellebrug, January to November; rain from 1 December, when its record really starts | 89 | 76 | 105 | 106 |
| Israel 1949 | Beer Sheva, February and March (68 to 196 mm at two stations) | 47 | 125 | 139 | 156 |
| Israel 1964 | Har Kenaan, January to March | 61 | 117 | 128 | 131 |
| Austria 1945 | Salzburg, February to December | 78 | 74 | 84 | 86 |
| Israel 1963 | Har Kenaan, March, October to December | 49 | 93 | 102 | 105 |
| Israel 1970 | Tel Aviv, November and December | 38 | 79 | 86 | 85 |
| Israel 1961 | Har Kenaan, December (147 to 243 mm at four stations) | 27 | 112 | 116 | 119 |
| Israel 1948 | Beer Sheva, November (42 and 103 mm at two stations) | 13 | 110 | 114 | 133 |
| Puerto Rico 1909 | Caguas, November (79 to 575 mm at six stations) | 26 | 108 | 111 | 115 |
| Guatemala 1998 | Frontera Amatenango, July (110 to 336 mm at five stations) | 13 | 128 | 132 | 102 |
| US Virgin Islands 2023, Croatia 1928, Guam 1984, Guatemala 2006 | Cyril E. King Airport, Osijek, Yigo, Ignacio López Rayón, one month each | 3 to 7 | | | |

The last four columns show why the influence of a year is not enough to list it. A false month
can only make a total too low. Guatemala's 1998 is wrong by about 4 points, but leaving it out
moves the country 26 points the other way, because the rest of that station's year is very wet.

*Everything else.* The influential station-years at a factor of 2 or more from their
neighbours, with any number of neighbours, are these besides the ones above. 225 of the 1,394
have no neighbour at all.

| Station | Years | What the daily values show |
|---|---|---|
| Tel Aviv | 1962 (623 mm, median 519; −24 points) | **Right**: rain in the normal months. Its neighbours look dry partly because Har Kenaan's false months are among them |
| Beer Sheva | 1962, 1976, 1978 (64 to 74 mm; 8 to 24 points) | Dry years at the edge of the desert, with no false month found. Nothing against them |
| Sonnblick (3,106 m), Austria | 1997 (3,460 mm, median 1,564; −28 points) | **A suspected break**: 2,630 to 3,460 mm in 1997, 1998, 2000 and 2001, where no other of its 110 years has more than 2,236 mm. Cause not known |
| Frontera Amatenango, for Guatemala | 1997 (2,635 mm, median 1,014; −42 points) | **A doubtful period**: 1997 to 1999. Its 30 neighbours had 0.92 of normal in 1997, though the nearest had 2.1 times. Not proven wrong, apart from the false July of 1998, which made that total too low, not too high |
| Yigo, Guam | 1988, 1993, 1996 (11 to 14 points) | **A doubtful period**: 319 mm in 1993 on 187 rain days, very little on most; low in many months of 1991 to 1998. Cause not known |

The three doubtful periods matter. Without Sonnblick's 1997 to 2001, Austria falls from 124,
111, 114 and 108 % of normal in the four years to 98, 97, 95 and 89, and its trend since 1971
goes from 2.19 points per decade (−0.14 to 4.52), not clear, to 2.11 (0.38 to 3.84), clear;
leaving out 1997 alone also makes it clear. Without Frontera Amatenango's 1997 to 1999 seven
Guatemalan years move by 5 points or more, and without Yigo's 1991 to 1998 eight in Guam. They
stayed in here, because the values were not proven wrong, and a cause had to be looked for
first. [CLIMATEDIARY-151 did](#sonnblick-frontera-amatenango-and-yigo): Sonnblick's years are
now listed, and the other two are kept.

**The stations that are too high.** Karkaralinsk (KZ000036335) has 27 totals of 1,069 to 2,927
mm up to 1964 and 166 to 424 mm from 1966. Atasu (KZ000035582), 929 to 2,225 mm up to 1961 and
153 to 344 mm from 1966. In their daily values up to 1965, 0.2 mm stands on about 200 days a
year, so that it rains on 339 to 362 days (75 to 139 afterwards), and 99 % of the amounts of 3
mm or more are whole millimetres (11 % afterwards), none of 100 or more. So tenths of a
millimetre were read as millimetres. For Karkaralinsk that is most of its record, so its own
median (1,643 mm) is wrong and no rule based on it can work. Naxçıvan (Azerbaijan, 1938 and
1939) and Jurun (Kazakhstan, 1938) show the same whole-millimetre amounts. Neither country's
precipitation series is shown on the site (no 1991–2020 baseline), so this error reaches only
the station values and the downloads.

**The list.** A station's years are listed when its daily values prove the error, as above, and

- the error itself moves a shown country total by 5 points or more, from the value as it is to
  the repaired one, and leaving the year out comes closer to the repaired value than keeping
  it, or misses it by about as much where a quarter or more of a normal year is missing or
  added; or
- the error takes a quarter or more of the station's totals, so that its own median cannot be
  used.

The 5 points are a limit for what is worth a hand-kept entry, not for what is wrong. Beer
Sheva's 1949 is the case at the edge: 156 probably overshoots as much as 125 falls short, but
about half of the year's rain is missing. The false years of the same station next to a listed
one go with it when leaving them out also comes closer to the repaired value than keeping them:
Salzburg 1946 (0.0 until 30 April; 77 as it is, about 79 repaired, 79 left out), and Har Kenaan
1961 (in the table above) and 1962 (October and December; 65, 71 and 70). Beer Sheva 1948 does
not meet this.

| Station | Years | Totals dropped | What is wrong |
|---|---|---|---|
| Kapellebrug (NLE00102061; in the Netherlands, placed in Belgium by its coordinates) | 1958 | 1 | Months without data entered as dry |
| Salzburg (AU000006306) | 1945–1946 | 2 | The same, 1 February 1945 to 30 April 1946 |
| Har Kenaan (IS000004640) | 1961–1964 | 4 | The same, several months from December 1961 to March 1964 |
| Beer Sheva (IS000051690) | 1949 | 1 | The same, February and March |
| Tel Aviv (IS000002011) | 1970 | 1 | The same, October to December |
| Karkaralinsk (KZ000036335) | to 1965 | 27 | Tenths of a millimetre read as millimetres |
| Atasu (KZ000035582) | to 1965 | 13 | The same |
| Sonnblick (AU000015410) | 1986, 1996–2001 | 6 | Another gauge's values, not the station's series |

That is 55 station-years. October 1970 in Tel Aviv, and October 1945, March and April 1946 in
Salzburg, do not meet the test on their own, because a neighbour had less than 20 mm; they
belong to a run of zeros that does.

Not listed: Guatemala 1998, Israel 1948 and Puerto Rico 1909, where the error is worth 3 to 4.5
points and leaving the year out is no better, or much worse. Beer Sheva's November 1948 is
probably false but rests on two stations 69 and 95 km away, and that station can stay nearly
dry when both are wet (0.5 mm in November 1983).

**Why no rule**

- *It changes too little.* The table above: two shown years, and no trend that matters. The
  list's other false years pass it, since their totals are not low enough or have too few
  neighbours.
- *Its mistakes would fall where they do most harm.* 48 of its 471 station-years were drawn at
  random and compared with the same station's other years, day by day. 20 have more dry months,
  or a longer dry spell, than any other year of the station, and in 10 more the amount on a
  middling rain day fell to 0.4 of the usual or less, on at least 0.4 of the usual number of
  rain days. The other 18 are far too dry for the station, but its own days do not settle
  whether that is an error. In a country with thousands of stations a right or wrong drop
  changes nothing, and in a country with five one wrong drop changes the year by tens of
  points. How often that would happen is not known: the search found one clear case, Tel Aviv
  1962, and only at limits wider than the careful rule's.
- *It cannot see the countries that need it most.* In 947 of the 4,733 shown country-years no
  station has three neighbours to judge it by.
- *Neighbours truly differ.* 240 stations in 20 countries have a normal 2.5 times that of their
  neighbours or more. Nearly all of the clearest are real: Navacerrada, Säntis, Hamar-Daban,
  Mount Abu, Owase. Taking the ratio of shares removes a steady difference, but not one storm,
  one cyclone or one slope that a front missed.
- *Neighbours can be wrong together.* Karkaralinsk and Atasu, 293 km apart, have the same error
  in the same years, from the same source; two Dutch stations, Epe and Vaassen, have the same
  false zeros in 1966.
- *It costs structure.* The quality stage reads only the observations. A rule would need
  coordinates, which come from a later stage, and a table of neighbours in memory.

**Alternatives rejected**

- *List every station-year the careful rule finds*: 471 entries nobody can check, for no
  visible change.
- *List Frontera Amatenango 1997 and Yigo too*: only their neighbours and their other years
  speak against them. Too little is better dropped than too much.
- *Repair the years by leaving out only the false months*: GSOY gives yearly values only, and
  the project does not repair values.
- *Divide the Kazakh values by ten*: the project does not repair values, and the 0.2 mm on dry
  days is not a measurement.
- *Leave everything in*: Belgium would keep a false drought, 76 % of normal in 1958 where its
  other two stations give 106 %.

CLIMATEDIARY-143 rejected a list for its 150 stations. Here it is eight, each of them proven,
in closed periods of which the last ended in 2001.

**What it misses**

- The other wrong totals counted above. They stay in the station values, the station map and
  the downloads. No proven error left in is known to be worth 5 points or more in a shown
  country total. Several small ones in the same year can add up.
- False months at stations with fewer than two others within 150 km, such as Sarajevo in April
  and May 1941, when it is Bosnia and Herzegovina's only station; and false months of which one
  neighbour had less than 20 mm.
- Months that are only partly false, and errors by less than a factor of 2 with no false month.
- Errors that matter only for the other measurements. The search was made on the total.
- Naxçıvan and Jurun, above: also 1929 and part of 1937, and part of 1949.
- Errors that come later. The pipeline does not repeat the search: a new release can bring a
  new error, and values corrected at the source would still be dropped until the entry is
  removed.

**What it changes on the site.** Measured as above, for the seven stations' station-years. No shown year
and no normal is lost. The change reaches the site with the first data release made after it;
`data-2026.12.24.1` still holds these years.

| | Before | After |
|---|---|---|
| Belgium 1958, % of normal | 76 | 106 |
| Austria 1945, 1946 | 74, 77 | 86, 79 |
| Israel 1949 | 125 | 156 |
| Israel 1961, 1962, 1963, 1964 | 112, 65, 93, 117 | 119, 70, 105, 131 |
| Israel 1970 | 79 | 85 |
| Belgium, normal 1991–2020 | 827 mm | 823 mm |
| Belgium, decade 1951–1960 | 88 | 91 |
| Israel, decades 1941–1950 and 1961–1970 | 104, 103 | 106, 107 |
| Belgium, trend of the whole record, points per decade | 1.11 (0.49 to 1.74) | 1.01 (0.41 to 1.62) |
| Belgium, trend since 1971 | 2.43 (−0.33 to 5.19) | 2.26 (−0.50 to 5.01) |
| Israel, trend of the whole record | −0.90 (−3.66 to 1.87) | −1.28 (−4.11 to 1.55) |

No trend of any of the five measurements becomes clear or stops being clear. Israel's days with
2.5 mm or more come close, over the whole record: −0.69 days per decade (−1.39 to 0.01).
Belgium's other years before 1971 move by about 1 point, because Kapellebrug's normal was too
low. The list changes no precipitation total of a region or of the world: since
CLIMATEDIARY-141 theirs is [GPCC's](gpcc-precipitation.md), from 1951, with no station value
in it. Their day counts and wettest day are still means of countries with station records.

#### Sonnblick, Frontera Amatenango and Yigo

CLIMATEDIARY-151 looked for causes outside the yearly totals for the three doubtful periods,
and judged each by the rule above. Sources were read on 2026-12-25.

**Sonnblick (AU000015410): listed, 1986 and 1996 to 2001.** GeoSphere Austria, the national
weather service, has station 15410 at the observatory, read by the observers up to 2008, and
station 15411, from 1986. Its Sonnblick series (station 213) is 15410 up to 2007 and 15411
after ([klima-v2-1d](https://data.hub.geosphere.at/dataset/klima-v2-1d), -1m and -1y, CC BY 4.0).
It lists two more gauges there, with too few values in these years to judge by.
On every day of 1986 to 2004 and of 2008 on which 15410 and 15411 differ, but one day of 2003,
GHCN-Daily holds the value of 15411, not of the series: in parts of 1986 to 1993, and from
September 1996. August 1996 and October to December 1999 hold 0.0 on every day, where the
series has 147, 81, 108 and 140 mm.

| Year | GSOY, mm | GeoSphere's series, mm | Judged |
|---|---|---|---|
| 1986 | 1,832 | 1,466 | Listed |
| 1996 | 1,854 | 1,663 | Listed, as the false year next to 1997 |
| 1997 | 3,460 | 1,928 | Listed |
| 1998 | 2,630 | 1,888 | Listed |
| 1999 | none | 1,848 | In the entry, so that no part of the year is used later |
| 2000 | 2,973 | 2,260 | Listed |
| 2001 | 2,852 | 1,993 | Listed |

Why 15411 read so much higher up to 2001 is not known, nor which of the two comes nearer to
what falls on the summit. What is proven is that these values are not the station's series, but
another gauge's that reads differently from it. HISTALP gives no precipitation for Sonnblick,
and no publication about the difference was found.

*Repaired values* are only for comparison: the total of GeoSphere's series put in place of
GSOY's. The table repairs one year at a time, as the rule does. Austria, in % of normal, with
that one year as it is, repaired or left out:

| | 1986 | 1996 | 1997 | 1998 | 2000 | 2001 |
|---|---|---|---|---|---|---|
| As it is | 87 | 104 | 124 | 111 | 114 | 108 |
| Repaired | 82 | 101 | 101 | 100 | 104 | 96 |
| Left out | 80 | 102 | 96 | 95 | 94 | 88 |

- **2000 is listed like Beer Sheva 1949.** Its values are not the station's series. Leaving it
  out misses the repaired value by about as much as keeping it (10.4 against 10.3 points), and
  its error, 713 mm, is over a quarter of a normal year. In Beer Sheva rain is missing and here
  it is added, which is no reason to treat them differently. This has a cost: with 2000 kept,
  Austria's other years would be nearer to those with *every* year of second-gauge days
  repaired (0.06 points off on average, against 0.86 with 2000 listed).
- **The choice about 2000 does not decide Austria's trend.** With 2000 listed, the normal of
  1991–2020 is 1,072 mm and the trend since 1971 is 2.19 points per decade (0.44 to 3.94). With
  2000 kept, they are 1,082 mm and 2.23 (0.43 to 4.03). With every year repaired, they are
  1,083 mm and 2.19 (0.47 to 3.92).
- **2002 is kept, as an exception to the rule.** It is next to 2001, its days are the second
  gauge's, and leaving it out would bring its own value nearer to the repaired one (with the
  list applied 115.4 as it is, 113.9 left out, 112.7 with every year repaired). But it would
  leave 1994 to 2008 without a value, long enough to split the station's record, and Austria's
  other years would then be 3.2 points off the repaired ones on average, up to 4.4, instead of
  0.86. Its total is 1,989 mm against 1,884, 6 % more, and repairing it moves Austria by less
  than 2 points. (Listing it would also make the trend since 1971 not clear. That is not the
  reason.)
- **1987, 1988, 1991 and 1993 are kept.** Repairing any one of them moves Austria by less than
  5 points, before the listing and after it.
- **The trend was known.** CLIMATEDIARY-146 had found that leaving out these years makes
  Austria's trend clear. The years are listed for the evidence above, and the repaired series
  has a clear trend too.

**What it changes for Austria**, from release `data-2026.12.24.1`, with the rest of the list in
both columns:

| | Before | After |
|---|---|---|
| 1986, 1996, 1997, 1998 | 87, 104, 124, 111 | 82, 104, 98, 97 |
| 2000, 2001, 2002 | 114, 108, 112 | 95, 89, 115 |
| 1945, 1946 | 86, 79 | 89, 82 |
| Normal 1991–2020 | 1,113 mm | 1,072 mm |
| Decades 1901–1910, 1991–2000, 2011–2020 | 98, 103, 98 | 101, 99, 101 |
| Trend since 1971, points per decade | 2.20 (−0.14 to 4.53) | 2.19 (0.44 to 3.94) |
| Trend of the whole record | 0.33 (−0.28 to 0.94) | 0.10 (−0.45 to 0.64) |

The precipitation trend since 1971 becomes clear. So do the trend of days with 25.4 mm or more
since 1971 (0.52, −0.06 to 1.09, becomes 0.48, 0.21 to 0.75) and that of days with 0.25 mm or
more over the whole record (−0.61, −1.31 to 0.10, becomes −0.82, −1.43 to −0.21). No shown year
is lost. Other years move by up to 4.3 points, because the station's normal is lower.

**Frontera Amatenango (MXN00007067): 1997 to 1999 are kept.** Mexico's weather service has the
same values in its own
[daily file for station 7067](https://smn.conagua.gob.mx/tools/RESOURCES/Normales_Climatologicas/Diarios/chis/dia07067.txt),
and uses these years in the station's 1991–2020 normals. GHCN-Daily takes the station from it,
so this is no second witness. In 1997 to 1999 the number of rain days is ordinary (101, 71 and
120), and the middle one brought 25 to 28 mm, against about 5 to 18 mm in the other years from
1980 to 2010. No cause was found, and nothing proves the amounts wrong. 1999 has no yearly
total, and the false July of 1998 is judged above.

**Yigo (GQC00914950): 1991 to 1998 are kept.** GHCN-Daily puts no quality flag on the values of
1991 to 1993, and NOAA's station history (HOMR) says nothing about its gauge before 2011. In
1991 to 1993, 54 to 59 % of its rain days brought 0.02 inch or less, against 13 to 25 % in 1986
to 1990, and 1993 has 319 mm where five other stations on Guam have 1,644 to 1,991 mm. A
leaking or misread gauge would look like this, but nothing records one. A
[rainfall study of Guam](https://weri-cdn.uog.edu/wp-content/PDFs/TRs/WERI%20TR%20102%20-%20Lander%20&%20Guard%202003.pdf)
(Lander and Guard 2003) lists the station and reconstructed values it judged too low, but says
nothing about these years there. Nothing proves them wrong.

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

`known_error` came with CLIMATEDIARY-146: on release `data-2026.12.24.1` it drops 245 values (49
station-years times five measurements), and the other rules drop what they did. With
Sonnblick (CLIMATEDIARY-151) it is 275 values (55 station-years). The stage's peak
memory is the same, about 10.3 GB on the whole table.
