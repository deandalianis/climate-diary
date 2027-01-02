# Site shell, data loading and URLs

Design for CLIMATEDIARY-19: the frame every page of the new site sits in, how the build
reads a published output set ([published outputs](published-outputs.md)), and the site's
URLs. The map (CLIMATEDIARY-20), the country picker (21), the country pages (22) and the
charts (23) build on it and fill in the placeholders it leaves.

## Data at build time

```mermaid
flowchart LR
  rel["GitHub release<br/>data-&lt;version&gt;"] -->|npm run data| env
  env["DATA_DIR<br/>(any output set)"] --> load
  local["web/.data/<br/>(a local pipeline run, not in Git)"] --> load
  sample["web/sample-data/<br/>(made-up sample, in Git)"] --> load
  load["src/lib/data/<br/>check and load"] --> pages["Pages, rendered at build"]
  load --> files["/files/&lt;version&gt;/map/&lt;id&gt;.json<br/>for the map"]
```

- **Which set.** The first of: `DATA_DIR`, a folder holding one output set (relative to
  `web/`); `web/.data/`, when it holds a set (a copy of a local pipeline run, ignored by
  Git); else `web/sample-data/`, the committed sample.
- **The release.** CI builds and deploys the site from the newest data release
  ([deploy](deploy.md), "Data"), or the version in `DATA_VERSION`. `npm run data`
  (`scripts/fetch-data.mjs`) finds it through the GitHub API (with `GH_TOKEN` or
  `GITHUB_TOKEN` when set, for the rate limit) and downloads the assets of the GitHub
  release `data-<version>`: `manifest.json`, `site-data.zip` and
  `site-data-restricted.zip` ([published outputs](published-outputs.md), "Restricted
  values"). Each zip must hold exactly the JSON files the manifest puts in it, with their
  size and SHA-256; the set is unpacked into `web/.data/release/`, which a build reads
  only through `DATA_DIR=.data/release`. Nothing is downloaded by `npm run build` or
  `npm run dev` themselves, so tests and a fresh checkout need no network.
- **Links to the release.** On every page built from a set that is not the sample, the
  footer's data version (on the home page, which has no footer, the one behind the map's
  "i") links to the release, and the Data page links it, its
  `manifest.json` and each Parquet table. A local pipeline run shows the same links,
  which lead nowhere until its version is released.
- **The sample.** `scripts/sample-set.mjs` (`npm run sample`) writes `web/sample-data/`:
  a few countries, a region and three measurements, every value from a formula, shaped
  exactly as `pipeline/schema/` says and with a manifest that checksums it. It is not
  real data and says so: its one source, `sample`, has the credit "Sample data made up by
  a formula; these are not climate records", and every page built from it carries a banner
  saying the same (`isSample` in `src/lib/data/load.ts`). Unit tests check the folder is
  what the script writes and that it passes every check below. Later items extend the
  sample when they need more of the contract (decades, trends).
- **Checks.** Before any page is rendered, the loader checks every JSON file of the set
  against the manifest (size and SHA-256), refuses a `schema_version` the site does not
  support (now only `1`) and validates each file it reads against the JSON Schema in
  `pipeline/schema/` (Ajv, at build time only). Any failure stops the build; a broken set
  is never deployed.
- **Types.** `src/lib/data/schema.ts` is generated from `pipeline/schema/*.schema.json` by
  `npm run types` (json-schema-to-typescript) and committed. A unit test regenerates it and
  fails when it differs, so a schema change cannot leave the site's types behind.
- **No numbers in site code.** Pages read values, units, decimals and credits from the set.
  Formatting uses each measurement's `decimals` from `measurements.json`.
- **Map files.** `map/<id>.json` is served as `/files/<version>/map/<id>.json`, a static
  endpoint rendered from the set. The data version in the path lets the host cache the
  files for good; a new set gets new URLs.

## Years

Years are plain integers everywhere (`first_year + i`), never `Date` objects. The 2023 site
turned `"2020"` into a `Date`, which is midnight UTC on 1 January, and so 31 December 2019
for a visitor west of Greenwich (review F6). `src/lib/years.ts` holds the only year
helpers: parsing a year from text (digits only, no `Date`) and the year of an array entry.
A unit test runs them with `TZ=America/Los_Angeles` (UTC−8). The one date the site shows,
the manifest's `generated_at`, is formatted in UTC.

## URLs

All lower case, every page ending in a slash (`trailingSlash: "always"`, one
`index.html` per folder), so a page has one address.

