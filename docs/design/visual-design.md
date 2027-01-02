# Visual design: the night globe

Design for CLIMATEDIARY-83: one look for the whole new site, with the map back at the
size it had in 2023. It changes how the [world map](world-map.md), the
[map controls](map-controls.md), the [country pages](country-pages.md) and the
[site shell](site-shell.md) look and sit on the page, not what they show: every number
still comes from the [published outputs](published-outputs.md), and every behaviour those
notes give stays unless this note says otherwise.

## Why

Dean, 2026-12-03: the full-page map of the 2023 site was "much more wow" than the new
home page. A review of the live site (data 2026.12.03, desktop 1440×900 and a 390 px
phone, every page type) found what holds it back:

1. **The map is a widget in a document.** Home opens with a heading, a paragraph and a
   form; the map starts about 470 px down on a desktop and 900 px down on a phone, where
   it is 280 px tall.
2. **Washed-out colours.** The anomaly scale is a three-stop ramp (blue, near-white,
   red), so a typical +1 °C year is pale pink and most of the world looks alike.
3. **"No data" is the loudest thing on the map**: a high-contrast grey hatch over half
   the land in recent years.
4. **The controls read as a form**: upper-case labels, a native list of 20
   measurements, radio buttons, two year lists.
5. **On a phone the header wraps onto three lines.**
6. **Country pages are very long** (13.7k px for Greece on a desktop): sixteen
   full-width charts, each with several paragraphs; the stripes, the site's strongest
   image, sit in a card at 70 % width; the breadcrumb shows the code, not the name.
7. **The footer repeats every source credit as paragraphs** on every page.
8. **System fonts only**, so nothing but the logo has a voice.

What works and stays: the [logo](logo.md), the stripe palette, honest legends with units,
the map's keyboard use and URL state, both themes, and the content of Methodology, Data
and About.

## The choice

Two directions were drawn as mockups with the real boundaries and the 2025 mean
temperature map and shown to Dean on 2026-12-03: **A, night globe** (dark, the map as a
globe in space, floating glass controls, a time slider drawn as stripes, a stripes hero
on country pages) and **B, paper atlas** (light, a flat map on warm paper, a serif
one-sentence summary, a ruler for the years, editorial country pages). He chose A, with
the globe opening first.

## Home: the map is the page

```mermaid
flowchart TB
  subgraph Window["The whole window (100dvh), no page scroll"]
    direction TB
    Space["Space: CSS background and a still star field"]
    Globe["MapLibre map, globe projection, transparent canvas"]
    Header["Header: logo, nav, Find a country, theme (floating, no bar)"]
    Panel["Panel, top left: measurement, view, the year's sentence"]
    Year["The year in large type, bottom left"]
    Legend["Legend, bottom right"]
    Zoom["Zoom and Globe/Flat, top right"]
    Timeline["Timeline, bottom edge: play, stripes track, year marker"]
    Tip["Country card: on hover, focus or tap"]
  end
  Space --> Globe --> Panel & Year & Legend & Zoom & Timeline & Tip
  Header --- Panel
```

