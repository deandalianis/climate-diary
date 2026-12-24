# Climate Diary site

The static site, built with [Astro](https://astro.build) in strict TypeScript. The
design is in [../docs/design/architecture.md](../docs/design/architecture.md); the shell,
data loading and URLs in [../docs/design/site-shell.md](../docs/design/site-shell.md).

## Setup

Needs the Node.js version in `.nvmrc` (with nvm: `nvm install` then `nvm use`).

```sh
npm ci            # install the exact versions in package-lock.json
npm run dev       # local server with live reload
npm test          # unit tests (Vitest)
npm run test:e2e  # browser tests of the main journeys (Playwright)
npm run format    # format web/ and pipeline/ with Prettier
npm run format:check  # fail on unformatted files, as CI does
npm run lint      # lint with ESLint
npm run build     # type check (astro check), then build to dist/
npm run budget    # after a build of real data: Lighthouse and size limits (docs/design/performance.md)
npm run types     # regenerate src/lib/data/schema.ts after a change in ../pipeline/schema/
npm run sample    # regenerate the made-up sample set in sample-data/
npm run data      # download the newest data release (or DATA_VERSION) into .data/release/
npm run boundaries  # regenerate the map's boundary file from a local pipeline run
npm run logo      # regenerate the lockups, favicons, web manifest and icon addresses from the mark
```

## End-to-end tests

[../docs/design/end-to-end-tests.md](../docs/design/end-to-end-tests.md) says what they
cover. They need Chromium once per Playwright version:
`npx playwright install --only-shell chromium`.

## Data

The site is built from one published output set
([../docs/design/published-outputs.md](../docs/design/published-outputs.md)) and shows
only what it holds. It takes the first of:

- `DATA_DIR`, a folder holding a set (relative to `web/`), for example
  `DATA_DIR=.data/release npm run build` after `npm run data`, or a local pipeline run in
  `../pipeline/data/publish/<version>`;
- `.data/`, a copy of a local pipeline run (ignored by Git);
- `sample-data/`, a small made-up set in Git, so a fresh checkout and CI build without
  real data. Every page built from it says it shows sample data.

The build checks every file against the manifest and the schemas and stops on a mismatch.

## Map

The home page is the map ([../docs/design/world-map.md](../docs/design/world-map.md)): a
night globe filling the window, with the controls floating over it and a bottom sheet on a
phone. It loads after the first paint: MapLibre GL JS in a chunk of its own, the boundary file in
`public/boundaries/` and the set's map file of the chosen measurement. The boundary file
is committed; `npm run boundaries` rewrites it from `../pipeline/data/out/boundaries.geojson`
(or a path given after `--`) when the pipeline's boundaries change.

The picker, the legend and the fixed colour scales are described in
[../docs/design/map-controls.md](../docs/design/map-controls.md). A measurement the
pipeline newly combines into country values needs its entry in
`src/lib/map/scales.json`; a test fails until it has one.

## Languages

The site is in English (`/`), French (`/fr/`) and Greek (`/el/`). Every text is a message in
`src/messages/<language>/`, never typed into a component, and a name or reason that the data
brings is translated in `names.ts` there. A new text, measurement or reason needs all three;
`npm test` names what is missing. See
[../docs/design/translations.md](../docs/design/translations.md), which has the word lists.

## Credits and method numbers

The About page credits every source from `src/lib/credits.ts` (a test fails when the
pipeline gains a source or a licence the page does not cover) and every runtime
dependency in `package.json` with its own licence text, as well as everything those
depend on; a library that reaches the browser therefore belongs in `dependencies`, not
`devDependencies`. The Methodology page takes the method's numbers from the pipeline's
method files, and the station and ERA5 comparison from the set's `comparison-era5.json`
when it has one.

## Warming stripes

Each country page shows warming stripes, and the build writes them to
`/stripes/<code>.svg` and `.png` ([../docs/design/warming-stripes.md](../docs/design/warming-stripes.md)).
Their colours are with the map's in `src/lib/map/colour.ts`. The build also writes each
country's locator globe, `/locator/<code>.svg`, from the map's boundary file
([../docs/design/country-pages.md](../docs/design/country-pages.md)).

## Search engines

Titles, descriptions, canonical URLs, the sitemap, `robots.txt` and the icons are
described in [../docs/design/seo.md](../docs/design/seo.md), the schema.org structured
data and the social preview images, drawn at build time, in
[../docs/design/structured-data.md](../docs/design/structured-data.md). The site's address is
`https://climatediary.org`; set `SITE_URL` to build for another.

## Deploy

CI is started by hand; no push or pull request starts it:

```sh
gh workflow run ci.yml --ref main
```

On `main` the run tests, builds the site from the newest data release and deploys it to
<https://climatediary.org> (Cloudflare Pages); on another branch it tests and builds, and
deploys nothing. The [data refresh](../docs/design/refresh.md) starts it too, after a new
release. The response headers (HSTS,
caching and the rest) are in `deploy/_headers`; the CSP is built by
`contentSecurityPolicy()` in `scripts/security-headers.mjs`. The build writes both to
`dist/_headers`, with the hashes of the inline scripts, and stops if a page has an inline
style or event handler the CSP would block. See [../docs/design/deploy.md](../docs/design/deploy.md).

## Monitoring

`node scripts/check-live-site.mjs` asks the live site for its home page, one data file and
the MCP server's index with one of its files, and compares its data version with the newest
source files; `SITE_URL` and `MAX_LAG_DAYS` change what it asks and how far behind the data
may be. A daily workflow runs it
([../docs/design/hosting.md](../docs/design/hosting.md#monitoring-and-alerts)).

## Analytics

Off unless the build sets `PUBLIC_GA_MEASUREMENT_ID`; then the pages ask for consent
before anything is loaded from Google. It and the search-console verification tags are
described in [../docs/design/analytics.md](../docs/design/analytics.md); in the deploy
they are repository variables used for `main` only.

## Contact form

Off unless the build sets `PUBLIC_WEB3FORMS_ACCESS_KEY`; then `/contact/` posts to
Web3Forms, which emails the message to the project's mailbox
([../docs/design/contact.md](../docs/design/contact.md)); in the deploy it is a repository
variable used for `main` only.

## Charts

The country charts are drawn to SVG at build time with Observable Plot, so no chart
library reaches the browser unless a reader chooses another reference period, which loads
Plot to redraw them ([reference period](../docs/design/reference-period.md)); [../docs/design/country-charts.md](../docs/design/country-charts.md)
says how. Their colours are in `src/styles/chart.css`, as are those of the
[projections chart](../docs/design/country-projections.md).
