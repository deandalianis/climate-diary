# Country pages and the country list

Design for CLIMATEDIARY-22. One pre-rendered page per country and region replaces the 2023
modal, which had no address and fetched flags and places from third parties on every click
(review F13, F28). It builds on the [site shell](site-shell.md); every number comes from
the [published outputs](published-outputs.md), and the site only picks and formats.

## Pages

| URL | Page |
|---|---|
| `/countries/` | Every country and region by name, with a search box |
| `/country/<slug>/` | One page for every entry of `countries.json` |

The list moves from the shell's `/country/` to `/countries/`. Every entry gets a page,
also one without a shown value, so the map and links never lead nowhere; such a page says
so. Any other code has no page.

## The list

The whole list is in the HTML: regions first, then countries under the first letter of
their name, sorted by name. Entries without a shown value say "no data yet". The search box
filters that list in the browser by name or code, ignoring accents and case; without
JavaScript it is hidden and the letter links remain.

## A country page

In this order, all rendered at build time:

1. **Facts:** the years with shown values (the first and last over the shown series, from
   `countries.json`) and the number of weather stations.
2. **Mean temperature:** the series the set holds (the pipeline has already picked it,
   [which series the site shows](methodology.md#mean-temperature-from-era5)), named by its
   source, with the trend in words and the change between the two normals.
   - An ERA5 headline says why in one sentence, and which years the station records it
     stands in for have values, with the most stations in a year, how many years can be
     shown and, for each reason, the number of years it leaves out (`station_series`).
     Where the set lists no station rows, it says that.
   - Where the station and ERA5 trends since 1971 differ (`trends_differ` on the ERA5
     comparison line), a note under the trend sentence says so and gives both rates with
     their years and 95 % intervals.
   - A GSOY series standing in for GHCN-Monthly (`primary_missing`) says why.
3. **Warming stripes:** the mean temperature anomalies as a picture, with downloads and
   an embed snippet ([warming stripes](warming-stripes.md)).
4. **Latest values:** for every shown measurement, the last year with a value, that value
   with its unit, the anomaly against 1991–2020 where the series has one, the stations
   behind that year and the source.
5. **Charts:** every shown series, in groups ([country charts](country-charts.md)).
6. **Projections:** where the set has them for the country
   ([projections on the country pages](country-projections.md)).
7. **Not shown:** the measurements without a series, each with its status, and either its
   number of shown years or, where the series has no 1991–2020 baseline (which leaves every
   year unshown), that.

Under the latest values, a note says how degree days are summed (heating and cooling years,
named by the year they end in) and that day counts use United States thresholds.

On the World page, a series that is a mean of the countries with records
([world series](world-series.md)) has anomalies but no values: its latest value and its
chart table give "–" for the value, its source reads "Countries with records, Weather stations
(NOAA GSOY)", and its chart summary says how much of the world's land its countries cover in
its last shown year.

A page with nothing shown says "Not enough data", with the station count, in place of
sections 2 to 5; projections, where there are any, still follow.

### The trend sentence

The wording follows the methodology ("Decades and trends"). Rates and bounds are formatted
with the measurement's anomaly decimals, or its trend decimals where fewer would round one
of them to zero; they are the pipeline's.

| The set holds | Sentence |
|---|---|
| A `since_1971` trend whose interval excludes zero | "Mean temperature warmed by about 0.35 °C per decade since 1971 (95 % interval 0.28 to 0.41)." ("cooled" with the signs turned for a fall) |
| An interval that includes zero | "No clear trend in mean temperature since 1971 (95 % interval −0.02 to 0.11 °C per decade)." |
| No `since_1971` rate | "No trend since 1971:" and the reason, then the `record` trend if given, "from 1924 to 2025" |
| No trends at all (a set without trends for the series) | "This data version gives no trend for this series." |
| A series that is not shown | "Not enough data for a mean temperature series" |

## Back to the map

Countries (not regions) link to the map at that country and year:
`/?country=grc&year=2022`, plus `m` for a measurement other than the default. `country` is
a new [map state](site-shell.md#map-state-in-the-url) parameter, the page's slug; the map
(CLIMATEDIARY-20) decides how to mark the country. The year is the latest shown year of the
linked measurement (mean temperature where the map holds the country, else the first
shown measurement whose map does), within the map's years.

## Not here

- **Flags.** None: they add nothing to the data, and bundling a set can come later without
  touching the pages' structure.
- **Day-count thresholds in both units** (methodology): the measurement names hold only
  one; the other would have to come from the pipeline.
- **Station lists** for countries without enough data (methodology, "When a country-year is
  shown"): the set's JSON has only the count; the list is in `stations.parquet`.

## Tests

Unit tests cover the page model (every row of the trend table above, the latest values, the
map link) and the search. A build test runs `astro build` on the sample set and checks that
pages exist for a sample of countries, one without data included, and not for an unknown
code. The sample set gains made-up trends and normals, so CI renders the sentences, and
the ERA5 cases: a comparison line whose trend differs from the station series' and a
country whose headline is ERA5, with its station years.

## Decisions

- 2026-12-03, CLIMATEDIARY-22: the list is at `/countries/`; every entry of
  `countries.json` has a page; no flags; the map link carries a `country` parameter.