The home page has no heading block, no card and no footer. The map fills the window
(`100dvh`, so a phone's address bar does not hide the timeline), and everything else
floats over it. The page's `<h1>` stays, visually hidden ("Climate Diary: world climate
map"), and the intro sentence moves into the panel's sentence and the About page.

### Desktop (from 1024 px)

- **Header**, 64 px, transparent over the map: the logo lockup at the left, then Map,
  Countries, Compare, Lifetime, Methodology, Data, Use with AI, About (in a menu below
  1152 px, [site shell](site-shell.md)); at the right **Find a country** (a search box, `/`
  focuses it) and the theme button. The current page is white, the others muted.
- **Panel**, top left under the header, 340 px wide: the measurement (a button showing
  the chosen name that opens the grouped list of [map controls](map-controls.md),
  "Picker"), the view as a two-part switch ("Difference from normal" / "Value"), the
  reference period ([reference period](reference-period.md)), and one sentence about the
  year, such as "2025: 89 of 92 countries with records were warmer
  than their 1991–2020 normal." The sentence is counted at build time from the map file
  (in the browser, from the re-based file, for another reference period)
  (countries with a value, and of those above the normal), so it only rearranges
  published numbers; a measurement where more means colder says "colder", and one
  without anomalies leaves the sentence out.
- **The year** in large type at the bottom left (see "Type"), with the measurement's
  name above it in small capitals. It shows the slider's value and is hidden from
  screen readers, which read the slider instead.
- **Legend**, bottom right, 300 px: what is coloured with its unit, the colour bar with
  its ends and middle, and the "no records" swatch, as [map controls](map-controls.md)
  says. The ERA5 swatch joins it as before. The legend, the large year and the year's menu
  start 8 px above the timeline.
- **Zoom**, top right: +, − and a Globe/Flat switch.
- **Timeline**, along the bottom edge, 24 px from it and from the sides: the play
  button, then the track with decade ticks, and a white marker with the year above it.
  Step buttons and the year range ("from", "to") move into a small menu at the
  track's right end; they keep every rule of [map controls](map-controls.md) ("Year
  range"). See "The timeline" for what the track shows.
- **Country card**: hovering or focusing a country shows a card beside it with its name,
  the measurement and year, the anomaly in large type, the value, the stations (or the
  ERA5 source), its own stripes in a thin bar where the set has them, and a button
  "Open <country>'s diary". It replaces the plain tooltip and keeps its text.

### Short windows

In a short window the zoom column reaches down to where the legend and the "i" stand, so
those two move; no control is hidden or made smaller for it. The layout is checked at
1366×650, 1024×500, 667×375 and 320×480, with and without the consent banner
([analytics](analytics.md)), the stations and a restricted map's note.

- **Desktop, under 720 px tall** (a small laptop): the legend ends left of the zoom column,
  and the "i" sits under the column, beside the legend, 8 px above the timeline.
- **Phone, up to 464 px tall** (a phone on its side): the "i" sits beside the legend, just
  above the sheet. From 480 px wide the legend also ends left of the zoom switch; narrower,
  its lines would wrap and grow into the year.

### Phone and narrow windows (below 1024 px; checked at 320, 390 and 768 px)

- **Header**, 56 px: the logo lockup, then a search button and a menu button. The menu
  is a sheet with the five pages and the theme button.
- **The globe** fills the window behind everything, turned to 20° E, 30° N.
- **The year** at the top left, under the header, at 64 px.
- **A bottom sheet** holds the controls, with two heights: closed, it shows the play
  button and the timeline (about 110 px); open, it adds the measurement, the view
  switch and the year's sentence. A drag, a tap on its handle or the keyboard opens it.
- **The legend** is a thin bar just above the sheet: the colour bar and its ends.
- **A tap** on a country outlines it and puts its card into the sheet (opening it);
  the card's button, or a second tap on the same country, opens the page, as
  CLIMATEDIARY-71 settles for touch. On the full-page map there is no page to
  scroll, so one finger moves the map and two fingers zoom; the cooperative gestures
  CLIMATEDIARY-71 adds for a map inside a scrolling page are not needed on the home page.

### The globe

- MapLibre's globe projection (MapLibre 6, already the site's map library), no extra
  library or tiles. At world zoom the world is a globe; zooming in turns it into the
  flat Web Mercator map as MapLibre does. The Globe/Flat switch sets the projection for
  the visit; the URL gains `proj=flat` only when it is flat.
- **First view**: the globe turned to show Europe, Africa and Asia (or the linked
  country, see below), filling about 85 % of the window's height on a desktop and 125 %
  of its width on a phone.
- **Slow turn**: until the visitor touches the map or a control, the globe turns east
  at one turn every two minutes. It stops for good on the first interaction, while the
  tab is hidden, and never starts under `prefers-reduced-motion`.
