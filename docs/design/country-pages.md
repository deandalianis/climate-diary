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

The whole list is in the HTML: regions first, in groups by continent ([compare](compare.md)), then countries under the first letter of
their name, sorted by name. Entries without a shown value say "no data yet", and those with nothing but emissions
"CO2 emissions only". The search box
filters that list in the browser by name or code, ignoring accents and case; without
JavaScript it is hidden and the letter links remain.

## A country page

The page follows the night globe design ([visual design](visual-design.md), "Country
pages", CLIMATEDIARY-91). All of it is rendered at build time; the only script marks the
section bar.

```mermaid
flowchart TB
  Hero["Top: stripes across the window, breadcrumb, name, one line, locator globe"]
  Tiles["Fact tiles, then the ERA5 notes"]
  Bar["Section bar (sticky)"]
  Stripes["Warming stripes: picture and caption | key, files, terms, embed"]
  Latest["Latest values"]
  Charts["Charts by group: two columns from 1024 px"]
  Compared["Compared with its region and the world; for a region, its countries"]
  Projections["Projections"]
  NotShown["Not shown"]
  Sources["Sources and the CSV"]
  Nearby["Nearby countries"]
  Hero --> Tiles --> Bar --> Stripes --> Latest --> Charts --> Compared --> Projections --> NotShown --> Sources --> Nearby
```

### The top

- **Stripes:** the country's warming stripes (its `/stripes/<code>.svg`, stretched) across
  the whole window, 400 px tall from 1024 px and 300 px on a phone, fading into the night
  in both themes ([visual design](visual-design.md), "One site"). The words start at a
  fixed distance from the top (11rem, 6.5rem on a phone), and from there down the night
  covers at least 88 % of the stripes, so the text keeps at least 4.5:1 against the
  lightest stripe, however many lines a long name takes. A page without stripes is plain
  night, as tall as its words. The picture is decoration here (`alt=""`); the stripes
  section below has it with its description.
- **Words:** the breadcrumb ("Countries / Greece", by name), the name as the page's `h1`
  and one line: what the stripes show and their years ("from the ERA5 reanalysis" where
  that is the series), or the years with values, or "No climate series yet" ([CO2 emissions](co2-emissions.md) are none); then the
  number of weather stations, and for a region "Region with series of its own".
- **Locator:** a 150 px night globe turned to the middle of the country's largest
  polygon, with the country in the accent (a ring around one under 6°, too small to see),
  linking to the map at the country. It is `/locator/<code>.svg`, drawn at build time with
  Observable Plot's orthographic projection from the map's boundary file, rounded to
  whole pixels and simplified to within 0.75 px (about 15 KB). The boundary file's rings
  run anticlockwise, as GeoJSON has them, and are turned round for d3-geo. Only countries
  the boundary file draws get one. On a phone, and where there is no globe, "Show
  <name> on the map →" is a text link under the line instead.

### Fact tiles

Up to four tiles, each only where the set has its value, in this order:

| Tile | Figure | Under it |
|---|---|---|
| "Warming since 1971" ("Cooling", or "Trend" where the interval includes zero) | The `since_1971` rate of mean temperature, signed, "per decade" | Its 95 % interval ("No clear trend:" before it where it includes zero) and the change between the normals |
| The latest year | That year's mean temperature anomaly, signed | "above", "below" or "at the 1991–2020 normal" |
| "Years covered" | First to last shown year over every series | |
| "Weather stations" | The country's station count | The headline series' source, where it is a station series |

A tile from an ERA5 headline says so in its label ("Warming since 1971, ERA5"). The rate
is coloured warm for a clear rise and cool for a clear fall. Under the tiles come the notes
of the mean temperature headline: the trend sentence and the change between normals where
no trend tile gives them, the differing trends of stations and ERA5, why another source
or ERA5 stands in, and the station years behind an ERA5 headline (below).

### Section bar

A sticky glass bar under the header lists the page's sections in order (Warming stripes,
Latest values, each chart group, Fires, Glaciers, Projections, Not shown, Weather stations, Sources, Nearby countries), each only where the
page has it. They are plain links; a small script marks the one in view with
`aria-current="location"` and scrolls the bar sideways to keep it in sight.

Where the links do not fit (CLIMATEDIARY-156), a side with more sections fades out under an
arrow button that scrolls the bar by about what it shows; an arrow is there only while its
side hides links. The arrows lie over the list, so showing one moves no link. They are not
tab stops: the keyboard reaches every link, and the bar scrolls to it. Swipe and trackpad
scroll the bar as before, and without scripts it has a thin scrollbar instead of arrows.
Sections land under the bar (`scroll-padding-top`).

### The sections

In this order:

