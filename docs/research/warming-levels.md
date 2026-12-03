# Projections at global warming levels

Research for CLIMATEDIARY-56, 2026-12-03. Follows [the projections research](projections.md)
(CLIMATEDIARY-43), whose "Not chosen now" list proposed showing a country's climate at
+1.5, +2 and +3 °C of global warming, as the IPCC AR6 and Copernicus atlases do. The
scenario values built by CLIMATEDIARY-54 are in [the projections design](../design/projections.md);
the zonal statistics of CLIMATEDIARY-42 in [gridded temperature](../design/gridded-temperature.md).

## Summary

- **Warming-level values per country can be computed, but the C3S Atlas is not the best
  place to get them.** The World Bank's CCKP bucket on AWS has the same CMIP6 models as the
  scenario values the site already uses, one yearly 0.25° grid per model and scenario, with
  no account, in classic NetCDF that the pipeline already reads, on exactly the ERA5 grid
  whose country weights CLIMATEDIARY-42 computes. The C3S Atlas needs a Copernicus account
  and token, comes as NetCDF-4 (which the pipeline cannot read on Python 3.15 today), and
  its warming-level periods do not fit our 1991–2020 axis (below).
- **At a warming level the range across models is less than half as wide** as in a scenario
  period, and the "hot models" move from the top of the range to its middle. For Greece at
  +2 °C: +1.3 to +1.8 °C against 1995–2014 (median +1.6), where SSP2-4.5 in 2040–2059 gives
  +1.1 to +2.3 °C (median +1.6).
- **Recommendation: add warming levels beside the scenarios, from CCKP's per-model grids,
  not replace the scenarios.** Warming levels answer "how much warmer here in a world 2 °C
  warmer"; the scenarios answer "when". Dean's decision is at the end.

## What a warming level is

A global warming level (GWL) is a state of the world rather than a date: the 20 years in
which a model's global mean surface air temperature first averages a given amount above
pre-industrial (1850–1900). Each model and scenario reaches +2 °C in different years; the
country's climate is read from those 20 years, model by model, and the models are then
summarised. AR6 uses this to separate two questions (WGI Chapter 4, Cross-Chapter Box 11.1):

- how much a region warms when the world warms by a given amount, which depends mostly on
  the region and much less on the scenario; and
- when the world gets there, which depends on the scenario and on each model's climate
  sensitivity.

So a warming level removes the scenario-likelihood question, and most of the hot-model
problem: a model that warms too fast reaches +2 °C too early, but what it shows at +2 °C
is close to the other models.

## The C3S Atlas dataset

Checked on 2026-12-03 against the CDS catalogue entry and the dataset documentation (sources
at the end).

| | Copernicus Interactive Climate Atlas, `multi-origin-c3s-atlas` |
|---|---|
| Version | v2.5 (the CDS keeps only the latest), DOI 10.24381/cds.h35hb680 |
| Licence | CC BY 4.0 |
| Access | Copernicus Climate Data Store: an account, the licence accepted by hand, an API token (as a GitHub secret for a scheduled run), queued requests |
| CMIP6 | One realisation per model, about 30 models; historical 1850–2014, SSP1-1.9 to SSP5-8.5 2015–2100; regridded conservatively to 1° |
| Variables for CMIP6 | 35, among them mean, maximum and minimum temperature (`t`, `tx`, `tn`), precipitation (`r`), hot days above 35 and 40 °C (`tx35`, `tx40`), frost days (`fd`), tropical nights (`tr`), dry spells (`cdd`), heaviest one-day and five-day precipitation (`rx1day`, `rx5day`); threshold indices also bias-adjusted |
| Time steps | Monthly (a few indices yearly) |
| Format | NetCDF-4 (HDF5), one file per variable, origin and experiment with all models |
| File sizes | Not measured: the download form needs an account |
| Warming levels | +1.5, +2, +3 and +4 °C above 1850–1900, each model's own global mean, 20-year windows, first crossing; the table of windows per model and scenario is published (`CMIP6_WarmingLevels.csv` in the `ecmwf-projects/c3s-atlas` repository). The Atlas itself shows warming levels from SSP5-8.5 only |
| Country values | Only European countries and AR6 regions; others need our own zonal statistics |

CLIMATEDIARY-42's zonal statistics would work on it: `cell_weights` takes any regular
latitude-longitude grid (`CellGrid`), so a 1° grid needs only its own weights. The
obstacles are elsewhere:

1. **An account and a token.** Dean chose CCKP's public bucket over the CDS for ERA5
   (CLIMATEDIARY-42) for the same reason.
