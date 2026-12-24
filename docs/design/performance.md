# Performance budget

Design for CLIMATEDIARY-33: CI fails when the site gets slow or heavy. The 2023 site
bundled a 753 KB GeoJSON into its main script and loaded several Grafana apps per country
(review F20, F23).

## What is measured

`npm run budget` in `web/` judges the built site in `dist/`. CI runs it after the build of
the data release, on any branch it is started on, so a site over budget is not deployed.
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

### What a country page's largest paint waits for

The largest paint of `/country/deu/` is the warming-stripes image at the top, a file of 6 KB.
Lighthouse simulates the load: it takes the mean of a kind and an unkind order of the same
requests. In December 2026 (CLIMATEDIARY-144), with the page at 2.33 s:

- the HTML took 1.5 s of it to download, 189 KB at the profile's 1.6 Mbit/s;
- the six style sheets, the parse and the layout took about another 0.45 s;
- in the unkind order the image, at the browser's medium priority, also waited behind the
  fonts and scripts, and arrived at 2.70 s.

So the paint does not follow the size of the HTML alone: CLIMATEDIARY-44 took 37 KB off the
page and CI's paint stayed where it was. The image now has `fetchpriority="high"`, and the page is
smaller: the yearly dots of a chart are one path instead of 5,000 `<circle>` elements
([country charts](country-charts.md)), and the table rows no longer repeat their year in an
attribute. Each change alone does little: with only the smaller dots the paint stayed at
2.33 s, and with only the priority it was 2.03 to 2.14 s.

Germany's page, gzipped, and its largest paint, on a developer's computer, whose simulated
figures for the old page matched CI's (2.33 s against 2.34 s):

| Germany's page                  | before                  | after          |
| ------------------------------- | ----------------------- | -------------- |
| release 2026.12.24, English     | 189 KB, 2.33 s          | 155 KB, 1.88 s |
| with `DX70` and `DP1X`, English | about 210 KB, estimated | 170 KB, 2.03 s |
| with `DX70` and `DP1X`, French  | –                       | 175 KB         |
| with `DX70` and `DP1X`, Greek   | –                       | 185 KB, 2.18 s |

CI's own figures for release 2026.12.24 (median of three): 2.34 s before, and 1.89 s after,
2.04 s for the Greek page.

The rows with the two measurements (CLIMATEDIARY-39), which release 2026.12.24 does not hold,
come from a trial set: that release with their series added to Germany, copied from day counts
as long as theirs. A measurement with a full set of series adds about 8 KB to a country page
in English. CLIMATEDIARY-44 had written the charts' paths as steps from point to point, which
draws the same picture, and the words that the page's scripts seldom need are fetched
([translations](translations.md)).

The [frost-free season](frost-free-season.md) (CLIMATEDIARY-142) was measured the same way, on a trial
set made of release 2026.12.24 with `DX70`, `DP1X` and the season of a run of the pipeline. It adds 8 KB to Germany's
page: 174 KB and 1.90 s in English, 179 KB in French, 189 KB and 2.04 s in Greek. The home page and its map
load no more than before.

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
