# Data refresh

Design for CLIMATEDIARY-27: the data refreshes on its own, and a failure is seen. In 2023
the cron container pointed to a script that no longer existed, so the data never changed
after the first import while the About page called it up to date (review finding F3).
[Architecture](architecture.md), decision 7, fixes the shape: a scheduled GitHub Actions
workflow, free on a public repository.

## What a run does

`.github/workflows/refresh.yml` runs on Mondays and Thursdays at 04:23 UTC, and by hand
(**Run workflow** on the Actions tab, or `gh workflow run refresh.yml`).

```mermaid
flowchart TD
  live["Download the live release<br/>npm run data"] --> src
  cache[("Actions cache<br/>pipeline/data/cache")] --> src
  src["Download the sources<br/>gsoy, ghcnm, noaa-gml, nsidc-sea-ice"] --> changed{"check-sources:<br/>a file changed?"}
  changed -->|no| stop["End: nothing published"]
  changed -->|yes| run["The rest of the pipeline<br/>quality … compare-era5, gpcc,<br/>gcb-fossil-co2, gwis-burned-area, wgms-fog,<br/>projections if live or asked"]
  run --> publish["publish"] --> drop{"check-drop:<br/>a drop over 5 %?"}
  drop -->|yes| fail["Fail: nothing published"]
  drop -->|no| build{"Build the site from the set<br/>and check it"}
  build -->|fails| fail
  build -->|passes| release["release: data-&lt;version&gt;"] --> ci["Start CI on main:<br/>build from that release, deploy"]
```

1. **The live set.** `npm run data` downloads the newest data release: the one the site
   shows ([deploy](deploy.md), "Data").
2. **Sources.** `gsoy`, `ghcnm`, `noaa-gml` and `nsidc-sea-ice` run as in a full run
   ([pipeline README](../../pipeline/README.md)). Each asks its publisher for the file with
   the cached copy's `ETag` and `Last-Modified`, so an unchanged file is not downloaded
   again when the cache holds it.
3. **Changed?** `climate-diary check-sources` compares the SHA-256 of every file in their run
   reports with the files of the same source in the live manifest. When all are equal the
   run ends there, green, with nothing published. ERA5 is not checked: it changes once a
   year and needs `assign` first, and it is read whenever the rest runs, which GHCN-Monthly's
   near-daily updates make most weeks. The
   [CO2 emissions](co2-emissions.md), [fires](fires.md) and [glaciers](glaciers.md) are the same. **Run workflow** with *force* runs on anyway, and
   *version* gives a rerun without new source data its version (`2026.12.03.1`;
   [published outputs](published-outputs.md), "Data version").