2. **NetCDF-4.** The pipeline's own reader reads classic NetCDF only. Reading HDF5 needs
   `h5py` (or `netCDF4`), and neither has wheels for Python 3.15, which the pipeline pins:
   `uv` tried to build `h5py` from source and failed (2026-12-03).
3. **The windows are counted from pre-industrial in each model.** Our values are
   anomalies against the observed 1991–2020 (re-based through 1995–2014, as in
   CLIMATEDIARY-54). Models differ in how much they warmed before 1995–2014, so the
   Atlas's "+2 °C" window lies at different distances from 1995–2014 in each model:

   | Model (SSP5-8.5) | Atlas window for +2 °C | Global warming in it, above the model's 1995–2014 | Greece in it, above the model's 1995–2014 |
   |---|---|---|---|
   | GFDL-ESM4 | 2043–2062 | +1.39 °C | +1.87 °C |
   | CanESM5 | 2013–2032 | +0.81 °C | +1.04 °C |

   CanESM5 had already warmed about 1.2 °C by 1995–2014, GFDL-ESM4 about 0.6 °C; the
   world, observed, 0.85 °C (AR6 WGI, Cross-Chapter Box 2.3). Added to our observed 1995–2014 offset,
   the Atlas windows would mix "+2 °C" worlds 0.6 °C apart. To fit our axis the levels
   must be counted from each model's own 1995–2014 instead (next section), which needs each
   model's global mean, not just the Atlas's table of windows.
4. **A different model set** from the scenario values on the same page: raw CMIP6 at 1°
   against CCKP's downscaled NEX-GDDP-CMIP6 at 0.25°.

## The better source: CCKP's per-model grids

The public bucket `s3://wbg-cckp/` (no account; `https://wbg-cckp.s3.amazonaws.com/`) has,
under `data/cmip6-x0.25/tas/<model>-<variant>-<scenario>/`, for each of 34 models:

- `timeseries-tas-annual-mean_cmip6-x0.25_<model>-<variant>-<scenario>_timeseries_mean_<years>.nc`:
  yearly mean temperature on the 0.25° grid (721 × 1440, the ERA5 grid of CLIMATEDIARY-42),
  1950–2014 for `historical` and 2015–2100 for each SSP, classic NetCDF (checked on six
  files at random), 270 MB (historical) and 357 MB (scenario) each, global including the
  oceans.
- 20-year anomaly files against 1995–2014 for the same periods as the API (2 MB each), but
  in NetCDF-4.

Totals for the yearly files: 9.4 GB historical, 12.1 GB SSP1-2.6, 12.1 GB SSP2-4.5, 10.7 GB
SSP3-7.0, 12.5 GB SSP5-8.5; about 57 GB for the four scenarios with the historical runs. These
are the models behind CCKP's ensemble values (CLIMATEDIARY-54), so scenario and warming-level
values on one page would come from the same downscaled runs. Licences as for the scenario
values: CCKP CC BY 4.0, NEX-GDDP-CMIP6 CC0, CMIP6 CC BY 4.0
([the projections research](projections.md), "Licences").

One property to state on the Methodology page: CCKP's `tas` is "derived from downscaled
tasmax & dtr" (file attributes), that is the mean of daily maximum and minimum, which is
how GSOY's mean temperature is made too.

### Method

```mermaid
flowchart LR
  grids["CCKP yearly grids<br/>per model and scenario,<br/>historical + SSP"] --> means["Per year: global mean<br/>and country means<br/>(CLIMATEDIARY-42 weights)"]
  means --> base["Against the model's<br/>own 1995–2014"]
  base --> cross["First 20 years whose global<br/>mean is ≥ level − 0.85 °C"]
  cross --> country["Country mean<br/>over those 20 years"]
  country --> pool["Per model: mean over the<br/>scenarios that reach it;<br/>then p10, median, p90"]
  pool --> rebase["+ our observed 1995–2014<br/>offset (as CLIMATEDIARY-54)"]
```

- **Level.** The world was 0.85 °C above 1850–1900 in 1995–2014 (AR6 WGI, observed). A
  model is at "+2 °C" in the first 20 years whose global mean is 1.15 °C above its own
  1995–2014. This anchors every model at the observed 1995–2014, the period through which
  CLIMATEDIARY-54 re-bases to 1991–2020; it is how AR6 Chapter 4 moves model changes from
  1995–2014 to 1850–1900.
- **Country value.** The country's mean over those 20 years minus the model's own
  1995–2014 mean, then our observed 1995–2014 offset added, exactly as for the scenario
  values. The offset question of CLIMATEDIARY-60 applies unchanged.