| URL | Page |
|---|---|
| `/` | Map (CLIMATEDIARY-20) |
| `/countries/` | Every country and region, by name ([country pages](country-pages.md)) |
| `/country/<slug>/` | One country or region ([country pages](country-pages.md)) |
| `/about/` | What the site is |
| `/methodology/` | How the numbers are made (from `docs/design/methodology.md` later) |
| `/data/` | Data version, sources with licence and citation, the set's Parquet tables |
| `/use-with-ai/` | How a reader's own AI assistant can answer from the data ([Use with AI](use-with-ai.md)) |
| `/files/<version>/map/<id>.json` | Map data, fetched by the map |
| `/files/<version>/stations/…`, `/files/<version>/station-counts/<id>.json` | The set's [station files](stations.md), fetched by the station layer and the country pages' lists |
| `/files/<version>/words/<language>.<hash>.json` | The [words](translations.md) of a country page's scripts, fetched when they need them |
| `/fr/…`, `/el/…` | Every page above in French and in Greek ([translations](translations.md)); the files are shared |
| 404 | Any other address (`404.html`, which Cloudflare Pages serves) |

**Country slug.** The lower-case code (`/country/grc/`, `/country/wld/`). Codes are stable
across data versions, and names are not: Natural Earth renames countries ("Swaziland" to
"eSwatini"), and a renamed slug would break links. The page title and heading carry the
name for readers and search engines.

### Map state in the URL

The map's view is in the query string, so a copied link reproduces it:

| Parameter | Meaning | Default |
|---|---|---|
| `m` | Measurement ID (`temperature.mean`) | `temperature.mean` |
| `view` | `value` for the map's value view ([map controls](map-controls.md)) | the difference from the normal |
| `year` | Year shown on the map | the last year of the range (`to`) |
| `from`, `to` | Year range of the time slider | the measurement's first and last map year |
| `country` | Slug of a country to point out, as its page links to the map | none |
| `ref` | Reference period, `1961-1990` ([reference period](reference-period.md)); country pages read it too | `1991-2020` |

