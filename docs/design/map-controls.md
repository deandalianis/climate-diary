# Map controls, legend and colour scales

Design for CLIMATEDIARY-21: the measurement picker, the fixed colour scales, the legend,
the year range, loading errors and the tooltip of the [world map](world-map.md). Six bugs
of the 2023 site are checked by tests so they cannot come back (the
[review](../research/2026-12-03-codebase-review.md)): F5, F6, F8, F9, F17 and F18.

## Picker

- It lists **every measurement the manifest publishes** (F9: 5 of 14 could be picked in
  2023), in the groups of the country charts (`lib/charts/groups.ts`): Temperature,
  Precipitation, Snow, Other. A group with nothing in it is left out.
- A measurement without a map (CO2 and sea ice are series of the world and the polar
  regions; snow stays on station pages) is listed as "(no map)" and cannot be picked.
  Under the map, "Measurements without a map" links each to the pages that show it.
- **View.** "Difference from 1991–2020" (the default; for precipitation "Share of the
  1991–2020 normal") or "Value". Both are offered for every measurement whose map file
  holds anomalies and values, which the [methodology](methodology.md) publishes for every
  mapped one; one without anomalies has the value view only. The URL keeps `view=value`.

## Colour scales

Every mapped measurement has one entry in `SCALE_DOMAINS` in `lib/map/colour.ts`: the
reach of its anomaly scale each side of the normal, and the ends of its value scale. The
palettes are in the same file. Scales never depend on the data, so a colour means the same
number in every year, range and data version (F8). These are display settings chosen from
the spread of the run of 3 December 2026 (about its 5th to 95th percentile), not climate
numbers; values beyond an end take the end colour, and the legend marks such an end with
"≤" or "≥".

- **Anomaly view:** diverging, centred on 0, or on 100 for a share of the normal, which is
  its "no difference". Blue to red where more means warmer, red to blue where more means
  colder, brown to blue-green for precipitation.
- **Value view:** one sequential scale, light to dark on a light page and dark to light on
  a dark one.
- **Colour-blind safety:** the palettes are ColorBrewer's RdBu and BrBG ends and a
  single-hue sequential ramp. A test simulates protanopia, deuteranopia and tritanopia and
  checks that the two ends and the middle stay apart, and that the sequential ramp's
  lightness only rises or only falls.
- A test keeps the entries of `SCALE_DOMAINS` equal to the measurements the pipeline
  combines into country values (`aggregate/method.json`), so a new one needs its scale
  first. The build also stops on a mapped measurement without one.
- The country charts take their colours from the same palettes.

## Legend

Under the map: what is coloured and its unit (the measurement's own, F8), the colour bar
with its ends and middle, and the hatched "No data" swatch. Zero is a value: it has a
colour of the scale, never the hatch (F5, tested against MapLibre's expression engine).
Where the map holds an ERA5 country, a dotted swatch explains its dots
([world map](world-map.md), "Drawing").

## Year range

"From" and "to" are lists of years: "from" offers none after "to", and "to" none before
"from", so the range cannot be set backwards (F18). A link with a reversed range is still
put in order. Years stay plain integers (F6, `lib/years.ts`).

## Tooltip

Hovering a country, tapping it, or selecting it with the keyboard at the centre of the
map, shows its name, the year, value and anomaly with units, and the stations and grid
boxes behind the year, as the methodology asks. An ERA5 country has no stations; its
tooltip names the source instead ([world map](world-map.md), "Drawing"). The map files
hold no counts, so the build writes `/files/<version>/support/<measurement>.json` from the
series files: `first_year` and `countries`, each with `stations` and `boxes` for the map
file's years. It only rearranges the set's numbers and stops if a mapped country has no
matching series. It is fetched with the map file. If the pipeline puts the counts into the
map files, the site can drop this file.

## Loading and errors

```mermaid
stateDiagram-v2
  [*] --> Loading
  Loading --> Ready: files and map arrive
  Loading --> Failed: error, or nothing after 45 s
  Failed --> Loading: Retry
  Ready --> Loading: another measurement
```

- No loading state lasts (F17): every fetch gives up after 30 s and every attempt after
  45 s (`lib/map/loading.ts`), and then a message with a **Retry** button replaces
  "Loading…".
- A failed measurement covers the map with the message, so old colours are never read
  under a new legend. Retry fetches again in place.
- At the start, a failed data file is fetched again in place; if the map's own code or
  start failed, Retry reloads the page (browsers keep a failed module), whose address
  holds the view.
- Without WebGL there is nothing to retry; the page says so and links to the Countries
  page.

## Decisions

- 2026-12-03, CLIMATEDIARY-21: scales are fixed per measurement in the site instead of
  being derived from each data set; station counts reach the tooltip through a file the
  site build writes, leaving the data contract unchanged.
