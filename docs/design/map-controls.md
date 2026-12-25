# Map controls, legend and colour scales

Design for CLIMATEDIARY-21: the measurement picker, the fixed colour scales, the legend,
the year range, loading errors and the tooltip of the [world map](world-map.md). Six bugs
of the 2023 site are checked by tests so they cannot come back (the
[review](../research/2026-12-03-codebase-review.md)): F5, F6, F8, F9, F17 and F18.

## Layout

Since CLIMATEDIARY-89 the controls float over the full-page map
([visual design](visual-design.md), "Home: the map is the page"); what they do is unchanged.

- **From 1024 px**: the panel at the top left (the picker, the view switch, the
  reference period's "Compared with" ([reference period](reference-period.md)), the
  "Weather stations" checkbox ([stations](stations.md)), the year's sentence; since CLIMATEDIARY-102 nothing else: the hint to the Countries page and
  "Measurements without a map" were dropped, and the data version, Sources and licences,
  Privacy and Cookie settings moved behind the map's "i" ([visual design](visual-design.md),
  "Home's i")); zoom and the
  Globe/Flat switch at the top right; the year in large type at the bottom left; the legend
  at the bottom right; the timeline along the bottom.
- **Below 1024 px**: a bottom sheet. Closed (about 108 px) it shows the play button and the
  timeline; open, the panel's contents under them. Its handle opens and closes it with a
  tap, the keyboard (a button with `aria-expanded`) or a drag of 24 px or more. The first
  touch of the map closes it. The legend is a thin bar just above it (its title and the
  swatches stay for screen readers), the year in large type sits under the header, and
  the zoom buttons give way to pinching (the Globe/Flat switch stays).
- Panels are glass (`--glass` with a 14 px blur, solid `--surface` without
  `backdrop-filter` or under `prefers-reduced-transparency`) in the theme's colours, over
  the map, which is always night. Their text, muted text and links keep 4.5:1 over every
  colour the night map can show, in both themes (a test reads the tokens).

## Picker

- It lists **every measurement the manifest publishes** (F9: 5 of 14 could be picked in
  2023), in the groups of the country charts (`lib/charts/groups.ts`): Temperature,
  Precipitation, Snow, Other, Fires, CO2 emissions. A group with nothing in it is left out.
  Of the [fires](fires.md), only the share of the land that burned has a map; the country
  pages show the areas and the season.
- A measurement without a map (the other fire measurements; CO2 in the air and sea ice are
  series of the world and the polar regions; snow stays on station pages) is listed as "(no map)" and cannot be picked.
  Their pages are found through Countries (the list under the map that linked them went
  with CLIMATEDIARY-102).
- It is the native list, drawn as a button that shows the chosen name; the list itself is
  the browser's, grouped as above.
- **View.** A two-part switch of two radio buttons: "Difference from 1991–2020" (the
  default; for precipitation "Share of the 1991–2020 normal") or "Value". Both are offered for every measurement whose map file
  holds anomalies and values, which the [methodology](methodology.md) publishes for every
  mapped one; one without anomalies, as the [CO2 emissions](co2-emissions.md) and the
  [share of the land that burned](fires.md) are, has the value view only, and hides the switch, the
  reference period and the stations switch. The URL keeps `view=value`.

## Colour scales

Every mapped measurement has one entry in `lib/map/scales.json`: what more of it means
(`warmer`, `colder` or `wetter`, which picks the palette), the reach of its anomaly scale each
side of the normal (`spread`), and the ends of its value scale (`value`). The palettes are in
`lib/map/colour.ts`: ramps of colours spread evenly over a scale, with the
middle one on its centre. Scales never depend on the data, so a colour means the same
number in every year, range and data version (F8). These are display settings chosen from
the spread of the archive of November 2026 (about its 5th to 95th percentile), not climate
numbers; values beyond an end take the end colour, and the legend marks such an end with
"≤" or "≥".

- **Anomaly view:** diverging, in 11 stops, centred on 0, or on 100 for a share of the
  normal, which is its "no difference". Blue to red where more means warmer, red to blue
  where more means colder, brown to blue-green for precipitation. So a moderate anomaly is
  already clearly coloured.
- **Value view:** one sequential scale in five stops, light to dark by day and dark to
  light by night.
