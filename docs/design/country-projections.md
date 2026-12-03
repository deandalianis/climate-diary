# Projections on the country pages

Design for CLIMATEDIARY-55. The choice of published CMIP6 projections, the scenarios, the
wording and the chart are Dean's decision of CLIMATEDIARY-43
([the projections research](../research/projections.md), "Scenarios and words" and
"Chart"). The pipeline works out the values ([projections](projections.md)) and the set
holds them per country in `projections/<CODE>.json`
([published outputs](published-outputs.md#projections)). Every projected number on the page
is picked from that file and formatted; the site computes none.

## Which pages

A country whose set has a `projections/<CODE>.json` gets a section "Projections: what
models show under different emission paths", after the charts and also on a page with no
shown series. Without the file there is no section.

## What the section holds

In this order:

1. **What this is:** not forecasts; how the country's mean temperature changes in the CMIP6
   climate models on three emission paths; current policies lead to about 2.8 °C of global
   warming above pre-industrial levels this century, between the intermediate and high paths
   (UNEP, Emissions Gap Report 2025, linked), and that this world figure is on another
   baseline than the page's values. The UNEP figure is a quotation, not a value of ours: it is
   the one projected number written in the site, in one place (`lib/projections.ts`).
2. **The chart** (below).
3. **A table**, always open: one row per 20-year period, one column per scenario side by
   side, in the order low (SSP1-2.6), intermediate (SSP2-4.5), high (SSP3-7.0), none marked
   out. A cell holds the median and under it the range, called "range across models (10th to
   90th percentile)". SSP1-1.9 and SSP5-8.5 are in the downloads only.
4. **How to read it:** the top of a range comes partly from models that warm faster than
   other evidence supports, so it is less likely than the bottom (IPCC, 2021). The offset
   that moves the values to 1991–2020, its series and its number of years, from the file;
   where that series is not the one drawn (Albania: ERA5 beside a station series), it says
   so. Beside a station series, that it covers the parts of the country with stations and
   the projections the whole country.
5. **Credit:** World Bank Climate Change Knowledge Portal, from NASA NEX-GDDP-CMIP6 and the
   CMIP6 models (WCRP), CC BY 4.0, re-based by Climate Diary, with a link to the full
   acknowledgements on the About page.

Where the file's licences forbid commercial use (the offset comes from a restricted series),
the section says so before the credit and lists the terms of the restricted values, as the
[warming stripes](warming-stripes.md) do.

The warming levels in the same file are not shown here.

## The chart

Drawn at build time with Observable Plot at the two sizes of the
[country charts](country-charts.md), without a script. The y axis is "°C compared with
1991–2020" for everything on it.

- **Observed:** the country's shown mean temperature series (labelled "ERA5 reanalysis"
  where that is the series), as yearly anomalies with their trend (the same line as the temperature chart), ending at the last shown year. A country
  without a shown series gets the bars alone, and the text says there is none.
- **A gap**, then **four columns**, one per 20-year period, labelled with its years. Each
  holds one bar per scenario from the 10th to the 90th percentile with a tick at the
  median (over a halo of the background, to stand out from the bar), always low, intermediate, high from left to right. No line joins the observed
  series to the bars or the bars to each other.

The research drew each period at its middle year on the year axis. The 2020–2039 period
overlaps the observed years, so its bars would sit against the end of the observed line,
closer with every new data year. The columns keep the gap; the axis left of it counts
years, right of it periods, and each side is labelled ("Observed", "Projected, 20-year
periods").

Colours say which scenario, not how bad: teal, amber and violet, told apart with colour
vision deficiencies in both themes, none of them the red of the observed temperature.
Order, legend and table name them too. Pointing at a bar shows its values (an SVG title).
As in the other charts the drawing is hidden from screen readers; the table has every
number on it that the temperature chart's table does not.

## Tests

`tests/projections.test.ts` covers the model (three scenarios, no SSP1-1.9 or SSP5-8.5,
values taken from the file, the offset sentences, a country without a file) and the drawing
(bars, ticks, a gap, no line past the observed years). The build test checks a page with
projections and one without, and every cell of the table against the file. The sample set gains made-up projections for three countries: one re-based with its
own station series, one with ERA5 beside a station series and one with an ERA5 headline.

## Decisions

- 2026-12-03, CLIMATEDIARY-55: periods are drawn as columns after the observed years, not at
  their middle years on one year axis; the section follows the charts; warming levels are
  not shown.
