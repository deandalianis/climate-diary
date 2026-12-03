# Codebase review, 2026-12-03

A full review of the Climate Diary repository as it stood at `7f173fd` (last change July 2023), done before the revamp. Every finding below has a work item in the Plane project `CLIMATEDIARY`; the "Tracked in" column names it.

The short version: the data shown on the map is wrong, the data never refreshes, the live site is down, the stack is two to three major versions behind everywhere, and most of the moving parts (InfluxDB, Flux, Grafana, Flask, nginx, cron container) are not needed for what the site does. The recommendation is to fix the data model first and rebuild as a static site fed by a reproducible pipeline (see "Recommended direction").

Severity: **critical** (shows wrong data or is exploitable), **high**, **medium**, **low**.

## 1. Data correctness

| ID | Sev | Finding | Tracked in |
|---|---|---|---|
| F1 | critical | **A country's value is one arbitrary station, not the country.** `gsoy_importer/importer.py` writes every station's row as a point with measurement = the field, tag `country_iso`, time = 1 January of the year. All stations of a country share that series key and timestamp, so InfluxDB keeps only the last write. With four import threads the winner is effectively random. Every map colour, API value and Grafana chart shows a single station. | CLIMATEDIARY-13, CLIMATEDIARY-16 |
| F2 | critical | **Even a correct average would mislead.** Station networks change over time (count, location, altitude). Averaging raw values across a changing set of stations produces trends that are artefacts. Standard practice is anomalies against a baseline period per station, then aggregation with coverage rules. GSOY's per-value attributes (days missing, flags) are parsed nowhere, so a year with 300 missing days counts as a full year. | CLIMATEDIARY-7, CLIMATEDIARY-15, CLIMATEDIARY-16 |
| F3 | high | **Data never refreshes.** `gsoy_importer/cronjob` runs `/gsom_fetcher/gsom_fetcher.py`, which no longer exists. The import runs once at container start; the About page says the data is "up-to-date and dynamic". | CLIMATEDIARY-27 |
| F4 | high | **Data before 1970 is likely invisible through the API.** The API's Flux queries use `range(start: 0)`, which is the Unix epoch (1970-01-01). GSOY goes back to the 1700s; the Grafana dashboard and the country list use `1700-01-01`. The frontend's "start at 1950" clamp therefore never applies. Confirm against a running copy before relying on it. | CLIMATEDIARY-13 |
| F5 | high | **0 °C shows as "no data".** `diary/src/components/Map.jsx` colours a country only when `avgTemp` is truthy, so a value of exactly 0 is drawn as N/A. | CLIMATEDIARY-21 |
| F6 | high | **Years are off by one for visitors west of UTC.** Values are stored at `YYYY-01-01T00:00Z`; the frontend formats them with `moment(time)` in local time, so a visitor in the Americas sees 1989 for the 1990 value. | CLIMATEDIARY-21 |
| F7 | medium | **Country codes.** Stations are mapped to countries by the first two letters of the station ID (FIPS) through a hand-written table; unknown codes are dropped with only a log line, and the API raises `KeyError` (HTTP 500) for any ISO code missing from its own second table. Territories and disputed areas are handled inconsistently. (Old issue #17.) | CLIMATEDIARY-6, CLIMATEDIARY-14 |
| F8 | medium | **Map colour meaning drifts.** The colour scale spans the min and max of whatever range is loaded, so the same colour means different temperatures after changing the date range, and the legend always says °C. | CLIMATEDIARY-21 |
| F9 | low | Only 5 of the 14 imported measurements can be chosen on the map; the rest are reachable only inside Grafana iframes. | CLIMATEDIARY-21, CLIMATEDIARY-39 |

## 2. Security and privacy

| ID | Sev | Finding | Tracked in |
|---|---|---|---|
| F10 | high | **Flux injection with the admin token.** `country_iso`, `date`, `start_date`, `end_date` and the `/temperature/{minimum,maximum}/<measurement>` path are pasted into Flux strings. The API connects with `DB_ADMIN_TOKEN` (all access), so a crafted request can read other buckets or write data (`to()`). | CLIMATEDIARY-32 (removed with the legacy stack) |
| F11 | high | **Exposed services.** InfluxDB (8086) and Grafana (3000) are published on the host; Grafana allows anonymous access, runs as root (`user: "0"`), uses `grafana:latest` and an editable provisioned data source. | CLIMATEDIARY-32 (removed with the legacy stack) |
| F12 | medium | **Unsafe archive extraction.** `tarfile.extractall` on a downloaded archive with no `filter` (path traversal) on a Python 3.9 image. | CLIMATEDIARY-13 |
| F13 | medium | **Every click goes to third parties.** Clicking a country calls Nominatim reverse geocoding (no User-Agent, no rate limit, against its usage policy), although the clicked GeoJSON feature already carries `ISO_A2`. Flags come from restcountries.com at runtime. Visitors' clicks leak to both; clicks on borders, lakes or disputed areas fail. | CLIMATEDIARY-22 |
| F14 | low | CORS `*` added in nginx for both the API and the frontend; no security headers (CSP, HSTS, Referrer-Policy); HTTP only. | CLIMATEDIARY-28 |

## 3. Reliability and bugs

| ID | Sev | Finding | Tracked in |
|---|---|---|---|
| F15 | high | **Production runs development servers.** The frontend image builds the app and then starts `vite` (dev server) anyway; the API runs Flask's built-in server. The diagram SVGs and favicon sit outside `public/`, so a real production build would drop them. | CLIMATEDIARY-19, CLIMATEDIARY-28 |
| F16 | medium | The importer silently loses work: exceptions inside `ThreadPoolExecutor.map` are never read, a non-CSV file raises `UnboundLocalError`, failed batches are logged and skipped, and `last_run` is updated anyway. `wait_for_db` exists but is never called, and `depends_on` has no health check. | CLIMATEDIARY-13 |
| F17 | medium | The map spinner never stops after an API error (`fetchData` has no `try/finally`); errors show only a generic toast. | CLIMATEDIARY-21 |
| F18 | low | Date pickers allow "from" after "to"; the selected date is reset from two places (`Header` and `PlayControls`); `useCallback` without dependencies; `<div sx>` (invalid prop) in `Menu.jsx`; route `/About` vs link `/about`; the Contact menu item is a dead, disabled entry. | CLIMATEDIARY-21 |
| F19 | low | Grafana dashboard: hard-coded bucket `climate-bucket` and dashboard UID, the data source's `defaultBucket` is the literal `bucket`, panels in the wrong tabs ("Days with Thunder" under Precipitation, "Days with Fog" under Evaporation). (Old issue #23.) | CLIMATEDIARY-23 (replaced by native charts) |

## 4. Performance

| ID | Sev | Finding | Tracked in |
|---|---|---|---|
| F20 | high | `diary/src/utils/geoData.js` is 753 KB of GeoJSON compiled into the main JavaScript bundle. A simplified TopoJSON or vector tiles would be roughly a tenth of that, and could load after first paint. | CLIMATEDIARY-20 |
| F21 | medium | The whole Leaflet map is torn down and rebuilt on every window resize (`key={Date.now()}`). | CLIMATEDIARY-20 |
| F22 | medium | Each page load runs ~43 sequential Flux queries (14 for earliest, 14 for latest, 14 for measurements, plus data); a new InfluxDB client per request; no HTTP caching although data changes at most twice a month; nginx compresses only JSON, not JS/CSS/HTML. A precomputed static dataset removes all of this. | CLIMATEDIARY-18, CLIMATEDIARY-19 |
| F23 | medium | The country view loads 2–8 Grafana iframes per tab, each a full Grafana application. | CLIMATEDIARY-23 |

## 5. Outdated dependencies and dead weight

| ID | Sev | Finding | Tracked in |
|---|---|---|---|
| F24 | high | Everything is 2–3 majors behind: React 18, Mantine 6 (its `sx`/Emotion API was removed in 7), Vite 4, ESLint 8 legacy config, React Router 6, `moment` (maintenance mode), Node 20.3 image, Python 3.9 (end of life) and 3.10 images, InfluxDB 2.7.1 (InfluxDB 3 has no Flux, so the query layer has no upgrade path), obsolete `version:` key in Compose, unpinned `latest` images, unpinned Python requirements. (Old issues #19, #20.) | CLIMATEDIARY-8, CLIMATEDIARY-11, CLIMATEDIARY-32 |
| F25 | medium | Unused dependencies. Frontend: `d3` (whole), `d3-geo-projection`, `geojson-rewind`, `leaflet.geodesic`, `proj4leaflet`, `topojson-client`, `@turf/helpers`, `react-tooltip`. Importer: `numpy`, `matplotlib`, `psutil`, `influxdb` (v1 client), `requests`, `python-dateutil`. Grafana plugins `clock-panel` and `simple-json-datasource`. | CLIMATEDIARY-32 |
| F26 | low | Dead code: `should_run`, two `ms_to_timestamp`, `string_to_datetime`, `datetime_to_string`; manual `write_api.__del__()`; deprecated `utcfromtimestamp`; duplicated `logging_config.py`/`config.py` per service and two country tables; Dockerfile `EXPOSE 3006` for a service on 8000; package name `data-vis-front`. | CLIMATEDIARY-32 |

## 6. Search visibility (SEO) and sharing

| ID | Sev | Finding | Tracked in |
|---|---|---|---|
| F27 | high | **Nothing is indexable.** One client-rendered page with one static `<title>`; no meta description, canonical, Open Graph or Twitter cards; no `sitemap.xml` or `robots.txt`; charts live in iframes; the live link (`http://climatediary.ddns.net:9000`, also the GitHub "homepage") is dead and was HTTP on a non-standard port. | CLIMATEDIARY-24, CLIMATEDIARY-28 |
| F28 | high | **Nothing is shareable.** Country, measurement, year and range are not in the URL; the country view is a modal with no address. Per-country pages ("Greece climate since 1950") are the natural search landing pages and do not exist. | CLIMATEDIARY-22 |
| F29 | medium | No structured data. A schema.org `Dataset` description would make the data eligible for Google Dataset Search; `BreadcrumbList` and `WebSite` help the rest. | CLIMATEDIARY-25 |
| F30 | low | The favicon is linked relatively (`favicon.ico`), so it breaks on `/about`; no web manifest or touch icons. | CLIMATEDIARY-24 |

## 7. Accessibility and layout

| ID | Sev | Finding | Tracked in |
|---|---|---|---|
| F31 | high | **Unusable on phones.** Fixed widths everywhere: 1800 px country view, 800 px play bar, 280/200 px inputs, 790×400 iframes, `10em` side padding and an 860 px video inside a 30 % card on About. | CLIMATEDIARY-26 |
| F32 | medium | Map is mouse-only, with no keyboard path and no table alternative; icon buttons and the clickable logo have no accessible name; colour alone carries the value; the blue–green–red scale is not colour-blind safe. | CLIMATEDIARY-26 |

## 8. Engineering practice and repository hygiene

| ID | Sev | Finding | Tracked in |
|---|---|---|---|
| F33 | high | No tests, no CI, no type checking, no lint in CI, no dependency update policy (one stale 2023 Dependabot PR). | CLIMATEDIARY-8, CLIMATEDIARY-9, CLIMATEDIARY-11 |
| F34 | medium | Leftovers: `proposal/` (an ICLR 2017 LaTeX template and PDF), `flow_chart/` LaTeX with `.bat`/`.sh` converters and duplicated SVGs, `geoDataCleaner/` (one-off script plus a 2 MB JSON), a 300-line LaTeX `.gitignore` with a `*env` pattern, `README.MD` with an upper-case extension, a licence badge pointing at another repository, stale branches `trend_fix` (unmerged AIC/BIC trend-line work for the removed `gsom_fetcher`) and the Dependabot branch. | CLIMATEDIARY-3, CLIMATEDIARY-10 |
| F35 | medium | Docs: README covers Docker only, with wrong ports (8081 vs 9000); no CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, issue or PR templates, changelog; data, boundary and map-tile licences and NOAA attribution are not stated; the About page overclaims ("unparalleled", "one-of-a-kind") and explains nothing about method. (Old issue #15.) | CLIMATEDIARY-29, CLIMATEDIARY-30 |
| F36 | low | Six GitHub issues are still open (#11 station details, #14 more data, #15 READMEs, #20 Python images, #21 forecasting, #23 Grafana) and are now tracked in Plane. | CLIMATEDIARY-31 |

## Recommended direction

What the site does is read-only: show yearly values per country on a map and in charts. The data changes at most a few times a month. That does not need a time-series database, a query language, an API server, a reverse proxy, a dashboard server or a cron container.

Proposed target (the owner decides in CLIMATEDIARY-2):

- **`pipeline/`** — Python, managed with `uv`. Downloads GSOY and the station inventory, parses per station, keeps quality attributes, assigns each station to a country by its coordinates, computes per-country series correctly (station anomalies against a baseline, coverage rules, station counts), and writes versioned outputs: Parquet for downloads and analysis, small JSON files for the site. Tested with pytest against fixtures.
- **`web/`** — a static site (Astro with TypeScript, interactive parts as islands). A MapLibre map with a simplified boundary layer, native charts instead of Grafana, one pre-rendered page per country and per measurement, state in the URL. Works without a server.
- **Hosting** — static hosting with HTTPS on a real domain; a scheduled GitHub Actions job runs the pipeline, rebuilds and deploys. No server to keep alive, so the site cannot silently die again.
- **Open data** — the same outputs published as downloads with a documented schema, which doubles as the API.
- Remove InfluxDB, Flux, Grafana, Flask, nginx and Docker Compose once the new site reaches parity.

What is worth keeping: the GSOY source and measurement set, the world map with a time slider and play button, decadal views, the per-country deep dive, the MIT licence, and the trend-line idea from the unmerged `trend_fix` branch (AIC/BIC choice of break points).
