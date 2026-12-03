# Showing future projections

Research for CLIMATEDIARY-43, checked on 2026-12-03 against the providers' own pages and
live calls to the World Bank API.

The 2023 GitHub issue #21 proposed training forecasting models (PyTorch) on country and
global data. This note compares that with showing the projections the climate science
community already publishes, recommends one approach, and says which scenarios, numbers
and words the site would use. Sources are in [datasets](datasets.md) (CLIMATEDIARY-40 and
the licence check of CLIMATEDIARY-48) and in the list at the end.

## Summary

- **Do not build our own forecasts.** A model trained on past station values knows
  nothing about future emissions, which decide most of the warming after about 2040. It
  would give one confident-looking line where science gives a range of scenarios, and our
  own methodology already rejects curve fitting at the ends of a series as unstable.
- **Show published CMIP6 projections, per country, from the World Bank Climate Change
  Knowledge Portal (CCKP)**: three scenarios, 20-year periods, the range across models,
  re-based to our 1991–2020 baseline. Licence CC BY 4.0, no key, about 270 KB per measurement
  for every country.
- **Temperature first.** Precipitation only where the models agree on the direction.
- **Label them as projections under a scenario, never as a forecast**, on a chart that
  keeps observed and projected values visibly apart.

## Two ways to show the future

### A. Our own forecast from past data

What issue #21 described: fit a statistical or machine-learning model (trend line, ARIMA,
neural network) to a country's yearly series and extend it.

**Scientific soundness: poor.**

- Future warming is set mainly by future greenhouse gas emissions, which no past series
  contains. The IPCC's sixth assessment (AR6) gives 2081–2100 global warming of 1.3 to
  2.4 °C above 1850–1900 under low emissions (SSP1-2.6) and 3.3 to 5.7 °C under very high
  emissions (SSP5-8.5), very likely ranges (AR6 WGI SPM, Table SPM.1). Those two do not
  even overlap: the choice of scenario matters more than any statistical skill.
- Year-to-year forecasting is a research field with physical models. The WMO's annual to
  decadal update combines 220 ensemble members from 14 institutes, starts them from the
  observed state of the ocean, checks them against hindcasts since 1960, and still says skill
  "may vary considerably with region and season" (WMO 2025). An extrapolation of 50 to 100
  yearly values cannot do better.
- Our methodology already rejects choosing curve shapes from the data: on short or gappy
  series the 2023 `trend_fix` polynomials moved by half a degree at the ends and the recent
  slope changed sign from one data year to the next ([methodology](../design/methodology.md),
  "Decades and trends"). A forecast is the end of such a curve, extended.
- A neural network on a few dozen points per country overfits, and its interval reflects
  only past noise, not the uncertainty about emissions or climate sensitivity.

**How it could mislead.**

- Readers take a single line as a prediction, from a site that otherwise shows measured
  data.
- A straight trend extended to 2100 implies emissions keep rising as they did, a scenario
  nobody chose; a flat or curved fit implies something else, by accident of the method.
- The interval would look narrow and scientific while leaving out the largest
  uncertainties.

**Effort:** high (models, hindcast tests, explaining them), for a result that should not be
shown.

### B. Published projections (CMIP6)

The Coupled Model Intercomparison Project, phase 6 (CMIP6) runs about 30 to 50 global
climate models under the same Shared Socioeconomic Pathways (SSPs): stories of how
emissions could develop. AR6 builds its projections on them. Several services average them
over countries:

| Source | What | Baseline | Country values | Licence | Fit |
|---|---|---|---|---|---|
| **World Bank CCKP** (CMIP6 0.25°) | NEX-GDDP-CMIP6 downscaled and bias-corrected models; SSP1-1.9 to SSP5-8.5; yearly 2015–2100 and 20-year periods; median, 10th and 90th percentile across models; 25 variables | Anomalies against 1995–2014 (checked below) | Yes, 246 countries and territories, JSON API, no key | CC BY 4.0 ([datasets](datasets.md)) | Direct to country series |
| **Copernicus Interactive Climate Atlas** (C3S Atlas, successor of the IPCC AR6 Atlas) | CMIP5, CMIP6, CORDEX; monthly grids, 1° for CMIP6 | 1991–2020 among others; also global warming levels | Only European countries and AR6 regions; others need our own zonal statistics | CC BY 4.0 | Grids, then zonal statistics (as CLIMATEDIARY-42) |
| **CDS `projections-cmip6`** | Raw model grids | Any (we compute) | No | CC BY 4.0, CMIP6 terms | Grids, a large job |
| **NEX-GDDP-CMIP6** | Daily 0.25°, 38 TB | Any | No | CC0 | Too large except as a one-off |