- **A linked country** (`country=<code>` from a country page) turns the globe to it and
  outlines it, flying there in 1.2 s, or jumping under reduced motion.
- **Space**: the canvas is transparent and the page behind it is the night background
  with a fixed field of small stars drawn in CSS (no image, no animation), and a soft
  blue atmosphere ring around the globe (MapLibre's sky `atmosphere-blend`, or a CSS
  radial gradient behind the canvas if that proves easier).
- **Without WebGL** the page shows the message and the Countries link the
  [world map](world-map.md) gives, centred on the night background.
- [World map](world-map.md) "Camera" changes: no 3:2 box and no frame of sea colour;
  the globe or the flat map fills the window. Keyboard use stays: one tab stop, arrows
  turn the globe (pan the flat map), `+`/`-` zoom, the centre's country is selected.

### The timeline

The track is 30 px tall and drawn as stripes, one per year of the range, so the time
slider itself tells the story. What it shows, in order of preference:

1. With a country selected (hovered, focused, tapped or linked), that country's stripes
   for the chosen measurement: its anomalies from the map file, coloured on the map's
   own scale.
2. Otherwise the world's series of the chosen measurement from `series/WLD.json`
   ([world series](world-series.md), CLIMATEDIARY-87): ERA5 over all land for mean
   temperature, a mean of the countries with records for the others, whose years under a
   quarter of the world's land are gaps.
3. Otherwise a plain track with decade ticks.

Years without a value are the "no records" tone. The marker shows the year shown on
the map; dragging anywhere on the track moves it.

As built (CLIMATEDIARY-90):

- Each year takes the colour the map gives the same number: the night ramp of the
  chosen view, and the map's plain ERA5 tone where an ERA5 country has no value (the
  value view). A year without records shows the legend's hatch through the track.
- A stripe is centred where the thumb stands for its year and reaches halfway to its
  neighbours. The stripes sit under the range input, which keeps its keyboard use and
  `aria-valuetext`; they and their caption are hidden from screen readers.
- The track follows the country the map names: the hovered or tapped one, else the one
  selected with the keyboard, else the linked one. A country with no records for the
  measurement is all hatch rather than the world. A linked country is named from the
  first paint, before the map has loaded.
- So that a mouse can reach the slider with a country's stripes, a new country counts
  once the pointer has rested on it for 0.15 s, the sea or space only after 0.6 s, and
  nothing changes the track while the pointer or focus is on the timeline. A map file
  that fails to load leaves the plain track, not "no records".
- The world's series counts only where it has a number in the field the map colours:
  the world's mean of the other measurements has anomalies only, and the map shows no
  ERA5 values, so the value view shows the plain track. The page embeds the world's
  arrays at build time.
- A small caption names what the stripes are: the country, or "The world's land". It
  sits at the track's top left, or at its top right while the marker is in the left
  half.

### The country card on the map

As "Desktop" says; on a phone it sits in the sheet. Its button is a link to
`/country/<slug>/`, so it opens in a new tab with the usual keys.

## Colour

### Two scenes

- **Night** is the map scene and the dark theme. **The map is always night**, in both
  themes: the globe in space is the design. The theme button changes the header,
  panels and sheet (dark glass or light glass) and every other page.
- **Day** is the light theme of the other pages, the current palette with the tokens
  below.

### Tokens

CSS custom properties in `global.css`, `light-dark()` pairs as now, plus a night set that
the home page applies to the map scene whatever the theme.

