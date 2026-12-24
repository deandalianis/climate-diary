# Performance budget

Design for CLIMATEDIARY-33: CI fails when the site gets slow or heavy. The 2023 site
bundled a 753 KB GeoJSON into its main script and loaded several Grafana apps per country
(review F20, F23).

## What is measured

`npm run budget` in `web/` judges the built site in `dist/`. CI runs it after the build of
the data release, on pull requests and on `main`, so a site over budget is not deployed.
Only builds of `main` carry the analytics settings, so only they are measured with the
consent banner.

- [Lighthouse CI](https://github.com/GoogleChrome/lighthouse-ci) (`web/lighthouserc.cjs`)
  serves `dist/` itself, compressed, and measures the home page and a country page (Germany),
  each in English and in Greek, and the Data page three times each on Lighthouse's mobile profile: a mid-range phone on
  a slow 4G connection, both simulated. Each number is the median of the three. These runs
  have no WebGL, so the home page is measured without its map.
- `web/lighthouserc.map.cjs` measures the home page once more with the map drawn, in
  software, for the size of the map's scripts.
- `web/scripts/check-budget.mjs` judges those runs and the data files, prints every number
  and names what is over. It also fails when one of those pages was not measured, or one
  requested a script from another host, which it cannot weigh. A failed run keeps the reports as the CI artifact `lighthouse`.

## Limits

| What                                 | Limit         |
| ------------------------------------ | ------------- |
| Performance score                    | at least 90   |
| Largest Contentful Paint             | at most 2.5 s |
| Cumulative Layout Shift              | at most 0.1   |
| JavaScript requested on a first load | at most 150 KB |

The JavaScript is every script file a run requested, gzipped; the few inline bytes in the
HTML are not counted. A KB is 1000 bytes.

Data files, gzipped, each one:

| Files                                                  | Limit   |
| ------------------------------------------------------ | ------- |
| `files/<version>/map/*.json`                           | 300 KB  |
| `files/<version>/page/*.json`                          | 60 KB   |
| `files/<version>/words/*.json`                         | 30 KB   |
| `files/<version>/support/*.json`                       | 60 KB   |
| `files/<version>/lifetime/*.json`                      | 30 KB   |
| `files/<version>/compare/*.json`                       | 30 KB   |
| `files/<version>/towns/*.json`                         | 250 KB  |
| `files/<version>/town-stations/<CODE>/*.json`          | 350 KB  |
| `files/<version>/station-counts/*.json`                | 30 KB   |
| `files/<version>/stations/<CODE>.json`                 | 1200 KB |
| `files/<version>/stations/<CODE>/<measurement>/*.json` | 300 KB  |
| `files/<version>/set/**/*.json`                        | 100 KB  |
| `data/latest/index.json`                               | 60 KB   |
| `boundaries/*.geojson`                                 | 100 KB  |
| `data/latest/**/*.csv`                                 | 60 KB   |

The map's limit is the pipeline's own ([published outputs](published-outputs.md)); the
others leave room above the sizes of December 2026. The station files
([stations](stations.md)) load only when a visitor asks for stations; the list of the United
States, 37,000 stations and about 800 KB, is far above the next largest (Australia, about
310 KB). The town files
([weather in your lifetime](lifetime.md#towns)) load only when a visitor names a town; the
largest are the list of the United States, 190 KB, and one of its parts, 283 KB.
The `set/` files and the index are read by the [local MCP server](mcp.md), not by pages: with
data version 2026.12.24 the largest is 32 KB (the United States' series) and the index 33 KB.
A JSON, CSV, map-tile,
Parquet or archive file that none of these lines covers fails the budget until it is
given a limit here and in the script.

### What a measurement costs a country page

Each measurement adds about 11 KB gzipped to the HTML of a country with a full set of series,
as its charts are drawn into the page. `DX70` and `DP1X` (CLIMATEDIARY-39) take Germany's page
from 223 to 246 KB, and its data file from 40.7 to 43.6 KB. The largest paint waits for the
HTML: it was 2.27 s on CI in December 2026 and should come to about 2.4 s with the first
release that has the two (2.34 and 2.42 s in two runs on a busy computer, where the page
without them took 2.20 s). So make the page lighter (CLIMATEDIARY-144) before adding more.

CLIMATEDIARY-44 then wrote the charts' paths as steps from point to point, which draws the same
picture: without the two, Germany's page is 193 KB in English, 197 KB in French and 205 KB in
Greek, down from 231, 236 and 245 KB (`gzip -6`). Greek is the heaviest, with two bytes a letter
and three more font files; its largest paint went from 2.64 to 2.27 s on a busy computer. The
words that the page's scripts seldom need are fetched ([translations](translations.md)).

### The home page's map

These limits are for the home page without its map (Dean, 2026-12-23). MapLibre and its
worker, loaded after the first paint ([world map](world-map.md), "Loading"), were 409 KB
when the budget was set, and drawing the map without a graphics card, as on a CI runner,
brought the page's score to 68. So the map has a cap of its own: the scripts that the home
page requests only when the map is drawn are at most **450 KB**. Its score is printed, not
judged. The budget also fails when the run with the map did not load MapLibre's worker,
which is asked for only once the map is being built, so a map that never started cannot
pass the cap.

## Measuring by hand

In `web/`, with Chrome installed: `npm run data`, then
`DATA_DIR=.data/release npm run build`, then `npm run budget`. The score and the times
depend on the computer and on what else it is doing; CI's numbers count.
