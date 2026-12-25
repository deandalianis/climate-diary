# Methodology: from station years to country series

Status: **accepted** on 2026-12-03 (CLIMATEDIARY-7); see "Decision" at the end.

This note fixes how Climate Diary turns station-year values into the yearly,
decadal and trend values it shows per country, and what the site says about them. It
is the base for the site's Methodology page. The research behind it is in
[the methods survey](../research/2026-12-03-country-series-methods.md) and
[the three-country test](../research/2026-12-03-country-series-comparison.md).

## The problem

GSOY gives one value per station, per year and per measurement. A country has a
handful to thousands of stations, which open, close, move and change instruments.
Two shortcuts give wrong answers:

- showing one station as the country (the 2023 site, review finding F1);
- averaging the raw values of whichever stations report in a year (F2). In the test,
  this understated Greece's warming since 1971 by a fifth and produced a series with no
  relation to the reference for Argentina, because the mix of warm and cold stations
  changes from year to year.

Every group that publishes regional climate series solves this the same way in
outline: turn each station into **departures from its own normal** (anomalies),
average those over **areas** rather than over stations, and **hide** years without
enough data. The choices below are the simplest version of that which held up in
the test.

```mermaid
flowchart TD
  A["GSOY station-years<br/>(value + attributes)"] --> B["Quality rules<br/>drop implausible values<br/>and some sources<br/>(GSOY already drops<br/>incomplete years)"]
  B --> C["Station normal<br/>least-squares offset,<br/>reported against 1991–2020"]
  C --> D["Station anomaly<br/>value − normal<br/>(precipitation: value ÷ normal)"]
  D --> E["2.5° grid boxes<br/>mean of the anomalies<br/>of stations in the box"]
  E --> F["Country-year<br/>boxes weighted by area<br/>(cos latitude)"]
  F --> G{"Coverage rule met?"}
  G -- yes --> H["Shown: yearly value,<br/>station and box counts,<br/>uncertainty band"]
  G -- no --> I["Not shown on the site<br/>(kept in downloads, marked)"]
  H --> J["Decadal means and<br/>trend per decade with interval"]
```

## Rules for every measurement

### Which station-years count

- **GSOY's own completeness rules are kept.** GSOY sets a month missing when more than
  5 days, or more than 3 days in a row, are missing or flagged, and sets the annual
  value missing when any month is missing (GSOY readme; GSOM documentation). So an
  annual value that exists is already complete for means and extremes.
- **No quality flags or day counts to filter on.** GSOY's yearly attributes hold only
  the GHCN-Daily source code, a trace flag and the date of an extreme; they carry no
  quality flag and no days-missing count, although the GSOY readme describes one
  ([the GSOY archive research](../research/gsoy-archive.md), measured on all 86,215
  station files). Daily values that fail GHCN-Daily quality control are removed by
  NCEI before the monthly values are computed, so flagged data never reach a yearly
  value.
- **Days missing are accepted, not corrected.** GSOY's monthly rule lets up to 5 days
  per month be missing, so an annual day count, degree-day total or precipitation
  total can rest on up to 60 missing days, and GSOY does not say how many. These
  totals are used as published, not scaled to a full year, and can be low where a
  station has gaps; the Methodology page says so. Means are less affected: a mean of
  the days observed is not pushed one way by the days missing, though an extreme can
  fall on a missing day. A stricter rule (drop a station-year with more than 15 missing days, the
  ETCCDI default for annual indices, and scale counts to a full year, as WMO does for
  normals of count variables) needs the monthly days-missing counts of GSOM, NOAA's
  monthly product. NCEI documents those counts but they have not been checked yet;
  adding GSOM is a later step, not part of the first release.