- **Scenarios pooled.** A model can reach a level in several scenarios. Its value is the
  mean over them, so each model counts once and some year-to-year noise averages out.
  Taking SSP5-8.5 alone, as the Atlas does, changes the medians below by at most 0.09 °C.
- **Levels.** +1.5, +2 and +3 °C on the site. +4 °C only in the downloads: 15 of 20 models
  reach it by 2100, nearly all only in SSP3-7.0 or SSP5-8.5.

## Comparison with the scenario values

Computed on 2026-12-03 for five countries, with the 20 models that the CCKP bucket and the
Atlas's table have in common, CCKP's 20-year anomaly files, and the Natural Earth 1:10m ISO
view weighted by CLIMATEDIARY-42's `cell_weights`. Values are against 1995–2014, before
our observed offset; 10th percentile to 90th percentile across models, median in brackets.

At +2 °C against CCKP's SSP2-4.5, 2040–2059 (all models), the period in which the SSP2-4.5
models reach +2 °C (median year 2048):

| Country | At +2 °C global warming | SSP2-4.5, 2040–2059 | Width of range |
|---|---|---|---|
| Greece | +1.33 to +1.84 (+1.58) | +1.13 to +2.31 (+1.59) | 0.51 against 1.18 |
| Argentina | +0.88 to +1.21 (+1.02) | +0.69 to +1.48 (+1.15) | 0.33 against 0.79 |
| Chad | +1.17 to +1.59 (+1.30) | +0.95 to +2.16 (+1.47) | 0.42 against 1.21 |
| Norway | +0.90 to +1.93 (+1.51) | +0.53 to +2.69 (+1.62) | 1.03 against 2.16 |
| India | +0.87 to +1.28 (+1.08) | +0.83 to +1.83 (+1.18) | 0.41 against 1.00 |

The medians agree within 0.2 °C; the ranges are 35 to 50 % as wide. The 20-model subset has
nearly the same range as CCKP's full ensemble in SSP2-4.5, 2040–2059 (Greece +1.23 to +2.39),
so the narrowing comes from the method, not from the choice of models. Norway stays wide:
its range is mostly year-to-year variability in the North Atlantic, which no method removes.

**Hot models.** CanESM5 gives Greece +2.31 °C in SSP2-4.5, 2040–2059, the ensemble's 90th
percentile ([projections research](projections.md)). At +2 °C it gives +1.54 °C, next to
the median of +1.58 °C. The top of a warming-level range is no longer made by the models
that warm too fast.

All levels (pooled, against 1995–2014):

| Country | +1.5 °C | +2 °C | +3 °C | +4 °C (15 models) |
|---|---|---|---|---|
| Greece | +0.74 to +1.11 (+0.96) | +1.33 to +1.84 (+1.58) | +2.40 to +3.24 (+2.71) | +3.58 to +4.42 (+3.83) |
| Argentina | +0.47 to +0.73 (+0.56) | +0.88 to +1.21 (+1.02) | +1.87 to +2.16 (+1.96) | +2.82 to +3.18 (+2.95) |
| Chad | +0.62 to +0.96 (+0.74) | +1.17 to +1.59 (+1.30) | +2.28 to +2.93 (+2.47) | +3.48 to +4.11 (+3.70) |
| Norway | +0.42 to +1.13 (+0.83) | +0.90 to +1.93 (+1.51) | +2.00 to +3.30 (+2.79) | +2.95 to +4.71 (+4.00) |
| India | +0.43 to +0.71 (+0.56) | +0.87 to +1.28 (+1.08) | +1.90 to +2.45 (+2.26) | +2.94 to +3.71 (+3.42) |

When the models get there (median year of the window's middle, models reaching it of those
with the scenario): +1.5 °C around 2027–2031 in every scenario; +2 °C around 2046–2049 in
SSP2-4.5 and SSP3-7.0, and in SSP1-2.6 in only 9 of 17 models; +3 °C around 2070–2073 in
SSP2-4.5 (9 of 18 models) and SSP3-7.0, never in SSP1-2.6. These dates still carry the
hot-model problem, which is why the site should keep the scenario values for "when".

**Check of the shortcut.** The comparison interpolated between CCKP's 20-year means
(1995–2014 and the four periods) instead of reading yearly grids. Against the exact 20-year
windows from the yearly files of GFDL-ESM4 and CanESM5 (SSP5-8.5), the country values
differ by 0.10 °C or less in 33 of 35 cases and by at most 0.18 °C. The pipeline would read
the yearly files and need no shortcut.