| Token | Day | Night | Use |
|---|---|---|---|
| `--bg` | `#f8f6f1` | `#070b10` | page |
| `--space` | | `#04070b` → `#0d1826` | the home background, radial from the globe's centre |
| `--surface` | `#ffffff` | `#0e141c` | cards on content pages |
| `--glass` | `rgb(251 249 244 / 0.92)` | `rgb(12 18 25 / 0.85)` | floating panels, with `backdrop-filter: blur(14px)` |
| `--line` | `#dcd7cb` | `rgb(255 255 255 / 0.12)` | borders, rules |
| `--text` | `#1b2129` | `#eef2f6` | text, the logo's ink |
| `--muted` | `#5a6470` | `#93a1b0` | secondary text |
| `--accent` | `#b3401d` | `#ff8a5c` | warm figures (+1.2 °C), the current page, the play button's focus |
| `--control` | `#7c7669` | `#6f7d8c` | edges of fields, selects and a chosen option, 3:1 on every surface |
| `--link` / `--focus` | `#1f5c99` | `#8cc4ff` | links, the 3 px focus outline |
| `--sea` | | `#0b141e` | the ocean on the globe |
| `--graticule` | | `rgb(140 170 200 / 0.08)` | 10° graticule on the globe |
| `--space-band` | | `#04070b` → `#13243a` | the night band of the content pages, lit from its bottom right |
| `--stars` | | | the still star field of the home and the night band, drawn over space |
| `--band-lead` | | `#c3ccd6` | the lead in the night band, readable over its globe |

- **Glass must stay readable over the brightest map colour.** At 0.85 opacity the
  muted text keeps at least 4.5:1 over the warmest end of the scale (checked: about
  5.3:1); lower opacity does not. Day glass over the night map needs 0.92 (at 0.88 the
  muted text falls to 4.45:1 over the sea); `tests/map-glass.test.ts` checks text, muted
  text and links over every night map colour in both themes. Without `backdrop-filter`, and under
  `prefers-reduced-transparency`, glass is the solid surface colour.
- The page keeps its CSP (`style-src 'self'`): no `style` attributes in the HTML.
  Colours that depend on data (legend bars, stripes) are SVG fills or set from script.

### Map colours

- **Multi-stop ramps.** The anomaly palettes become 11 stops instead of three
  (ColorBrewer RdBu and BrBG for day; night versions below), so a moderate anomaly is
  already clearly coloured. Domains stay as [map controls](map-controls.md) sets them.
- **Night anomaly ramp: dark in the middle.** On the night globe a normal year is a dark
  neutral and the colour grows with the anomaly, so warm and cold years glow and the
  globe is not a sheet of pale pink:
  `#7fc4ff #4a9be0 #2f6fae #28466a #262f3b #2a2f37 #4a2f33 #8a3b35 #c9533f #f2794f #ffb38a`
  (warmer palette; the colder palette is the same reversed; the wetter one uses the BrBG
  hues on the same lightness steps:
  `#eab380 #c48951 #8f632c #51431e #332e21 #2a2f37 #1b3c38 #005f55 #00877f #00afa2 #67d8bb`).
  The value view's sequential ramp keeps rising lightness on the dark sea, in five stops
  (`#4a3426 #874e30 #c7693a #ea8d57 #ffb27a`; by day
  `#fbe3cf #f4b98f #e98c4f #bb5c28 #8c2d04`).
- **The colour-blind test of [map controls](map-controls.md) still applies** to every
  new ramp, in both scenes: ends and middle apart under the three simulations, and the
  sequential ramp's lightness only rising. The build adjusts stops until it passes.
- **Quiet "no records"**: on night a fine hatch of `#222c37` lines on `#161e27`, on day
  `#d4ccbb` on `#ebe6da`. Its average tone still sits between the sea and the ramp's
  middle, as [world map](world-map.md) ("No data") requires, so it is never read as a
  normal year or as sea; it is just no longer louder than the data. The legend calls it
  "No records for this year". Until the map is always night, the day map's sea is
  `#ccd9e3`: against the former `#d6e0e8` the day hatch would be no lighter than the sea.
- **Borders** are the sea colour at 0.6 px, so countries read as shapes, not as a mesh.
  A selected or linked country is outlined in white, 2 px.
- **Stripes** (country pages, the timeline, the card) keep the
  [warming stripes](warming-stripes.md) palette and scale, unchanged.

