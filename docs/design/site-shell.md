# Site shell, data loading and URLs

Design for CLIMATEDIARY-19: the frame every page of the new site sits in, how the build
reads a published output set ([published outputs](published-outputs.md)), and the site's
URLs. The map (CLIMATEDIARY-20), the country picker (21), the country pages (22) and the
charts (23) build on it and fill in the placeholders it leaves.

## Data at build time

```mermaid
flowchart LR
  ver["web/data-version.txt"] --> fetch
  rel["GitHub release data-&lt;version&gt;<br/>manifest.json, site-data.zip"] --> fetch
  fetch["npm run data<br/>scripts/fetch-data.mjs"] --> cache["web/.data/&lt;version&gt;/"]
  local["DATA_DIR<br/>(a local pipeline run)"] --> load
  cache --> load["src/lib/data/<br/>check and load"]
  load --> pages["Pages, rendered at build"]
  load --> files["/files/&lt;version&gt;/map/&lt;id&gt;.json<br/>copied for the map"]
```

- **Which set.** `DATA_DIR` names a folder holding one output set (a local pipeline run,
  `pipeline/data/publish/<version>`). Without it the build reads `web/.data/<version>/`,
  the release named in `web/data-version.txt`, which `npm run data` downloads and unpacks
  (`predev` and `prebuild` run it; it does nothing when the folder is already complete).
  `web/.data/` is ignored by Git.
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
| `/country/` | Every country and region, by name |
| `/country/<slug>/` | One country or region (CLIMATEDIARY-22) |
| `/about/` | What the site is |
| `/methodology/` | How the numbers are made (from `docs/design/methodology.md` later) |
| `/data/` | Data version, sources with licence and citation, the release's files |
| `/files/<version>/map/<id>.json` | Map data, fetched by the map |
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
| `year` | Year shown on the map | the last year of the range (`to`) |
| `from`, `to` | Year range of the time slider | the measurement's first and last map year |

`src/lib/map-state.ts` reads the state (an unknown measurement falls back to the default,
years are clamped to the measurement's map years, `from` ≤ `year` ≤ `to`) and writes it
with `history.replaceState`, leaving out values that equal their default, so the plain
`/` stays the default view. Reading and writing are pure functions with unit tests; the
map item wires them to its controls.

## Layout and theme

- **Shell.** `src/layouts/Base.astro`: a header with the site name and the navigation
  (Map, Countries, About, Methodology, Data), the page in `<main>`, and a footer with the
  data version, the credit of every source in the manifest (`credit`, linking to the Data
  page for licences and citations) and the code's MIT licence. A skip link leads to
  `<main>`; the current page is marked with `aria-current`.
- **Theme.** Colours are CSS custom properties with a light and a dark set. With no choice
  stored, `prefers-color-scheme` decides. A button in the header switches between light
  and dark and stores the choice in `localStorage`; a small inline script in `<head>`
  applies a stored choice before the first paint, so there is no flash. Without
  JavaScript the site follows the system setting.
- **No web fonts.** The system font stack keeps the shell free of third-party requests
  (the CSP of CLIMATEDIARY-28 stays simple) and fast.
- **Favicon.** An SVG in `public/`, which Astro copies as is (the 2023 build lost its
  favicon and SVGs, F28).

## Decisions

- 2026-12-03, CLIMATEDIARY-19: country slugs are lower-case codes; the build reads a
  local set from `DATA_DIR` or downloads the release in `web/data-version.txt`; map state
  uses the query parameters above.
