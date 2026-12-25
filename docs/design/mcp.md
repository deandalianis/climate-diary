# The local MCP server

Design for CLIMATEDIARY-132. People can ask their own AI assistant about Climate Diary's data
through MCP (Model Context Protocol, the standard way an assistant calls outside tools). Dean
decided on 2026-12-24 (CLIMATEDIARY-131) that this starts as a program people install and run on
their own computer, that no AI runs on the site, and that nothing may need a paid plan. The rest
was settled while writing this note; the reasons are under [Decisions](#decisions), and Dean can
change any of it.

This note is the contract for the items that build on it: the package, its publication
and the site's "Use with AI" page. A hosted server may come later;
[what it can reuse](#what-a-hosted-server-can-reuse) is marked.

```mermaid
flowchart LR
  person["Person"] <--> app["Assistant app<br/>(the MCP host)"]
  app <-->|stdio| server["climate-diary-mcp<br/>on the person's computer"]
  server <--> cache[("Copy of the files<br/>it has read")]
  server -->|"HTTPS GET of<br/>published files only"| site["climatediary.org<br/>static files"]
  release["Data release"] --> site
```

## Rules for every tool

- **Read-only.** No tool changes anything, on the computer or elsewhere, apart from the copy of
  the data files. Tools are marked `readOnlyHint: true` and `openWorldHint: false`.
- **Every number is from one published data version**, copied as published. The few numbers a tool
  works out itself (the highest and lowest year) are picked from published values and say so. A
  tool never fits a trend, averages countries or fills a gap.
- **One answer, one version.** Files of two data versions are never mixed.
- **Like with like.** Places are compared only through the series made for it
  ([compare](compare.md), "The main rule").
- **No number is better than a wrong one.** What is missing is said in words, with the reason the
  data gives. It is never an empty value without a reason, and never a zero.

## The tools

Eight tools, listed in this order. Every tool that takes a `place` accepts a three-letter code
(`GRC`, `WLD`, `XUE`) in any case, or the exact name the site uses, ignoring case and accents. It
does not guess: a near miss is an error that names the closest places, since a wrong country
answered with confidence is worse than a second call. `measurement` is an ID of
`measurements.json` and is `temperature.mean` when left out.

| Tool | Answers | Reads |
|---|---|---|
| `find_place` | "Which code is it?" | `countries.json`, `regions.json` |
| `list_measurements` | "What is there, for this place?" | `measurements.json`, `countries.json` |
| `get_yearly_series` | "How warm was 2024?", "The driest year?" | `series/<CODE>.json`, `measurements.json` |
| `get_trends` | "How fast is it warming?", "By decade?" | `series/<CODE>.json`, `measurements.json` |
| `compare_places` | "Faster than its region, or the world?" | `compare/<CODE>.json` of each place, `measurements.json` |
| `rank_countries` | "Which countries warmed most?" | `ranking.json`, `regions.json` |
| `get_projections` | "What do models show for 2080?" | `projections/<CODE>.json` |
| `get_sources` | "Where is this from, may I use it?" | the [index](#the-index) alone |

Every tool also reads the index. The shapes of these files are in
[published outputs](published-outputs.md) and `pipeline/schema/`.

### `find_place`

- **Inputs:** `query` (text), `limit` (1 to 20, default 10).
- **Answer:** `matches`, each with `code`, `name`, `kind` (`country`, `region`, `world`, `polar`)
  and, for a country, its `region`. The search is that of the site (`web/src/lib/search.ts`): a full
  code, then names that start with the text, then names with a word that does, then the rest;
  close spellings come last. No match gives an empty list and a note to try the ISO 3166-1
  alpha-3 code, which finds a country known under another name.
- **Example:** `{"query": "greece"}` → `[{"code": "GRC", "name": "Greece", "kind": "country",
  "region": {"code": "XUE", "name": "Southern Europe"}}]`

### `list_measurements`

- **Inputs:** `place` (optional).
- **Answer:** for each measurement its `id`, `name`, `unit`, `anomaly_unit` and `sources`. With a
  place, only those it has a series of, each with `status`, `first_year`, `last_year`, `source` and
  `commercial_use`.
- **Example:** `{"place": "KEN"}` → among others `{"id": "precipitation.total", "status":
  "not_enough_data", ...}`

### `get_yearly_series`

- **Inputs:** `place`, `measurement`, `first_year` and `last_year` (both optional; all years when
  left out).
- **Answer:** `unit`, `anomaly_unit`, `reference_period`, `normal` (the place's own mean over that
  period), `columns` and `rows`, one row per year with a value: `year`, `value`, `anomaly`,
  `anomaly_low`, `anomaly_high`, and `uncertainty`, `land_share` or `gauged_share` where the series has them. A
  column with no value in any row is left out. Then `highest` and `lowest` of the years asked for,
  by anomaly (by value where there is none), with every year that ties, and `years_without_a_value`
  as runs of years with their reason. The smoothed line and the station counts are left out.
  The [fires](fires.md) come with notes: what satellites miss, which land the share is of, and the parts
  of Serbia, Cyprus, Syria and Israel.
- **Example** (data version 2026.12.23, the common part left out):

```json
{
  "place": { "code": "GRC", "name": "Greece", "kind": "country",
             "page": "https://climatediary.org/country/grc/" },
  "measurement": { "id": "temperature.mean", "name": "Mean temperature",
                   "unit": "°C", "anomaly_unit": "°C" },
  "reference_period": [1991, 2020],
  "status": "shown",
  "normal": 16.71,
  "columns": ["year", "value", "anomaly", "anomaly_low", "anomaly_high"],
  "rows": [[2023, 17.64, 0.93, 0.72, 1.17], [2024, 18.48, 1.77, 1.5, 1.89], [2025, 17.92, 1.21, 0.85, 1.44]],
  "highest": { "years": [2024], "anomaly": 1.77 },
  "lowest": { "years": [2023], "anomaly": 0.93 },
  "years_without_a_value": []
}
```

### `get_trends`

- **Inputs:** `place`, `measurement`.
- **Answer:** `trend_unit` ("°C per decade"; "percentage points of normal per decade" for
  precipitation), `trends` (since 1971 and over the whole record, each with its rate, 95 %
  interval, years, or the reason there is none), `decades` and `normals` (the 30-year means), all of
  the series the site shows. Where ERA5 stands beside a station series, `beside` has ERA5's own
  trends and `trends_differ`, so that a disagreement between the two is not hidden. A series without
  trends (CO2, sea ice, emissions, fires) says that none is published.
- **Example** (2026.12.23): `{"place": "GRC"}` → since 1971 `{"rate": 0.383, "rate_low": 0.309,
  "rate_high": 0.457, "first_year": 1971, "last_year": 2025}`, 2011–2020 at 0.44 °C above
  1991–2020, and beside it ERA5 with 0.355 and `"trends_differ": false`.

### `compare_places`

- **Inputs:** `places` (2 to 5), `measurement`, `include_years` (default false), `first_year` and
  `last_year` (used only with it).
- **Answer:** for each place its `trend` since 1971 with interval, `source` and `status`, from
  `compare/<CODE>.json`. `tested`: for each country asked for together with its own region or the
  world, the published test of the difference, with both rates over the same years, the difference,
  its interval and `result`. `not_tested`: every other pair, with the note that overlapping or
  separate intervals do not settle which changed faster. With `include_years`, `columns` and `rows`
  hold the year and one anomaly per place.
- Anomalies only. The absolute values of two places rest on different stations and heights, and the
  site does not compare them either. A note says that mean temperature here is ERA5 for every place,
  so a rate can differ from the one `get_trends` gives.
- **Example:** `{"places": ["GRC", "WLD"]}` → a row for each, and in `tested` `{"place": "GRC",
  "with": "WLD", "result": "higher", ...}`

### `rank_countries`

- **Inputs:** `order` (`fastest`, the default, or `slowest`), `limit` (1 to 50, default 10),
  `region` (optional), `place` (optional: that country's row alone).
- **Answer:** `columns` and `rows`: place, range of places, code, name, ERA5 rate with interval since
  1971, and the weather stations' own trend or why there is none. `countries` is how many are ranked.
  A region only filters; it never renumbers.
- A note repeats the finding of [compare](compare.md#the-range-of-places): the ranges are wide, so a
  place alone says little, and a rate without a station trend rests on the reanalysis alone.
- **Example:** `{"place": "GRC"}` → its row, with `"place": 1, "best": 1, "worst": 2` in the test set.

### `get_projections`

- **Inputs:** `place` (a country), `all_scenarios` (default false), `warming_levels` (default false).
- **Answer:** per 20-year period and scenario the `median`, `p10` and `p90` across models, in °C
  against 1991–2020. The scenarios are the three the site shows, with its names: low (SSP1-2.6),
  intermediate (SSP2-4.5), high (SSP3-7.0). `all_scenarios` adds SSP1-1.9 and SSP5-8.5, which the
  downloads have too. `warming_levels` adds the values at levels of global warming.
- Notes on every answer: these are what CMIP6 models show if emissions follow a path, not
  forecasts; the top of the range is less likely than the bottom; the series that moved the values
  to 1991–2020 ([projections on the country pages](country-projections.md), "What the section holds").
- **Example:** `{"place": "GRC"}` → `"columns": ["first_year", "last_year", "scenario", "median",
  "p10", "p90"]` and 12 rows.

### `get_sources`

- **Inputs:** `source` (a source ID), or `place` with `measurement`, or nothing.
- **Answer:** nothing given: every source with its name, credit, date, licence IDs and whether any of
  its values are barred from commercial use. A source: also its citation and each licence in full (name,
  link, conditions), those of its restricted values apart. A place and measurement: the same for the
  sources behind that series, with only the licences that apply to it.
- **Example:** `{"source": "cckp_era5"}` → CC BY 4.0, its link, what it asks, and the citation.

### What is left out

Weather stations, towns, the lifetime comparison, glaciers, regions' member lists and the raw map
files. Each is a tool that can be added later without changing these. MCP resources and prompts are
not used: hosts differ in what they do with them, and tools cover every question here.

## What every answer carries

An answer is one JSON object. The SDK sends it twice, as text for the model and as structured
content for the app, from one Pydantic model per tool, which also gives the tool's output schema.
Besides its own fields each has the common part, **placed before the rows**, so that an answer an app
cuts short still has its terms:

```json
{
  "data": { "version": "2026.12.23",
            "release": "https://github.com/deandalianis/climate-diary/releases/tag/data-2026.12.23" },
  "terms": {
    "commercial_use": false,
    "notice": "Not for commercial use: some records behind these numbers may be used for non-commercial purposes only. Say so when you pass the numbers on.",
    "non_commercial_licences": [{ "name": "ECA&D data policy (non-commercial research and education only)",
                                  "url": "https://www.ecad.eu/documents/ECAD_datapolicy.pdf" }],
    "licences": ["ecad", "eccc", "ncei"]
  },
  "sources": [{ "id": "gsoy", "name": "...", "credit": "..." }],
  "reference_period": [1991, 2020],
  "notes": ["..."]
}
```

- **Units and reference period.** Each number's unit is in the answer, never only in the tool's
  description. Anomalies come with `reference_period`, from the index. For precipitation a note says
  that 100 % is normal, so 107.2 % is 7.2 % more than normal.
- **Version.** `data.version` always; `data.note` only when the answer comes from a copy that could
  not be checked against the site, or from an older version ([below](#without-a-network)).
- **Credits.** `sources` has the credit of every source whose values are in the answer. It is short,
  so an assistant can repeat it.
- **Notes** are fixed sentences, chosen by the data: why a series is not shown, that GPCC is
  a grid of rain gauges, that ERA5 is a reanalysis and not stations, that the two trends differ.
  They are the words of the site's pages where the site has them.

### Whose terms apply

The manifest gives terms per file, but a country's file holds series of several sources. An answer
carries the terms of the values it holds, as the site does for a chart:

- for each source whose values are in the answer, the source's `licences`;
- and its `restricted_licences` when the file lists that source in `restricted`. The file is
  `series/<CODE>.json` for a place's own series, also in `compare_places`, and `compare/<CODE>.json`
  for a tested difference, since that also holds the values of the other place. `rank_countries` and
  `get_projections` take the terms of their whole file.

`commercial_use` is false as soon as one of those licences forbids it. This can mark a free series as
restricted (when another series of the same source in the file is), never the other way round. In
2026.12.23, 214 of the 252 series files hold restricted values, so most answers about countries say
"Not for commercial use". The boundaries (Natural Earth, public domain) ask for nothing and are
named by `get_sources` only.

### Small enough for an assistant

**No answer is longer than 20,000 characters of JSON**, and a test asks every tool for its largest
answer to hold it. Claude Code, the one app whose limits were read, warns above 10,000 tokens and
moves an answer over 25,000 tokens or 50,000 characters to a file.

A prototype on all 2,699 series of 2026.12.23 gave for the yearly series of a whole record 1,700
characters in the middle and 10,300 at most (Switzerland's mean temperature), and for trends and
decades 1,300 and 5,900. What keeps them small:

- rows as arrays under one list of `columns`. Each row starts with its year, so a model need not
  count positions, as it would with the site's arrays from a `first_year`;
- years without a value as runs, not rows;
- licences as IDs, with name and link only for those that forbid commercial use. `get_sources` has
  the rest. The largest, GHCN-Monthly with its 19 licences in full, takes 11,400 characters. Its list
  of suppliers would add 6,300 and is left to the release notes, which the answer links.

If a later data version breaks the limit, the tool returns the newest years that fit and a note with
the years left out. It never cuts JSON short.

### When there is no answer

| Case | The tool |
|---|---|
| Unknown place | Error naming up to five close matches, and that ISO codes work |
| Unknown measurement | Error listing the IDs |
| Known place, no series of the measurement | Error saying so, with the IDs it does have |
| Series exists but is not shown (`not_enough_data`, `not_applicable`) | An answer with the `status`, no rows, and the reasons by years |
| Years outside the record | An answer without rows, and a note with the years there are |
| No trend, no test, no projections for the place | An answer or error with the published reason |
| This data version has no such file (one made before projections or `compare/`) | Error: "Data version ... has no projections" |
| Nothing could be downloaded and no copy is kept | Error: the site could not be reached and this was not read before on this computer |
| The site's files need a newer server | An answer from the last version it can read, with a note to update; without one, an error saying to update |

Errors are the SDK's `ToolError`: the message goes to the model, which can correct itself. Any other
exception is a bug; the SDK hides its text from the model and logs it.

### The server's instructions

An app gives these to the model beside the tools. They are advice, so everything that must hold is
in the answers too:

> Climate Diary: yearly climate records per country, world region and the world, from published data
> (NOAA, ERA5 and others). Use these tools for past climate, trends, comparisons and climate-model
> projections of a country. They have no weather forecasts, and no daily, monthly or city data.
> Places are ISO 3166-1 alpha-3 codes; use find_place when unsure.
> Give numbers with their unit and years, and say that anomalies are against 1991–2020.
> Do not work out trends or rankings from yearly rows: use get_trends, compare_places and
> rank_countries. Compare places only with compare_places.
> Always name the source and the data version. When terms.commercial_use is false, say that the
> numbers are not for commercial use.
> Projections are what models show under emission paths, not forecasts.

## The data

### What must be served

The site serves some of the files under `/files/<version>/`, but not these: the series, the
projections, the raw comparisons, `countries.json`, `measurements.json`, `regions.json` and
`ranking.json` are published only inside the release zips. **The pipeline needs no change. The site's
build adds two things:**

1. `/files/<version>/set/<path>`: those files byte for byte, under the path the manifest gives them
   (`/files/2026.12.23/set/series/GRC.json`). A folder of its own, because `/files/<version>/compare/`
   already holds another shape under lower-case names. The cache rule of `/files/*` covers it.
2. `/data/latest/index.json`: [the index](#the-index).

That is about 810 more files on a host limit of 20,000, where the build stops, and under 20 MB. The
restricted files are marked as such in the index; the same values are already served to the country
pages. This is a work item of its own that must be live before the package can work for anyone.

Installed copies of the server depend on these addresses, so they are promises: a file may gain
fields, but a removed or changed one needs a new `format` or `schema_version`, and the server must
ignore fields it does not know. The daily monitor ([hosting](hosting.md#monitoring-and-alerts))
fetches the index and one file it lists, and compares its checksum.

### The index

`/data/latest/index.json` is the server's way to the current version. It is the part of
`manifest.json` the tools need, written by the site's build:

| Field | Content |
|---|---|
| `format` | `1`; changes only when the index itself changes in a way an older server cannot read |
| `data_version`, `schema_version` | Of the set the site is built from |
| `reference_period` | `[1991, 2020]` |
| `base` | `/files/<version>/set/`, a path on the same site |
| `sources` | As in the manifest, without `files`, `rejected` and `suppliers` |
| `licences` | As in the manifest |
| `terms` | Each different pair of `sources` and `restricted` the files have |
| `files` | By path: `bytes`, `sha256`, and `terms`, a position in that list |

It is about 120 KB before compression, against 2.3 MB for the manifest, which lists every station
file and comes from another host. A file's licences are not repeated in it: they follow from
`sources` and `restricted`, as [published outputs](published-outputs.md#licences) says. Pages sends it
with an `ETag` and `max-age=0, must-revalidate`, so a check costs one small request. The site's tests
hold it to a JSON Schema, `web/schema/set-index.schema.json`.

### Finding the current version

1. At the first tool call, not at start, the server asks for the index with the `ETag` it has. It
   asks again at most once an hour while it runs. After a failure it waits a minute.
2. It reads each file the tool needs from the copy, or downloads it from `base`. A download counts
   only when its size and SHA-256 are those of the index.
3. The site serves only its current version. When a deploy falls between the two steps, the old
   file is a 404: the server asks for the index again and, if the version moved on, starts the tool
   call afresh with the new one, once.

### The copy on the computer

- **Where:** the user's cache folder from `platformdirs`: `%LOCALAPPDATA%\climate-diary-mcp\Cache` on
  Windows, `~/Library/Caches/climate-diary-mcp` on macOS, `~/.cache/climate-diary-mcp` on Linux.
  (On Windows that needs
  `appauthor=False`.) `CLIMATE_DIARY_CACHE_DIR` moves it. Deleting it is always safe.
- **What:** `<version>/index.json` and `<version>/set/<path>`, only files a tool has read. All of them
  together would be under 20 MB.
- **Safe for several apps at once:** a file is written beside its place and moved there, so another
  process never reads half of one. Checksums are checked again when a file is read, and a damaged one
  is downloaded again.
- **Old versions:** the two newest are kept and the others are deleted when a new index arrives.

### Without a network

When the site does not answer (10 seconds to connect, 30 in all), the tool uses the newest kept
version that has *every* file it needs, and `data.note` says that newer data could not be checked
for, and which version this is. A country never asked for is not there, and the error says so. The
server does not download everything in advance: most people ask about a few places.

## What goes over the network

- **Only `GET` requests for the index and data files, to `https://climatediary.org`.** The server
  follows no redirect to another host. `CLIMATE_DIARY_SITE` points it at a preview or a test site.
- **No usage data.** Nothing about the person, the question or the assistant is sent or counted. There
  is no analytics, no account, no identifier, and the `User-Agent` is `climate-diary-mcp/<version>`.
- **What the host still sees.** Like any visit to the site, a download shows Cloudflare the computer's
  network address and the file asked for, and so the country. The "Use with AI" page says this.
- **What is not ours.** The question and the answers go through the person's assistant app to its AI
  provider, under that provider's terms. Installing and updating asks PyPI for packages.
- The SDK makes OpenTelemetry spans for each call, which go nowhere unless an exporter is installed.
  The package depends on none and sets none up.
- Logs go to standard error, which the app may keep in a file on the computer: failures and
  downloads, not the questions. Standard output belongs to the protocol.

## The package

| | |
|---|---|
| Language | Python |
| Folder | `mcp-server/`, beside `pipeline/` and `web/`. Not `mcp/`, the name of the SDK's own package, which Python could then find in the repository's root instead |
| Package, module | `climate-diary-mcp` (free on PyPI on 2026-12-24), `climate_diary_mcp` in `src/` |
| Start | `climate-diary-mcp`, the package's one command: an MCP server on stdio. `--version` prints the version |
| Python versions | 3.11 and later: the SDK's own lowest. Developed on 3.15 (`.python-version`), as the pipeline is |
| Dependencies | `mcp>=2.4,<3`, `httpx2>=2.10,<3`, `platformdirs>=4.3,<5` |
| Tools | uv with a lock file, `uv_build`, ruff and pytest, with the pipeline's settings |

- **`mcp`** is the official SDK (2.4.1 of 2026-12-23). Its `Client` tests a server in memory. The upper
  bound matters: people who install the package do not get its lock file.
- **`httpx2`** is already installed by the SDK, does not block the server while it downloads, and uses
  the system's certificates, which company networks need.
- **Nothing of `pipeline/` is imported.** The two share files, not code; Polars and shapely would make
  the install many times larger.

Three layers, so that the tools do not depend on where they run:

- `data.py`: the index, downloads, checksums and the copy. The only part that uses the network and disk.
- `tools.py`: one function per tool, from files to an answer. No network, no clock, no MCP.
- `server.py`: names, descriptions and hints for MCP, and the start on stdio.

**Starting must be quick.** Claude Code gives a server 30 seconds. Importing the SDK took 3 to 5
seconds on a fully loaded computer, and up to 16 there from a slow disk. So the server imports nothing
else that is heavy and makes no request before the first tool call.

### No forecast tool

There is no forecast tool (Dean, 2026-12-24): in [the accuracy test](../research/forecast-test.md),
the model did no better than continuing a country's own 30-year trend. So the package needs no
optional extra for one. Questions about the future are answered with `get_projections`.

## Tests

`python tools/run_tests.py` finds `mcp-server/tests` by itself. No test uses the network or the
user's cache folder.

- **The test site** is a small copy of the made-up sample set (`web/sample-data/`, version 2000.01.01),
  kept in `mcp-server/tests/fixtures/site/` with an index, and served to the tests by a stub in place
  of the network. It is frozen, so that work on the site's sample does not break the server's tests. A
  test holds each file to its schema in `pipeline/schema/` and the index to the site's: a change of
  shape that would break installed servers then fails here first. No real records are in it, so no
  restricted values enter the MIT-licensed repository.
- **The example questions** below are data, `mcp-server/contract/examples.json`: question, tool, arguments
  and the parts of the answer that must match. The tests run each through the SDK's `Client`. The list of
  tools with their input and output schemas is kept beside it as `tools.json`, checked against the server,
  so that a change to the contract shows in review.
- **The data layer:** a new version, an unchanged index, a deploy between index and file, a wrong
  checksum, a damaged copy, no network with and without a copy, a version missing one of the files, an
  unknown `format`, two processes writing, a redirect to another host.
- **Every answer** has version, terms and sources, and stays under 20,000 characters, also with the
  longest series and five places.
- **The start:** the command answers `tools/list` as a subprocess on stdio, without PyTorch installed and
  without a request.

**CI:** the `ci` job lints, checks the format and runs the tests with the others. A job of its own runs
them on Ubuntu and Windows (where most desktop users are) with Python 3.15, and on Ubuntu with 3.11 and
the lowest allowed dependencies (`uv run --resolution lowest-direct`). The deploy of the site does not
wait for that job. Standard runners are free for a public repository. Dependabot gets the folder.

### Example questions

Expected answers on the test site. **Its numbers are made up by a formula; they are not climate
records.**

| # | Question | Call | The answer must have |
|---|---|---|---|
| 1 | What is the code for Greece? | `find_place {"query": "greece"}` | `GRC`, Greece, region `XUE` |
| 2 | Is there anything on Narnia? | `find_place {"query": "narnia"}` | No matches, the note on ISO codes |
| 3 | What do you have for Kenya? | `list_measurements {"place": "KEN"}` | `temperature.mean` shown 1975–2025; `precipitation.total` `not_enough_data`; `days.min_at_most_0c` `not_applicable` |
| 4 | How warm was Greece in 2024? | `get_yearly_series {"place": "GRC", "first_year": 2024, "last_year": 2024}` | 18.54 °C, 1.54 above 1991–2020 (1.24 to 1.84), normal 17; commercial use allowed |
| 5 | What was Greece's warmest year? | `get_yearly_series {"place": "Greece"}` | `highest` 2024 with 1.54; first row 1959; 1983–1985 without a value, "too few stations" |
| 6 | How wet was Iceland in 2025? | `get_yearly_series {"place": "ISL", "measurement": "precipitation.total", "first_year": 2025}` | 1178.8 mm, 107.2 % of normal, the note that 100 % is normal; **not for commercial use**, "Sample non-commercial terms" |
| 7 | How warm was Chad in 2024? | `get_yearly_series {"place": "TCD", "first_year": 2024, "last_year": 2024}` | 29.54 °C, 1.54 above normal, source `cckp_era5`, the note that it is a reanalysis |
| 8 | How much rain does Kenya get? | `get_yearly_series {"place": "KEN", "measurement": "precipitation.total"}` | `not_enough_data`, no rows, "too few stations" |
| 9 | How fast is Greece warming? | `get_trends {"place": "GRC"}` | Since 1971 0.15 °C per decade (0.07 to 0.23); `beside` ERA5, `trends_differ` true and its note |
| 10 | How warm were Greece's 2000s? | `get_trends {"place": "GRC"}` | 2001–2010: 17.46 °C, 0.46 above 1991–2020 |
| 11 | Is Greece warming faster than the world? | `compare_places {"places": ["GRC", "WLD"]}` | `higher`: 0.359 against 0.303, difference 0.056 (0.037 to 0.077), 1971–2025, ERA5 |
| 12 | Is Iceland? | `compare_places {"places": ["ISL", "WLD"]}` | `unclear`: difference −0.005 (−0.028 to 0.018) |
| 13 | Greece or Iceland, which warms faster? | `compare_places {"places": ["GRC", "ISL"]}` | 0.359 and 0.298 with intervals; the pair in `not_tested` |
| 14 | Which country warmed most? | `rank_countries {"limit": 1}` | Greece, place 1, range 1 to 2, 0.359; its station trend 0.15; 4 countries |
| 15 | How warm could Greece get by 2100? | `get_projections {"place": "GRC"}` | 2080–2099, intermediate: 2.19 (1.69 to 3.19) above 1991–2020; three scenarios; "not forecasts" |
| 16 | And Kenya? | `get_projections {"place": "KEN"}` | Error: no projections for Kenya |
| 17 | May I use Iceland's rainfall in an advert? | `get_sources {"place": "ISL", "measurement": "precipitation.total"}` | Commercial use false, the conditions of `sample-noncommercial` in full |
| 18 | How warm is Grece? | `get_trends {"place": "Grece"}` | Error suggesting Greece (`GRC`) |
| 19 | How warm is Niue? | `get_yearly_series {"place": "NIU"}` | Error: no mean temperature series; it has `co2.emissions.fossil` |

## What a hosted server can reuse

If a hosted server is built (CLIMATEDIARY-134), it can take over unchanged: the tools with their
inputs, answers and limits, the index and `set/` files, the terms rule, the instructions, and
`contract/` with the example questions, which are JSON and tied to no language. It would not have the
copy on a computer, the offline answers or the forecast tool. Nothing here decides its language. The
index is kept small partly for it, as a free plan allows it little computing time; whether it fits was
not measured.

## Decisions

- 2026-12-24, CLIMATEDIARY-132, settled while writing this note. Dean can change any of it.

| Choice | Taken | Main alternative | Why |
|---|---|---|---|
| Where files come from | The site, with a small index and single files | The release zips on GitHub | The two zips are 49 MB, 96 % of it station files no tool reads, for each new version. A hosted server could not use them. The price is about 810 files on the site |
| Finding the version | An index of our own | `/data/latest/manifest.json` | 2.3 MB for each version, most of it station files, and it is on a second host |
| Using what is served today | New `set/` files | `/files/<version>/page/<code>.json` | Made for a page's script: it leaves out series that are not shown, so a tool could not say why, and its shape follows the page |
| Language | Python | TypeScript | The forecasts, if built, need Python; one package for both |
| Lowest Python | 3.11 | 3.15, as the pipeline | People run it on what they have; the SDK sets the limit |
| Tools | Eight narrow ones | One general query tool | A model picks a named tool better than it writes a query, and each can carry its own warnings |
| Unknown names | Error with suggestions | Take the closest | A wrong country with a right-looking number is the worst answer |
| Comparing | Only published comparisons | Work out any pair in the tool | A new test per question would be a method the site does not have ([compare](compare.md)) |
| Scenarios | The site's three, others on request | All five | Dean's choice of scenarios for the site (CLIMATEDIARY-43) |
| Terms | Per answer, by its sources | The file's terms | The file's would put GHCN-Monthly's terms on an answer that holds only ERA5 |
| Test data | Made-up, frozen | Real files | Most real series may not be used commercially, and real numbers change |

Later changes are added here with their date and work item.

- 2026-12-24, CLIMATEDIARY-135, settled while building the package:
  - `reference_period` is in the common part of every answer, not only beside anomalies, so
    every answer names it.
  - A site given with `CLIMATE_DIARY_SITE` keeps its copy in `sites/<hash of the address>/`
    under the cache folder: a preview may use the version numbers of the real site.
  - `rank_countries` rows carry the stations' trend and its interval (`station_rate` ...), and
    `no_station_trend` with the reason where there is none.
  - A tool is a function of the files it reads: the data layer runs it, fetches the file it
    asks for and runs it again, so the tools hold no network code.

## Facts checked

Read on 2026-12-24:

- The SDK: <https://py.sdk.modelcontextprotocol.io/> (tools, structured output, handling errors, testing,
  connecting to a host, OpenTelemetry), and <https://pypi.org/project/mcp/> for versions and needs.
- The protocol, version 2026-07-28:
  <https://modelcontextprotocol.io/specification/2026-07-28/server/tools>.
- Limits of answers, descriptions and start: <https://code.claude.com/docs/en/mcp>. Those of other apps
  were not looked up.
- Sizes and counts: measured on release `data-2026.12.23`, which has no projections, `compare/`,
  `regions.json` or `ranking.json` yet. Their number (249 countries, 27 regions and the world) is taken
  from their design notes.
