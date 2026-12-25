# More from ERA5: maximum and minimum temperature, precipitation

Design for CLIMATEDIARY-94. ERA5 already gives [mean temperature](gridded-temperature.md) for
every country. This note adds three more of the World Bank's yearly ERA5 grids and decides, for
each on its own, what the site may use it for. The adapter, the country averages and the credit
are those of mean temperature; only what differs is here.

## The decision

| Measurement | Beside a country's station series | Where the stations do not make a series | The world and its regions | Decades, trends, smoothed line |
|---|---|---|---|---|
| Daily maximum temperature, yearly mean (`temperature.max`) | Comparison line | **ERA5 is shown**, labelled | **ERA5** | Yes |
| Daily minimum temperature, yearly mean (`temperature.min`) | Comparison line | **ERA5 is shown**, labelled | **ERA5** | Yes |
| Precipitation total (`precipitation.total`) | Comparison line, with a note | Nothing: still "not enough data" | Not ERA5: [GPCC rain gauges](gpcc-precipitation.md) | **None** |

So maximum and minimum temperature follow the rules of mean temperature, with one exception:
[small islands](#small-islands) have none, because ERA5 gives them the air over the sea. ERA5
precipitation is shown only next to rain gauges that can contradict it, and no trend is read
from it. The roles are data: `sources/cckp_era5/variables.json` and `world.from_gridded` in
`aggregate/method.json`, which a test keeps in step.

```mermaid
flowchart TD
  V{"ERA5 variable"} -- "tas, tasmax, tasmin" --> T["Stands in"]
  V -- "pr" --> P["Compared only"]
  T --> S{"Maximum or minimum of a<br/>place that is mostly sea?"}
  S -- "yes" --> S1["Left out, but counted<br/>in the world and regions"]
  S -- "no" --> T1["Comparison line, headline where<br/>stations fall short, world, regions,<br/>decades and trends"]
  P --> P1["Comparison line of yearly values<br/>beside a shown country series"]
  P --> P2["Download table: yearly values<br/>and percent of normal"]
```

## The files

Same bucket, folder layout, grid, format, years (1950 to 2025 on 2026-12-24), licence (CC BY
4.0) and credit as mean temperature ([source](gridded-temperature.md#source)). Read on
2026-12-24, about 315 MB each, no missing cells:

| Folder | Unit in the file | What a yearly value is |
|---|---|---|
| `tasmax` | degC | Mean over the year of each day's highest hourly 2 m temperature |
| `tasmin` | degC | Mean over the year of each day's lowest hourly 2 m temperature |
| `pr` | mm | Sum over the year of ERA5's total precipitation, which is a short forecast of the model, not an analysis of rain gauges |

The files do not say whether a day starts at 00 UTC or at local midnight. It hardly matters for
a yearly mean of highs, somewhat more for the lows, and not for their change.

- **Checks.** Temperatures as for the mean (−90 to 60 °C). Precipitation must be in mm, a yearly
  sum, not negative and at most 50,000 mm in a cell. ERA5's wettest cell, on the Pacific coast of
  Colombia, has 35,447 mm, several times what gauges there record: a known kind of fault on steep
  coasts, and one more reason not to trust its amounts.
- **Percent of normal.** A country's precipitation is its mean depth in mm (cells weighted by area).
  Its anomaly is that depth as a percentage of its 1991–2020 mean. The station series averages
  the ratios of boxes instead. Averaging the ratios of ERA5's cells follows the stations no
  better (median correlation 0.82 either way), so the simpler number, whose normal is a real
  depth, is used. (Averaging the ratios is slightly closer in 33 of 49 countries, by too little to
matter.)

## The evidence

Measured on 2026-12-24 on data version 2026.12.23 with the ERA5 files above. Differences of
trends are tested as [comparisons of places](compare.md) are: the trend since 1971 of the yearly
difference, with its 95 % interval. "Clearly" means that the interval excludes zero. No
correction is made for the many countries, so about 5 % would be clear by chance, if the model
of year-to-year persistence behind the intervals holds.

Two outside references were used for the checks and are not published. Neither is a perfect judge.

- **Berkeley Earth's** monthly country series of maximum and minimum temperature. It adjusts for
  station changes, which GSOY does not. Many of its stations also feed ERA5, so agreement is
  partly shared data. Its files end in 2018 for most countries, but earlier for about 35, the
  United States (2015) among them, and those are left out below. So are 8 whose area is not ours
  (such as Morocco, which includes Western Sahara there). 179 countries with 80 % of the land remain.
- **GPCC** Full Data Monthly 2022, 1° (to 2020): rain gauges, interpolated. It is not adjusted
  for changes of the gauge network, and gauges are few in parts of the tropics and fewer in
  recent decades.

### Maximum and minimum temperature

Small islands are left out except in the last rows. "Without trend" is the correlation after
taking each series' straight line away.

| | Countries | Median correlation | … without trend | Trend clearly higher / lower in the first | Trend differs by over 0.1 °C per decade |
|---|---|---|---|---|---|
| Mean temperature, ERA5 and stations, where these have a maximum | 44 | 0.98 | 0.97 | 7 / 23 of 42 | 7 % |
| Maximum, ERA5 and stations | 45 | 0.96 | 0.94 | 11 / 7 of 38 | 18 % |
| Maximum, ERA5 and Berkeley Earth | 160 | 0.91 | 0.86 | 41 / 13 of 160 | 16 % |
| … where stations make no series, outside the tropics | 34 | 0.95 | 0.94 | 12 / 3 of 34 | 24 % |
| … where stations make no series, in the tropics | 87 | 0.83 | 0.68 | 16 / 6 of 87 | 14 % |
| Maximum, stations and Berkeley Earth | 39 | 0.98 | 0.98 | 16 / 7 of 37 | 11 % |
| Minimum, ERA5 and stations | 39 | 0.96 | 0.94 | 7 / 17 of 35 | 29 % |
| Minimum, ERA5 and Berkeley Earth | 160 | 0.91 | 0.80 | 45 / 15 of 160 | 16 % |
| … where stations make no series, outside the tropics | 37 | 0.94 | 0.92 | 9 / 3 of 37 | 19 % |
| … where stations make no series, in the tropics | 90 | 0.88 | 0.72 | 24 / 7 of 90 | 14 % |
| Minimum, stations and Berkeley Earth | 33 | 0.98 | 0.97 | 12 / 2 of 32 | 25 % |
| Small islands: maximum, ERA5 and Berkeley Earth | 19 | 0.81 | 0.68 | 0 / 8 of 19 | 16 % |
| Small islands: minimum, ERA5 and Berkeley Earth | 19 | 0.87 | 0.78 | 0 / 13 of 19 | 11 % |

- **Outside the tropics** ERA5's maximum and minimum are nearly as good as its mean temperature,
  which the site already shows. **In the tropics they are less certain:** the years agree only
  moderately once the warming is taken away, and hardly any station series is there to check them (7
  for the maximum, 4 for the minimum).
- **The trend is right in the main, not to the decimal.** Where ERA5 stands alone it is on
  average within 0.02 to 0.03 °C per decade of Berkeley Earth's, but in about one country in six
  it is more than 0.1 away, and more often too high than too low.
- **GSOY's unadjusted stations are no better a judge of the trend.** In the United States the
  stations' maximum rises by 0.13 °C per decade from 1971 to 2015, where ERA5 and Berkeley Earth
  both give 0.28. (To 2025: stations 0.18, ERA5 0.34.) Changed observing times are the known cause
  there.
- **The level is a model's.** ERA5's days are too even: its maxima are too low and its minima too
  high against stations (Lopes et al. 2024). In larger countries the 1991–2020 maximum is 1.35 °C
  below the stations' (median). That is mostly a fixed offset, which anomalies remove. The site
  says that ERA5's values are of a whole area and that the change says more than the level.
- **Not for days against nights.** The trend of maximum less minimum has the opposite sign to
  Berkeley Earth's in 51 of 160 countries and is clearly different in 42 (correlation 0.41). The
  site says not to judge from ERA5 whether days or nights warmed faster in a country.
- **Australia's minimum** is a known weak spot: 0.06 °C per decade from 1971 to 2018, against
  Berkeley Earth's 0.14. Its stations are the series shown there, but Oceania's and Australia
  and New Zealand's means are ERA5's, and too low for the same reason.
- **For the world and regions** ERA5 follows Berkeley Earth over the same countries closely, and
  warms slightly faster: the world's maximum by 0.35 against 0.31 °C per decade (1971 to 2018,
  a clear difference), its minimum by 0.30 against 0.27 (not clear). The correlations are 0.99 and
  0.98. Among the 27 regions the maximum is clearly higher in 10 and lower in 1, the minimum
  higher in 12 and lower in 3. The largest gaps are in Central America (0.36 against 0.22) and Central
  Asia (0.40 against 0.28), both for the maximum. The alternative is the mean of the
  countries with records, which covers 14 to 22 % of the world's land in recent years, so ERA5
  is still the better number.

### Small islands

An ERA5 cell is 0.25° wide, about 28 km, and its temperature is of land only where it is mostly
land. A country smaller than a few cells gets the air over the sea, whose days and nights hardly
differ. In places under 5,000 km² with stations, the maximum is 2.4 °C too low, the minimum 1.3 °C
too high, and days and nights differ by 1.5 °C instead of 5.2 (medians of 23). Their warming is
too slow as well (last rows of the table), never too fast.

**The rule.** Where ERA5's mean maximum of 1991–2020 is less than **3.0 °C** above its mean
minimum, neither is given for that place. This finds 64 countries and territories in which land
is at most 31 % of the cells used (median 7 %), and no other country: the next ones, such as
Monaco (3.07) and Mauritius (3.09), are kept. The limit is a judgement. It is data, in
`variables.json`.

- 56 of the 64 have no station series either, so they stay "not enough data" for both.
- Their land still counts in the world and the regions, where it weighs next to nothing. Two
  regions are made of such islands, **Micronesia and Polynesia**. They fall under the same rule
  and have no maximum or minimum, so 25 of the 27 regions do.
- Mean temperature keeps ERA5 there as before: day and night cancel out in it, and
  [its own note](gridded-temperature.md) has the limits.
- The run's report lists the places with their difference of day and night (`sea_air`).

### Precipitation

| | Countries | Median correlation | Median RMS difference (% of normal) | Trend clearly higher / lower in the first |
|---|---|---|---|---|
| ERA5 and stations | 49 | 0.82 | 7.8 | 4 / 12 of 41 |
| ERA5 and GPCC | 247 | 0.72 | 12.2 | 26 / 70 of 247 |
| … countries whose stations make no series | 198 | 0.67 | 13.0 | 20 / 58 of 198 |
| … well gauged countries only | 57 | 0.87 | 6.9 | 3 / 20 of 57 |
| … of those, in the tropics | 21 | 0.65 | 9.3 | 3 / 6 of 21 |
| Stations and GPCC | 49 | 0.93 | 5.2 | 10 / 3 of 47 |

"Well gauged" is over 50,000 km² with a GPCC gauge in cells covering at least 70 % of the country
in a typical year.

- **From year to year** ERA5 tells wet years from dry ones well outside the tropics (0.89 for
  well gauged countries) and moderately inside them. Lavers et al. (2022) find the same against
  5,637 stations, and recommend ERA5 precipitation mainly for the extratropics.
- **Its trend cannot be used.** Even in well gauged countries it is clearly different from the gauges'
  in 23 of 57, where chance would give about 3, and 20 of the 23 are too low. Gauges that
  disappear are not the cause: in the 37 countries that kept gauges over at least 60 % of their land in
  every decade, 16 are clearly lower and none higher; in the 25 with at least 70 % in every single
  year, 10 and none. Romania, with gauges nearly everywhere throughout, has −2.6 % per decade in
  ERA5 (−5.0 to −0.2) and +1.4 in GPCC (−1.5 to +4.3).
- **For the world's land** ERA5 falls by 1.0 % per decade from 1971 to 2020 (−1.5 to −0.5), where
  GPCC has no clear trend (+0.2, −0.3 to +0.7). The difference itself is not clear (−1.2, −3.3 to
  +0.9), because it is not a slope but a **shift**: against GPCC, ERA5 is about 3 to 4 percentage
  points too wet from 1981 to 1995 and about 1.5 too dry from 2001 to 2010. From 1951 on, ERA5
  has no trend at all (−0.1). A number that depends so much on where one starts is
  no climate signal. Published as the world's, it would announce a drying that the gauges do
  not show, and the IPCC's sixth assessment finds that precipitation over land has likely
  increased since 1950.
- **What speaks for it.** Since 1980 ERA5 follows the yearly ups and downs of the world's
  precipitation better than the mean of the countries with records does (0.76 against 0.47,
  without trend). That is not enough: the site draws the world's series over decades and gives
  its trend, and there the shift counts.
- The likely reason is in how it is made. ERA5 does not adjust its rain to gauges; it follows the
  model's moisture, which shifts when the mix of observations changes. Bell et al. (2021) give
  53,000 observations a day in 1950 and 570,000 in 1978.

So a country without enough gauges shows no precipitation series rather than one that is often wrong
about the one thing readers look for. Beside a shown station series the line is worth having, as
a second estimate of wet and dry years. The two are not fully independent: ERA5 takes in rain
radar and gauge data over the United States since 2009. It often follows the stations, but not
everywhere: the correlation is 0.31 in the Marshall Islands, 0.46 in China and 0.62 in Canada. So the
closeness is published with each line (`correlation`, over the shown years both have) and the
chart says it, together with why there is no trend.

The line stands only beside a **country's** series. For the world and regions the mean of the
countries with records and ERA5's mean of all land are of different land, so a line would
compare two things at once.

## What is published

- **Country series table** (`cckp_era5-country-series`): the yearly values and anomalies of all four
  measurements for every country, the world and the regions, under ERA5's licence and credit.
  Precipitation's are there too, the world's included, for anyone who wants to repeat these checks. The column
  descriptions say that its long-term change is unreliable.
- **Decadal, trend and smoothed-line tables:** the three temperatures only.
- **Series files, map, compare and regions:** maximum and minimum temperature as mean
  temperature. 140 more countries get a maximum and 146 a minimum, and a place on those two maps. The
  comparisons of a country with its region and the world use ERA5 for them, on both sides
  ([like with like](compare.md#the-main-rule-like-with-like)), and give the trend of the
  country's stations beside it, since the two can differ much.
- **Precipitation line:** in `comparison` with its anomalies alone, like the line of a second
  station source, and its `correlation`: no `normal`, `decades`, `trends` or `trends_differ`.
- **`compare-era5`** compares all four with the station series. For precipitation it gives the
  closeness and no trends. `comparison-era5.json`, which the Methodology page shows, stays mean
  temperature's.

## The refresh: keep the averages, not the grids

Four grids are 1.26 GB, and compress by only about 15 %. The refresh saves its download cache
after most runs, so keeping them would put over 1 GB in each saved copy, and GitHub's 10 GB for
all caches would turn over in about four weeks. So the stage does what the
[warming levels](warming-levels.md) do: it lists the bucket, and keeps for each grid only its
country averages (under 1 MB), with the grid's size, `ETag`, `Last-Modified` and SHA-256. A grid
is downloaded only when its size or `ETag`, the boundary file or the way of averaging changed, and is
deleted after reading. One grid at a time is in memory, as before. The cache gets smaller than it was,
because the mean temperature grid leaves it too.

## Options considered

| Option | Chosen | Why or why not |
|---|---|---|
| Maximum and minimum as mean temperature, without small islands | Yes | Nearly as good outside the tropics as what the site already shows, less certain in them, and better than nothing or than 14 to 22 % of the land for the world. |
| … with small islands | No | ERA5 has the air over the sea there: wrong level, and too slow a warming. |
| ERA5 as the headline for maximum and minimum everywhere | No | Stations are the measurement, and the rule for mean temperature keeps them first. The chart of a country gives both trends, side by side. |
| ERA5 precipitation in every role | No | Its trend is clearly different from the gauges' in 23 of 57 well gauged countries. |
| ERA5 precipitation outside the tropics only | No | Yearly agreement is good there, but the trend is no better: 14 of 36 are clearly lower than the gauges'. |
| Leaving ERA5 precipitation out | No | Its yearly line is a fair second opinion beside gauges, and the item asks for it. |
| GPCC for precipitation where stations fall short | Not here | Gauge based and CC BY 4.0, so a better candidate for the world, but a new source of its own, and thin where our stations are thin. Since used for the world and most regions ([GPCC precipitation](gpcc-precipitation.md)). |
| More ERA5 indices (`txx`, `tnn`, `rx1day`, `fd` and others in the bucket) | Not here | A cell's extreme is not a station's, and hot-day limits differ from GSOY's. Each needs a check like the above. |

## Sources

- Bell, B. et al. (2021), "The ERA5 global reanalysis: Preliminary extension to 1950",
  *Q. J. R. Meteorol. Soc.* 147, 4186–4227, doi:10.1002/qj.4174.
- Hersbach, H. et al. (2020), "The ERA5 global reanalysis", *Q. J. R. Meteorol. Soc.* 146,
  1999–2049, doi:10.1002/qj.3803.
- IPCC (2021), AR6 WGI, Summary for Policymakers, A.1.4, and Chapter 2.
- Lavers, D. A. et al. (2022), "An evaluation of ERA5 precipitation for climate monitoring",
  *Q. J. R. Meteorol. Soc.* 148, 3152–3165, doi:10.1002/qj.4351 (abstract read).
- Lopes, F. M., Dutra, E. and Boussetta, S. (2024), "Evaluation of daily temperature extremes in
  the ECMWF operational weather forecasts and ERA5 reanalysis", *Atmosphere* 15, 93.
- Schneider, U. et al. (2022), GPCC Full Data Monthly Product Version 2022 at 1.0°,
  doi:10.5676/DWD_GPCC/FD_M_V2022_100.
- Berkeley Earth, `Regional/TMAX` and `Regional/TMIN` country series.
