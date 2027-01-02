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
  par after the first paint
    P->>I: import() the island and MapLibre
    P->>S: /boundaries/countries.<hash>.geojson
    P->>S: /files/<version>/map/<measurement>.json
  end
  I->>S: MapLibre's stylesheet and worker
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
  `npm exec`, not as a dependency, since it pulls in native modules for one step run by hand;
  that needs the network and leaves mapshaper's own dependencies unlocked, which is
  acceptable because the output is committed and its test shows any change. A
  unit test checks the file: 249 distinct ISO codes, nothing but `iso3`, the name matching
  its content.
- **Names** come from `countries.json` of the set, not from the boundary file, so the map
  and the country pages name a country the same way.
- **Map data.** The map file of the chosen measurement is fetched whole from
  `/files/<version>/map/<id>.json` and kept, so moving the slider or playing never waits on
  the network; switching back to a measurement reuses it.

## Drawing

- **Layers.** A plain background (the sea), a "no data" layer, a value layer, the ERA5
  dots and the borders. The source is GeoJSON with `promoteId: "iso3"`, so each country's
  value is a feature state: a new year sets 249 numbers and the GPU recolours, with no
  re-parse or new source.
- **Colour.** By the difference from the 1991–2020 normal or by value, on a fixed scale
  per measurement ([map controls](map-controls.md), "Colour scales"); the palettes are
  in `src/lib/map/colour.ts`, the scales in `src/lib/map/scales.json`.
- **No data.** A country without a shown value for the year in the array the map colours
  by (the anomaly, or the value without anomalies) is drawn with a quiet diagonal hatch,
  "no records", except an ERA5 country in the value view ("ERA5" below).
  Its lines are in no scale, and its average tone sits between the sea's and the anomaly
  palettes' near-white (light theme) or dark neutral (dark theme) middle, so even a small
  country without data does not pass for a normal year or for sea, yet is no louder than
  the data. A test checks it. The tooltip says "No
  data" for exactly the hatched countries. The three ownerless areas of the boundary rule
  are not in the file and show the sea.