**Scientific soundness: good, if the framing is right.** These are the projections the
IPCC and national services use. Their limits are known and can be stated:

- They are **conditional**: "if emissions follow this path". AR6 assigns no likelihood to
  the scenarios.
- **Model spread is not a probability.** The 10th to 90th percentile across models is a
  range of model results, not a "likely range" in the IPCC's calibrated sense.
- **Some CMIP6 models warm too fast.** About a fifth have a climate sensitivity above
  what other evidence supports; AR6 therefore built its global ranges from several lines of
  evidence instead of the raw model average, and Hausfather et al. (2022) ask users to do
  the same. CCKP's ensemble is unweighted and includes such models: for Greece, SSP2-4.5,
  2040–2059, CanESM5 gives +2.31 °C, which is exactly the ensemble's 90th percentile,
  against +1.11 °C for GFDL-ESM4 and a median of +1.59 °C (live calls, 2026-12-03). The top
  of the range is therefore less likely than its bottom, and the site should say so.
- **Downscaling and bias correction** (NEX-GDDP-CMIP6: a daily variant of BCSD, fitted to
  the Global Meteorological Forcing Dataset over 1960–2014; Thrasher et al. 2022) make the
  absolute values match one observational dataset. They add detail, not information about
  the future, and that dataset is not ours. So the site uses **changes** from the
  projections, never their absolute values.
- **Different averaging.** CCKP averages all grid cells of a country; our series averages
  the 2.5° boxes that have stations. For a country whose stations cover only part of it,
  observed and projected values describe slightly different areas. The coverage rule keeps
  this small; the Methodology page says so.

**How it could mislead, and the guard for each.**

| Risk | Guard |
|---|---|
| Read as a forecast of a given year | Show 20-year periods, not yearly lines; the word "projection" and the scenario name on every value |
| One scenario read as "what will happen" | Always three scenarios side by side, none highlighted as the outcome |
| A scenario read as more likely than it is | One sentence of context from UNEP (below); SSP5-8.5 only in the downloads |
| Model spread read as a probability | Call it "range across models (10th to 90th percentile)"; say the top is less likely |
| Baseline mismatch with our charts | Re-base to 1991–2020 (below) and say so on the chart |
| Precipitation direction stated where models disagree | Show a direction only when the 10th and 90th percentiles have the same sign |
| Projected and observed values blended | Never join the observed line to the projections; different marks and a gap |

**Effort: low to medium.** One adapter (the CCKP API already checked for CLIMATEDIARY-48),
a table with scenario and percentile columns, and one chart component.

### C. None

Leaving projections out is honest but loses the question most visitors ask next: "and
what comes?" Approach B answers it with the science's own numbers.

## Recommendation: B, from CCKP

```mermaid
flowchart LR
  api["CCKP API<br/>CMIP6 anomalies vs 1995–2014<br/>median, p10, p90"] --> rebase["Re-base to 1991–2020<br/>+ our observed 1995–2014 anomaly"]
  obs["Our country series<br/>(1991–2020 = 0)"] --> rebase
  rebase --> table["cckp-country-projections.parquet<br/>country, measurement, scenario,<br/>period, percentile"]
  table --> site["Country page:<br/>observed line, then<br/>projected period ranges"]
```

### Data

- **Source:** CCKP, collection `cmip6-x0.25`, product `climatology`, type `anomaly`,
  aggregation `annual`, `ensemble_all`, percentiles `median,p10,p90`.
- **Periods:** CCKP's four 20-year periods 2020–2039, 2040–2059, 2060–2079, 2080–2099. They
  differ by one year from the IPCC's 2021–2040, 2041–2060 and 2081–2100; the site uses
  CCKP's periods as they are.
- **Measurements, first release:** mean temperature (`tas`). Later, maximum and minimum
  temperature and precipitation (`tasmax`, `tasmin`, `pr`), and possibly indices close to
  our GSOY day counts (CCKP has days above 35 °C, `hd35`; not the same as GSOY's 90 °F count,
  so it would need its own label).
- **Size:** one call per period returns every country, 4 scenarios and 3 percentiles in
  about 68 KB of JSON; 4 periods are about 270 KB per measurement. Yearly series for the same
  would be 4 MB, and are not needed.
- **Refresh:** CCKP changes only when the World Bank publishes a new version (the version is
  in the path). The adapter runs on demand, not in the scheduled refresh, and records the
  path and the date in the manifest.

### Baseline

