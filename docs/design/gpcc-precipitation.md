# Precipitation of the world and its regions from rain gauges (GPCC)

Design for CLIMATEDIARY-141. The world's precipitation was the mean of the countries with
station records: at most 41 % of the land, none after 2018. [ERA5](era5-measurements.md#precipitation)
was tested and rejected for it. This note decides where the gridded rain-gauge analysis of the
Global Precipitation Climatology Centre (GPCC) is used instead.

## The decision

| Where | GPCC | Why |
|---|---|---|
| **The world** | **Yes**, 1951–2019 | All land but Antarctica, one method, and the error from the changing gauges is about a sixth of a normal year-to-year swing |
| **Regions** | **Yes**, in the years gauges are in cells over at least 25 % of the region's land | Below that the error roughly doubles |
| **Countries without a station series** | **No** | Often as few gauges as we have stations, and a fault of the source could not be noticed ([below](#countries-without-a-station-series)) |
| Countries with a station series | Only to compare them with their region and the world | [Like with like](compare.md#the-main-rule-like-with-like); the headline, map and chart stay with the stations |

```mermaid
flowchart TD
  F["GPCC monthly totals, 1° cells<br/>1951–2020 packages"] --> Y["Year = sum of its 12 months<br/>cell gauged = a gauge in 6 or more months"]
  Y --> A["Area-weighted mean depth in mm<br/>and share of the land in gauged cells"]
  A --> L{"Year up to 2019?"}
  L -- no --> X["Not read:<br/>China is wrong from 2020"]
  L -- yes --> G{"Gauged cells hold<br/>25 % of the land?"}
  G -- no --> N["Kept, not shown:<br/>too few rain gauges"]
  G -- yes --> B{"21 such years<br/>in 1991–2020?"}
  B -- no --> NB["Kept, not shown:<br/>no 1991–2020 baseline"]
  B -- yes --> S["Shown: percent of normal,<br/>decades, trend 1971–2019"]
```

No series is ever a mix of two sources. The station mean of the world and the regions is no longer
made for this measurement; the precipitation day counts and the wettest day keep theirs.

## The source

*GPCC Precipitation Analysis Monthly Version 2025* of Deutscher Wetterdienst (DWD), DOI
[10.5676/DWD_GPCC/MONTHLY_V2025_100](https://doi.org/10.5676/DWD_GPCC/MONTHLY_V2025_100),
on its 1° grid. It replaces the Full Data Monthly and Monitoring products. It interpolates
gauge anomalies and adds them to a gauge climatology, 1891 to about two months ago.

- **Variable `precip_infill`**, which GPCC recommends: where no gauge is within about 5°, the
  cell is set to GPCC's climatology (mainly 1951–2000, within 0.5 % of our normal there). That hides
  change on such land and does not invent any. It is a growing part of the land: 4.5 % in 1971,
  33 % in 2019. The world's trend is the same with and without it (0.17 and 0.18 % per decade).
- **Not corrected for undercatch.** Gauges miss some rain, and more snow, in wind. A single year changes
  by at most 2.4 points with GPCC's own correction factors, but [trends in snowy regions](#trends) change more.
- **From 1951.** GPCC says that infilling matters much more before then.
- **Size:** 14 packages of 15 to 19 MB (gzip, classic NetCDF), read one at a time and deleted. Only the
  yearly averages are cached. Packages up to 2020 change only with a new edition.
- **The edition is fixed in the code.** A new one comes every 3 to 4 years, with late data of
  national services, and has to pass the checks below before it is used.

### Licence and credit

The [legal notice of DWD](https://www.dwd.de/EN/service/legal_notice/legal_notice.html), which GPCC's own pages
link as their terms of use, puts its open spatial data under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): any use, commercial too, with credit.
"Spatial data" there includes climate information with a place. The DOI record itself names no licence.
DWD's [rules for the credit](https://www.dwd.de/EN/service/legal_notice/templates_dwd_as_source.html)
suggest "Based on data from ..., averaged over individual values" for changed data, and GPCC asks
always to quote the citation. So the credit is:

> Based on data from Deutscher Wetterdienst (DWD), Global Precipitation Climatology Centre
> (GPCC), averaged over areas and years.

with the licence, its link and the link of the data (the DOI) beside it, and the citation: Rustemeier, E., Finger, P., Schirmeister, Z., Ziese, M. (2025): GPCC
Precipitation Analysis Monthly Version 2025 at 1.0°: Monthly Land-Surface Precipitation Analysis
for every Month from Rain-Gauges built on GTS-based and Historical Data. DOI: 10.5676/DWD_GPCC/MONTHLY_V2025_100.

GSOY precipitation of many countries is restricted to non-commercial use. The world's and the
regions' no longer is, since no GSOY value is in them. Files that also hold a restricted station
series, such as a country's page, stay restricted.

## The evidence

Measured on 2026-12-25 with the 1° files and data version 2026.12.24.

### The number of gauges

| | 1951 | 1971–87 | 1996 | 2008 | 2011 | 2017 | 2020 | 2023 | 2025 |
|---|---|---|---|---|---|---|---|---|---|
| Gauges in a typical month | 36,000 | 53,000 | 48,000 | 38,000 | 26,000 | 22,000 | 16,700 | 13,000 | 10,000 |

Gauged cells hold 42 % of the world's land without Antarctica in 1951, 54 % in 1971–91, 42 % in
2010, 32 to 35 % in 2011–19 and 30 % in 2025. Africa falls from 45 % to under 20 %, Middle Africa from 44 % to 7 %.

**What does losing gauges do to a mean?** The complete fields of 1961–90 were taken as the truth. Only the
cells gauged in some later year were kept, the rest filled again from them, and the mean compared
with the true one.

| | Error (standard deviation) with the gauges of 2011–20 |
|---|---|
| World | 0.32 % of normal; its yearly values vary by 1.9 % |
| World, trend made by the change of network alone, in the climate of 1961–90 | 0.02 % per decade |
| Regions, share of their yearly variation | Europe 0.07, Asia 0.10, Northern America 0.17, South America 0.27, Middle Africa 0.37, Melanesia 0.42 |

By the share of a region's land in gauged cells, the median error is 0.26 to 0.33 of the yearly
variation below 25 %, 0.12 to 0.16 from 25 to 40 %, and 0.06 to 0.09 above. **Hence the 25 %.** It is
also the share the world's station means need (`world.min_land_share`); a region of station means needs half, but there it is
the land of whole countries and not of single cells. The test is somewhat kind to the source: the
"true" cells are interpolated themselves, and it cannot see faulty gauges. The 25 % is a sensible cut
and no guarantee: of the regions shown, Micronesia still has 0.30, South America 0.27 and the Caribbean 0.23.

**Result:** the world is shown for 1951–2019. Of the 27 regions 21 are. Not shown are Africa, Northern, Western, Eastern
and Middle Africa, and Melanesia: they fall below 25 % too early to have 21 years in 1991–2020
(Northern Africa never reaches it). Station means gave 12 regions, three of them ending in 2012 and two in 2018.

### Why it ends in 2019

**China is wrong in this edition from 2020.** Its totals are 151, 144, 131 and 136 % of normal in
2020–2023, high in almost every month and most in the north. ERA5 has 102, 101, 94 and 93 %, and
China's official bulletin gives 2023 as 3.9 % *below* normal ([WMO](https://wmo.int/node/22511)). It lifts Eastern Asia
by over 30 points and the world by about 2, more than a normal swing of the world's total, and
Eastern Asia's trend since 1971 from 1.0 to 3.6 % per decade.

No other country has a fault that moves the world by more than about 0.6 % against ERA5. Leaving China out from
2020, or filling it from elsewhere, would mix sources or areas within one series. The recent years
also rest on the fewest gauges, and late data arrives only with the next edition. So the whole
series ends in 2019, one year later than the station mean did. The next edition should be checked for China first.
China's gauges in the data already halved in 2017, but 2017–2019 look clean: the gap to ERA5 is that of the years before.

So the normal of every GPCC series rests on the 29 years 1991–2019, and the last decade on nine.
The site says so. Leaving 2020 in or out of the normal does not change the trends.

### Trends

GPCC says that this product is not adjusted for gauges that moved or changed; only its VASClimO
and HOMPRA products are made for trends. What was tested:

- **World, 1971–2019: +0.17 % per decade (−0.37 to 0.71), no clear change.**
- **The changing network is not the problem.** In the test above it makes 0.02 % per decade in the world and
  at most 0.18 in a region shown (Western Asia): under a tenth of
  the half width of every region's interval, and at most 0.14 of a country's (the Marshall Islands). The cells gauged in
  every year (24.5 % of the land) differ from all by −0.03 (−0.33 to 0.26), though that also compares
  different land.
- The previous edition (2022) gives almost the same world (0.06 points apart in a typical year,
  1971–2010), and regions within 0.4 points; trends differ by at most 0.22 % per decade.

What remains are changes of the gauges themselves, which these tests cannot see because they share the gauges:

- **Snow turning to rain.** Gauges catch rain better, so a warming snowy region seems to get wetter.
  With GPCC's own correction factors (from 1982 on), in % per decade 1982–2019:

  | | As measured | Corrected | Difference |
  |---|---|---|---|
  | Europe | 1.84 | 1.40 | −0.44 (−0.81 to −0.07) |
  | Northern Europe | 0.27 | −0.47 | −0.74 (−0.96 to −0.52) |
  | Eastern Europe | 2.24 | 1.73 | −0.51 (−1.02 to −0.00) |
  | World | 0.65 | 0.77 | +0.12 (0.02 to 0.21) |

- **Our own stations disagree in some regions**, 1971 to 2019 at most, in % per decade:

  | | Station mean | GPCC | Difference |
  |---|---|---|---|
  | Northern Europe | 2.49 | 1.40 | −1.09 (−1.56 to −0.63) |
  | Northern America | 1.00 | 0.03 | −0.97 (−1.50 to −0.44) |
  | Australia and New Zealand | −3.46 | −1.65 | +1.81 (0.12 to 3.50) |

  The land behind the two is not the same and our precipitation is not homogenised either, so
  neither is proven right.
- **Some trends are only just clear**, so one more change of gauges could undo them: Asia +0.84
  (0.04 to 1.64), the Caribbean +2.09 (0.05 to 4.13), Northern Europe +1.41 (0.10 to 2.71, and see the two tables
  above). Guatemala, clearly wetter than its region and the world, rests on 41 years: from 2009 only 2013–2015
  have enough gauges.
- In Oceania and Western Asia the always gauged cells differ clearly from all, so their trends
  are the least sure of those shown.

The trends are given with their usual interval, because the network effect is small and the world's
answer, no clear change, holds in every check. **The site says beside every GPCC series that the interval
leaves out changes of the gauges, and that part of a rise in snowy regions can come from gauges catching
rain better than snow.**

The trend window is "since 1971" **to 2019** for every GPCC series, not to the last year of the
stations.

### Against our stations

49 countries have at least 30 shown years of station precipitation.

- The yearly values agree well: median correlation 0.93, typical difference 5.4 % of normal.
- The trends agree less: GPCC is clearly lower in 12 countries, mostly in northern and western
  Europe (Norway 1.5 against 2.8 % per decade, both to 2019), and clearly higher in 4.
- The station mean of the world has a correlation of only 0.56 with GPCC and varies almost twice as
  much, as a mean of under half the land would.

### Countries without a station series

199 countries and territories have none, 137 of them over 5,000 km². GPCC has a number for each, and this is why it is not
shown. For the 137:

- The median share of their land in gauged cells falls from 70 % (1961–90) to 39 % (2011–20) and
  34 % (2025); 11 to 15 have practically no gauge.
- Under 10 % gauged, the error is 0.6 of the yearly variation, and at 10 to 25 % it is 0.3. Only 41 stay above 50 % in every five years
  of 1971–2025.
- China shows that a large country can be 30 to 50 % wrong for four years. There we had other
  sources to notice it. In a country without station records nobody would.
- Even where gauges are dense, a quarter to a third of the trends differ clearly from the stations'.

"Not enough data" is the truer answer. The well gauged 41 could be looked at again with the next edition.

## Comparisons

[Compare](compare.md) needs one source on both sides, so precipitation comparisons move from the
station means to GPCC: the country's GPCC series against that of its region and of the world, with the
trend of the country's own stations and its years beside it, as ERA5's temperatures have. A country has a GPCC
series only if it has a shown station series and its own cells pass the 25 % rule. That is 44 of
the 49; Canada, Russia, Puerto Rico, the Northern Mariana Islands and Svalbard fail.

These country series are on no chart but the compare page's, and never on the map or as a headline.

## In the pipeline and the outputs

- `climate-diary gpcc`, after `aggregate`: averages over the world (Antarctica left out, where
  GPCC has nothing), the regions and the countries above, with the weights of the
  [ERA5 stage](gridded-temperature.md). Writes `gpcc-country-series.parquet`, with the gauged share as
  `coverage`, and its report. A cell without data counts neither as land nor as rain; a year in which over
  a tenth of a place's land has none has no value. Only small islands miss some (Polynesia's land 10 %,
  in the same cells every year; the world's 0.01 %).
- `climate-diary trends --source gpcc`: anomalies, decades, trends to 2019, smoothed lines.
- `world.from_gridded` in `aggregate/method.json` names `precipitation.total`, so the aggregate
  stage no longer makes its means.
- **Outputs:** source `gpcc` in the manifest, the tables and `series/WLD.json` and the regions',
  with values in mm, `gauged_share` for every shown year, and the reasons of the years not shown. All additions, so
  `schema_version` stays 1, and the site still builds from a set without them.
- **On the site:** the source is named "GPCC rain gauges" wherever a series of it stands, with the
  share of land near gauges, that it leaves out Antarctica (the world), and a note on the Methodology
  page: why it ends in 2019, the normal of 29 years, the infilled land and what the interval leaves out.

## Options considered

| Option | Chosen | Why or why not |
|---|---|---|
| GPCC for the world and regions to 2019 | Yes | Whole land, one method, tested error |
| The same to the last complete year | No | Wrong in China from 2020 |
| Drop China from 2020, or fill it from ERA5 | No | Two areas or two sources in one series |
| The 2022 edition | No | It has the China fault in 2020 too, and is replaced |
| GPCC's Monitoring product | No | 7,000 to 9,600 gauges; its trend 1991–2020 is 1.3 % per decade higher |
| GPCC's undercatch factors applied | No | They exist from 1982 only and are estimates; the effect on trends is stated instead |
| Only cells gauged in every year | No | 24.5 % of the land, hardly any in Africa; used as a check |
| A region's year needs half its land gauged | No | Would hide most of Asia and the Americas in recent years, where the test finds small errors |
| GPCC for all countries | No | See above |
| The finer grids (0.5°, 0.25°) | No | More cells without a gauge, 4 to 16 times the size, same areas |
| Keep the station mean | No | Under half the land, ends in 2018 |

## Tests

`pipeline/tests/test_gpcc.py` on a small made-up grid in GPCC's format: yearly sums, area weights,
the gauged share, the 25 % rule, the last year, missing cells, broken files. The trends, aggregate,
publish and compare tests cover the window to 2019, that no station mean is left, the terms, and that
no country without a station series gets one. On the site: the labels in three languages, and a set
without GPCC.

## Sources

- GPCC, [Version 2025 landing page](https://opendata.dwd.de/climate_environment/GPCC/html/gpcc_precipitation_analysis_monthly_v2025_doi_download.html).
- Becker, A. et al. (2013), "A description of the global land-surface precipitation data products
  of the Global Precipitation Climatology Centre", *Earth Syst. Sci. Data* 5, 71–99.
- WMO, China's climate in 2023: <https://wmo.int/node/22511>.
