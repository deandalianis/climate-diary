# Performance budget

Design for CLIMATEDIARY-33: CI fails when the site gets slow or heavy. The 2023 site
bundled a 753 KB GeoJSON into its main script and loaded several Grafana apps per country
(review F20, F23).

## What is measured

`npm run budget` in `web/` judges the built site in `dist/`. CI runs it after the build of
the data release, on pull requests and on `main`, so a site over budget is not deployed.

- [Lighthouse CI](https://github.com/GoogleChrome/lighthouse-ci) (`web/lighthouserc.cjs`)
  serves `dist/` itself, compressed, and measures the home page, a country page (Germany)
  and the Data page three times each on Lighthouse's mobile profile: a mid-range phone on
  a slow 4G connection, both simulated. Each number is the median of the three.
- `web/scripts/check-budget.mjs` judges those runs and the data files, prints every number
  and names what is over. A failed run keeps the reports as the CI artifact `lighthouse`.

## Limits

| What                                 | Limit         |
| ------------------------------------ | ------------- |
| Performance score                    | at least 90   |
| Largest Contentful Paint             | at most 2.5 s |
| Cumulative Layout Shift              | at most 0.1   |
| JavaScript requested on a first load | at most 150 KB |

The JavaScript is every script file a run requested, the map's worker included, gzipped;
the few inline bytes in the HTML are not counted. A KB is 1000 bytes.

Data files, gzipped, each one:

| Files                              | Limit  |
| ---------------------------------- | ------ |
| `files/<version>/map/*.json`       | 300 KB |
| `files/<version>/page/*.json`      | 60 KB  |
| `files/<version>/support/*.json`   | 60 KB  |
| `boundaries/*.geojson`             | 100 KB |
| `data/latest/**/*.csv`             | 60 KB  |

The map's limit is the pipeline's own ([published outputs](published-outputs.md)); the
others leave room above the sizes of December 2026. A new kind of data file fails the
budget until it is given a limit here and in the script.

## Measuring by hand

In `web/`, with Chrome installed: `npm run data`, then
`DATA_DIR=.data/release npm run build`, then `npm run budget`. The score and the times
depend on the computer and on what else it is doing; CI's numbers count.