## Type

- **Inter** (SIL Open Font License 1.1, the face of the logo's wordmark and the preview
  images) for everything, self-hosted as WOFF2 from `public/fonts/` (the CSP's
  `font-src 'self'` already allows it): weights 400, 600 and 800, subset to Latin,
  Latin Extended and Greek (for CLIMATEDIARY-44), about 30 KB each. Only 400 is
  preloaded; `font-display: swap`, with a system fallback whose metrics are adjusted
  (`size-adjust`, `ascent-override`) so the swap does not move the layout. Numbers use
  tabular figures (`font-variant-numeric: tabular-nums`) where values stand under each
  other or change in place (`.num`, tables of values); running text does not, as Inter's
  tabular set also widens its hyphens and spaces the digits of dates apart.
- Scale (desktop / phone):

| Role | Size | Weight | Tracking |
|---|---|---|---|
| The map's year | 148 px / 64 px, line height 0.8 | 800 | −0.05 em |
| Country name (h1) | 96 px / 58 px, line height 0.95 | 800 | −0.045 em |
| Page title (h1, other pages) | 56 px / 40 px | 800 | −0.03 em |
| Big figure (fact tiles, card) | 40 px / 30 px | 800 | −0.03 em |
| h2 | 28 px / 24 px | 700 | −0.01 em |
| Body | 16 px, line height 1.6 | 400 | 0 |
| Small and captions | 13 px | 400–500 | 0 |
| Labels | 12 px, capitals | 600 | +0.06 em |

## Spacing and shape

- A 4 px step: 4, 8, 12, 16, 24, 32, 48, 64. Floating panels sit 24 px from the window's
  edges on a desktop and 16 px on a phone (`--edge`); the header, the bands, the page and
  the footer keep the same distance, so the logo and the text line up.
- Radii: 14 px panels and cards, 10 px fields and dropdowns, 6 px the timeline track;
  text buttons, chips and the play button are round.
- Content pages keep a 72 rem width; prose stays at 42 rem.
- Shadows only on floating things: `0 10px 40px rgb(0 0 0 / 0.5)` at night, a soft
  warm shadow by day.

## Controls

CLIMATEDIARY-154. Every form control takes its look from `web/src/styles/controls.css`; a
page sets widths, and tighter sides or smaller type where a button has little room.

- **Fields and dropdowns** are 44 px high (`--control-height`) with 12 px at the sides, a
  1 px `--control` edge, `--muted` under the pointer and the accent when what they hold is
  refused (`aria-invalid`), and the site's focus ring. They are styled by element, so a new
  one has the look without a class.
- **The dropdown's arrow** is the site's own, the same in every browser: 16 px wide, 12 px
  from the edge, and the words end 8 px before it. The browser's own arrow sat against the
  edge and could not be moved.
- **Dropdowns stay native `<select>`s.** The open list is the browser's. A widget of our own
  would match the page, but would have to do again what the select gives for nothing: typing
  a name to jump to it, the phone's own picker, screen reader support, and a list that may
  leave the window. No list on the site needs more than that.
- **Names** are bold, above the field (`.form-field`). In the map's panel and the reference
  period, which is the same control on other pages, the name sits inside the dropdown
  (`.boxed`), as the panel is narrow and must fit short windows.
- **Text buttons** are pills: the accent for the page's main action (`.button`), outlined for
  any other (`.quiet`), and the text colour (`.ink`) where the accent would mislead: the
  consent banner's two answers, which must look equal and neutral, and the map's country
  card, as the accent is the colour of warm countries on the map.
- **Kept different, on purpose:** the header's round buttons and find box are 40 px, to fit
  its 56 px on a phone; the arrows of a country page's section bar are 40 px wide with the
  bar's own corners, to lie over its links; the consent banner's buttons are 40 px on the map, which it covers.
  The map's tools are not form controls and keep to the space the globe leaves: the zoom
  column's joined cells (40 px), the two halves of the view switch (36 px in a 46 px frame)
  and the years button (36 px), which stays behind the round play button beside it, the
  timeline's main one. The × of a place on Compare belongs to its chip.