- **Implausible values are dropped**, by bounds per measurement kept in a data file
  ([quality rules](quality-rules.md)). GSOY also contains yearly precipitation totals
  of 0.0 at wet stations (for example a Texas airport in 2021): a total of 0.0, with
  or without the trace flag, is dropped where the median of the station's other totals
  above zero that pass the other rules, from at least 3 years, is over 100 mm. The
  wettest day and the precipitation day counts of that station-year are dropped with
  it. So are those of a year whose rain fell on a normal number of days but in amounts
  recorded several times too small, which looks like a drought in the total
  ([how it is told from one](quality-rules.md#precipitation-amounts-recorded-too-small)).
  A few years whose daily values prove an error are kept in a
  [list](quality-rules.md#totals-that-only-the-neighbours-show-to-be-wrong) and dropped;
  stations are not judged by their neighbours.
- **The current year is not used** for counts that have no completeness rule (days
  with thunder or fog), because GSOY publishes partial-year values for them.
- **Source code `S`** (values derived from synoptic reports, which the GSOY readme
  tells users to treat with caution, especially for precipitation): kept for
  temperature, dropped for precipitation totals and precipitation day counts.
- **Assignment to a country** is by station coordinates (CLIMATEDIARY-6, rule in
  [boundaries](../research/boundaries.md)): inside a country, else the nearest one,
  flagged offshore beyond 25 km, with sign errors in the coordinates corrected when the
  station ID's country proves them. A station without coordinates is not used.

### Station normals and anomalies

- **Results are shown against 1991–2020**, the current WMO standard normal and the
  period NOAA and Copernicus use. The site says so on every chart, and the downloads
  give the 1991–2020 country normal so users can convert to absolute values or to
  another base period.
- **Each station's normal is fitted, not read off the base period.** The pipeline fits
  every station-year in a country as *station normal + year effect* by least squares
  (alternating means until it settles), then shifts the result so the country's
  1991–2020 mean is zero. This is the idea behind Berkeley Earth's baselines and the
  reference-station method of GISTEMP, without the spatial statistics. It keeps
  stations whose records stop before 2020 or start after 1991, which a fixed-period
  normal throws away: in the test, a fixed 1991–2020 normal with 20 of 30 years
  required kept no Argentine or Chadian station at all, and the fitted normals
  matched the reference as well or better wherever stations overlapped.
- **A station needs at least 10 valid years, overlapping other stations, to take
  part**, so its normal is estimated from enough data.
- **A gap of 10 or more years splits a station** into two records with separate
  normals (a simplified form of Berkeley Earth's "scalpel"): a long gap usually means
  the station changed, and the split stops that change from leaking into the trend.
- **Readers can choose another reference period** on the map and the country pages
  ([reference period](reference-period.md)). The browser re-bases each published series
  on its own mean over the chosen years: it subtracts that mean from a difference, or
  divides a share of the normal by it (× 100). This needs values in at least 70 % of the
  chosen years and a period of at least 20 years; it moves each series' zero line only,
  never the order of its years or the trend of a difference.

### From stations to a country

- Station anomalies are averaged in **2.5° × 2.5° grid boxes** (a box is about
  280 km × 280 km at the equator). Each box with at least one station that year counts
  once.
- Boxes are combined into the country value with **area weights (cos latitude)**,
  restricted to the boxes that lie at least partly in the country. A box on a border
  is weighted by the share of its area inside the country.
- **Why boxes and not a plain mean:** a plain mean over stations lets the
  densest region speak for the whole country (a capital city's dozen stations against
  one in the desert). Boxes are the CRUTEM and NOAA approach and cost one more group-by
  in Polars. Kriging (Berkeley Earth) or distance-weighted interpolation (GISTEMP,
  CRU TS) would fill empty areas from neighbours, including across borders, but they
  are far more work to build and explain, and they invent values where we have none.

### When a country-year is shown

A country-year is shown only when **both** hold:

1. stations report in **at least half of the country's grid boxes**, counting only
   boxes that ever had a station; and
2. at least **3 stations** report, or **1 station** for a country whose area fits in
   two grid boxes (about 150,000 km² at mid-latitudes).

Years that fail are kept in the downloads with `shown = false` and the reason, and
appear on the site as gaps, never as interpolated values. A country with fewer than
**30 shown years** gets no country page series; the map shows it as "not enough
data" and the country page lists its stations instead.

### What the site shows next to every value

- The number of **stations** and **grid boxes** behind each year, as a small bar under
  every chart and in every tooltip.
- An **uncertainty band**: the 95 % range of the country value when stations are
  resampled (bootstrap over stations, 200 resamples). It shows how much the value
  depends on which stations happen to report. It does not cover measurement changes at
  stations, which nobody can see in annual data; the Methodology page says so.
- The **data source and version** (the manifest, decision 2 of the architecture).

## Measurement by measurement

| Measurement (GSOY) | Shown as | Station anomaly | Combined | Notes |
|---|---|---|---|---|
| Mean, maximum and minimum temperature (TAVG, TMAX, TMIN) | Anomaly (°C) as the headline; absolute value (country normal + anomaly) on the country page and in downloads | value − station normal | grid boxes, area weights | GSOY's TAVG is (TMAX + TMIN) ÷ 2 of the monthly means, not a 24-hour mean. |
| Highest and lowest temperature of the year (EMXT, EMNT) | Anomaly of the yearly extreme (°C), averaged over the country; separately, the country's record value with its station and date as a fact, not a series | value − station normal | grid boxes, area weights | The highest reading in a country grows with the number of stations, so the country maximum is never a trend series. |
| Precipitation total (PRCP) | Percent of normal as the headline; absolute (mm) = country normal × ratio, on the country page and in downloads | value ÷ station normal (normal fitted on ratios) | grid boxes, area weights | Ratios rather than differences, so that a wet and a dry station weigh the same. Rain varies over much shorter distances than temperature, so the box rule matters more here. |
| Snowfall (SNOW) | Station pages only | — | not combined | Recorded at too few stations outside North America to stand for a country. |
| Wettest day (EMXP) | Percent of normal, like PRCP | value ÷ station normal | grid boxes | |
| Day counts (DX90, DX70, DX32, DT32, DT00, DP01, DP10, DP1X) | Days per year: anomaly in days as the headline, absolute days in downloads | count − station normal (not scaled; see "Days missing") | grid boxes, area weights | US thresholds (90 °F, 70 °F, 32 °F, 0 °F, 0.01 in, 0.1 in, 1 in) shown in both units. They are not the international ETCCDI indices; the page says so. A country where a threshold is never reached (DT00 in the tropics) shows "not applicable" rather than a flat zero line; so does one where it is reached on over 350 days a year (DX70 in the tropics), whose count can only fall, by missing days. |
| Frost-free days in a row around summer (from the dates of FZF5 and FZF0) | As the day counts | count − station normal | grid boxes, area weights | Counted within a year from midwinter to midwinter, so a year without a freeze has a value; not shown where most years have none on a side ([frost-free season](frost-free-season.md)). |
| Heating and cooling degree days (HTDD, CLDD) | Absolute (degree days, base 18.3 °C) and anomaly | count − station normal | grid boxes | GSOY sums heating degree days July–June in the northern hemisphere; the site labels the year accordingly. |

## Decades and trends

- **Decadal value**: the mean of a decade's shown years (1991–2000 style, as the site
  already uses decades), given only when at least **7 of the 10 years** are shown,
  the 75 % rule Berkeley Earth uses for its moving averages.
- **Trend**: ordinary least squares on the shown years, reported as a **rate per
  decade** with a **95 % confidence interval** widened for year-to-year persistence
  (lag-1 autocorrelation, effective sample size as in Santer et al. 2000). The IPCC's
  sixth assessment uses the same method with a 90 % interval; 95 % is the convention
  most readers know, and the site states which it uses. Two periods are computed for
  every country and measurement:
  - **since 1971** (the headline, the same window for every country so the map is
    comparable), and
  - **the whole shown record**.

  A trend is given only when the window has shown years in its **first and last
  decade** and at least **70 % of its years** shown (the IPCC AR6 rule for trend maps),
  and at least 30 shown years; otherwise the site says "not enough data" instead of a
  number.
- **Change between two normals**: the country page also gives the difference between
  the 1991–2020 and 1961–1990 means, when both periods meet the 70 % rule. It needs no
  statistics to read and is how the IPCC states long-term warming.
- **Plain-language wording** comes from the interval: if it excludes zero, "warmed by
  about 0.4 °C per decade (0.3 to 0.5)"; if it includes zero, "no clear trend".
- **A robust check**: the pipeline also computes the Theil–Sen slope. It is published
  in the downloads, not on the site; a large gap between the two flags a series for
  review.
- **Shape of the curve**: charts draw a smoothed line (LOWESS, span about 20 years) to
  show how change sped up or slowed down. It is labelled as a guide for the eye and no
  number is read from it.
- **No automatic break points or polynomial degrees.** The 2023 `trend_fix` branch
  ([recorded here](../research/2026-12-03-trend-fix-branch.md)) chose a polynomial
  degree 1–5 by a mix of AIC and BIC. The test found this stable on
  a long, dense series, but on a short or gappy one the chosen shape, the break year and
  the recent slope changed with every year added (Chad: the slope after the "best"
  break swung from +0.73 to −0.18 °C per decade between 2010 and 2020), and polynomial
  ends moved by half a degree. The literature says the same: AIC overestimates the
  number of changes and ignoring autocorrelation creates false ones, mostly near the
  ends of a series (Beaulieu and Killick 2018), and choosing the most striking model or
  period after looking at the data is a hidden multiple test (Rahmstorf, Foster and
  Cahill 2017). The site's
  headline numbers must not change shape from one data release to the next, so
  breaks are left to the smoothed line and to the reader. Of that branch, only the idea of
  computing each country's trend once in the pipeline, rather than in every chart query,
  was kept; its degree choice, its scores and its curve were not.
- How the pipeline computes all this, the span and gap rules of the smoothed line
  included, and the tables it writes, is in [decadal values and trends](country-trends.md).

The change since a reader's birth compares two ten-year means under the same 7-of-10 rule,
with an interval of its own ([weather in your lifetime](lifetime.md)). For a town it uses the
yearly values of one weather station near it, not adjusted for moves or new instruments
([which station](lifetime.md#which-station)).

## When two sources give the same measurement

The architecture (decision 8) allows several sources per measurement. The rule
puts accuracy first:

- **For mean temperature, a homogenised station source is primary once the pipeline
  has it.** NOAA's GHCN-Monthly version 4, adjusted (stations corrected for moves,
  instrument and observing-time changes by NOAA's pairwise algorithm; NCEI states no
  licence and asks for a citation), goes through exactly the same steps as GSOY
  (normals, anomalies, boxes, coverage, trends). It passed the three-country comparison
  ([results](../research/2026-12-03-country-series-comparison.md)) and is primary for
  mean temperature; GSOY's mean temperature is the comparison line. The licences of data
  inside both are CLIMATEDIARY-52. Which months and
  years of it count is in [the GHCN-Monthly adapter](ghcnm.md). The test showed that
  unadjusted station changes, not the averaging, cause the largest errors (Argentina).
- **Where the primary station source has fewer than 30 shown years and the next one has
  at least 30**, the next one is shown, under its own name, with the reason the primary
  one is missing. The order of station sources per measurement is data
  (`pipeline/src/climate_diary/station_choice.json`).
- **For every other measurement**, the GSOY series computed here is primary wherever it
  meets the coverage rule. No homogenised station source exists for maximum and minimum
  temperature, extremes, day counts or precipitation at this scale.
- **A second source is shown as a comparison line** on the same chart, re-zeroed to
  1991–2020, labelled with its name and method (for example "ERA5 reanalysis,
  Copernicus", which CLIMATEDIARY-42 added; see below). It never replaces our value
  silently.
- **Where our series fails the coverage rule and a gridded source covers the country**,
  the site may show the gridded source alone, clearly labelled as that source, and
  explain why ours is missing.
- **Both are always in the downloads**, each with its source and licence. So every
  source the site shows or publishes must have a licence that lets anyone reuse our
  outputs, commercial use included (see the licence table in
  [the datasets research](../research/datasets.md)). The exceptions are the station
  values inside GSOY and GHCN-Monthly under "Station sources and their terms".
- **Berkeley Earth is a check, not a published source.** Its data is CC BY-NC 4.0
  (non-commercial only), which would carry over to our outputs. The pipeline may
  read Berkeley Earth's country series during its own checks, and the Methodology
  page may describe the result in words, but its values are not shown on the site or
  put in the downloads.
- The pipeline compares our trend with a reference (Berkeley Earth for its checks,
  the published comparison source on the site) for every country where both exist,
  and lists countries where the two differ by more than the sum of their intervals.
  Those are the places where unhomogenised station data is most likely wrong; the
  list of country names is published, without Berkeley Earth's values.

### Station sources and their terms

GSOY merges the values of about thirty suppliers, named by each value's source flag; their
terms are in [the station source research](../research/station-source-terms.md).

| GSOY values | Published |
|---|---|
| ECA&D (`E`), and synoptic summaries (`S`, `2`) of stations outside the United States | Yes, with every output that holds them or is computed from them in separate files under their own terms (non-commercial research and education only, with the supplier's citation), never mixed into files anyone may reuse |
| Sources whose open terms were read, and United States government data | Yes, with the supplier's credit |
| Sources with no terms found | Yes, on NOAA's statement that GHCN-Daily has no restrictions; the supplier is named and the site says its own terms were not found |

GHCN-Monthly's values follow the same rules by their own source flags, 91 collections
whose terms are in [the GHCN-Monthly source research](../research/ghcnm-source-terms.md)
(CLIMATEDIARY-68; Dean, 2026-12-03):

| GHCN-Monthly values | Published |
|---|---|
| ECA&D (`E`) and its monthly series (`k`), HadISD (`]`), HISTALP (`h`), SACA&D (`:`), and synoptic summaries (`S`) of stations outside the United States | Yes, in the separate files too ([published outputs](published-outputs.md), "Restricted values"), each under its own terms, HadISD's with its statement of usage, also at stations in the United States |
| Collections with open terms, United States government data and WMO climate reports | Yes, with the supplier's credit |
| Australia (`a`, probably open) and the 50 collections whose own terms were not found | Yes, on NCEI's distribution of GHCN-Monthly; the suppliers are named and said to have no terms found. This rests on less than for GSOY: NOAA's "no restrictions" sentence is about GHCN-Daily |

No value is removed from the site or the downloads. Some of the restricted terms allow
non-commercial research only, and nothing read says whether a free public site is that.

### Mean temperature from ERA5

ERA5, the Copernicus reanalysis, is averaged over each country's shape (every 0.25° cell
weighted by its area inside the country; [gridded temperature](gridded-temperature.md)).
It is yearly mean temperature from 1950 for every country. It is a model reconstruction
constrained by observations, not a measurement, and it is not homogenised station data,
so it does not take the place of the station series where that series stands up.

**Which series the site shows**, for mean temperature:

| The station series of a country | Headline series on the country page and map | ERA5 |
|---|---|---|
| Has a country page series (at least 30 shown years and a 1991–2020 baseline) | The station series | A comparison line on the same chart |
| Has none (too few stations, or no 1991–2020 baseline) | ERA5, labelled as ERA5 | The only line; the station years that exist are listed with the stations |

- The station series' hidden years stay gaps. ERA5 never fills a gap in the station line;
  it runs alongside as its own line.
- A trend, a decade mean or a "change between two normals" is taken from one series,
  never from a mix of the two.
- The ERA5 anomalies, decades and trends the site shows come from the pipeline, like every
  other number, by the same method and window as the station series
  ([decadal values and trends](country-trends.md#the-era5-series)).
- Both series are anomalies against their own 1991–2020 mean. Absolute values are not
  mixed: ERA5 is the mean over the whole country's area, the stations are where people
  measure, usually lower and nearer the coast.

**How visitors can tell which they see:**

- Every chart has a legend naming each line: "Weather stations (NOAA GHCN-Monthly)" (or
  "(NOAA GSOY)", for the GSOY line) and "ERA5 reanalysis (Copernicus, via the World
  Bank)". The ERA5 line is dashed and in its own colour.
- Where ERA5 is the headline, the chart title and every number taken from it say so
  ("ERA5 reanalysis"), with one sentence why: "The weather station records here do not make
  a country series; this is the ERA5 reanalysis, a model reconstruction of the weather
  from observations."
- On the map, a country whose value comes from ERA5 is drawn with a pattern of dots, and
  the legend explains it. Tooltips name the source. In the value view, where the
  map has no number for ERA5, the legend and the tooltip say that it holds only anomalies
  for it.
- Where the two trends since 1971 differ by more than the half widths of their intervals
  added together, the country page says so next to the trend.

**Maximum and minimum temperature** follow the same rules, except on small islands, where ERA5 has
the air over the sea: where its mean maximum is less than 3 °C above its mean minimum, neither is
used. Micronesia and Polynesia, made of such islands, have none either. They are less certain than the mean, most of all in the tropics, and do not tell whether
days or nights warm faster. **Precipitation** from ERA5 is only a comparison line beside a country's
station series, with how closely it follows the stations: its trend is clearly wrong in many
countries, so it never stands in and has no trend. The evidence is in
[more from ERA5](era5-measurements.md).

**How the two compare** (the run of 3 December 2026: GHCN-Monthly 4.0.1.20261202, GSOY
archive of 28 November 2026, ERA5 1950–2025), for the reference countries. The station
series is each country's headline one, GHCN-Monthly for all three. Years compared are those
where both have a value, shown or not, each series with its own mean over them removed;
trends are since 1971, ending in the last year shown anywhere by the station source (2025),
as in "Decades and trends":

| Country | Years compared | Correlation | RMS difference (°C) | Trend since 1971, stations (°C/decade) | Trend since 1971, ERA5 (°C/decade) |
|---|---|---|---|---|---|
| Greece | 76 (1950–2025) | 0.98 | 0.13 | +0.39 (+0.31 to +0.46) | +0.35 (+0.28 to +0.43) |
| Argentina | 76 (1950–2025) | 0.95 | 0.14 | +0.18 (+0.12 to +0.23) | +0.20 (+0.14 to +0.25) |
| Chad | 29 (1950–1978) | 0.71 | 0.32 | not enough data | +0.35 (+0.28 to +0.42) |

ERA5 follows the stations closely where they are many (Greece, Argentina), and gives Chad a
trend its stations cannot; over its window to 2025, each ERA5 trend is within the two
intervals of Berkeley Earth's for 1971–2020 (above). Over all 224 countries where both have
at least 10 years in common (GSOY standing in for four), the median correlation is 0.91 and
the median RMS difference 0.24 °C (0.95 and 0.21 °C over the shown years of the 126
countries with at least 10 of them). The pipeline writes these numbers for every such
country (`cckp_era5-comparison.json`). The published set carries the reference countries'
rows ([published outputs](published-outputs.md#comparison-era5json)), and the
Methodology page shows the table of the set it was built from.

## Projections at global warming levels

Beside the CMIP6 scenario values ([projections](projections.md)), a country's projected
temperature is also given at +1.5, +2, +3 and +4 °C of global warming above 1850–1900
([warming levels](warming-levels.md), Dean's choice in CLIMATEDIARY-56). From the World
Bank's per-model yearly grids, for each model and scenario: the first 20 years in which
the model's global mean is at least the level less 0.85 °C above its own 1995–2014 (the
observed warming from 1850–1900 to 1995–2014); the country's mean over those years less
its 1995–2014 mean; that change averaged over the scenarios that reach the level, so each
model counts once; then the 10th percentile, median and 90th percentile across models
(at least 10). The country's offset from 1995–2014 to 1991–2020 is the one its scenario
values take. The years in which models reach a level are not shown as dates: they depend
on the scenario and on each model's sensitivity, which the scenario values answer better.

## The world

The `WLD` entry gives the world's series of each mapped climate measurement, so not of the
[CO2 emissions](co2-emissions.md) or the [fires](fires.md)
([world series](world-series.md), Dean's choice in CLIMATEDIARY-87):

- **Mean, maximum and minimum temperature** from ERA5: every country's ERA5 mean weighted by its land area, which
  is every land cell weighted by its area inside a country, Antarctica included. It is the
  world's land, not land and ocean, and gets decades and trends like any ERA5 series.
- **Every other mapped climate measurement**: the mean of the shown anomalies of the countries the map
  colours, weighted by land area, re-based on its own 1991–2020 mean like a country's. A year
  is shown only when those countries cover at least 25 % of the world's land; the share is
  published with it, and the site calls it "countries with records". On GSOY data they cover at
  most 43.5 % of the land (about 21 % in 2024), so the series leans on North America, Europe and
  Australia, and the site says what it stands on.

## World regions and comparisons

The regions are the 22 finest and 5 continental regions of the UN M49 standard. Their series are
made as the world's are, but a year of a mean of countries is shown only when those cover at
least half of the region's land, the rule a country's year meets with its grid boxes.

Two trends are compared only from the same kind of source: ERA5 for mean,
maximum and minimum temperature, station series for the rest. The comparison is the trend of the yearly *difference* over the years both
have, with its 95 % interval, never two intervals held side by side. The ranking of countries by
ERA5 warming gives each a range of places from such tests between all pairs. Reasons, limits and
the exact rules are in [comparing countries, regions and the world](compare.md).

## What we do not do, and say so

- **No homogenisation.** GSOY is built from GHCN-Daily, which is quality-controlled
  but not adjusted for station moves, new instruments or changed observing times
  (the GSOY readme states it does not include GHCN-Monthly's bias-corrected data).
  Proper adjustment (NOAA's pairwise algorithm, Berkeley Earth's scalpel and
  weighting) needs monthly or daily data and many neighbours; with annual values it
  is not feasible here. The gap-split rule, the coverage rule, the comparison with a
  homogenised reference and the published station counts are the mitigations. For
  mean temperature, the adjusted GHCN-Monthly source (above) removes most of the
  problem without changing this method.
- **No filling of empty areas or years.** A missing year is a gap.
- **No urban-heat adjustment.**

## How the test came out

On a three-country test against Berkeley Earth (details in
[the comparison](../research/2026-12-03-country-series-comparison.md)), rebuilt from
GHCN-Daily because NOAA's GSOY servers were down:

| Country | Kind | Years compared | Correlation | RMS difference (°C) | Trend 1971–2020, ours vs Berkeley (°C/decade) |
|---|---|---|---|---|---|
| Greece | small, well observed | 66 | 0.99 | 0.08 | +0.39 ± 0.07 vs +0.36 ± 0.07 |
| Argentina | large, network break in 2004 | 57 | 0.68–0.90 | 0.29–0.43 | +0.04 ± 0.08 vs +0.15 ± 0.06 |
| Chad | sparse | 23 | 0.89 | 0.17 | +0.25 ± 0.21 vs +0.24 ± 0.06 (one or two stations; would not be shown) |

The method reproduces a homogenised reference where stations are many and stable,
and drifts where the network changes, which is what the coverage rules and the
published comparison exist to catch. Argentina is the case to watch when the
pipeline first runs on real GSOY data.

## Options considered

| Choice | Recommended | Main alternatives | Why not the alternative |
|---|---|---|---|
| Base period | 1991–2020 for display | 1961–1990 (CRUTEM, WMO's fixed reference), 1951–1980 (GISTEMP, Berkeley) | Older periods make every recent value look warm and are not what national services publish today; the downloads let anyone re-base. |
| Station normal | Least-squares offsets | Fixed-period normal with ≥ 24 of 30 years (WMO) or ≥ 14 (CRUTEM) | Throws away stations that miss the base period; in the test it lost every station in Argentina and Chad. |
| Combining | 2.5° boxes, area weights | Plain mean of station anomalies; 5° boxes (CRUTEM); kriging (Berkeley) | Plain mean over-weights dense areas; 5° boxes are coarser than many countries; kriging is a research project of its own. |
| Coverage | Half the boxes and 3 stations | Fixed station minimum only | Station counts alone let a cluster in one corner stand for a whole country. |
| Trend | OLS, AR(1)-adjusted 95 % interval, since 1971 and full record, AR6 coverage rule | Theil–Sen as the headline; IPCC's 90 % interval; break points by AIC/BIC | Theil–Sen is harder to explain and gives the same answer on these series; 90 % is fine but 95 % is what readers expect; automatic breaks are unstable (above). |
| Precipitation | Percent of normal | Anomaly in mm | mm anomalies let wet regions dominate the average. |
| Primary source for mean temperature | GHCN-Monthly v4 adjusted, once added and tested; GSOY until then | GSOY (unadjusted) always; Berkeley Earth country series | Unadjusted data was the largest error in the test; Berkeley Earth is CC BY-NC, so it is used only for checks. |

## Decision

- 2026-12-03, CLIMATEDIARY-7: Dean asked for the choices that give the most
  accurate result. Accepted as recommended in every row of "Options considered"
  (fitted station normals, 2.5° boxes with area weights, the coverage rule, percent
  of normal for precipitation, OLS trends with a 95 % interval adjusted for
  persistence, no automatic break points). Changed from the proposal, for accuracy:
  a homogenised source (GHCN-Monthly v4 adjusted) becomes primary for mean
  temperature once it is added and has passed the three-country comparison; until
  then GSOY is primary and Berkeley Earth is a comparison line.
- 2026-12-03, CLIMATEDIARY-7: corrected after Dean's approval. Berkeley Earth's
  non-commercial licence rules it out of anything the site shows or publishes (as
  [the datasets research](../research/datasets.md) found), so it is used only for
  the pipeline's checks. The comparison line on the site comes from ERA5 once
  CLIMATEDIARY-42 adds it.

- 2026-12-03, CLIMATEDIARY-5: the station-year rules were corrected after the GSOY
  archive was measured. GSOY's yearly files have no quality flags and no days-missing
  counts, so the rules that relied on them (drop on a `Q` flag; drop above 15 missing
  days and scale counts) were removed. Day counts, degree days and precipitation
  totals are used as published, with the possible low bias stated, and implausible
  values and partial current-year counts are dropped. Adding GSOM to apply the
  stricter rule was considered and deferred: the headline measures (mean temperature
  and precipitation) do not need it, it would add a second large download and parser,
  and its days-missing counts could not be checked while NCEI's servers were down.

- 2026-12-03, CLIMATEDIARY-15: Dean decided which zero precipitation totals are
  implausible: every 0.0 total, not only with the trace flag, at a station normally
  above 100 mm, together with that year's wettest day and precipitation day counts.

- 2026-12-03, CLIMATEDIARY-16: Dean settled what this note left open
  ([country yearly series](country-yearly-series.md)). The one-station rule applies to
  countries of at most 150,000 km². A series is re-zeroed to 1991–2020 only when at least
  21 of those 30 years meet the coverage rule; otherwise it is not shown. Every
  country-year gets the bootstrap band (stations resampled, normals held fixed), as the
  spread of the resamples put around the estimate (none from a single station). Values of
  counts and totals are floored at zero. A series with no 1991–2020 value keeps its
  values but has no anomaly. For precipitation the station normals are fitted by
  alternating means of ratios, not least squares. The three
  reference countries are checked on a saved GSOY sample against the Berkeley Earth trends
  above, within the sum of the two intervals. On the first real GSOY run Greece gives
  +0.35 ± 0.07 °C per decade for 1971–2020 against Berkeley Earth's +0.36 ± 0.07; GSOY has
  no mean temperature for Argentina in 2004–2024 or for Chad after 1977, so neither has a
  1991–2020 baseline and neither is shown.

- 2026-12-03, CLIMATEDIARY-17: Dean settled what this note left open
  ([decadal values and trends](country-trends.md)). The "since 1971" window ends in the same
  year for every country, the last year shown anywhere for the measurement. The lag-1
  autocorrelation pairs only years exactly one apart, not years either side of a gap. Only the
  GSOY country series get decades and trends (the ERA5 series too since CLIMATEDIARY-57; the
  CO2 and sea ice series still do not). The LOWESS line is left to CLIMATEDIARY-53.
- 2026-12-03, CLIMATEDIARY-42: mean temperature from ERA5 added
  ([gridded temperature](gridded-temperature.md)), from the World Bank's public copy of
  the ERA5 grid (Dean's choice; no account needed), with the rules for when the site
  shows it and how it is labelled ("Mean temperature from ERA5"). Decades and trends of the
  ERA5 series, beyond the comparison, are CLIMATEDIARY-57.
- 2026-12-03, CLIMATEDIARY-57: the ERA5 series get 1991–2020 anomalies, decades, normals and
  trends by the station series' method; their "since 1971" window ends in the same year as
  the station trends.
- 2026-12-03, CLIMATEDIARY-52: Dean decided what to do with GSOY's station sources
  ("Station sources and their terms"): values from ECA&D and non-US synoptic summaries are
  published in separate files under their own non-commercial terms, an exception to the
  reuse rule, and sources with no terms found are published and said to be so.
- 2026-12-03, CLIMATEDIARY-49: Dean decided that GHCN-Monthly's files are not offered for
  commercial use until the terms of its unchecked collections are read (CLIMATEDIARY-68),
  since some, such as SACA&D, are for non-commercial research only.
- 2026-12-03, CLIMATEDIARY-53: Dean settled the smoothed line
  ([decadal values and trends](country-trends.md)): a span of 20 calendar years, kept at
  the ends by reaching further inwards; gaps of up to 5 years bridged, no line for a stretch
  of under 10 shown years; no robustness iterations. The ERA5 series get the line too.
- 2026-12-03, CLIMATEDIARY-51: GHCN-Monthly v4 adjusted passed the three-country
  comparison and is primary for mean temperature, with GSOY as the comparison line; it
  gets decades and trends like GSOY. Dean decided that where only GSOY has 30 or more
  shown years (Guatemala, Palau, North Korea and the US Virgin Islands on that day's
  data) the country shows GSOY, labelled, with the reason. Dean also decided to leave
  out its ocean weather ships and buoys ([the adapter](ghcnm.md)).
- 2026-12-03, CLIMATEDIARY-51: Dean decided that the CLIMATEDIARY-52 rule for ECA&D values
  applies to GHCN-Monthly too.
- 2026-12-03, CLIMATEDIARY-64: the ERA5 "since 1971" window ends with the trends of the
  primary station source (GHCN-Monthly), and projections take their offset from each
  country's headline series.
- 2026-12-03, CLIMATEDIARY-77: where a country's station series has fewer than 14 shown
  years in 1995–2014, its projections take their offset from ERA5 (Albania on that day's
  data).

- 2026-12-03, CLIMATEDIARY-68: Dean decided that GHCN-Monthly's values flagged `k` `]` `h`
  `:` are kept and published as ECA&D's are, in the files marked restricted, and that `a`
  and the collections whose terms were not found are published on NCEI's distribution
  ("Station sources and their terms"; applied in CLIMATEDIARY-80).
- 2026-12-03, CLIMATEDIARY-87: Dean decided the world's series ("The world"): mean
  temperature from ERA5 over all land, Antarctica included; the other mapped measurements as a
  land-area-weighted mean of the countries with records, shown where they cover at least 25 %
  of the world's land. More ERA5 measurements, to replace those means, are CLIMATEDIARY-94.
- 2026-12-24, CLIMATEDIARY-37: series for the UN M49 regions, shown from half of their land,
  and comparisons by the trend of the difference ("World regions and comparisons").
- 2026-12-24, CLIMATEDIARY-94: ERA5's maximum and minimum temperature are used as its mean
  temperature is, small islands left out, also for the world and its regions; its precipitation
  only as a comparison line without a trend ([more from ERA5](era5-measurements.md)).
- 2026-12-24, CLIMATEDIARY-143: precipitation years whose amounts were recorded several times
  too small are dropped ([quality rules](quality-rules.md#precipitation-amounts-recorded-too-small)).
- 2026-12-25, CLIMATEDIARY-146: no rule compares a station with its neighbours; the precipitation
  of seven stations' proven wrong years is dropped by a list
  ([quality rules](quality-rules.md#totals-that-only-the-neighbours-show-to-be-wrong)).
- 2026-12-25, CLIMATEDIARY-141: precipitation of the world, of regions with enough rain gauges and
  of every comparison is from GPCC, 1951–2019, never joined to a station series
  ([GPCC precipitation](gpcc-precipitation.md)).
- 2026-12-25, CLIMATEDIARY-151: Sonnblick's precipitation of 1986 and 1996–2001 is dropped, as it
  holds another gauge's values
  ([quality rules](quality-rules.md#sonnblick-frontera-amatenango-and-yigo)).

Later changes are added here with their date and work item.

## Sources

See the reference list in [the methods survey](../research/2026-12-03-country-series-methods.md).
The main ones for this note:

- NOAA NCEI, *Global Summary of the Year (GSOY) readme* and *Global Summary of the Month
  documentation*.
- WMO (2017), *WMO Guidelines on the Calculation of Climate Normals*, WMO-No. 1203.
- Rohde, R. et al. (2013), "Berkeley Earth Temperature Averaging Process",
  *Geoinformatics & Geostatistics: An Overview* 1:2.
- Hansen, J. and Lebedeff, S. (1987), "Global trends of measured surface air
  temperature", *J. Geophys. Res.* 92, 13345–13372.
- Osborn, T. J. et al. (2021), "Land surface air temperature variations across the
  globe updated to 2019: the CRUTEM5 data set", *J. Geophys. Res. Atmos.* 126.
- Menne, M. J. and Williams, C. N. (2009), "Homogenization of temperature series via
  pairwise comparisons", *J. Climate* 22, 1700–1717.
- Santer, B. D. et al. (2000), "Statistical significance of trends and trend
  differences in layer-average atmospheric temperature time series",
  *J. Geophys. Res.* 105, 7337–7356.
- Berkeley Earth country series, `Regional/TAVG/<country>-TAVG-Trend.txt`.
- Beaulieu, C. and Killick, R. (2018), "Distinguishing trends and shifts from memory in
  climate data", *J. Climate* 31, 9519–9543.
- Rahmstorf, S., Foster, G. and Cahill, N. (2017), "Global temperature evolution: recent
  trends and some pitfalls", *Environ. Res. Lett.* 12, 054001.
- IPCC (2021), AR6 WGI Chapter 2 and its supplementary material (trend method).
- Zhang, X. et al. (2011), "Indices for monitoring changes in extremes based on daily
  temperature and precipitation data", *WIREs Clim. Change* 2, 851–870; and Dunn, R. J. H.
  et al. (2020), "HadEX3", *J. Geophys. Res. Atmos.* 125, e2019JD032263.
- Harris, I. et al. (2020), "Version 4 of the CRU TS monthly high-resolution gridded
  multivariate climate dataset", *Sci. Data* 7, 109 (percent anomalies for
  precipitation).
