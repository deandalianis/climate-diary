# The world's series of the mapped measurements

Design for CLIMATEDIARY-87, decided by Dean on 2026-12-03. The night globe
([visual design](visual-design.md), "The timeline") draws the map's time slider as stripes
of the world's series of the chosen measurement when no country is selected. Until this
item, the `WLD` entry of the output set held only CO2 and sea ice. This note fixes how a
world series of each mapped measurement is made and published. The general method is in
[the methodology](methodology.md#the-world).

## What the station series can and cannot cover

Measured on the run of 3 December 2026 (GSOY archive of 28 November, ERA5 1950–2025):

- The countries with a GSOY series on the map (at least 30 shown years) cover at most
  43.5 % of the world's land, Antarctica included, in any year, and about 21 % in 2024
  (47 % and 22 % of the land without Antarctica, the figures Dean was shown). Russia's series stops in 2018 and
  China's in 2022; Brazil, India, Argentina, Kazakhstan, Algeria, Saudi Arabia and Indonesia
  have no shown series. All 15 mapped measurements look alike.
- A mean of those countries is, in recent years, mostly the United States, Canada,
  Australia and Europe, and the countries in it change from year to year. It is the
  station-mix problem of the 2023 site (review finding F2) at world scale, softened because
  every country is an anomaly against its own 1991–2020 normal.
- ERA5 has a value for every country and every year from 1950 (all 249 boundaries), under
  CC BY 4.0, but in this pipeline only for mean temperature.

## The rule

```mermaid
flowchart TD
  M{"Measurement"} -- "mean, maximum, minimum<br/>temperature" --> E["ERA5: every country's ERA5 mean<br/>weighted by its land area<br/>(every land cell, Antarctica included)"]
  M -- "precipitation" --> P["GPCC rain gauges over all land<br/>but Antarctica, 1951–2019"]
  P --> PW["WLD, source gpcc:<br/>values, anomalies, trends,<br/>the gauged share each year"]
  M -- "every other mapped one" --> S["Shown country anomalies of the map<br/>weighted by land area"]
  E --> EW["WLD, source cckp_era5:<br/>values, anomalies, decades, trends"]
  S --> C{"Countries cover at least<br/>25 % of the world's land?"}
  C -- yes --> SW["WLD, source gsoy: anomalies,<br/>the land share each year"]
  C -- no --> G["Year not shown:<br/>too little land covered"]
```

### Mean, maximum and minimum temperature: ERA5 over all land

- Computed in the ERA5 source stage (`climate-diary cckp-era5`): each year, the sum of every
  country's mean times the area of its cells inside the country, divided by the total of
  those areas. That is the mean of every land cell of the grid weighted by its area inside a
  country, so cells on a border count once in all. A year in which any country lacks a
  complete value has no world value.
- **Antarctica is included** (Dean's choice): the world is all the land the globe shows. Left
  out, the trend since 1971 is +0.34 °C per decade instead of +0.33, and 2025 is +0.81 °C
  against 1991–2020 instead of +0.85.
- It is a row of the ERA5 country-series table under the code `WLD`, so the trends stage gives
  it 1991–2020 anomalies, decades, normals, trends and the smoothed line by the method of every
  ERA5 series ([decadal values and trends](country-trends.md#the-era5-series)).
- It is land only. The +1.5 °C of the Paris Agreement and most "global temperature" figures in
  the news are of land and ocean together, which warms more slowly; the site says "the world's
  land".

### Precipitation: GPCC rain gauges

Since CLIMATEDIARY-141 the world's precipitation is GPCC's analysis of rain gauges over all land
but Antarctica, 1951–2019 ([GPCC precipitation](gpcc-precipitation.md)). Data versions made before
it have the mean of the countries, as below, and the site labels each as what it is.

### The other mapped measurements: a mean of the countries with records

- Computed in the aggregate stage (`climate-diary aggregate`), after the country series, for
  each measurement the aggregate stage combines except those a gridded source gives
  (`world.from_gridded` in `aggregate/method.json`: mean, maximum and minimum temperature, and precipitation).
- **Which countries:** those the map colours for the measurement: at least 30 shown years, and
  not a threshold the country never reaches or reaches nearly every day, nor a [frost-free season](frost-free-season.md) that most years cut off ("not applicable"). Each takes part in its shown
  years only.
- **Weights:** each country's land area (geodesic, from the boundary file). The share of the
  world's land a year stands on is the sum of those areas over the land of every country in
  the boundary file, Antarctica included.
- **Mean:** of the country anomalies, weighted by area; then re-based on its own 1991–2020
  mean as a country's series is: minus it, or for a ratio (wettest day) divided
  by it, so percent of normal stays about 100. A series with fewer than 21 covered years in
  1991–2020 has no anomalies (`no 1991–2020 baseline`), as for a country.
- **When a year is shown:** when its countries cover at least **25 %** of the world's land
  (`world.min_land_share`); otherwise it is kept with `shown = false` and the reason
  `too little land covered`. A world region needs half of its land ([compare](compare.md)).
- **No absolute value, normal or band:** a mean of country anomalies has no value in mm or days
  that means anything, and the bootstrap band of each country does not add up to one of the
  world. `stations` and `boxes` are the sums over the countries in the mean; `coverage` is the
  land share.
- **Labelled as what it is:** "Countries with records", with the land share of its last year in
  words, on the World page and in the series file (`land_share`).
- **Terms:** a mean of country series is restricted when any country series of its source and
  measurement is ([published outputs](published-outputs.md), "Restricted values"), so on GSOY
  data, where most of Europe's series are restricted, so are these.

On the run of 3 December 2026, before precipitation moved to GPCC, the 14 measurements get world series from 1936–1940 to 2022,
except precipitation and its day counts, which end in 2018 (their countries cover 20.9 % in
2019–2022). In 2023–2025 the countries of every measurement cover 14–22 % of the world's land,
so those years are gaps.

The station-country mean is a weaker number than the ERA5 one, and the stripes say so only by
the label. Dean chose to publish it rather than leave these measurements without stripes;
where ERA5 gives the same measurement, ERA5 replaces it (below).

## Options considered

| Option | Chosen | Why or why not |
|---|---|---|
| ERA5 for mean temperature (and, since CLIMATEDIARY-94, maximum and minimum) | Yes | Complete for every country and year, open licence, and the map already shows ERA5 where stations fall short. |
| A mean of the map's countries for every measurement, mean temperature too | No | Covers under half the land and shifts as countries drop out; ERA5 does better for mean temperature. |
| A mean of the countries with records for the other measurements, labelled, years under 25 % hidden | Yes (Dean) | Gives every mapped measurement stripes; the label and the land share say what it stands on. |
| No world series for the other measurements | No | The recommendation; Dean preferred stripes with a label to a plain track. |
| A fixed set of countries (those shown in 90 % of 1971–2024) | No | Fewer countries still; the window would have to change with every new year. |
| A global land series of another group (Berkeley Earth, CRUTEM, NOAA GlobalTemp) | No | Berkeley Earth is CC BY-NC; the others are temperature only, a second method beside ours, and one more source to credit, where ERA5 is already in. |
| Average the stations' 2.5° boxes over the whole world | No | The same coverage, and the aggregate stage keeps no box values; country series are what the map shows. |
| Antarctica left out of the land | No (Dean) | Most global land series do; Dean chose to count all the land the globe shows. |

## Why precipitation is not from ERA5

CLIMATEDIARY-94 moved maximum and minimum temperature to ERA5 and tested precipitation too. ERA5's
total over all land shifts against rain gauges and shows a drying they do not, so
it is not used ([more from ERA5](era5-measurements.md#precipitation)). Rain gauges are used
instead ([GPCC precipitation](gpcc-precipitation.md)).

## Tests

`pipeline/tests/test_aggregate_world.py` (the weights, which countries and years take part,
the 25 % rule, the baseline, ratios, measurements left to ERA5), `test_cckp_era5.py` (the
area-weighted ERA5 world), `test_aggregate_run.py` and `test_publish_run.py` (the rows in the
tables, `series/WLD.json`, the terms, no `WLD` on a map); `web/tests/charts.test.ts` (the
World page's chart of a series without values).