`src/lib/map-state.ts` reads the state (an unknown measurement falls back to the default,
years are clamped to the measurement's map years, `from` ≤ `year` ≤ `to`) and writes it
with `history.replaceState`, leaving out values that equal their default, so the plain
`/` stays the default view. Reading and writing are pure functions with unit tests; the
map item wires them to its controls.

## Layout and theme

The look is the night globe's ([visual design](visual-design.md)); CLIMATEDIARY-85 put
in its tokens, font, header and footer.

- **Shell.** `src/layouts/Base.astro`: a header, the page in `<main>`, and a footer. A
  skip link leads to `<main>`; the current page is marked with `aria-current`. The home
  page (`home`) has no footer and does not scroll; its header floats over the map, always
  night, with a shade instead of the bar ([visual design](visual-design.md), "Home: the
  map is the page").
- **Header.** A solid night bar, in both themes ([visual design](visual-design.md), "One
  site"), that sticks to the top, 64 px high from 1024 px and 56 px
  below. From 1152 px it holds the logo's mark and the site name, the navigation (Map,
  Countries, [Compare](compare.md) and [Lifetime](lifetime.md) each where the set has it, Methodology, Data,
  [Use with AI](use-with-ai.md), About; the current page in the text colour, the others muted), [Find a country](#find-a-country), the [language switch](translations.md#the-switch) and the theme button; in French and Greek,
  whose names are longer, the links are smaller and stand closer. Below 1152 px, where eight
  links do not fit (CLIMATEDIARY-138), it holds the mark and name, the find box (a search
  button below 1024 px) and a menu button; the menu is a solid sheet under
  the bar (so its links read clearly over any page) with the same pages, the languages and the
  theme button. The sheet is an HTML popover, so it needs no script: it opens from its button,
  closes with Escape, a click outside or the button, and its links follow the button in
  the tab order. The bar never wraps, down to 320 px.
- **Night band.** Every content page but a country page puts its `h1` and lead in
  `components/PageBand.astro`, in the shell's `top` slot: a band of the night scene with
  the static globe `/night-globe.svg` ([visual design](visual-design.md), "One site").
  Country pages have their stripes hero there instead.
- **Footer.** One band in small type, two lines since CLIMATEDIARY-102: the data version
  (linking its release) and when the data was last refreshed (the day the set was
  published), "Sources and licences" (the Data page's "Sources"), Privacy, Cookie
  settings where analytics is on (CLIMATEDIARY-45) and "Code on GitHub (MIT)"; then a
  short credits line naming each source (`mapCredits` in `lib/credits.ts`). The credit
  of every source in the manifest (`credit`), its wording unchanged, is on the Data page
  ([visual design](visual-design.md), "Home's i", has the licence check).
- **Tokens.** `src/styles/global.css` holds the colour tokens of
  [visual design](visual-design.md) ("Tokens") as `light-dark()` pairs, day and night,
  the type scale (phone sizes, desktop sizes from 1024 px), the 4 px spacing steps, the
  radii and the shadow. The class `night` applies the night set to one part of a page
  whatever the theme (the map scene of CLIMATEDIARY-89, and since CLIMATEDIARY-104 the
  header, the night band and the country hero), and `glass` is the frosted
  background of floating bars and panels, solid where `backdrop-filter` is missing or
  `prefers-reduced-transparency` asks for it. Older names stay where pages use them:
  `--border` is `--line`, and `--surface-2` is the footer's and the placeholders' tone.
- **Theme.** With no choice stored, `prefers-color-scheme` decides. A button in the
  header (in the menu on a phone) switches between light and dark and stores the choice
  in `localStorage`; a small inline script in `<head>` applies a stored choice before the
  first paint, so there is no flash. Without JavaScript the site follows the system
  setting and the theme button is hidden. Dark is the night scene.
- **Fonts.** Inter (SIL Open Font License 1.1), the face of the logo's wordmark, for all
  text, served from the site: `@fontsource/inter`, a runtime dependency so the About
  page credits it with its licence, in weights 400, 600 and 800 and the Latin, Latin
  Extended and Greek subsets (`src/styles/fonts.css`), each limited by `unicode-range`
  so a browser fetches only what a page uses. Vite bundles the files into `/_astro/`
  with a hash in the name, so they are cached for good and the CSP's `font-src 'self'`
  is unchanged; no request leaves the site. Only 400 Latin is preloaded. Until it
  arrives (`font-display: swap`), Arial or Roboto stands in, scaled to Inter's width and
  given its ascent and descent, so the swap does not move the text. Bold text is set in
  600 or 800 and other text in 400, never a weight that is not loaded. Values that
  stand under each other or change in place use tabular figures ([visual
  design](visual-design.md), "Type"); the monospace number style is gone. Long words
  such as addresses break rather than widen a phone's page.
- **Favicon.** An SVG in `public/`, which Astro copies as is (the 2023 build lost its
  favicon and SVGs, F28), drawn from the [logo](logo.md). The header shows the logo's
  mark inline, so its ink follows the theme. The other icons, the web manifest and the
  pages' metadata are in [page metadata](seo.md).

## Find a country

A search over every country and region of `countries.json`, in the header of every page
(CLIMATEDIARY-88; [visual design](visual-design.md)). The names and codes are written into
each page at build time, so it asks for nothing while it is used, and it sends nothing:
no form, no `?q=` in an address and no analytics event
([analytics](analytics.md)).

- **Without scripts** (or before they run) it is a link to `/countries/`.
- **Shape.** From 1024 px a box in the header with its list under it. Below 1024 px a
  search button, which opens the box and a close button full width over the header; a tap
  elsewhere, tabbing on or the close button closes it.
- **Matching** is the Countries list's ([country pages](country-pages.md), "The list"):
  any part of a name, or the start of a code, without accents or case
  (`src/lib/search.ts`). The best come first: a code typed in full, names that start with
  the text, names with a word that does, then the rest; equals keep the Countries list's
  order (regions first, then by name). Every match is listed.
- **Keys**, as the ARIA combobox pattern with a list popup. `/` focuses the box (opening
  it below 1024 px), except while typing in a text field or a list. Typing opens the list
  with the first result ready. Down and up move, round at the ends (Alt+Down opens the
  list without moving, Alt+Up closes it); Enter chooses; Escape closes the list, then
  empties the box, then closes the search and gives focus back. Home and End move in the
  text.
- **Screen readers** hear the number of results from a status line, worded as on the
  Countries page ("3 matches.", "Nothing matches.").
- **Choosing** a result sends `climate-diary:find-country` (`FIND_COUNTRY_EVENT`) on
  `document`, cancelable, with `detail: { code, name }`. A page that shows the country
  itself, as the home page's globe can, calls `preventDefault()` and the search closes;
  otherwise the country's page opens. The home page takes it over where its map can show
  the country ([world map](world-map.md), "A searched country").

Code: `web/src/components/FindCountry.astro` (markup and style),
`web/src/islands/find-country.ts` (behaviour).

## Decisions

- 2026-12-03, CLIMATEDIARY-19: country slugs are lower-case codes; map state uses the
  query parameters above; the build reads `DATA_DIR`, `web/.data/` or the committed
  sample, and downloads no release until one exists again (Dean, after the first release
  was taken down).
- 2026-12-03, CLIMATEDIARY-69: CI builds the site, previews included, from the release in
  `web/data-version.txt`, and refuses to upload a build from anything else for the deploy.
- 2026-12-03, CLIMATEDIARY-27: `web/data-version.txt` is gone; CI builds from the newest
  data release (Dean), so the data refresh deploys a new release without a commit.
- 2026-12-03, CLIMATEDIARY-85 (own defaults, not Dean's words): Inter in 400, 600 and 800
  with the Latin, Latin Extended and Greek subsets; the phone layout below 1024 px (the
  menu below 1152 px since CLIMATEDIARY-138); the
  menu as an HTML popover; the Find a country link until CLIMATEDIARY-88.
- 2026-12-04, CLIMATEDIARY-88 (own defaults, not Dean's words): the `/` shortcut; every
  match listed, best first; the names written into each page rather than fetched.