Checked with live calls: CCKP's `anomaly` is against **1995–2014** (Greece, SSP2-4.5,
2040–2059: climatology 16.60 °C minus 1995–2014 climatology 14.99 °C = 1.61, anomaly given
1.59). Its percentiles are percentiles of the models' own anomalies (the 10th percentile
anomaly 1.13 is not the difference of the 10th percentile climatologies, 1.03), which is
right: each model is compared with itself.

Our series is against **1991–2020**. To put both on one axis:

> projected anomaly against 1991–2020 = CCKP anomaly against 1995–2014 + our observed mean
> anomaly of 1995–2014 against 1991–2020

The second term comes from our own published country series, so every value on the chart
stays traceable to the pipeline's outputs. This is how AR6 moves its projections from
1995–2014 to 1850–1900: by the observed warming between the two periods (0.85 °C globally),
not by the models' (AR6 WGI Chapter 4). Where our series has no 1995–2014 value (fewer than
14 of 20 years shown, the 70 % rule), use CCKP's ERA5 series for the same offset and say so,
or show no projection.

For precipitation, convert the anomaly to percent of normal with CCKP's own 1995–2014
climatology (CCKP's `pr` anomaly is in mm), then re-base by our observed 1995–2014 ratio.

### Scenarios and words

Show three on the site; all five in the downloads.

| Scenario | Site label | AR6 global warming 2081–2100 above 1850–1900, very likely range (best estimate) |
|---|---|---|
| SSP1-2.6 | Low emissions | 1.3 to 2.4 °C (1.8) |
| SSP2-4.5 | Intermediate emissions | 2.1 to 3.5 °C (2.7) |
| SSP3-7.0 | High emissions | 2.8 to 4.6 °C (3.6) |
| SSP5-8.5 | Very high emissions (downloads only) | 3.3 to 5.7 °C (4.4) |
| SSP1-1.9 | Very low emissions (downloads only) | 1.0 to 1.8 °C (1.4) |

Why these three: they span the range the IPCC uses, and current policies sit inside it.
UNEP's Emissions Gap Report 2025 puts the warming from current policies at about 2.8 °C this
century, between the intermediate and high scenarios. SSP5-8.5 was built as a high-end case,
not as "business as usual" (Hausfather and Peters 2020); showing it as one of three equal
choices would overstate it, and putting it only in the downloads keeps it available.
SSP1-1.9 is left off the site because fewer models ran it.

Wording the site would use (to be refined with the page design):

- Section title: **"Projections: what models show under different emission paths"**.
- Under it: "These are not forecasts. They show how the climate of {country} changes in
  about 30 climate models (CMIP6) if the world follows one of three emission paths. Current
  policies lead to about 2.8 °C of global warming this century, between the intermediate and
  high paths (UNEP, 2025)."
- A value: "Intermediate emissions, 2040–2059: about **+1.6 °C** warmer than 1991–2020
  (range across models +1.1 to +2.3 °C)." The numbers come from the table, never typed in.
- Under the range: "The upper end comes partly from models that warm faster than other
  evidence supports, so it is less likely than the lower end (IPCC, 2021)."
- Precipitation where the 10th and 90th percentiles differ in sign: "Models disagree on
  whether {country} gets wetter or drier." No number in the headline.
- Credit: "Projections: World Bank Climate Change Knowledge Portal, from NASA NEX-GDDP-CMIP6
  and the CMIP6 models (WCRP); CC BY 4.0. Re-based to 1991–2020 by Climate Diary." With the
  CMIP6 and NEX-GDDP-CMIP6 acknowledgements in [datasets](datasets.md), on the sources page.

### Chart

- Observed yearly anomalies and their trend as today, ending at the last shown year.
- To the right, after a visible gap, each 20-year period drawn as a bar from the 10th to the
  90th percentile with a tick at the median, one colour per scenario, at the period's
  middle year. No line joins the observed series to the projections, and no yearly projected
  line.
- The axis label says "°C compared with 1991–2020" for both.
- The map stays on observed data; a projection map is a later choice.

### Licences

- CCKP: CC BY 4.0 on the World Bank Data Catalog (CLIMATEDIARY-48, in [datasets](datasets.md)).
- NEX-GDDP-CMIP6: CC0 since September 2022 (NASA tech note).
- CMIP6 model output: CC BY 4.0 for every model since the October 2022 relaxation; the
  per-model licence list supersedes file attributes (CMIP6 Terms of Use 6.2). The
  acknowledgement starts "We acknowledge the World Climate Research Programme, which,
  through its Working Group on Coupled Modelling, …".
- All of these allow commercial reuse of our outputs, as [the methodology](../design/methodology.md)
  requires for every published source.

### Effort and free tiers

- One adapter: about 20 API calls per run (4 periods × measurements), no key, no account,
  no grid processing. Same traps as found in CLIMATEDIARY-48: empty data with HTTP 200 must
  fail, Kosovo is `KSV`.
- One table and its schema; it adds `scenario`, `period` and `percentile` dimensions, so it
  is a table of its own beside the country series rather than new rows in it.
- One chart component and wording on the country page and the Methodology page.
- Output files are small enough for any static host.

### Not chosen now

- **Global warming levels** (values at +1.5, +2, +3 °C of global warming, as in the AR6 and
  C3S atlases) avoid both the scenario-likelihood question and most of the hot-model
  problem. CCKP does not offer them per country; the C3S Atlas does on grids, with a 1991–2020
  baseline, but needs the zonal-statistics step of CLIMATEDIARY-42. A good second step once
  that exists. Researched in CLIMATEDIARY-56 ([warming levels](warming-levels.md)): added
  beside the scenarios, from CCKP's per-model grids rather than the C3S Atlas.
- **Yearly projected series**: they invite reading a given year as a forecast and are 15
  times larger.
- **Our own weighting of models** (dropping hot models): defensible, but it is a research
  judgment of its own and would make our numbers differ from CCKP's without a published
  method to point to. Stating the caveat is enough for now.

## Open questions for Dean

1. Approach: published projections from CCKP (recommended), own forecasts, or none.
2. Scenarios on the site: SSP1-2.6, SSP2-4.5 and SSP3-7.0 (recommended), or also SSP5-8.5.
3. First release: mean temperature only (recommended), or temperature and precipitation
   together.

## Decision

- 2026-12-03, CLIMATEDIARY-43: Dean chose as recommended. The site shows published CMIP6
  projections from CCKP, never its own forecasts. The site shows SSP1-2.6, SSP2-4.5 and
  SSP3-7.0; all five scenarios go in the downloads. The first release has mean temperature
  only. Follow-up items: CLIMATEDIARY-54 (pipeline adapter), CLIMATEDIARY-55 (country pages)
  and CLIMATEDIARY-56 (research on global warming levels).

## Sources

- IPCC (2021), *Climate Change 2021: The Physical Science Basis*, Summary for Policymakers,
  Table SPM.1; Chapter 4, "Future Global Climate: Scenario-based Projections and Near-term
  Information"; Atlas (Figure Atlas.12 on baselines and warming levels).
  <https://www.ipcc.ch/report/ar6/wg1/>
- Hausfather, Z. et al. (2022), "Climate simulations: recognize the 'hot model' problem",
  *Nature* 605, 26–29. <https://doi.org/10.1038/d41586-022-01192-2>
- Hausfather, Z. and Peters, G. P. (2020), "Emissions – the 'business as usual' story is
  misleading", *Nature* 577, 618–620. <https://doi.org/10.1038/d41586-020-00177-3>
- UNEP (2025), *Emissions Gap Report 2025: Off Target*.
  <https://www.unep.org/en/publications/report/emissions-gap-report-2025>
- WMO (2025), *WMO Global Annual to Decadal Climate Update (2025–2029)*.
  <https://wmo.int/publication-series/wmo-global-annual-decadal-climate-update-2025-2029>
- Thrasher, B. et al. (2022), "NASA Global Daily Downscaled Projections, CMIP6",
  *Scientific Data* 9, 262. <https://doi.org/10.1038/s41597-022-01393-4>; NASA NCCS,
  NEX-GDDP-CMIP6 technical notes.
  <https://www.nccs.nasa.gov/services/data-collections/land-based-products/nex-gddp-cmip6>
- World Bank CCKP, CMIP6 0.25° collection documentation.
  <https://worldbank.github.io/climateknowledgeportal/docs/collections/cmip6-x0.25.html>;
  API at `https://cckpapi.worldbank.org/cckp/v1/` (calls in this note made on 2026-12-03).
- Copernicus Climate Change Service, *Copernicus Interactive Climate Atlas: User Guide*
  <https://confluence.ecmwf.int/display/CKB/Copernicus+Interactive+Climate+Atlas%3A+User+Guide>
  and dataset `multi-origin-c3s-atlas`, DOI 10.24381/cds.h35hb680.
- PCMDI, *CMIP6 Terms of Use*, version 6.2.
  <https://pcmdi.llnl.gov/CMIP6/TermsOfUse/TermsOfUse6-2.html>
