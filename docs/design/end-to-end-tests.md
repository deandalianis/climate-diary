# End-to-end tests

Browser tests of the journeys a visitor takes, which unit tests cannot show: the map, the
address and the country pages working together (CLIMATEDIARY-34).

## What runs

[Playwright](https://playwright.dev), in `web/tests/e2e/`, run by `npm run test:e2e` in
`web/`. `tools/run_tests.py` lists it as a suite of its own for every folder whose
`package.json` has a `test:e2e` script. CI runs these suites in a job of their own, `e2e` in
`ci.yml`, split into two parts on two runners ("Time limits"); the deploy needs both.

The configuration (`web/playwright.config.ts`) builds the site from the committed sample
set (`web/sample-data/`) whatever the developer's `DATA_DIR` or `.data/` names, into
`node_modules/.cache/e2e-site`, so `dist/` is left alone, and serves it with
`astro preview`. Nothing goes online and no data release is needed. A second build with a
made-up measurement ID, served on a port of its own, is for `consent.spec.ts` alone
([analytics](analytics.md), "The banner on the home page"): it stops every request outside
the test server and never accepts.

Every test but the banner's, which sets its own window sizes, runs twice in Chromium: on a
desktop and on a phone-sized viewport with touch.
The map's WebGL is drawn in software (SwiftShader), the same everywhere. Skia Graphite,
Chromium's newer drawing of pages and 2D canvases, is off (`--disable-skia-graphite`): on the
software GPU its wait for finished work stalled the graphics process for 30 s with no processor
time used, mostly at the first map after many pages without one. The page's thread waited with
it, the map's worker could not start and the map stayed "Loading" (CLIMATEDIARY-153). Seen on
Windows: in the tests' order up to that map, five runs of five had a load of 20 s or more, and
with the switch six runs had none over 9 s.

The journeys: the home page's coloured map; changing the measurement and the year and the
address following; a shared address opening the same view; from the map to a country page
and back; a country with no data, on the map and on its page; the 404 page; Find a country
in the header, with the keyboard, by a press, on a phone and without scripts; the weather
stations on the map and in a country's list (`stations.spec.ts`); the weather since a birth
year, by mouse, touch and keyboard (`lifetime.spec.ts`); comparing places and the ranking (`compare.spec.ts`); the map, a comparison and
a country page in French and in Greek, and the language switch (`languages.spec.ts`). A test also
fails on any script or console error in the browser.

`accessibility.spec.ts` checks every kind of page (CLIMATEDIARY-26): axe finds no serious or
critical issue on the home page with the weather stations on, a country with its list open, a
region, the compare, ranking, lifetime, About, contact, "Use with AI" and Data pages, in both themes; no page
scrolls sideways at 320, 390, 768, 1024 or 1440 px; the header holds all its parts either side of
1024 and 1152 px; and every Tab stop of the home, a country
and the Data page shows its focus and is not covered. Axe cannot judge text over the map, stripes or gradients; that contrast was measured
from screenshots for the item and is not checked here.

## Writing them

- Elements are found by role and name, or by the `data-map-*` attributes and form field
  names the map's own script uses, not by classes or layout.
- On the phone, a country opens with two taps: the first must show its tooltip and stay
  on the map ([world-map.md](world-map.md), "Using it").
- A place on the map is found from its longitude and latitude, as the map's first view
  fits a fixed box ([world-map.md](world-map.md)). "Coloured" and "no records" are read
  from the pixels there: the hatch has little colour.
- Install Playwright's fake clock only once the map is ready: it empties the list of paints
  the page waits for before it loads the map. A test that then needs the map to move on that
  clock also waits until the map asks for no more frames of the real one.
- Expected values come from the sample set; a change to `scripts/sample-set.mjs` may need
  one here.

## Time limits

| Limit            | Value      | Where                                                   |
| ---------------- | ---------- | ------------------------------------------------------- |
| One test         | 60 s       | `timeout` in `playwright.config.ts`                     |
| One server start | 5 minutes  | `webServer.timeout`, same file; the build is part of it |
| One run, local   | 30 minutes | `globalTimeout`, same file                              |
| One part on CI   | 12 minutes | `globalTimeout`, chosen by `GITHUB_ACTIONS`             |
| A CI job         | 20 minutes | `timeout-minutes` of `ci` and `e2e` in `ci.yml`         |

The test's limit stops a hung test (one marked `test.slow()` gets three times as long, 180 s).
The others are wall-clock limits for a hang outside any test, so they are set well above a
healthy run.

The map is drawn in software, which takes every processor it is given, so the number of
tests running at once follows the machine: one below eight logical processors, as on
GitHub's runners (four), and two from eight up. That threshold was not measured; two was, on
24 logical processors ("On a developer's machine").
Measured on a CI runner (28 tests, CLIMATEDIARY-99, 2026-12-04), two runs each:

| Workers | The run            | Longest test | Failures      |
| ------- | ------------------ | ------------ | ------------- |
| 1       | 3.1 and 3.6 min    | 28 s         | none          |
| 2       | 3.5 and 3.6 min    | 57 s         | 1 in one run  |
| 3       | 2.5 and 3.2 min    | 60 s         | 4 and 7       |
| 4       | 2.8 min, both runs | 66 s         | 8 in each run |

(How long a run with failures takes depends on what failed.) Two at once take about as long
as one after the other and leave the longest test almost no room under its limit. With one,
the longest uses under half of it. The 48 tests of December 2026
took 4.0 to 6.8 minutes on CI; the accessibility tests (CLIMATEDIARY-26) add an estimated
two (from their local times), so the limit went from 8 to 12 minutes.

By 23 December the 99 tests took up to 10.8 minutes on one CI runner, so CI now splits them
over two (CLIMATEDIARY-126): Playwright's `--shard`, which halves the tests by number, not by
time (its first split run: 5.4 and 4.1 minutes). The run's limit applies to each part. A run on a developer's machine is
whole, and `python tools/run_tests.py` still runs every suite; CI passes `--no-e2e` in the
`ci` job and `--e2e-shard` in the `e2e` job. When a part nears the limit, add a number to the
job's `matrix.shard` rather than add workers. The job's limit covers a full part, the few
other steps and a slow installation of the browser, which once took seven minutes.

### On a developer's machine

Measured on 24 logical processors (CLIMATEDIARY-149, 2026-12-24 and 25) with the whole suite,
213 tests run and 48 left out by design, two at once:

| The computer                         | The run  | Both builds | Longest tests (allowed)   |
| ------------------------------------ | -------- | ----------- | ------------------------- |
| Nothing else running                 | 7.5 min  | 19 s        | 39 s (180 s), 30 s (60 s) |
| Other work at about 75% (95% in all) | 11.8 min | 44 s        | 70 s (180 s), 41 s (60 s) |

All tests passed in both. Before this the limits were 12 minutes for the run and 90 s for the
server start, so the busy run had 12 seconds to spare. On a fuller computer healthy runs went
past both (CLIMATEDIARY-147): a run stopped at 12 minutes with 200 tests passed, none failed
and 14 not yet run, and two runs stopped before the first test, the site not built in 90 s.
The new limits are margins above these, not measurements of a full computer: 30 minutes is
2.5 times the busy run, and 5 minutes more than three times the old server limit. On GitHub
the run's limit is still 12 minutes, as a part takes about five there.

The number of tests at once, on 54 tests of the map on a quiet computer:

| Workers | The run | All tests together | Longest test |
| ------- | ------- | ------------------ | ------------ |
| 1       | 261 s   | 232 s              | 14 s         |
| 2       | 170 s   | 297 s              | 17 s         |
| 4       | 143 s   | 480 s              | 26 s         |

Two finish much sooner than one and keep each test nearly as short; four save little and
double each test's time, which a busy computer then doubles again. If single tests run into
their 60 s on a very busy computer, give each more of it, at about half as long again for the
run (measured on a quiet computer only). `tools/run_tests.py` cannot pass this on, so run the
other suites with it and the browser tests from `web/`:

```sh
python tools/run_tests.py --no-e2e
cd web
npm run test:e2e -- --workers=1
```

Work that waits for its turn before it starts, in a build queue say, counts against none of
these limits: Playwright's clocks start with Playwright.

## Setup

The browser is installed once per Playwright version, in `web/`:

```sh
npx playwright install --only-shell chromium
```

CI installs it with `--with-deps`. A failed test leaves its trace in `web/test-results/`;
CI keeps that folder for a week as the artifact `e2e-traces-1` or `-2`, for its part.
