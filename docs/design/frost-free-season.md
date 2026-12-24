# The frost-free season

Design for CLIMATEDIARY-142: how many days in a row pass without frost around summer, from the
freeze dates in GSOY. CLIMATEDIARY-39 left it out ([the GSOY archive](../research/gsoy-archive.md#why-not-the-others))
because a year without a freeze on one side has no date, and those are mostly warm years. All
numbers here were measured on the archive NCEI last modified on 2026-12-06.

**Decision: add it**, as `days.frost_free_season`: the days between the last freeze of spring and the
first freeze of autumn, neither of them counted, within a fixed year that runs from midwinter to
midwinter. A side without a freeze counts to that end of the year, so no year is missing because
it was warm. A country where most years have no freeze before or after summer gets no series. 33 countries do.

## What the source gives

`FZF5` and `FZF0` are temperatures; their dates are in the attributes (`0,1003` is 3 October).

| Question | Answer |
|---|---|
| What is a freeze? | A daily minimum of 0 °C or less, in the air at the height of the thermometer. Ground frost can come on a warmer night. The highest value in the archive is 0.0 |
| Which freezes? | NCEI starts the freeze year on 1 August. North of the equator `FZF5` is the last freeze of January to July, `FZF0` the first of August to December. South of it the archive has `FZF5` as the last freeze of August to December and `FZF0` as the first of January to July; the documentation does not say so, but every one of the 38,000 southern dates fits |
| Is a year without a freeze told apart from an incomplete one? | Yes. The minimum temperature, its day count `DT32` and the freeze dates all need 12 complete months (at most 5 days missing in a month, 3 in a row). No row has a date without `DT32`. All 102,351 rows with `DT32` = 0 have no date, and every row with `DT32` above 0 has at least one |
| Are the dates right? | At six stations (Canberra, De Bilt, Dublin, New York, Oxford, Uppsala) all 848 seasons are the same when worked out from GHCN-Daily |

So a missing date in a year with `DT32` always means "no freeze in that half of the year".

## The measurement

| | Northern hemisphere | Southern hemisphere |
|---|---|---|
| The season's year | 1 January to 31 December | 1 August to 31 July, named after the year it ends in |
| Last freeze of spring | `FZF5` of the year | `FZF5` of the year before |
| First freeze of autumn | `FZF0` of the year | `FZF0` of the year |
| No spring freeze | the count starts on 1 January | the count starts on 1 August |
| No autumn freeze | the count ends on 31 December | the count ends on 31 July |
| Needs | the year complete | both years complete |

A year without any freeze is 365 or 366 days. A southern season is named like the cooling degree
days ([the archive](../research/gsoy-archive.md#units-in-the-archive)). The hemisphere is that of
the station's published latitude.

It is complete within its year, and there is no jump at the edge: a last freeze on 3 January
gives 362 days, none gives 365. Two things it is not:

- **Not how long the run went on past midwinter.** No year can count more than its 365 or 366
  days, so where winters often pass without a freeze the count rises less than the season does.
- **Not the longest run of the year on summits and in the high Arctic**, where it can freeze in
  July: the run is the one across the turn from July to August (January in the south).

The name says "in a row around summer", because "season" alone suggests a growing season.

## Options compared

| Option | Verdict |
|---|---|
| A. Leave years without a freeze out | Biased: it drops warm years |
| B. As A, but only stations where they are at most 5, 10 or 20 % | Less biased, but it removes the mildest places, where the change is |
| C. Treat them as censored: "at least this long", filled in by a model | Close to the truth, but the values are modelled |
| **D. Count within the year, and show no country where most years are cut off** | **Chosen** |
| E. Leave the measurement out | Not needed: D has no missing-year bias, and the season says something the frost days do not |

Trends since 1971 in days per decade, for the countries where the options differ; "cut off" is
the share of station-years of 1991–2020 without a freeze on one side or both. All ran through the
pipeline's own aggregate and trend code. C is a normal model with station and year effects and a
spread per station, fitted by expectation–maximisation.

| Country | Cut off | A | B, 10 % | C | D |
|---|---|---|---|---|---|
| Guernsey | 80 % | no series | no series | 9.3 | 9.1, not shown |
| Australia | 61 % | 0.3 | 1.0 | 0.3 | 0.4, not shown |
| Greece | 54 % | 4.7 | 4.9 | 3.5 | 3.2, not shown |
| Jersey | 40 % | no series | no series | 12.4 | 12.2 |
| Spain | 37 % | 7.7 | 8.2 | 8.2 | 7.3 |
| Croatia | 29 % | 5.5 | 5.6 | 5.9 | 5.3 |
| China | 19 % | 4.1 | 4.2 | 4.3 | 4.1 |
| Isle of Man | 17 % | 15.3 | no series | 17.7 | 17.6 |
| France | 16 % | 6.3 | 6.5 | 7.2 | 6.7 |
| Ireland | 15 % | no trend | 6.6 | 8.1 | 7.5 |
| Netherlands | 11 % | 5.0 | 4.7 | 5.5 | 5.3 |
| Denmark | 5 % | 5.7 | 5.5 | 7.1 | 6.9 |
| United States | 5 % | 3.7 | 3.7 | 3.9 | 3.8 |
| Switzerland | 2 % | 5.0 | 5.0 | 5.6 | 5.5 |

In the other countries with a trend such years are under 4 %, and A, C and D differ by 0.6 days
per decade at most.

**With a known answer.** In seven countries where every season is observed (Austria, Estonia,
Finland, Hungary, Romania, Slovakia, Sweden) every last freeze was moved 40 to 85 days earlier and
every first freeze as much later. The true trend stays the same, but more and more years lose a
freeze. Only the cases where all three options give a trend are compared: the mean of trend found ÷
true trend and, in brackets, the mean size of the error as a share of the true trend.

| Cut off in 2016–2025 | Cases | A | C | D |
|---|---|---|---|---|
| up to 10 % | 6 | 0.95 (5 %) | 1.01 (1 %) | 0.99 (1 %) |
| 10 to 20 % | 7 | 0.95 (10 %) | 1.05 (6 %) | 0.96 (5 %) |
| 20 to 40 % | 5 | 0.90 (18 %) | 0.98 (5 %) | 0.89 (11 %) |
| 40 to 60 % | 4 | 0.86 (40 %) | 1.06 (19 %) | 0.77 (23 %) |
| over 60 % | 2 | 0.59 (41 %) | 0.75 (25 %) | 0.63 (37 %) |

A can miss either way (Slovakia, 8.9 against a true 5.8). D was never more than 1.3 % too large, and
falls short the more years are cut off: by about a tenth up to 40 %, by a quarter or more beyond.

**So a country where most years are cut off is not shown** (`count_max_limit_share` 0.5 in
`aggregate/method.json`, over the station-years of 1991–2020). Above one half, the end of the year sets more
of the values than the weather does. This takes out Guernsey, Mexico (70 %), Australia and Greece.
Their rows are published with the reason `most years have no freeze before or after summer`, and the site says
"not applicable". The next country below the limit is Jersey.

**Why not C.** It is nearer the season across years, but it gives lengths over 365 days that
nobody observed, needs an assumption about their distribution, cannot be done for stations that
nearly always miss a side, and would be the only modelled station value on the site. Its trends
are within D's 95 % interval in every country.

## The country mean

[The yearly series](country-yearly-series.md) as for the day counts: difference from the station's
normal, boxes weighted by area, held between 0 and the days of the year.

- **Where part of a country freezes**, stations without frost take part with 365 days, and an
  anomaly of about 0 where their record is complete. The mean is over the whole country, as for
  frost days, so such places damp its changes a little: averaging only stations that freeze gives
  Spain 7.6 instead of 7.3 days per decade, and Greece the same. That average would also depend on
  which stations count as freezing, which can change with the climate.
- **Where nearly nothing freezes** the count can only fall. The existing limit comes first: a
  country normal over 350 days is not shown (`threshold reached nearly every day`).
- **Hemispheres.** A station takes its own hemisphere's year. No country on both sides of the
  equator has a series, so none mixes the two.

## Who gets a series

33 countries have 30 shown years or more (frost days: 40), 30 of them with values since 2020:
Åland, Austria, Bosnia and Herzegovina, Canada, China, Croatia, Denmark, Estonia, Finland, France,
Germany, Hungary, Iceland, Ireland, the Isle of Man, Jersey, Luxembourg, the Netherlands, North
Korea, Norway, Poland (to 2018), Romania, Russia (to 2018), Serbia, Slovakia, Slovenia, Spain,
Svalbard and Jan Mayen, Sweden, Switzerland, Ukraine (to 2012), the United Kingdom and the United
States.

32 have a trend since 1971 (Ukraine's ends too early) and 31 of those are clearly upwards, from 2.6
to 17.6 days per decade with a median of 5.3; Poland's (+2.1, −1.8 to 6.0) is not clear. The Isle
of Man, Jersey and Luxembourg stand on one station each, whose moves nobody has adjusted for, so
their large trends (the Isle of Man has the 17.6) may not be the climate's alone.

No southern country has a series: Australia is mostly cut off, Argentina, New Zealand and South
Africa have too few years in 1991–2020, and Chile, Uruguay and others too few stations. Southern
seasons are in the station values and the downloads.

[The world's mean](world-series.md) has 77 shown years, 1940 to 2018, over at most 34 % of the land and
nearly all of it in the northern half: 3.6 days per decade since 1971 (3.0 to 4.2). Like the country list, it speaks for land that
has frost. Seven regions have a series, among them Europe (3.2, to 2018), Northern Europe (5.0),
Western Europe (5.5) and Northern America (4.0).

**Is it more than frost days again?** With the trends taken out, the median correlation of its yearly
anomalies is −0.47 with frost days and 0.44 with the mean minimum, while those two have −0.81 with each
other. One late freeze ends a season, whatever the winter was.

## What could still bend it

- **Missing days.** A month may miss 5 days, and a missed freeze makes the season longer. Taking
  days out of the six daily records at random adds 0.7 to 1.7 days on average with 2 days a month
  missing and 1.9 to 4.5 with 5. A country going from no gaps in 1971 to the most allowed today would
  gain a false 0.4 to 0.8 days per decade. GSOY does not say how many days are missing, so
  whether there is any such drift is not known.
- **Single wrong freezes.** One bad reading in July ruins a season (a Mexican station with freezes on
  31 July and 1 August 1982 and none in normal years). 2,049 of 914,620 seasons (0.2 %) are 6 or more
  robust standard deviations (of at least 8 days) from the median of their station, where it has 10
  seasons or more; 1,885 of them are at stations with a median of 350 days or more. Leaving
  them all out changes no trend since 1971 by more than 0.11 days per decade (Spain), so there is
  no rule for them.
- **Synoptic reports** (source `S`): leaving them out changes the trends since 1971 by at most 0.24
  (Estonia); China and North Korea then have too few years for one.
- **One value, one date.** It varies more from year to year than frost days do. The interval of
  the trend includes that.
- **Not homogenised**, like every GSOY measurement: moves of stations stay in.

## In the pipeline

```mermaid
flowchart LR
  a["GSOY station file<br/>DT32, FZF0, FZF5"] --> p["Adapter: one season<br/>per complete year"]
  p --> q["Quality<br/>0 to 366 days"]
  q --> c["Country series<br/>kind: count"]
  c --> o["Published set<br/>unit: days"]
```

- The adapter ([station values](station-observations.md)) works it out
  (`sources/gsoy/season.py`), because it needs two columns, their attributes and, in the south, two
  rows. `source_measurement` is `FZF5+FZF0`, `attributes` holds the two raw strings and the source flags
  of all the station's years, joined by `;`,
  and `measurement_flag` is `L` (limit) where a side has no freeze.
- `source_flag` is that of `DT32`, the source of most of the year's days. A season is left out
  when its dates, or in the south its two years, have another source than that (5,207 seasons,
  0.6 %, nearly all in the United States and Russia), so no
  season mixes two records. That moves no trend by more than 0.02 days per decade, except
  Poland's (1.8 to 2.1, not clear either way).
- **Suppliers' terms** hold for every value of a station and measurement once one has the flag of a
  supplier who forbids commercial use ([published outputs](published-outputs.md)). A flagged year may give no season of its own,
  so each season names the flags of all the station's years in `DT32`, `FZF5` and `FZF0`, and the
  publish step reads them there. Otherwise 60 stations would have lost the terms.
- A row whose `DT32` contradicts its dates, or whose freeze has no known day, gives no season. The
  archive has none.
- **On the site** it is the 28th measurement in the map's list, among the temperatures, and adds 8 KB to a country page
  ([performance](performance.md#what-a-country-pages-largest-paint-waits-for)).
- **Memory.** The seasons are 909,413 more rows (3.6 %) in GSOY's 26.4 million station values, whose sorting for
  the downloads was the publish step's peak. They are now sorted 5,000 stations at a time: with the
  seasons in, writing the table takes 7.0 GB where the old way takes 13.7, and gives the same rows in the
  same order. The whole publish step then peaked at 11.9 GB (13.9 before the seasons).