1. **Mean temperature headline** (in the tiles and notes above): the series the set holds
   (the pipeline has already picked it,
   [which series the site shows](methodology.md#mean-temperature-from-era5)), named by its
   source, with the trend and the change between the two normals.
   - An ERA5 headline says why in one sentence, and which years the station records it
     stands in for have values, with the most stations in a year, how many years can be
     shown and, for each reason, the number of years it leaves out (`station_series`).
     Where the set lists no station rows, it says that.
   - Where the station and ERA5 trends since 1971 differ (`trends_differ` on the ERA5
     comparison line), a note says so and gives both rates with their years and 95 %
     intervals.
   - A GSOY series standing in for GHCN-Monthly (`primary_missing`) says why.
2. **Warming stripes:** the picture with what it shows and its gaps, then the colour key,
   the downloads, the supplier terms where the series holds restricted values (the notice
   visible, the terms in a disclosure), the embed snippet and the credit
   ([warming stripes](warming-stripes.md)); side by side from 1024 px.
3. **Latest values:** for every shown measurement, the last year with a value, that value
   with its unit, the anomaly against 1991–2020 where the series has one, the stations
   behind that year and the source.
4. **Charts:** every shown series, in groups ([country charts](country-charts.md)), each
   group under its own heading, in two columns from 1024 px and one below. Under each
   chart its finding stays in view: the trend sentence, else the latest decade's mean,
   else the highest and lowest year, else what is drawn. The rest of its summary is in a
   "How this is made" disclosure next to "Show as table", so no text is lost. The wide
   drawing (520 × 240) fits a column; the narrow one is used below 26rem.
   After the charts come **Fires** ([fires per country](fires.md), "The section"),
   **Glaciers** where the set has a measured glacier there ([glaciers](glaciers.md#the-pages))
   and the comparison with the region and the world.
5. **Projections:** where the set has them for the country
   ([projections on the country pages](country-projections.md)), at the column's full
   width; how the values are moved to 1991–2020 is under "How this is made".
6. **Not shown:** the measurements without a series, each with its status, and either its
   number of shown years or, where the series has no 1991–2020 baseline (which leaves every
   year unshown), that; in two columns from 1024 px.
7. **Weather stations:** the count and, when asked for, the list
   ([stations](stations.md), "On the country page").
8. **Sources:** the sources of the series shown, and the CSV of the page's series with its
   terms.
9. **Nearby countries:** links to the pages of every country that touches this one, and of
   the nearest others up to six in all, nearest first. Nearness is the shortest distance
   between points of the two outlines in the map's boundary file, worked out at build time
   (`src/lib/nearby.ts`), so the list is geography, not a statement about borders. Parts of
   a country more than 5,000 km from its largest one do not count: the file draws French
   Guiana as part of France too, which would put Brazil near France. Regions, which the
   file does not draw, have none.

### Restricted values

Where the manifest marks the page's series file as holding restricted values
([published outputs](published-outputs.md#restricted-values); CLIMATEDIARY-76), the page
says so beside the series. Everything comes from the manifest: the file's `restricted`
sources, their `restricted_licences`, and each licence's name, link and conditions (ECA&D's
citation among them).

- Under the fact tiles, a notice: the values may not be used commercially, the licences by
  name with a link to their terms, what each asks (in a disclosure) and a link to the Data
  page's licences.
- In the latest values, "Not for commercial use" under the name of each measurement whose
  series is restricted, and above the charts of a group, a line naming those that draw a
  restricted series or comparison line; both lead to the notice.

The warming stripes, the projections and the CSV keep notices of their own. The manifest
marks files, not series, so every shown series of a restricted source in the file counts.
The pipeline also marks a file for values no line shows (a series that is not shown, or
the facts behind `primary_missing` and `station_series`). The page then has the notice and
no marked row or chart, so the notice speaks of the data file.

Under the latest values, a note says how degree days are summed (heating and cooling years,
named by the year they end in), that day counts use United States thresholds, and that
[frost-free days in a row](frost-free-season.md) count to the end of the year where a side has no freeze.

On the World page and those of the regions, a series that is a mean of the countries with records
([world series](world-series.md)) has anomalies but no values: its latest value and its
chart table give "–" for the value, its source reads "Countries with records, Weather stations
(NOAA GSOY)", and its chart summary says how much of the area's land its countries cover in
its last shown year.

A page with nothing shown says "Not enough data", with the station count, in place of
sections 1 to 4; projections, where there are any, still follow.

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

## Tests

Unit tests cover the page model (every row of the trend table above, the latest values, the
map link) and the search. A build test runs `astro build` on the sample set and checks that
pages exist for a sample of countries, one without data included, and not for an unknown
code. The sample set counts Iceland's precipitation as restricted, under made-up terms
(`sample-noncommercial`), so Iceland's page and the precipitation map carry the notices
and the other pages do not; the tests check both. The sample set gains made-up trends and normals, so CI renders the sentences, and
the ERA5 cases: a comparison line whose trend differs from the station series' and a
country whose headline is ERA5, with its station years. Since CLIMATEDIARY-91 the unit
tests also cover the fact tiles, each chart's finding, the locator globe (size, the
country in the middle, the ring, whole pixels) and which section the bar marks and how far its arrows scroll; the build
test checks the top, the tiles, the section bar's links, the disclosures and the locator
files.

## Decisions

- 2026-12-03, CLIMATEDIARY-22: the list is at `/countries/`; every entry of
  `countries.json` has a page; no flags; the map link carries a `country` parameter.
- 2026-12-03, CLIMATEDIARY-91: the night globe layout above (stripes top, locator globe,
  fact tiles, section bar, two columns of charts with "How this is made"). The hero's
  heights and the four tiles are this item's own defaults. Greece on the live data went
  from 14,243 to about 6,550 px at 1440 px.
- 2026-12-23, CLIMATEDIARY-129: nearby countries, so that readers and search engines get
  from one country's page to the next. Six links at least and their order are this item's
  own defaults.
