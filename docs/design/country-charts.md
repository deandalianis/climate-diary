# Charts on the country pages

Design for CLIMATEDIARY-23. The 2023 site showed each country's measurements in Grafana
iframes: two to eight whole Grafana apps per tab, fixed at 790 × 400 pixels, some panels in
the wrong tab (review F19, F23). The [country pages](country-pages.md) now draw every
shown series themselves, from the country's series file
([published outputs](published-outputs.md)). As everywhere on the site, every number is
the pipeline's; the site picks and formats it.

## How a chart is made

```mermaid
flowchart LR
  series["series/&lt;code&gt;.json"] --> model["Chart model<br/>lib/charts/model.ts"]
  model --> plot["Observable Plot<br/>build time, two sizes"]
  plot --> svg["SVG in the page<br/>no style element"]
  model --> text["Summary and table<br/>in the page"]
  svg --> island["Readout island<br/>reads the table"]
  text --> island
```

- **Observable Plot at build time** ([architecture](architecture.md), decision 5). Each
  chart is drawn to SVG during `astro build`, with [linkedom](https://github.com/WebReflection/linkedom)
  as the document. Plot and d3 reach the browser only when a reader chooses another
  reference period ([reference period](reference-period.md)), as a chunk loaded then, so the
  chart library adds nothing to a page as it opens. The only chart script is the readout, under 2 KB compressed. A build test fails
  if a country page's script passes 80 KB compressed.
- **Two sizes.** Every chart is drawn 520 × 240 and 380 × 260 (520 since CLIMATEDIARY-91,
  to fit one of the page's two columns; the projections chart, a full column wide, keeps
  760 × 300). The page shows the wide one, or the narrow one when the chart is narrower
  than 26rem (a container query), so the labels stay readable on a phone. Both scale to
  the width of their column.
- **No inline styles.** Plot puts a `<style>` element in each SVG, which the CSP of
  [deploy](deploy.md) would block. The build removes it, and `src/styles/chart.css` holds
  the same rules. Marks get a class (`c-line`, `c-band`, `c-decade`, …) instead of colours,
  and the stylesheet colours them.
- **The dots of a chart are one path**, each dot a stroke of no length with round ends, which
  paints the same circle (CLIMATEDIARY-144). A `<circle>` for each year made 5,000 elements
  and a fifth of the gzipped page on Germany.
- **Attribute numbers are rounded** to a tenth of a pixel. What the largest page weighs is in
  [performance](performance.md).

## What a chart shows

| Part | Drawn as | From |
|---|---|---|
| Yearly series | Line with a dot per year, in the colour of its map palette | `anomaly`, or `value` for a series without anomalies (CO2, CO2 emissions, sea ice) |
| Years not shown | A gap: the line stops and starts again | `value` is null; the table gives `reason` |
| 95 % range of a year | Light band in the series' colour | `anomaly_low`, `anomaly_high` |
| Baseline | Thin rule at 0, or at 100 for a share of the normal | `anomaly_unit` |
| Decades | Thick horizontal segment over the decade's years, stopped at the first and last year drawn | `decades` (at least 7 of 10 years) |
| Trend | Thin line over its window, with its 95 % interval as a light fan | `trends`: since 1971 where its rate and bounds are given, else the whole record |
| Comparison line | ERA5 dashed in its own colour; another station source dotted | `comparison` |
| Smoothed line | Thick pale line in the series' colour, broken where the line number changes; named in the legend as a guide for the eye, never read as a number | `anomaly_smooth`, `smooth_line` |

The legend names each line by its source, as the methodology asks ("How visitors can
tell which they see"). Where ERA5 is the headline series, the title says "ERA5
reanalysis".

### The trend line

The trends give a rate per decade, its interval and the point the line passes through:
`mean_year` and `mean_anomaly`, where least squares puts it
([decadal values and trends](country-trends.md#trends)). The chart draws the line there and
turns the edges of the interval about the same point. That point is never written on the
page. No line is drawn for a trend without that point.

## Groups

Charts are grouped Temperature, Precipitation, Snow, Other and CO2 emissions, by measurement ID
(`lib/charts/groups.ts`):

| Group | Measurements |
|---|---|
| Temperature | `temperature.*` (mean, maximum, minimum first), `days.max_*`, `days.min_*`, `degree_days.*` |
| Precipitation | `precipitation.*`, `days.precipitation_*` |
| Snow | `snowfall.*`, `snow_depth.*`, `days.snow*` |
| Other | everything else: fog, thunder and evaporation once published, CO2 in the air, sea ice |
| CO2 emissions | `co2.emissions.*`, with a note on what they count ([CO2 emissions](co2-emissions.md)) |

A group appears only when the country has a shown series in it (Dean, 2026-12-03). Today's
sets hold no snow series (the methodology keeps snowfall to station pages) and no fog,
thunder or evaporation measurements, so most pages show Temperature and Precipitation.

## Colours and theme

A series is drawn in the "more" colour of its measurement's map palette (`paletteFor` and
`seriesColour` in `src/lib/map/colour.ts`, [world map](world-map.md)): the red of "warmer" for
temperatures, the blue of "colder" where more means colder (frost days, heating degree
days), the blue-green of "wetter" for precipitation, and the dark orange of the sequential
scale for a series without anomalies (the emissions and the share of the land burned have a ramp of
their own, and the bars of the [fires](fires.md) take its colour).
So a warmer year is the same red on the map and on the chart. The chart colours are CSS custom properties in `src/styles/chart.css`, in one
place; a test checks they match the map's palettes ([map controls](map-controls.md)).
Every colour is a `light-dark()` pair, so the charts follow the theme without a script. The units are the map's: the series file's `anomaly_unit`.

## Reading a chart without seeing it

- **Text summary** under every chart: the years shown and not shown, the source, the
  highest and lowest year (for CO2 emissions the highest and the latest), the latest decade with its change from the decade before, the
  trend in words wherever the series has trends (the
  [trend sentence](country-pages.md#the-trend-sentence), with "rose" and "fell" outside
  temperature) and which line is the comparison. One line of it, the chart's finding,
  stays in view: the trend, else the latest decade, else the highest and lowest year,
  else what is drawn; the rest is under "How this is made"
  ([country pages](country-pages.md#the-sections)).
- **"Show as table"**: a `<details>` with every year from the first to the last drawn
  (value, anomaly, 95 % range, stations, comparison lines, and why a year is not shown), and
  the decades. A change between two decades of a share of the normal is in percentage
  points. It needs no script.
- **Readout.** Pointing at a chart, or focusing it and pressing the arrow keys (Shift for
  ten years, Home and End), or tapping it, shows the year's row of the table as one line,
  read out by screen readers (`aria-live`) when the year changes. The readout reads the
  table, so the two never differ. The
  SVG itself is hidden from screen readers, which get the summary and the table instead.
  Without a script there is no readout; everything else stays.

## Tests

Unit tests (`tests/charts.test.ts`) cover the groups and their order, the chart model
(gaps, the table and its notes, decades, comparison lines, ERA5, shares of the normal,
series without anomalies), the trend line through the published point, the SVG (no style
element or attribute, a class on every part, a line broken at gaps) and the readout. The
build test checks that a sample page has its charts, summaries and tables, no inline
styles, and under 80 KB of compressed script. The sample set has a three-year gap, decades
and a comparison line for Greece so CI draws them.

## Not here

- Range selection and zooming: a later island can add them on top of the SVG.

## Decisions

- 2026-12-03, CLIMATEDIARY-23: charts drawn at build time with Observable Plot, at two
  sizes; the trend line is anchored by the site until the pipeline publishes the anchor;
  groups by measurement ID, shown only when they hold a chart.
- 2026-12-24, CLIMATEDIARY-72: the pipeline publishes the anchor with every trend that has a
  rate, and the site reads it.