The scripts and downloads (about 1.6 GB) stayed outside the repository.

## Effort

A new source adapter beside `cckp_cmip6`, run by hand when CCKP publishes a new version:

- **Reuse:** the classic NetCDF reader and `cell_weights` of `cckp_era5` (same grid, so the
  weights of all 249 countries take about 20 seconds once per run); the offset and the
  checks of `cckp_cmip6`.
- **New:** listing the bucket per model; streaming each yearly file (one at a time, under
  400 MB on disk), with a global mean weighted by cell area; the crossing rule; pooling and
  percentiles; a table with `level` in place of `scenario` and `period`; tests on small
  synthetic grids.
- **Download:** about 57 GB per run with all four scenarios, about 22 GB with SSP5-8.5 alone
  (the medians move by at most 0.09 °C). Too much for every refresh, fine once per CCKP
  version; nothing large is kept, only the country table.
- **Rating:** medium to hard; the crossing rule and the baseline need care, the rest is
  plumbing that exists.

The C3S Atlas route would cost more: a CDS account and token, an HDF5 reader the pipeline
cannot install yet, 1° weights, and the global means computed from its monthly grids anyway.

## Recommendation

1. **Add warming levels, do not replace the scenarios.** They answer a question the
   scenarios answer badly ("how much warmer here, in a world 2 °C warmer"), with a range
   that is no longer stretched by hot models and no scenario to believe in. The scenarios
   still answer "when", which readers also ask, and they exist. How the country page shows
   both is CLIMATEDIARY-55's design question; a natural reading is "At +2 °C of global
   warming, Greece is about 1.6 °C warmer than in 1991–2020 … The world reaches +2 °C
   around mid-century under intermediate emissions."
2. **From CCKP's per-model grids, not the C3S Atlas**, for the reasons above.
3. **Levels +1.5, +2 and +3 °C on the site, +4 °C in the downloads; scenarios pooled per
   model; counted from each model's own 1995–2014 plus the observed 0.85 °C.**

Mean temperature only, as for the scenarios. Other variables (hot days, precipitation) are
in the same bucket and would follow the same method later.

## Open questions for Dean

1. Warming levels: add them beside the scenarios (recommended), replace the scenarios with
   them, or not now.
2. Source: CCKP's per-model grids (recommended) or the C3S Atlas.

## Decision

- 2026-12-03, CLIMATEDIARY-56: Dean chose as recommended. Warming levels are added beside
  the scenarios, not in their place, and come from CCKP's per-model grids, not the C3S
  Atlas. Follow-up items: CLIMATEDIARY-65 (pipeline adapter); the country pages show
  them with CLIMATEDIARY-55.

## Sources

- Copernicus Climate Change Service, *Gridded data underpinning the Copernicus Interactive
  Climate Atlas: description of the datasets and variables* (v2.5)
  <https://confluence.ecmwf.int/spaces/CKB/pages/394237521/Gridded+data+underpinning+the+Copernicus+Interactive+Climate+Atlas+Description+of+the+datasets+and+variables>,
  and *Copernicus Interactive Climate Atlas: User Guide*
  <https://confluence.ecmwf.int/display/CKB/Copernicus+Interactive+Climate+Atlas%3A+User+Guide>.
- CDS dataset `multi-origin-c3s-atlas`, DOI 10.24381/cds.h35hb680.
  <https://cds.climate.copernicus.eu/datasets/multi-origin-c3s-atlas>
- C3S Atlas global warming levels: notebook
  <https://ecmwf-projects.github.io/c3s-atlas/notebooks/GWLs.html> and table
  `auxiliar/GWLs/CMIP6_WarmingLevels.csv` in <https://github.com/ecmwf-projects/c3s-atlas>
  (read 2026-12-03).
- IPCC (2021), *Climate Change 2021: The Physical Science Basis*: Cross-Chapter Box 2.3 (observed
  warming 1850–1900 to 1995–2014), Chapter 4 (warming levels) and
  Cross-Chapter Box 11.1. <https://www.ipcc.ch/report/ar6/wg1/>
- World Bank CCKP, public bucket `s3://wbg-cckp/` (listed 2026-12-03), and the CMIP6 0.25°
  collection documentation
  <https://worldbank.github.io/climateknowledgeportal/docs/collections/cmip6-x0.25.html>.
- Thrasher, B. et al. (2022), "NASA Global Daily Downscaled Projections, CMIP6",
  *Scientific Data* 9, 262. <https://doi.org/10.1038/s41597-022-01393-4>
