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
  footer's data version links to the release, and the Data page links it, its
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
| `view` | `value` for the map's value view ([map controls](map-controls.md)) | the difference from the normal |
| `year` | Year shown on the map | the last year of the range (`to`) |
| `from`, `to` | Year range of the time slider | the measurement's first and last map year |
| `country` | Slug of a country to point out, as its page links to the map | none |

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
  favicon and SVGs, F28), drawn from the [logo](logo.md). The header shows the logo's
  mark inline, so its ink follows the theme. The other icons, the web manifest and the
  pages' metadata are in [page metadata](seo.md).

## Decisions

- 2026-12-03, CLIMATEDIARY-19: country slugs are lower-case codes; map state uses the
  query parameters above; the build reads `DATA_DIR`, `web/.data/` or the committed
  sample, and downloads no release until one exists again (Dean, after the first release
  was taken down).
- 2026-12-03, CLIMATEDIARY-69: CI builds the site, previews included, from the release in
  `web/data-version.txt`, and refuses to upload a build from anything else for the deploy.
- 2026-12-03, CLIMATEDIARY-27: `web/data-version.txt` is gone; CI builds from the newest
  data release (Dean), so the data refresh deploys a new release without a commit.