- **CO2 emissions** have a gold value ramp and, for the totals, a logarithmic scale, in
  `SERIES_DOMAINS` ([CO2 emissions](co2-emissions.md), "On the map").
- **The share of the land that burned** has a magenta one on a logarithmic scale, there too
  ([fires](fires.md), "On the map").
- **Day and night** ([visual design](visual-design.md), "Map colours"): a light page takes
  ColorBrewer's RdBu and BrBG. A dark one takes night ramps that are dark in the middle,
  so a normal year is a dark neutral and warm and cold years glow; the precipitation ramp
  puts BrBG's hues on the lightness of the night temperature ramp.
- **Colour-blind safety:** a test simulates protanopia, deuteranopia and tritanopia and
  checks every ramp by day and by night: the two ends and the middle stay apart, and the
  sequential ramp's lightness only rises or only falls from stop to stop.
- A test keeps the entries of `scales.json` equal to the measurements the pipeline
  combines into country values (`aggregate/method.json`), so a new one needs its scale
  first, and nothing else in the site's code. The build also stops on a mapped measurement without one.
- The country charts take their colours from the same palettes (`seriesColour`): the
  value ramp's end, and one step in from the "more" end of an anomaly ramp, whose last
  colour is too deep by day and too pale by night to stand for a series. The
  [warming stripes](warming-stripes.md) are the nine inner stops of the day RdBu.

## Legend

Over the map's bottom right corner (a bar above the sheet on a phone): what is coloured and its unit (the measurement's own, F8), the colour bar
with every stop of the ramp and the labels of its ends and middle, and the hatched swatch
"No records for this year". Zero is a value: it has a
colour of the scale, never the hatch (F5, tested against MapLibre's expression engine).
Where the map holds an ERA5 country, a dotted swatch explains its dots
([world map](world-map.md), "Drawing"). While the weather stations are on, three more rows
explain their points ([stations](stations.md)); a phone shows these too.

## Year range

The timeline: the play button, the slider drawn as a 30 px track with labels at round
years (as many as fit) and a white marker with the year above it; the year's slider
carries `aria-valuetext` with the measurement, and the large year is hidden from screen
readers. The menu at the track's end (a popover) holds the step back and step forward
buttons and the range. CLIMATEDIARY-90 draws stripes on the track.

"From" and "to" are lists of years: "from" offers none after "to", and "to" none before
"from", so the range cannot be set backwards (F18). A link with a reversed range is still
put in order. Years stay plain integers (F6, `lib/years.ts`).

## Year sentence

The panel says how the year compares, such as "2025: 208 of 215 countries with data were
warmer than their 1991–2020 normal." (`lib/map/sentence.ts`). The build counts, for each
mapped measurement and year, the countries of the map file with an anomaly and those
above the normal (over 0, or over 100 for a share of the normal), and the page only words
the year's pair. "Warmer", "colder" or "wetter" follows the measurement's palette (more
frost days is colder). ERA5 countries count, as the map colours them, hence "with data"
rather than "with records". A measurement without anomalies, or a year without any, has
no sentence. The share of the land that burned has a note on its record there instead
([fires](fires.md), "On the map").

## Country card

Hovering a country, tapping it, or selecting it with the keyboard at the centre of the
map, shows its card (CLIMATEDIARY-89, replacing the plain tooltip): its name, the
measurement and year, the anomaly in large type, the tooltip's words below, and a link
"Open <country>'s diary" to its page. The tooltip's words give its name, the year, value
and anomaly with units, and the stations and grid boxes behind the year, as the
methodology asks. An ERA5 country has no stations; its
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

- 2026-12-25, CLIMATEDIARY-157: the share of the land that burned is on the map, with a note in the
  panel and, for five countries, a line in the card.
- 2026-12-03, CLIMATEDIARY-21: scales are fixed per measurement in the site instead of
  being derived from each data set; station counts reach the tooltip through a file the
  site build writes, leaving the data contract unchanged.
- 2026-12-03, CLIMATEDIARY-86: multi-stop ramps, night ramps on a dark page and a quiet
  "no records" hatch, of the [night globe design](visual-design.md).
- 2026-12-03, CLIMATEDIARY-89: the controls float over the full-page map, with a bottom
  sheet below 1024 px, the year's sentence counted at build time and the country card.