- **ERA5.** A country whose series on the map is ERA5 (its `source` in the map file) is
  covered with a pattern of ringed dots, unlike the "no data" stripes, in every year it
  has an anomaly; a year without one is hatched like any other. The map holds
  only its anomalies (ERA5's values are not mixed with the stations'; the series file has
  them), so in the value view such a country is not hatched: it takes a plain tone that is
  in no scale, under the dots. The tooltip names the source ("ERA5 reanalysis") and, in
  the value view, says that this map has only anomalies for it and gives the anomaly. The
  legend explains the dots
  for a measurement whose map holds an ERA5 country, in each view's words
  ([methodology](methodology.md#mean-temperature-from-era5)). The sample set holds one
  such country (Chad), and tests cover its colouring, tooltip and legend in both views.
- **Always night** (CLIMATEDIARY-89). The map's own colours (sea, borders, outline, hatch,
  dots, a 10° graticule) are the dark set in `colour.ts` in both themes: the globe in space
  is the design ([visual design](visual-design.md), "Two scenes"). Borders take the sea's
  colour; the outline of a hovered, selected or linked country is white, 2 px. The theme
  button changes the panels around the map, not the map. The light set stays for the
  stripes' "no records" swatch on other pages.

## Restricted values

Where the manifest marks a measurement's map file as holding restricted values
([published outputs](published-outputs.md#restricted-values); CLIMATEDIARY-76), the legend
says "Not for commercial use." while that measurement is shown, in both views and against
any reference period, on a phone too. Its "Licences" button opens a popover that says the
values may not be used commercially, names each licence from the manifest with its link
and conditions (ECA&D's citation among them) and links the Data page's licences. The lines
and popovers are in the page as built, one for each restricted map, so the browser only
shows the one for the measurement; the map island and its files are unchanged. A popover,
because several licences with their conditions do not fit in the legend. In the sample set
the precipitation map is restricted and the temperature map is not.

## Using it

- **Hover** shows the country card ([map controls](map-controls.md), "Country card"),
  which follows the year while the mouse rests. It sits beside the pointed place, above it
  near the bottom edge and moved in from the sides, so it stays in the window. While it
  follows the mouse it takes no clicks; a click on the country opens the page.
- **Touch** (CLIMATEDIARY-71, CLIMATEDIARY-89). A first tap on a country shows the card and
  outlines it; a second tap on that country, or the card's link, opens its page. On a
  phone the card sits under the header, over the year, so the middle of the globe stays
  free for the second tap. The card follows the year, and its place while the map moves.
  It goes away when that place leaves the view, on a tap on the sea or in space, and with a
  new measurement; a tap on another country moves it there. The home page has nothing to
  scroll, so one finger moves the map and two zoom; the cooperative gestures of the
  scrolling page are gone. Double-tap zoom and tap-then-drag zoom are off for fingers: the
  first would swallow a quick second tap, the second starts with one.
- **Mouse or finger** is told by the last pointer event, not by the kind of device, so a
  laptop with a touch screen gets both: with a mouse a double click zooms in.
- **Off the globe.** Space around the globe is not a country: MapLibre finds the country
  at the nearest point of the globe's edge, so a point is first checked to be on the earth
  (it projects back onto itself) before it is hovered, tapped or clicked.
- **A linked country.** A country page links to the map with `country=<code>` in the URL
  (CLIMATEDIARY-22); the globe turns to it (to the middle of its largest part, in 1.2 s,
  or at once under reduced motion) and outlines it, and the controls keep it in the URL.
- **A searched country** (CLIMATEDIARY-98). On the home page, choosing a result of
  [Find a country](site-shell.md#find-a-country) turns the globe to it the same way, also
  when it is already the outlined one, closes the phone's sheet, shows its card with
  focus on the card's link, says the card's words in the live region and writes
  `country=<code>` to the URL. The card waits in the middle of the view while the globe
  flies, then keeps to the country as a tapped card does (it stays put when a cut-short
  flight leaves the country out of sight). It takes clicks, and while the focus is on its
  link the mouse moving over other countries leaves it alone, so the way to the link can
  cross them (a click still opens the country under it). Once the focus has left it
  (Tab, a click or tap on the map) the mouse names countries again; a click on the sea or
  in space, a tap elsewhere, keyboard use of the map or a new measurement puts it away.
  Near the middle of the window a card that stays put keeps its side, so a country the
  globe turned to does not send it across at the next move. A region, a country without
  a shape, and any choice while the map is not drawn, loads another measurement or is
  covered by a message, open the place's page.
- **Click** (of a mouse) opens the country's page (`/country/<code>/`), from the `iso3` of the
  feature; no reverse-geocoding service is called (F13). Only codes the set lists get a
  link and a pointer cursor.
- **Keyboard.** The map is one tab stop. `+`/`-` zoom and arrow keys turn the globe, or
  pan the flat map (MapLibre's own keys); the country under the centre of the map is
  selected, outlined, shown on the card and named with its value in a live region, and
  Enter opens its page; Tab moves on to the card's link and Shift+Tab back to the map, keeping the selection; focus reaching the map stops the slow turn. Enter only opens a country already named: after a mouse click on the
  map, the first Enter selects. A crosshair marks the
  centre while the map has keyboard focus. The Countries page (`/countries/`) lists every
  country for anyone who prefers a list.
- **Slider.** The timeline along the bottom: play/pause before the slider, the step
  back and step forward buttons in the menu at its end ([map controls](map-controls.md),
  "Year range").
  Playing starts over when it is at the last year of the range: from the range's first year
  if the visitor set it, else from the first year in which at least half as many countries
  have a value as in the best-covered year (CLIMATEDIARY-160; 1950 for mean temperature),
  worked out from each map file when the site is built. The count is of the default view
  (anomalies against 1991–2020 where the measurement has them), also in the value view and
  under another reference period. A range that ends by that year plays from its first year,
  and a start set back to the first year counts as not set. From an earlier year it goes on. It advances one
  year every 700 ms on a fixed timer whatever the drawing takes, and stops at the last
  year of the range. Changing the measurement stops it; a one-year range cannot play. The
  button's label says Play or Pause. At the ends of the range the step buttons are marked
  `aria-disabled`, not disabled, so keyboard focus stays on them. The URL is written with
  `history.replaceState` as in the site shell, 250 ms after the last change, as browsers
  refuse many address changes in a short time (Safari throws after 100); so a dragged
  slider writes it once it rests, and playing writes every year.
- **Errors.** A failed load ends in a message with a Retry button; without WebGL the
  placeholder says so, with a link to the Countries page ([map controls](map-controls.md),
  "Loading and errors").
- **Resizing** is MapLibre's own: it watches its container and redraws at the new size.
  Nothing is fetched or rebuilt. Until the visitor has moved the map, the first view is
  framed for the new size again.
- **Camera** (CLIMATEDIARY-89). The map fills the window behind the controls; its canvas
  is transparent over the night background and its stars. No world copies, no rotation or
  pitch.
  - **Globe**: MapLibre's vertical-perspective projection at world zoom, turning into Web
    Mercator between zoom 3 and 5 (MapLibre's own "globe" does so at 10 to 12; countries
    are the finest detail here, and the map stops at zoom 7). A sky with
    `atmosphere-blend` draws the blue ring of air, gone once the map is flat.
  - **First view**: turned to 20° E, 30° N, the globe's outline about 85 % of the window's
    height from 1024 px and 125 % of its width below (no more than 85 % of the height
    above the sheet, for an upright tablet). The camera sees the globe in perspective, so
    its outline is about 0.8 of the sphere's size at that zoom; the zoom is set for the
    outline. On a phone the map's padding puts the centre above the closed sheet. Zooming
    out stops at a globe half the window's smaller side.
  - **Slow turn**: east at one turn every two minutes, until the first pointer, wheel or
    key on the map or any use of a control; paused while the tab is hidden; never under
    `prefers-reduced-motion`. A slow frame moves it no more than 0.1 s would.
  - **Keep turning** (CLIMATEDIARY-158): a toggle under the Globe/Flat switch, off until
    the visitor presses it, hidden on the flat map. On, the globe turns once a minute and
    rests while it is pressed or dragged, while the camera eases, while a country is named,
    while the map has keyboard focus, when zoomed in past the first view by more than half
    a level, and for 5 s after the last action on the map. Other controls, playing among
    them, do not stop it. The choice is kept in local storage (`globe-spin`, listed on the
    privacy page), not in the URL. Under `prefers-reduced-motion` a stored choice does not
    start the globe, and a press still does. It is apart from the slow first turn above,
    which stays as it is.
  - **Flat** (the Globe/Flat switch, `proj=flat` in the URL only when flat): Web Mercator
    with the world across the window's width, centred at 0°, 30° N; without world copies
    it is never narrower than the window.
  - The view itself (centre, zoom) is not in the URL.
- **Without WebGL** the placeholder says the map cannot be drawn and links to the
  Countries page.

## Credits

There is no basemap, so no tile credit. The boundary file's credit, "Made with Natural
Earth", is a constant beside its URL (`src/lib/map/boundaries.ts`), since the file ships
with every build whatever the data set; it closes the short credits line whatever the
set. Natural Earth's terms do not require it. The home page has no footer
(CLIMATEDIARY-89), and since CLIMATEDIARY-102 MapLibre's attribution control is off: one
"i" above the legend opens the short credits line, the data version with its release,
Sources and licences (the Data page's "Sources", with every credit in full), Privacy and
Cookie settings ([visual design](visual-design.md), "Home's i").

## For later items

- **CLIMATEDIARY-28** (deploy, CSP): the map works under its CSP as deployed. The worker
  is a file of the site handed to MapLibre with `setWorkerUrl`, so `worker-src 'self'`
  covers it; MapLibre's stylesheet is a file too (`style-src 'self'`), its icons are
  `data:` images, and no other origin is contacted. Checked by serving the build with the
  CSP of `dist/_headers`.
- **CLIMATEDIARY-35** (station points) added a layer to the same map, off by default:
  [stations](stations.md), "On the map".