4. **Pipeline.** The other stages in the order of a full run, then `publish`. A station
   source run that is partial (exit code 2: some archive files rejected, below the limit)
   goes on, and so do the stages after it, which exit 2 for the same input; the run's
   summary names the source, and the set lists the rejected files ([published
   outputs](published-outputs.md), "Partial source runs"). Any other failure stops it, except that
   `wgms-fog` goes on with its last good version, with a warning, when a new one cannot be used
   ([glaciers](glaciers.md#the-run)). The version is the date of
   the newest source file; when a release already has it (a source changed again on the
   same day, or a forced run without *version*), the set is published again with the next
   free rerun number, `2026.12.07.1`.
5. **Projections.** `cckp-cmip6` and `cckp-cmip6-levels` run when the live release has the
   source `cckp_cmip6`: a scheduled run keeps what is live and adds nothing new. **Run
   workflow** with *projections* (and *force*, when no source changed) adds them to a release
   that has none (CLIMATEDIARY-155). Both run online. The scenario values are four API calls; the warming levels list the bucket and
   reuse every cached summary whose grid has the same size and `ETag`, so only a new or
   changed grid is downloaded ([warming levels](warming-levels.md), "One file at a time").
   With an empty cache that is all of them, about 57 GB, which is why the job may take
   up to 5½ hours. A new CCKP version alone does not start a run, as ERA5 does not: it is
   read the next time a NOAA or NSIDC source changes.
6. **Checks.** Nothing is published unless both pass:
   - `climate-diary check-drop` compares the new set with the live one and fails on a drop
     of more than 5 % (Dean, 2026-12-03): in the total of stations (`countries.json`), in
     the [glaciers](glaciers.md) of the country files, in the shown series of any measurement, or in the files of the manifest; on any series
     whose last year moved back in more than 5 % of a measurement's series (so the single
     CO2 or sea ice series may not end earlier at all, the case CLIMATEDIARY-47 raised); and
     on any source of the live set that the new one lacks. It also names the countries whose
     towns lost every weather station ([lifetime](lifetime.md#which-station)), which stops
     nothing.
   - The site is built from the new set (`DATA_DIR`): the loader checks the manifest's
     checksums, the schema version and every file it reads against its JSON Schema, the
     [glaciers](glaciers.md) among them, and
     `scripts/check-release-build.mjs` checks the pages, as CI does for a release.
7. **Release and deploy.** A second job runs `climate-diary release`
   ([published outputs](published-outputs.md), "The release"); a third starts the CI
   workflow on `main` with the new version and waits for it, so a failed deploy fails the
   refresh run. CI tests what `main` holds then, builds the site from that release, checks
   it and deploys it ([deploy](deploy.md)), so code merged since the last run goes live with
   the data. Each job has only the permission it needs: the first a read-only
   token, the second `contents: write`, the third `actions: write`. Dean decided on 2026-12-03 that a run that passes its
   checks publishes and deploys without waiting for approval.

A run started on another branch checks only: the second job runs on `main` alone, since a
release is tagged at its commit and the site deploys from `main`.

## Failures

- Any failed step fails the run. The release job does not start, so no release is made and
  the site keeps the last good data. A source that cannot be reached (NCEI answered 503
  for a whole day on 2026-12-03) fails the run too; the next run tries again.
- GitHub emails the failure of a scheduled run to the user who last changed its `cron`
  line, so the line is Dean's to change. Each run's log and summary are on the Actions tab.
- A deploy that fails after the release was made fails the run as well (the third job
  waits for CI), so the email goes out. The release is then the newest while the site still
  shows the one before, and later runs compare with it: fix the cause and run CI on `main`,
  or mark the release a pre-release to take it off. A merge to `main` while CI runs is one
  such cause: nothing is deployed until a new run is started
  (`gh workflow run ci.yml --ref main`).
- Taking a bad release off the site: mark it a pre-release or a draft, then run CI on
  `main`; the site goes back to the newest release left.

## What is kept between runs

| What | Where | For how long |
| --- | --- | --- |
| Source downloads, the CMIP6 answers, the warming-level summaries and ERA5's country averages (`pipeline/data/cache`, about 0.2 GB) | The Actions cache, saved at the end of every run, also after a failure | Until it is 7 days unused or the repository's 10 GB is full. The schedule runs every 3 or 4 days, so it stays. Losing it costs a full download, never data. |
| Output sets | Release assets, `data-<version>` | For good |
| The set of a run, between its two jobs | A workflow artifact | 7 days |

Nothing else is kept: the stage outputs of `data/out/` are written again on each run, and
the live set is read back from its release.

## Staying on

GitHub turns off a scheduled workflow after 60 days without activity in a public
repository. The first job of every run enables the workflow again through the Actions API,
which keeps it on without commits. A turned-off schedule would still be noticed:
the daily check of
[hosting](hosting.md), "Monitoring and alerts", fails when the published data falls behind
the sources.

## Cost

Standard GitHub-hosted runners are free for a public repository, and so are the Actions
cache, artifacts and release assets. On 2026-12-03 a forced run took 7 minutes on a
standard runner (2 for the downloads into an empty cache and the check, the rest for the
pipeline, the checks and the build); most runs end after the check.

## Decisions

- 2026-12-03, CLIMATEDIARY-27: Dean decided that the site shows the newest data release
  (no pinned version, no commits by the workflow), that a run whose checks pass publishes
  on its own, and that a drop of more than 5 % stops it.