## Motion

| What | How | Under reduced motion |
|---|---|---|
| Globe on arrival | one turn per 2 min until first interaction | still |
| Playing the years | one year per 700 ms ([world map](world-map.md)), countries fade to the new colour in 250 ms (MapLibre paint transition) | steps without fades |
| A linked or searched country | fly to it in 1.2 s | jump |
| Panels, sheet, card | appear in 200 ms (opacity and 8 px rise), card 120 ms | appear at once |
| Hover | outline at once, no movement | the same |
| Moving to another page | the header stays; the new page fades in over the old one in 240 ms, rising 8 px (see "One site") | the page loads at once |

Nothing moves on its own except the first turn of the globe and playing, which the
visitor starts.

## One site

CLIMATEDIARY-104. Dean, 2026-12-04: going from the map to any other page felt like jumping
"from a nice fancy beautiful page to normal pages". Three directions were drawn by
restyling the live About, Countries and Greece pages (desktop and phone, both themes):
**A, a night band** at the top of every page; **B, night by default** for the whole site;
**C, a day sheet** rising over a night scene that stays behind every page. Dean chose A,
with subtle page transitions.

- **The header is night on every page**, as on the map: the same solid night bar in both
  themes (glass let a light page show through and turned it grey), so the one thing that stays on screen between pages never changes colour. Its
  phone menu and the Find a country list are night with it.
- **The night band**: every content page (Countries, Methodology, Data, About, Privacy,
  a glacier with its breadcrumb, the page not found) opens with a band of the home's night scene: the still star field
  (`--stars`, shared with the home page) over space lit from the bottom right
  (`--space-band`), and the edge of a night globe at the right. It holds the page's title
  (the page title size, `--text` at night) and its lead (`--band-lead`, `#c3ccd6`, lighter
  than `--muted` so that it keeps 4.5:1 over the globe). Below the band the page follows
  the theme as before. On a phone the globe sinks to the band's bottom right corner,
  behind the words; from 640 px the title and lead stop short of it, so a long title
  wraps rather than run over it.
- **The band's globe** is a static SVG drawn at build time, like the locators
  (`/night-globe.svg`, 560 px, the locator's colours with no country picked out, turned to
  20° E, 30° N as the map opens): about 14 KB compressed, the same file on every page and
  cached for a day like the locators, so content pages load no map library and no
  tiles.
- **Country pages**: the stripes hero fades into the night rather than the page colour,
  in both themes, so the name and breadcrumb are white on night under the night header,
  as on the band. Below the hero the page follows the theme.
- **Page transitions**: cross-document view transitions (`@view-transition`), where the
  browser has them (Chrome and Edge, Safari 18.2): the header is its own transition
  group, so between content pages it stays put (to and from the map, whose header spans
  the whole window, its items glide to their places); the new page fades in over the old
  one in 240 ms, rising 8 px.
  Browsers without them load the page as before; under `prefers-reduced-motion` there is
  no transition.
- **Contrast**: `tests/page-band.test.ts` checks the band's text, lead and links over the
  band and its globe, and the hero's text and links over the faded stripes (4.5:1 or
  more); both are night whatever the theme, so one check covers both themes.

## Header, footer and the other pages

