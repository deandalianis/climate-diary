# Warming stripes

Design for CLIMATEDIARY-36. Every country page shows one stripe per year of the mean
temperature anomaly, and offers the same picture to download and to embed. The idea of
warming stripes is Professor Ed Hawkins's (University of Reading),
[showyourstripes.info](https://showyourstripes.info/). As everywhere on the site, every
value is the pipeline's; the site only picks it and gives it a colour.

## From series to picture

```mermaid
flowchart LR
  series["series/&lt;code&gt;.json<br/>temperature.mean"] --> model["lib/stripes/model.ts"]
  colour["lib/map/colour.ts<br/>stripe colours"] --> svg
  model --> svg["/stripes/&lt;code&gt;.svg"]
  colour --> png
  model --> png["/stripes/&lt;code&gt;.png"]
  model --> page["Country page:<br/>image, caption, key,<br/>downloads, embed snippet"]
```

- The series is the one the country page shows for mean temperature
  ([published outputs](published-outputs.md), "`series/<CODE>.json`"): its yearly
  `anomaly`, in °C against the 1991–2020 mean.
- Stripes run from the first year with an anomaly to the last year of the series, one per
  year, all equally wide.
- A year after the first without a value (it fails the
  [coverage rule](methodology.md#when-a-country-year-is-shown)) is a gap: the quiet hatch
  the map uses for "no records". Nothing is interpolated.
- A country gets stripes when it has a shown mean temperature series with anomalies,
  from the weather stations or, where they give no series, from ERA5, named as such. A
  shown series without anomalies gets a sentence saying why there are none.

## Colours

One scale for every country, so two pictures can be compared:

- ColorBrewer RdBu, nine steps, blue below the 1991–2020 mean and red above it, with a
  straight blend between steps: the nine inner stops of the map's 11-step day temperature
  ramp (`STRIPE_RAMP` in `src/lib/map/colour.ts`).
- It reaches 2 °C each side (`STRIPE_SPREAD`), tighter than the map's 3 °C: a country's
  yearly mean seldom goes further (about one station country-year in fifteen in the data of
  2026-12-02), and at 3 °C most stripes would be pale. A year further out takes the end
  colour. So a year can be a deeper shade in the stripes than on the map.
- The light page's colours in both themes: a stripes image is one file.

This differs from showyourstripes.info, which centres each place on its 1961–2010 mean and
scales the colours to that place's own spread. Here the baseline is the site's 1991–2020,
so recent decades sit around the middle and the scale does not stretch to fit a country.

## Files

The build draws both files from the same model and colours:

- `/stripes/<code>.svg`: 1200 × 600, one rectangle per year, with the country, years,
  baseline, source and credit in its `<title>` and `<desc>`.
- `/stripes/<code>.png`: the same picture as a PNG, written by a small encoder over
  Node's `zlib` (no image library, same bytes on every machine), with the same words in
  `iTXt` chunks.

Neither holds lettering: stripes are shown without any, and the words travel on the page,
in the snippet and in the file's metadata. The paths carry no data version, so an embedded
image keeps working and follows each new release; they are cached for at most a day
(`web/deploy/_headers`). A snippet already pasted elsewhere keeps its words, so it names
no year; a note on commercial use in it is the one of the day it was copied.

## On the page

Below the mean temperature headline: the picture; beneath it the years, the baseline, the
source and the gaps with their reason; a colour key; the two downloads; and a snippet of
HTML to embed the PNG, linking back to the country page and crediting the data source,
Climate Diary and Ed Hawkins. The snippet needs no script (a click or the Tab key selects it). Where a
licence of the series' source forbids commercial use
([published outputs](published-outputs.md), "Licences"), the page, the file metadata and
the snippet say so and link the data page.

The files carry the source's credit and the conditions of its licences, as the manifest
words them; the snippet carries the credit and links the licences and the About page's
supplier credits, and for Canada also words out Environment Canada's.

A series whose data file includes restricted values of the series' own source (those of
suppliers whose terms forbid commercial use;
[published outputs](published-outputs.md), "Restricted values") keeps its downloads and
its snippet, and all three state the suppliers' terms as the manifest words them, with a
link to each, as the restricted release files do (Dean, 2026-12-03). The manifest flags a
file and a source, not a measurement, so a series can be marked for another one's values.

## Credit

showyourstripes.info licenses its graphics CC BY 4.0 and asks that Professor Ed Hawkins
(University of Reading) be credited, with a link to the site (its FAQ, read 2026-12-03).
Climate Diary draws its own pictures from its own data, and credits the concept that way
beneath every picture, in the snippet, in the file metadata and on the Methodology page.

## Tests

`web/tests/stripes.test.ts`: the model (years, gaps, no anomalies), the colours (shared
scale, ends, clamping), the SVG (one stripe per year, gaps hatched, no style), the PNG
(decoded pixels match the colours) and the snippet. The build test checks that a sample
country page shows its stripes, that both files exist and that the page states the years,
the baseline, the gaps and the credit.

## Decisions

- 2026-12-03, CLIMATEDIARY-36: one scale for every country, 2 °C each side on nine
  ColorBrewer steps; 1991–2020 as the centre; stable file paths; pictures without
  lettering.
- 2026-12-03, CLIMATEDIARY-36 (Dean): restricted series keep download and embed, with
  their suppliers' terms.
