# World map

Design for CLIMATEDIARY-20: the home page's world map, coloured by the chosen measurement
for one year, with a time slider. It fills the placeholder the site shell left
([site shell](site-shell.md)) and follows decision 4 of the [architecture](architecture.md):
MapLibre GL JS over the Natural Earth boundary file of
[the boundaries note](../research/boundaries.md), with no basemap tiles. The 2023 map
bundled a 753 KB GeoJSON into the main script and rebuilt the map on every window resize
(review F20, F21); this one does neither.

## Loading

```mermaid
sequenceDiagram
  participant P as Page (HTML, controls)
  participant I as Map island (own chunk)
  participant S as Site files
  P->>P: first paint: controls, URL state, placeholder
  P->>I: import() after the first paint
  par
    I->>S: maplibre-gl (its own chunk and worker)
    I->>S: /boundaries/countries.<hash>.geojson
    I->>S: /files/<version>/map/<measurement>.json
  end
  I->>P: map drawn in the placeholder
  P->>I: slider, play, measurement: show(state)
```

- **Page first.** The page renders the controls and the URL state as before. Once the
  browser reports its first paint (paint timing; two animation frames where it has none),
  its script imports the map island (`src/islands/world-map.ts`), which imports MapLibre,
  and fetches the boundary file and the map file at the same time. Vite puts the island
  and MapLibre in chunks of their own, so the page's own script stays a few kilobytes and
  works (slider, URL) before the map arrives. MapLibre's stylesheet is added by the island
  too: imported as CSS, Astro would put it in the page's head, where it holds up the first
  paint. Its worker is a file of its own, handed to MapLibre with `setWorkerUrl`.
- **Boundary file.** `web/public/boundaries/countries.<hash>.geojson`: the pipeline's
  boundary file (249 entries, the agreed rule) simplified with mapshaper 0.8.17,
  `-simplify 2% weighted keep-shapes`, keeping only `iso3`, written with `precision=0.001`.
  245 KiB raw and 81 KiB gzip. The hash in the name (first 12 hex digits of its
  SHA-256) lets the host cache it for good. `npm run boundaries` regenerates it from a
  local pipeline run (`../pipeline/data/out/boundaries.geojson` unless a path is given)
  and writes `src/lib/map/boundaries.ts` with its URL. mapshaper runs through a pinned
  `npm exec`, not as a dependency, since it pulls in native modules for one step run by hand. A
  unit test checks the file: 249 distinct ISO codes, nothing but `iso3`, the name matching
  its content.
- **Names** come from `countries.json` of the set, not from the boundary file, so the map
  and the country pages name a country the same way.
- **Map data.** The map file of the chosen measurement is fetched whole from
  `/files/<version>/map/<id>.json` and kept, so moving the slider or playing never waits on
  the network; switching back to a measurement reuses it.

## Drawing

- **Layers.** A plain background (the page's colour), a "no data" layer, a value layer
  and the borders. The source is GeoJSON with `promoteId: "iso3"`, so each country's
  value is a feature state: a new year sets 249 numbers and the GPU recolours, with no
  re-parse or new source.
- **Colour.** By anomaly, the comparison with the 1991–2020 normal that the page talks
  about, on a continuous diverging scale centred on the normal: 0, or 100 when the
  anomaly unit is `% of normal`. The scale spans the 95th percentile of the distance
  from the centre over all countries and years of the file, rounded up to a round
  number, so it stays fixed while the slider moves and one outlier does not wash out
  the rest. Values beyond it take the end colour. A measurement without anomalies
  (`anomaly_unit` null) is coloured by value on a sequential scale. This range is a
  display setting, not a climate number; the values themselves are only read.
  Palettes, in `src/lib/map/colour.ts` and nowhere else: blue to red where more means
  warmer (temperatures, hot days, cooling degree days), red to blue where more means
  colder (frost days, heating degree days), brown to blue-green for precipitation. The
  legend and the picker come with CLIMATEDIARY-21, which may replace these.
- **No data.** A country without a shown value for the year is drawn with a diagonal
  hatch in a neutral grey, which no point of any scale matches. The three ownerless
  areas of the boundary rule are not in the file and show the background.
- **Theme.** Colours are read from the page's CSS custom properties and re-read when the
  theme changes (the toggle or the system setting), without reloading the map.

## Using it

- **Hover** shows the country's name, value and anomaly for the year in a tooltip.
- **Click** opens the country's page (`/country/<code>/`), from the `iso3` of the
  feature; no reverse-geocoding service is called (F13). Only codes the set lists get a
  link and a pointer cursor.
- **Keyboard.** The map is one tab stop. `+`/`-` zoom and arrow keys pan (MapLibre's
  own keys; at the whole-world view only up and down move); the country under the centre of the map is selected, outlined and named
  with its value in a live region, and Enter opens its page. A crosshair marks the
  centre while the map has keyboard focus. The Countries page lists every country for
  anyone who prefers a list.
- **Slider.** Beside the year slider: step back, play/pause and step forward buttons.
  Playing starts from the first year of the range when it is at the last, advances one
  year every 700 ms on a fixed timer whatever the drawing takes, and stops at the last
  year of the range. Changing the measurement stops it. Every step writes the URL with
  `history.replaceState` as in the site shell, so the address always names the year shown.
- **Resizing** is MapLibre's own: it watches its container and redraws at the new size.
  Nothing is fetched or rebuilt. Until the visitor has moved the map, the world is fitted
  to the new size again.
- **Camera.** No world copies, no rotation or pitch. Without world copies MapLibre zooms
  until the world fills the map's width, so the map is a 3:2 box (the world from 58° S to
  84° N in Web Mercator) centred in a frame of the sea's colour, and the whole world shows
  at any window size. The view is not in the URL (the shell's state is measurement and
  years).
- **Without WebGL** the placeholder says the map cannot be drawn and links to the
  Countries page.

## Credits

There is no basemap, so no tile credit. The boundary source's credit ("Made with Natural
Earth", from the manifest's `naturalearth` source) is shown in the map's attribution
control as well as the footer; Natural Earth's terms do not require it.

## For later items

- **CLIMATEDIARY-21** (picker, legend, colour scale): `colour.ts` gives the scale's
  centre, range and palette; a legend reads them from there.
- **CLIMATEDIARY-28** (deploy, CSP): MapLibre starts its worker from the site's own
  script, so the CSP needs `worker-src 'self' blob:`; no other origin is contacted.
- **CLIMATEDIARY-35** (station points) adds a layer to the same map.