- **Header** on every page but home: the same items as on the map, as a 64 px bar
  (56 px on a phone) that sticks to the top with the solid night background (see "One
  site"); the phone menu as on home. The theme button stays a round icon button.
- **Find a country**: a combobox over the names in `countries.json` (accents and case
  ignored, as on the Countries page), which opens the country's page; on the home page
  it also turns the globe to the country. `/` focuses it. Without JavaScript it is a
  link to the Countries page. [Site shell](site-shell.md) ("Find a country") gives the
  keys and the event the home page takes to turn the globe.
- **Footer** (not on home), since CLIMATEDIARY-102 two short lines in small type: the
  data version with its link and refresh date, Sources and licences, Privacy, Cookie
  settings and "Code on GitHub (MIT)"; then the same short credits line as home's "i"
  below. Each source's full credit, in the exact words its licence asks for, is on the
  Data page ("Sources"; see [published outputs](published-outputs.md)), one link away.
- **Home's "i"** (CLIMATEDIARY-102): the home page has no footer, so what it would give
  sits behind one round "i" button above the legend (above the legend's bar on a phone):
  the short credits line ("Credits: ..."), then the data version, Sources and licences, Privacy and Cookie
  settings. It is a `<details>` (works without JavaScript), closes on Escape (focus back
  to the button) and on a click elsewhere, and is closed when the page opens. The credits
  line names each source of the manifest by a short name (`mapCredits` in
  `lib/credits.ts`): "NOAA NCEI", "Contains modified Copernicus Climate Change Service
  information <year> (ERA5 through the World Bank)", "NOAA GML and Scripps", "NSIDC",
  "Made with Natural Earth" (always: the boundaries ship with every build); the full
  notices, the Copernicus disclaimer among them, are a link away on the Data page
  (`/data/#sources`). The open menu scrolls on a short window rather than run under the
  header, and stays open while the consent banner it opened is answered. That meets each
  licence (checked 2026-12-04, recorded on CLIMATEDIARY-102): ERA5 and the World Bank
  portal are CC BY 4.0, whose section 3(a)(2) allows the credit as a link to a page that
  carries it, and the Copernicus notice keeps its own words; NOAA and NSIDC data are
  public domain with a credit asked; Natural Earth asks for none; the globe uses no map
  tiles. MapLibre's own attribution control is off: it opened into a line across the map.
  A source without a short name, and the sample set, keep their whole credit.
- **Countries**: the search box at the top; each row gets its stripes as a small
  thumbnail (the [warming stripes](warming-stripes.md) SVG, loaded lazily) where the
  country has them.
- **Methodology, Data, About**: the new type and tokens, prose at 42 rem, tables and
  source cards as now. No new content.

## Country pages

Same sections and order as [country pages](country-pages.md), with a new top:

1. **Stripes hero**: the country's warming stripes across the full window width, 400 px
   tall (300 px on a phone), fading into the night over its lower half (see "One site"). The
   breadcrumb (with the country's **name**, not its code), the name in large type and
   one line (what the stripes show, the years and the stations) sit on the faded part,
   where the night covers at least 88 % of the stripes, so the text keeps its
   contrast in both themes. Without stripes, the hero is plain night.
2. **Locator**: a small night globe (150 px) at the hero's right, turned to the
   country and filling it with the accent, linking to the map with `country=<code>`;
   hidden on a phone, where "Show on the map" is a link under the name. It is a
   static SVG rendered at build time from the boundary file, not a MapLibre map.
3. **Fact tiles**: four tiles from the published values: the trend since 1971 with its
   interval and the change between normals; the latest year's anomaly; the years
   covered; the stations and source. A tile whose value the set does not have is left
   out. The ERA5 notes of [country pages](country-pages.md) follow under the tiles.
4. **Section bar**: a sticky glass bar listing the sections (the chart groups, Latest
   values, Not shown, Sources), marking the one in view; where more of them lie to a side, that side fades out.
5. **Charts in two columns** from 1024 px, one below. Each chart keeps its one-line
   finding under it; the longer explanation (how it is computed, baselines, sources)
   moves into a "How this is made" disclosure per chart, so the page is about half as
   long without losing any text.

The projections (CLIMATEDIARY-55) and the smoothed line (CLIMATEDIARY-81) take this
layout as they land.

## Accessibility

Checked over the whole site in CLIMATEDIARY-26:

- Every control on the map is a real button, select or slider with a name; the map stays
  one tab stop with its keyboard rules; the big year and the stripes track are hidden
  from screen readers, the slider and its `aria-valuetext` are not.
- Contrast: text on glass is checked against the brightest map colour (see "Tokens");
  hero text sits on the faded part of the stripes.
- Focus: a 3 px outline in `--focus` on every control, visible on glass and on the map. On
  the small round and stacked buttons that float over the night it lies inside the button,
  as the day theme's blue is too faint outside it. Nothing focused is left under the sticky
  header or a country page's section bar (`scroll-padding-top`).
- Tables wider than their place scroll sideways, and are a named Tab stop only while they
  do (`web/src/islands/scroll-tables.ts`).
- `web/tests/e2e/accessibility.spec.ts` checks this with axe and the keyboard
  ([end-to-end tests](end-to-end-tests.md)).
- Reduced motion and reduced transparency as above.
- The Countries page and Find a country remain the list alternative to the map.

## Performance

The globe adds no library (MapLibre 6 is already loaded) and no tiles. New weight: the
fonts (about 30 KB loaded at first, 90 KB in all) and a little CSS. `backdrop-filter`
on four small panels is cheap; the star field is a CSS gradient. CLIMATEDIARY-33 sets the
budget.

## Build

Done in the items below, after the web items running on 2026-12-03 (34, 38, 55, 70, 71,
82) have merged; each is blocked by the ones whose files it shares.

| Item | What | Blocked by |
|---|---|---|
| CLIMATEDIARY-84 | Heading: night globe redesign | |
| CLIMATEDIARY-85 | Tokens, Inter, header with phone menu, footer | 34, 38, 55, 70, 82 |
| CLIMATEDIARY-86 | Multi-stop ramps, night ramps and the quiet "no records" | 55, 71 |
| CLIMATEDIARY-87 | Pipeline: the world's series of the mapped measurements | |
| CLIMATEDIARY-88 | Find a country in the header | 85 |
| CLIMATEDIARY-89 | The full-page home with the globe, panels and phone sheet | 34, 71, 85, 86 |
| CLIMATEDIARY-90 | The stripes timeline | 89 |
| CLIMATEDIARY-91 | Country pages: stripes hero, locator, fact tiles, two columns | 34, 55, 85, 86 |
| CLIMATEDIARY-92 | Countries thumbnails and the content pages' type | 38, 70, 85 |
| CLIMATEDIARY-93 | Preview images in the night style | 85 |

CLIMATEDIARY-26 (mobile and accessibility) and CLIMATEDIARY-33 (performance budget) are
best run after these.

## Decisions

- 2026-12-03, CLIMATEDIARY-83: direction A, the night globe, chosen by Dean from two, with
  the globe opening first and flat on zoom. The map is always night; the theme button
  changes the panels and the other pages.
- 2026-12-03, CLIMATEDIARY-89, own choices in building the home page: the globe turns
  flat between zoom 3 and 5; the header on the home page is always night (a shade over the
  globe, as it floats over the night scene in both themes); on a phone the country card
  sits under the header rather than in the sheet, so the second tap on the globe's middle
  is not covered; the sentence says "countries with data", as ERA5 countries count; the
  stripes on the card wait for CLIMATEDIARY-90 with the timeline's. Details in
  [world map](world-map.md) and [map controls](map-controls.md).
- 2026-12-04, CLIMATEDIARY-104: A, the night band, chosen by Dean from three, with subtle
  page transitions: a night header on every page, a night band with the globe's edge at
  the top of every content page, and the country hero fading into the night. See "One
  site".
- 2026-12-25, CLIMATEDIARY-154, own choices after Dean asked for the controls and pages to be
  made consistent: one style for every field, dropdown and text button, native dropdowns
  kept, a solid header, the night band on glacier pages, and tabular figures for values
  only. The year menu on the map is solid, as it opens over the legend. Reasons under
  "Controls", "One site" and "Type".
