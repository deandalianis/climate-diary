# Compare countries, regions and the world

Design for CLIMATEDIARY-37. Readers ask how their country compares with its neighbours and
the world. This note adds a series for each world region, sets every country's trend beside
its region's and the world's, and adds a page to compare places and one that ranks countries
by warming. It builds on [the world's series](world-series.md) and
[the methodology](methodology.md); every number is worked out by the pipeline.

## The main rule: like with like

Two trends can be compared only when they come from the same kind of series. A country's
headline for mean temperature is its weather stations (homogenised, but with gaps and only
where people measure); the world's is ERA5 over all land. Greece reads +0.39 °C per decade in
one and +0.35 in the other, a difference as large as many between countries.

So each measurement has **one source for every comparison**:

| Measurement | Source of every comparison | Why |
|---|---|---|
| Mean, maximum and minimum temperature | ERA5, for the country too | The same method, area and years for all 249 countries (maximum and minimum: [all but small islands](era5-measurements.md#small-islands)), every region and the world |
| Precipitation | GPCC rain gauges, for the country too, where it has a shown station series | One grid and method for countries, regions and the world, 1951–2019 ([GPCC precipitation](gpcc-precipitation.md)) |
| Every other mapped climate measurement | The station series (GSOY) of countries; for regions and the world, the mean of the countries with records | The only source there is |

It follows the world's rule (`world.from_gridded` in `aggregate/method.json`). ERA5's
precipitation is not good enough for it ([more from ERA5](era5-measurements.md)). A country's own headline stays
what it is on its page and the map. Where ERA5 stands beside it, both are shown and named.

**Emissions are left out.** Fossil CO2 is not a climate measurement: it has no normal, no
trend here, and a region's emissions are a sum, not an area-weighted mean. The compare page
offers only measurements with anomalies, so other series without them stay out too.

## Regions

- **Grouping:** the United Nations' M49 standard ("Standard country or area codes for
  statistical use"). Two levels: its 22 finest regions (Southern Europe, Western Africa; the
  intermediate region where M49 has one, else the sub-region) and its 5 continental regions.
  "A country's region" is the finest one. M49 says that its groups are for statistical
  convenience and imply no view on political affiliation, and the site repeats that.
- **Source and licence:** the list is a data file of ours, `regions.json`, written from the
  M49 overview table (read 2026-12-24) and checked against Natural Earth's `SUBREGION` and
  `REGION_UN` fields (public domain). They agree except on remote islands Natural Earth calls
  "Seven seas" or puts elsewhere (`ATF`, `IOT`, `UMI`, `HMD`, `SGS`, `BVT`, `CCK`, `CXR`); M49
  decides there. The M49 pages state no licence that we found. Which country is in which
  region is a fact, and only that and the names are used, with credit to the UN Statistics
  Division.
- **Not in M49:** Antarctica belongs to no region and is compared with the world only. Taiwan
  is not listed; its land is counted in Eastern Asia, where it lies and where Natural Earth
  puts it. Every other code of the boundary file is in M49, and a test keeps it so: each
  country is in exactly one finest region, or named as having none.
- **Codes:** three letters from the range ISO 3166-1 leaves to users, as `XAR` and `XAN` are
  (`XUE` Southern Europe, `XEU` Europe). M49's own numbers are in the file, but `039` in a
  table column loses its zero in a spreadsheet.

### How a region's series is made

As the world's, over the region's countries:

- **Mean, maximum and minimum temperature:** every ERA5 land cell in the region, weighted by its area inside a
  country (`climate-diary cckp-era5`). Complete for every year from 1950, so its coverage is
  100 %. A year in which one country lacks a value has none. Micronesia and Polynesia have no maximum
  or minimum ([small islands](era5-measurements.md#small-islands)).
- **Precipitation:** GPCC's land cells, weighted the same way, in the years when cells with a
  rain gauge hold at least 25 % of the region's land ([GPCC precipitation](gpcc-precipitation.md)).
- **Every other measurement:** the shown anomalies of the countries the map colours, weighted by
  land area, re-based on the region's own 1991–2020 mean (`climate-diary aggregate`). The share
  of the region's land they cover is kept with each year.
- **Decades, trends and smoothed line:** from the trends stage, by the method of every series.
- **Terms:** restricted when a country series of that source and measurement *in the region*
  is. The world's is restricted when any is.

### Coverage below which nothing is shown

**A region's year is shown only when its countries with records cover at least half of its
land**; otherwise it is kept, marked `too little land covered`. That is the rule a country's
year has to meet with its grid boxes, and a region stands beside its country, so it should
meet the same one. Below half, the mean says more about who has records than about the region.

The world keeps Dean's 25 % (CLIMATEDIARY-87). At 50 % it would have no year at all for these
measurements (the most is 43.5 %).

On data version 2026.12.23, for the years 1971–2025 (precipitation before it moved to GPCC):

| | Regions with a year at 50 % or more |
|---|---|
| Precipitation | Australia and New Zealand, Central America (to 2012), Eastern Asia (to 2012), Eastern Europe (to 2018), Micronesia, Northern America, Northern Europe, Southern Europe, Western Europe |
| Mean daily maximum | The same without Micronesia |

A region whose years end in 2012 has no trend since 1971: a trend needs a value in the last ten
years of its window. The page then shows the line without a rate and gives that reason.

Africa, South America and most of Asia have none, and the page says why. The threshold is not
delicate: at 67 % only Southern Europe drops out of these lists. At 25 % South Africa alone
would stand for Southern Africa. A large country that drops out hides the region: Eastern
Europe ends in 2018 with Russia, rather than becoming a mean of the rest.

Half of the land does not mean many countries. One country is most of some regions: Australia
97 %, Russia 91 %, China 81 %, Mexico 79 %. No threshold cures that, so `regions.json` gives
each country's share of its region's land, and the site names a country that is over half.

## A country's trend beside its region's and the world's

Three trends with their intervals do not say whether a country really warmed faster: the
intervals can overlap although the difference is clear, because a hot year is often hot in all
three. So the pipeline tests **the difference itself**, as Santer et al. (2000) do for paired
series:

1. Take the years both series show, from 1971 to the end of the "since 1971" window. Years only
   one has are left out, so unequal records are compared over the same years. Years in which
   the region's mean is made of that country alone are left out too: their difference is zero
   by construction, not by climate.
2. Subtract the region's (or world's) anomaly from the country's, year by year.
3. Fit the trend of that difference by the method of every trend: least squares, the 95 %
   interval widened for persistence, and the same rules on enough years (first and last decade,
   70 %, 30 years). If a rule fails, no comparison is given, with the reason.
4. The result follows the interval: above zero `higher`, below zero `lower`, else `unclear`.

The file holds the years compared (first, last and count), both rates over just those years,
their difference and its interval. The three add up, which the rates each place shows for its
own years need not.

**The words follow the signs of both rates**, since a higher trend is not always a rise:
"warmed faster" or "warmed more slowly" where both temperatures rose, "rose more", "rose less",
"fell more", "fell less" for others, and "has a higher (lower) trend than" where one rose and
one fell. `unclear` is always "no clear difference".

Things the page says beside it:

- A country is part of its region and of the world, so the difference is smaller than against
  the others alone. For ERA5, whose weights are fixed, it is exactly (1 − _w_) times the
  difference from the rest, with _w_ the country's share of the land, so its sign and test are
  the same. For the means of station series _w_ changes as countries come and go, and this is
  only nearly so; tried on all 473 comparisons, no result changed. The share given is of the
  land behind the region's mean, in a typical year.
- Where the region's mean is that country alone in every year, there is nothing to compare,
  and it says so instead of "no clear difference". For most station measurements that is
  Australia, and for some Mexico in Central America.
- The interval covers year-to-year chance, not faults in the source.

For mean temperature the headline station trend stands in the first row of the table and the
ERA5 rows below it, each named. The sentence uses ERA5 throughout. The other measurements from
ERA5 are marked so in the second table, with the trend of the country's stations beside them.

## The ranking

`/ranking/` orders all countries and territories by their **ERA5 trend of mean temperature
since 1971**. The number is the same kind for all: same method, same years, no gaps. Ordering by
the headline series instead would mix two sources, and years that end at different times.

ERA5 always has a number, even where hardly anyone measured, and that must not look like
evidence. Each row therefore has:

| Column | What it guards against |
|---|---|
| Rate and 95 % interval | Reading the rate as exact |
| **Range of places** (below) | Reading 13th as warming faster than 20th |
| Trend of the weather stations, with interval, or why there is none | Taking the model for a measurement |
| Station trend less ERA5's over the same years, with interval | Hiding a conflict |
| Stations in a typical year, years with values out of the window, and share of the country's land with a station near | Over-reading sparse or short records |

- **The difference is a number, not a verdict.** The existing `trends_differ` finds only large
  conflicts (12 of 113 countries), so "stations agree" would be false for many it does not
  flag. The paired test finds a clear difference in more than half, often a small one: Finland's
  stations warmed by 0.09 °C per decade more than ERA5. Readers need its size, so the page gives it.
- Rows with **no station trend** are marked and can be hidden, as can other regions. Hiding
  never renumbers, and the choice is in the address (`/ranking/?region=xue&stations=1`).
- **Stations** is the median over all years of the window of the stations behind the country's
  station series (a year without any counts as 0). **Land near a station** is the median share
  of the country's land in 2.5° boxes that had a station that year. The existing `coverage`
  counts only boxes that ever had one, so a country with a single box in a corner has 100 %.
  The aggregate stage therefore writes the new share, `station_land_share`.

### The range of places

The place of a country is one more than the number of countries with a higher rate, so equal
rates share a place (at three decimals, 249 places have about 180 different rates). How sure is
it? For each pair of countries the trend of the difference is tested as above. For each country
the 248 tests are corrected together (Bonferroni), at 95 %. Then:

- best place = 1 + the countries that warmed clearly faster;
- worst place = 249 − the countries that warmed clearly more slowly.

Confidence sets for ranks are built this way in Mogstad et al. (2024; also arXiv:2401.15205). It needs a correction
that also limits differences called in the wrong direction. Bonferroni does whatever the
dependence between countries; for Holm's, slightly sharper, that is not shown, and here
it changes little. The range holds for one country at a time, the one a reader looks up, not
for all at once.

"95 %" is **about** 95 %: it assumes that the persistence model holds far out in the tail, where
it is a little too sure. In simulations with this data's spread of rates the true place was
in the range about every time; if all countries warmed equally and persistence were strong
(0.4) it would be in 87 % of cases.

The ranges are wide: on this data, half of them span more than 180 places. That is the finding,
not a flaw: only a few countries can be put clearly in the upper or lower half. The page says
so above the table, with counts from the file. Without the correction ranges would be about
100 places wide, but about 5 % of 248 tests, a dozen countries, would be called different by
chance.

The interval does not cover errors of ERA5 itself. They are larger where few observations feed
it, and shifts are likeliest around 1979, when satellites came in, inside the window; hence the
station columns. The list has Antarctica, uninhabited islands and many small territories that
take the value of the few grid cells they touch, mostly sea; the page says so.

## The compare page

`/compare/` charts up to five places for one measurement: countries, regions or the world.

- **Address:** `/compare/?m=temperature.mean&places=grc,xue,wld`, in the order chosen, with the
  map's `m`. Nothing in it is personal, so it is a query, like the map's. Unknown, repeated or
  extra places are dropped and the page says so.
- **To start:** mean temperature of the five continental regions.
- **Chart:** each place's anomaly against its own 1991–2020 normal: a thin line for the years, a
  thick one for the smoothed line, gaps as gaps. Colour is never alone: each line ends in its
  number and name (on a phone the number alone), and a table has every value. A place keeps its
  colour while it is chosen. The five colours stay apart for colour-blind readers in both themes. Always 1991–2020: another
  [reference period](reference-period.md) moves only the zero line, and the page says which it
  uses.
- **Under it:** for each place its trend since 1971 with interval, the years, the source, the
  land share of a region, "Not for commercial use" where it applies, and the reason where a
  place has no series. It does not say which of two chosen places warmed faster: only the
  pairs above are tested.
- **Without a script** the page says that it needs one and links to the ranking and countries.

"Compare" is in the site's navigation after "Countries", and the ranking counts as part of it.
Region pages come from the existing country page (`/country/xue/`) and list their countries, and the list at
`/countries/` shows regions in groups.

## Files

New files, all optional, so `schema_version` stays 1. A set without them builds the site
without the pages, their links and the country page's section.

| File | Holds |
|---|---|
| `regions.json` | Every region: name, M49 code, level, continent, land area, and its countries with their share of it |
| `compare/<CODE>.json` | One per country, region and the world: for each measurement its like-for-like series (anomaly, smoothed line, land share), its trend, and for a country the comparisons with its region and the world |
| `ranking.json` | The rows of the ranking, in order |

`compare/` repeats anomalies of `series/`, so that the compare page reads one small file per
place, and takes the like-for-like series without knowing the rule.

They are made in the publish stage (`publish/compare.py`, `publish/ranking.py`) from the
rounded series of the set, as `lifetime/` is, so anyone can check them against the downloads.
Region rows are in the tables under their codes. A file carries the terms of every series behind it: a
country's comparison is restricted when its region's series is.

### What changes in existing files and pages

- `series/<REGION>.json` and the entries of the regions in `countries.json` (kind `region`), as
  the world has. A region's `land_share` is of the region's land.
- The tables hold rows of the regions under their codes. They overlap the rows of countries,
  and `tables.json` says so, for anyone who sums or averages the table. The country series
  table gets `station_land_share`.
- Restricted rows: a region's series is marked by its own countries' terms.
- The country page's texts written for the world (`REGION_ERA5_NOTE`, `landShareNote`) name the
  area. The map, `lifetime/`, the projections and the comparison with ERA5 stay with countries.

## Options considered

| Choice | Taken | Main alternative | Why not |
|---|---|---|---|
| Grouping | UN M49, finest level and continents | World Bank or IPCC regions | World Bank regions follow lending, and IPCC reference regions cut through countries |
| Source per comparison | One for all places | Each place's headline | Mixes station and model trends; the difference between sources would read as one between places |
| Country against region | Trend of the difference | Overlap of the two intervals | Overlap misses clear differences between series that share weather |
| Region threshold | 50 % of land | 25 %, as the world | A region stands beside its country and one country could stand for it |
| Many tests per country | Bonferroni | Holm; none | Not shown to limit wrong directions; a dozen false differences per country |
| Stations against ERA5 | The difference with its interval | The words "agree" and "differ" | Not finding a conflict is not agreement |
| Order of the ranking | ERA5 | Headline series; lower end of the interval | Mixed sources; ordering by the lower end rewards calm climates, not warming |
| Sparse countries | Listed, marked, can be hidden | Left out | Leaving out most of Africa would hide warming and the lack of records |
| Uncertainty of a place | Tested pairs, corrected | Overlapping intervals; none | Wider without reason; or false precision |

## References

- Santer et al. (2000), "Statistical significance of trends and trend differences in
  layer-average atmospheric temperature time series", doi:10.1029/1999JD901105.
- Mogstad, Romano, Shaikh and Wilhelm (2024), "Inference for ranks with applications to
  mobility across neighbourhoods and academic achievement across countries", doi:10.1093/restud/rdad006.

## Tests

- Pipeline: the grouping (every code once, against Natural Earth's fields), weights, 49 against
  50 % of land, a country leaving, terms within a region, the ERA5 region mean, the difference
  (known slope, unequal years, too few years, a country alone in its region for some and for all
  years), the range of places against a worked case, ties, `station_land_share`, the schemas.
- Site: the address and its rules, the sentence of every result, the chart's marks, a set
  without the files; end to end by keyboard and touch, on desktop and phone.

## Decisions

- 2026-12-24, CLIMATEDIARY-37: settled as above while building the item, under Dean's standing
  instruction to go ahead with the most correct option; Dean can change any of it.
