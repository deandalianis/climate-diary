# Country series: how established groups build regional climate series

CLIMATEDIARY-7, 2026-12-03. Supports [the methodology note](../design/methodology.md);
the test of the chosen method against Berkeley Earth is in
[the three-country comparison](2026-12-03-country-series-comparison.md).

A survey of published methods, by question. Marks after a statement:
**[checked]** = confirmed in the cited primary document; **[from the paper, not
re-checked]** = stated as the cited paper is generally summarised, not re-read for this
note; **[unconfirmed]** = could not be confirmed; **[assessment]** = our own reading.
NOAA's NCEI servers were down while this was written (HTTP 503), so NOAA documents
were read from mirrors where noted.

## 1. Baselines and station normals


Why everyone uses anomalies: stations differ in elevation, siting and averaging formula,
so absolute means cannot be averaged across a changing network. Each station is turned
into departures from its own normal first (the "climate anomaly method"), and only the
anomalies are combined (CRU station page; Jones et al. 2012 **[checked]**).

| Group | Base period | How the station "normal" is obtained |
|---|---|---|
| Berkeley Earth | Published as anomalies vs Jan 1951–Dec 1980 | No fixed base needed: each station (or station fragment) gets a baseline offset fitted jointly with the regional field by least squares/kriging (Rohde et al. 2013b **[from the paper, not re-checked]**). Country files state "relative to the Jan 1951–Dec 1980 average" and give the estimated absolute mean with 95 % uncertainty (e.g. France 12.96 ± 0.14 °C) **[checked]**. |
| NOAA GHCNm v4 / NOAAGlobalTemp | NOAAGlobalTemp v6.1: 1991–2020 (current WMO standard normal) **[checked]**; older product pages still mention 1971–2000 and give a simple re-baselining recipe (subtract the mean of the anomalies over the new period) **[checked]** | Monthly GHCNm v4 station data, QC'd and pairwise-homogenized (Menne et al. 2018), then gridded to 5° and merged with ERSST. |
| NASA GISTEMP v4 | 1951–1980 ("normal" for each place and season; GISS says trends do not depend on the choice) **[checked]** | Reference station method (Hansen & Lebedeff 1987): records are offset so that their averages match over the overlap, then combined; records within 1200 km of a grid point contribute with weights falling linearly to zero at 1200 km **[from the paper, not re-checked]**; a minimum overlap (20 years in H&L 1987) is required **[from the paper, not re-checked]**. Uses NOAA's *adjusted* GHCNm v4 plus its own urban adjustment that replaces urban trends by rural-neighbour trends **[checked]**. |
| CRUTEM5 (Met Office/UEA) | 1961–1990 | A monthly 1961–90 mean is accepted if **at least 14 years** of data exist for that month (rule stated in Jones et al. 2012 for CRUTEM4, §3.1 **[checked]**; CRUTEM5 keeps the CRUTEM4 method but now applies it per month, so a station is used for any calendar month that meets it, adding 277 stations **[checked]**). Otherwise normals come from WMO (1996) CLINO 1961–90 or are estimated from 1951–70 and adjusted using grid-box differences. Outlier statistics (SD/IQR) need ≥ 15 non-missing values in 1941–1990 **[checked]**. 7,983 of 10,639 station records end up with normals (Osborn et al. 2021). |
| Copernicus C3S / ERA5 | 1991–2020 (C3S moved to the new WMO period for its bulletins; ERA5 is a reanalysis, so no station normals) **[from the paper, not re-checked]** | Not station-based; gridded 0.25° reanalysis (Hersbach et al. 2020). |

### WMO guidance (WMO-No. 1203, 2017)

- **Standard period**: 1991–2020 is the current climatological standard normal; WMO-No. 1203
  introduced updating normals every 10 years while keeping 1961–1990 as the fixed reference
  for long-term change assessment **[from the paper, not re-checked]**.
- **Daily → monthly** (as quoted in the WMO CLINO 1991–2020 web-app guide, citing WMO's
  Guide to Climatological Practices 2011 and WMO-No. 1203) **[checked]**:
  do *not* compute a monthly mean if data are missing on **11 or more days**, or for **5 or
  more consecutive days**. (The older "3/5 rule" — no more than 5 days total and no more
  than 3 consecutive missing — was the 1961–90-era WMO rule and is still widely quoted;
  totals, degree days and "days with" counts traditionally allowed **no** missing days.)
- **Monthly → normal**: data for **at least 80 % of years**, i.e. **24 of 30** years for a
  month **[checked]**. (Older scheme: "3/5" over years — no more than 5 missing in
  total, no more than 3 consecutive. **[checked]**)
- **Count variables** (days ≥ threshold): WMO-No. 1203 §4.3 converts each month's count to
  a percentage of observed days, averages the percentages, then multiplies back by days in
  the month (February × 28.25) so missing days do not bias counts low **[checked]**.
- The 1203 PDF itself could not be opened (its NCEI host returned an error page); the rules
  above come from WMO's own CLINO 1991–2020 submission guidance, which quotes it.

**Implication for GSOY**: GSOY gives only annual values, so the WMO month-level tests
cannot be re-applied; GSOY's own rule (annual missing if any month missing, month missing
if > 5 days or > 3 consecutive missing — see §3) is *stricter* per month than WMO-1203.
A defensible station-normal rule for annual data: require ≥ 24 of 30 years (80 %) in the
base period (WMO), or the looser ≥ 14/15 of 30 (CRUTEM), and say which.

## 2. Combining stations into regional/country series

**Approaches used by the major groups**

- **Simple gridding (CRUTEM5)**: arithmetic mean of station anomalies within each 5°×5°
  cell; empty cells stay missing; no spatial covariance used. Hemispheric means are
  area-weighted (cos latitude) means of cells, requiring at least **5 grid cells**; global =
  (2·NH + SH)/3 **[checked]**. Because a 5° cell shrinks with cos(lat),
  CRUTEM5 also offers an alternative grid where a station contributes to M = round(1/cos φ)
  adjacent cells (M = 3 at 72.5° N) **[checked]**.
- **NOAAGlobalTemp**: 5° grid of GHCNm v4 land anomalies merged with ERSST; the newer
  versions add statistical reconstruction (machine-learning infilling) of empty cells
  **[from the paper, not re-checked]**.
- **GISTEMP**: equal-area grid (8,000 subboxes, 80 boxes × 100 subboxes; the FAQ confirms
  "each box contains 100 subbox series" **[checked]**), 1200 km linear-taper weighting
  **[from the paper, not re-checked]** — equal-area boxes avoid explicit cos(lat) weights.
- **Kriging (Berkeley Earth)**: T(x,t) = global mean θ(t) + climatology C(x) (fitted with
  latitude and elevation) + weather field W(x,t) interpolated by kriging with an
  empirically fitted correlation-vs-distance function; station baselines fitted jointly
  **[from the paper, not re-checked]**. Uses > 40,000 stations (Rohde & Hausfather 2020 **[checked]**).
- **High-resolution ADW interpolation (CRU TS v4)**: station anomalies (temperature vs
  1961–90; precipitation as **percent** anomalies) interpolated to 0.5° with angular-distance
  weighting, up to **8 nearest** anomalies within the correlation decay distance (CDD:
  TMP 1200 km, DTR 750 km, PRE 450 km). **Cells no station reaches are set to anomaly 0,
  i.e. relaxed to climatology** — Harris et al. warn this damps variance and can create
  trend artefacts, that CRU TS "is not necessarily an appropriate tool" for trend
  monitoring without masking by its station-count metadata, and that no extra
  homogenisation is done **[checked]**.

**Who publishes country series**

- **Berkeley Earth**: per-country (and some state/province) monthly series with annual,
  5/10/20-year moving averages, each with 95 % uncertainty; anomalies vs 1951–1980; files
  state station count (e.g. France ≈ 329 stations, 143,729 monthly values) and return NaN
  "when station coverage is too low"; moving averages are reported if ≥ 75 % of their
  values exist **[checked]**. Licence CC BY-NC 4.0 **[checked]** — note the non-commercial clause if anything is redistributed.
- **World Bank CCKP**: country aggregates of **CRU TS** (0.5°, v4.0x) for 1901–present, plus
  ERA5 (0.25°); portal advice: ERA5 is reliable for temperature, use several datasets for
  precipitation **[checked]**. Exact country-aggregation weighting
  not found **[unconfirmed]**.
- **Copernicus C3S**: country/regional aggregates from ERA5 in the European State of the
  Climate and Climate Pulse/Climate Atlas **[from the paper, not re-checked]**.
- NOAA Climate at a Glance: global, hemispheric, continental and US state/county series;
  no per-country series for other countries **[from the paper, not re-checked]**.

**Minimum coverage rules seen**

- CRUTEM: a cell needs ≥ 1 station anomaly; hemisphere needs ≥ 5 cells.
- CRU TS: decade coverage shown only where a cell has interpolated data for ≥ 75 % of
  time steps; stations plotted if they give ≥ 75 % of a decade's observations.
- Berkeley Earth: NaN when coverage too low (threshold not stated in file); moving
  averages need ≥ 75 % of their values.
- Jones et al. 2012: "station year" counts a year with ≥ 9 valid months **[checked]**
  (a useful precedent; GSOY itself demands 12/12).

**For a GSOY-based site**: the honest, simple option is CRUTEM-style — station anomalies
vs a fixed base, averaged within equal-area or 5° cells clipped to the country, cells
weighted by area (cos lat), and a country-year shown only if enough cells/area are
covered. A plain mean of all station anomalies in a country over-weights dense regions
(e.g. the US Midwest or Western Europe), which is what gridding exists to fix.

## 3. Homogenisation and GSOY's own data rules

### What the big groups do

- **NOAA pairwise homogenization algorithm (PHA)** (Menne & Williams 2009, J. Climate 22,
  1700–1717): automated; builds difference series between each station and many
  neighbours, finds changepoints in the pairs, attributes each break to the station that
  appears in multiple broken pairs, then estimates the step from the neighbours and
  adjusts. Operational for USHCN v2 and GHCNm v3/v4 **[checked]**. Menne et
  al. 2018 report homogenization has a smaller effect on the global trend in v4 than v3
  **[checked]**. Benchmarked by Williams, Menne & Thorne 2012.
- **Berkeley Earth "scalpel"**: instead of adjusting, records are *cut* into fragments at
  documented station changes (moves, instrument changes), at gaps, and at empirically
  detected breaks from neighbour comparisons; each fragment gets its own baseline in the
  joint fit, and stations that disagree with the regional field are iteratively
  down-weighted (Rohde et al. 2013b **[from the paper, not re-checked]**; Rohde & Hausfather 2020 confirm
  "cuts land stations into fragmentary records at breakpoints" detected from neighbour
  difference series **[checked]**).
- **CRUTEM5**: no automated homogenisation of its own; prefers series already
  homogenised by national services, plus outlier screening (IQR-based fences, relaxed for
  regional extremes) **[checked]**. Residual inhomogeneity is an explicit uncertainty term.
- **CRU TS**: explicitly no extra homogenisation **[checked]**.
- **GISTEMP**: takes NOAA's adjusted GHCNm v4 and adds an urban correction **[checked]**.

### GSOY is built on unhomogenized GHCN-Daily — confirmed

- The GSOM documentation says GSOM values are "computed from the summary of the day
  observations of the Global Historical Climatology Network Daily dataset (GHCN-D)"
  **[checked]**. The GSOY readme (last updated 15 Jan 2020) says GSOY
  summarises quality-controlled values from GHCN-Daily stations, 1763–present, is distinct
  from GHCN-Monthly, and that this release does **not** include GHCN-Monthly's
  bias-corrected (homogenized) data **[checked]**.
- GHCN-Daily itself is quality-controlled (Durre et al. 2010) but not homogenized (Menne
  et al. 2012, "An overview of the GHCN-Daily database") **[from the paper, not re-checked]**.

### GSOY/GSOM missing-data rules and attributes

Monthly level (GSOM documentation **[checked]**):
- **TMAX, TMIN, TAVG** (and other daily-mean elements): month is **missing if > 5 days are
  missing or flagged, or > 3 consecutive values** are missing/flagged (i.e. the old WMO
  3/5 rule, stricter than WMO-1203's 11/5).
- **TAVG = (TMAX + TMIN)/2** computed from unrounded monthly means — so it is *not* a
  24-hour mean, and depends on observation time **[checked]**.
- **PRCP, SNOW, EVAP totals**: the documentation describes measurement flag "a" for "any
  accumulation within a month that includes missing days" — i.e. a monthly total can be
  published *despite* missing days (biased low). The explicit cut-off for totals is not
  stated in the documentation **[checked]**.
- **Attributes**: comma-separated fields. `a` = DaysMissing, a number **1–5** of days
  missing or flagged (blank if none); `M` = GHCN-Daily measurement flag (e.g. T = trace,
  P = "missing presumed zero", B/D = multi-period totals, H, K, L, O, W); `Q` = GHCN-Daily
  quality flag (D duplicate, G gap, I internal consistency, K streak, L multiday, M
  megaconsistency, N naught, O climatological outlier, R lagged range, S spatial, T
  temporal, W too warm for snow, X bounds, Z Datzilla); `S` = source code (e.g. 0 US Coop,
  A ASOS, C Environment Canada, G GCOS/official, N CoCoRaHS, R USCRN, **S = Global Summary
  of the Day from GTS synop — readme says use with caution, especially for precipitation**,
  T SNOTEL, U RAWS). Extremes (EMXT, EMNT, EMXP) add `cc` = date of occurrence and `d` =
  "+" if more than one date **[checked]**.

Annual level (GSOY readme **[checked]**):
- **Annual values are set to missing if one or more months are missing** (all elements);
  TAVG/TMAX/TMIN explicitly "missing if one or more months are missing or flagged".
- Annual means are unweighted means of the 12 months (not day-weighted), per a 2015
  NOAA data-stewardship recommendation.
- In GSOY the temperature-mean attributes carry only the source code; the DaysMissing
  count is kept for degree days (HTDD, CLDD) and some counts, PRCP/SNOW carry M,S. The
  readme is internally inconsistent for EMXP **[checked]**.
- Degree days: base **65 °F / 18.3 °C**; HTDD annual totals run **July–June** in the NH
  (Jan–Dec in the SH) and CLDD the reverse **[checked]** — so an annual HTDD value straddles
  two calendar years.
- Element thresholds: DX90 ≥ 90 °F (32.2 °C) TMAX; DX32 TMAX ≤ 32 °F (0 °C); DT32 TMIN ≤
  32 °F; DT00 TMIN ≤ 0 °F (−17.8 °C); DP01 ≥ 0.01 in (stored test ≥ 0.3 mm); DP10 ≥ 0.1 in
  (≥ 2.5 mm). Note: the GSOM PDF text literally says "maximum temperature" for DT00 and DT32;
  that reads as a typo (DT = minimum-temperature counts in GHCN convention) **[unconfirmed]**.
- US-centric thresholds (90 °F, 32 °F, 0 °F, 65 °F) are not ETCCDI indices (see §4).

### What is realistic for a small project with annual station data

- Full PHA or Berkeley kriging needs monthly (ideally daily) data, dense neighbours and
  metadata; with *annual* GSOY values only, break detection power is low (one value per
  year, ~30–100 points). **[assessment]**
- Realistic options, in order of honesty-per-effort:
  1. **Do not adjust; disclose.** State that values are unhomogenized GHCN-Daily
     summaries, show station counts, and avoid single-station trend claims. CRU TS does
     exactly this and says so **[checked]**.
  2. **Screen rather than adjust**: drop or flag station-years that are outliers versus
     neighbours (CRUTEM-style IQR fences on anomaly differences), drop source code "S"
     (GSOD/synop) precipitation, require a minimum record length.
  3. **Scalpel-lite**: split a station at long gaps (e.g. ≥ 2 missing years) and treat each
     piece as a separate station with its own baseline (requires a baseline method that
     tolerates short records — e.g. first-difference or overlap-offset rather than a fixed
     1991–2020 normal). **[assessment]**
  4. **Cross-check against a homogenized product** (Berkeley Earth country series,
     GHCNm v4 adjusted via GISTEMP/NOAA) and show both; large disagreement flags
     inhomogeneity. This is cheap and honest. **[assessment]**
- Using GHCNm v4 *adjusted* monthly TAVG directly (public, homogenized by PHA) would be the
  stronger data source for temperature means if the project can add it **[assessment]**.

## 4. Non-temperature measures (precipitation, extremes, counts)

### Precipitation

- **Percent of normal is standard practice for gridding precipitation**: CRU TS converts
  station precipitation to **percentage anomalies** vs 1961–90 before interpolating (−100 =
  no rain, 0 = normal) **[checked]**. GPCC interpolates anomalies relative
  to its climatology and publishes totals plus station counts per cell **[from the paper, not re-checked]**. NOAA's monthly global reports map precipitation as percent of
  normal / anomalies **[from the paper, not re-checked]**.
- Why: precipitation is skewed and scales with the local mean; a 50 mm anomaly is huge
  in a desert and noise in a monsoon region. Percent anomalies make stations comparable
  before averaging; for display, % of normal (or mm with the normal shown) both work.
- **Denser networks needed**: correlation decay distance for monthly precipitation is
  ~450 km vs ~1200 km for temperature (CRU TS Table 1) **[checked]**; Harris et al. note
  precipitation has "reduced and more time-dependent coverage" and trend artefacts unless
  masked **[checked]**. Rudolf et al. (1994, GPCC) estimated that ~8–16 gauges per 2.5° cell
  are needed for monthly sampling errors around 10–20 % **[from the paper, not re-checked]**.
- CCKP advises using several datasets for precipitation because it is harder to measure
  and model **[checked]**.
- GSOY-specific: monthly PRCP totals can include missing days (flag `a`), GSOY annual is
  missing if any month missing; GSOD/synop source (`S`) precipitation flagged "use with
  caution" **[checked]**. Trace (`T`) and "missing presumed zero" (`P`) measurement flags exist.

### Extremes and day counts: ETCCDI and HadEX3

- **ETCCDI** (Zhang et al. 2011, WIREs Climate Change): 27 core indices computed from daily
  TX, TN, PR — fixed thresholds (FD: TN < 0 °C; ID: TX < 0 °C; SU: TX > 25 °C; TR: TN > 20 °C;
  R10mm, R20mm), absolute extremes (TXx, TXn, TNx, TNn, Rx1day, Rx5day), percentile
  indices relative to a base period (TX90p, TN10p, R95p…), durations (CDD, CWD, WSDI) and
  totals (PRCPTOT on days ≥ 1 mm; SDII) **[from the paper, not re-checked]**.
- **Completeness rule (climdex.pcic/RClimDex default)**: a **month is missing if > 3 days
  missing**, a **year is missing if > 15 days missing**, and a year is also dropped if any
  of its months fail **[checked]**.
- **HadEX3** (Dunn et al. 2020, JGR-A; v3.0.4): ~37,000 stations offered; after quality and
  record-length selection up to ~7,000 used for temperature and ~17,000 for precipitation
  indices; gridded to 1.875° × 1.25° by **angular distance weighting** within an
  index-specific **decorrelation length scale (DLS)**; a grid value needs **≥ 3 stations
  within the DLS**; percentile indices offered for **1961–90 and 1981–2010** reference
  periods; the user guide's example builds anomalies vs 1961–90 and keeps only boxes with
  **≥ 90 % of years** **[checked]**. The gridded fields are the
  index values themselves (absolute counts/temperatures), anomalies are left to the user
  **[checked]**.
- **HadEX3 caveats worth copying** **[checked]**:
  - Absolute-extreme indices (TXx etc.) blended across stations jump when a station at a
    different elevation enters or leaves — a strong reason to use **station anomalies**,
    not absolute values, before averaging.
  - Fixed-threshold indices are meaningless where the threshold is almost never or almost
    always crossed (e.g. frost days in the tropics); interpret trends with local climate.
  - CDD (dry spell length) is unstable in deserts with sparse networks.
  - For monitoring (regular updates), they point users to GHCNDEX, not HadEX3.

### Mapping GSOY elements to ETCCDI (for honest labelling)

| GSOY | Nearest ETCCDI | Difference |
|---|---|---|
| EMXT | TXx | same idea (annual max of TX) |
| EMNT | TNn | same |
| EMXP | Rx1day | same |
| DT32 (TN ≤ 32 °F) | FD (TN < 0 °C) | ≤ vs < 0 °C; F-to-C rounding |
| DX32 (TX ≤ 32 °F) | ID (TX < 0 °C) | as above |
| DX90 (TX ≥ 32.2 °C) | SU (TX > 25 °C) | different threshold; US-centric |
| DT00 (TN ≤ −17.8 °C) | none | US-centric |
| DP01 (≥ 0.3 mm stored) | wet day R1mm (≥ 1 mm) | lower threshold, sensitive to trace reporting practice |
| DP10 (≥ 2.5 mm stored) | none (R10mm is 10 mm) | — |
| HTDD/CLDD (base 18.3 °C) | none | energy-use metrics, NH heating season July–June |

**Anomaly vs absolute for counts** (assessment, from the above): show the **absolute
count** per station/country-year (people understand "12 frost days"), but **compute country
averages from station anomalies** (count minus station's base-period mean count) so that
network changes do not create steps; suppress fixed-threshold counts where the base-period
mean is near 0 or near 365. WMO-1203's percent-of-observed-days method (§1) is the
established way to avoid low bias from missing days, but GSOY annual counts are already
all-or-nothing (any missing month → missing year).

## 5. Presenting uncertainty and station counts

What the groups publish:

- **Berkeley Earth**: every series value carries a **95 % confidence interval** that combines
  statistical noise and spatial under-sampling (including random station trend biases and
  baseline shifts); country files state number of stations and monthly values; NaN when
  coverage too low **[checked]**. Statistical uncertainty comes from a
  **jackknife** (re-running the average with subsets of stations removed, 8 subsamples) and
  spatial uncertainty from applying past coverage masks to well-sampled recent fields
  **[from the paper, not re-checked]**.
- **CRUTEM5/HadCRUT5**: four components — uncorrelated cell error (measurement, within-cell
  sampling), station-level biases (residual homogenisation error, normal uncertainty),
  large-scale correlated biases (urbanisation, exposure), and **coverage uncertainty**;
  combined into overall confidence intervals **[checked]**. HadCRUT5
  publishes a **200-member ensemble** so users can propagate the uncertainty, plus 95 %
  ranges **[from the paper, not re-checked]**. CRUTEM4's robustness check re-ran the
  analysis **5 times, each omitting a different 20 % of stations**, and omitting large
  countries **[checked]** — a cheap "drop-out" test anyone can copy.
- **GISTEMP**: FAQ quotes roughly **±0.05 °C** (annual), ±0.1 °C (seasonal), ±0.17 °C
  (monthly) for post-1960 global means **[checked]**; full model in Lenssen et al. 2019 and a
  2024 ensemble (Lenssen et al. 2024, JGR-A 129, e2023JD040179) **[checked]**.
- **NOAA**: NOAAGlobalTemp provides error estimates; Climate at a Glance global time
  series show a ± range and rank ranges for annual values **[from the paper, not re-checked]**.
- **HadEX3 / CRU TS**: publish **station-count grids** alongside values (stations in box;
  stations within DLS/CDD), and recommend masking poorly supported cells **[checked]**.

Simple, honest approaches for a GSOY-based site **[assessment]**:

1. **Always show station count per country-year** (and number of grid cells / % of land
   area covered) next to or beneath the series; grey out or break the line where it is
   below threshold.
2. **Station bootstrap or jackknife**: resample stations (or grid cells) with replacement
   ~1,000 times, recompute the country-year mean, report the 2.5–97.5 % range. Delete-one
   or delete-20 % jackknife (CRUTEM4 precedent) is cheaper and easy to explain. This
   captures sampling uncertainty only — say so; it ignores homogenisation and coverage
   bias.
3. **Coverage check**: compare the country mean from the current network against the
   same calculation restricted to stations present throughout (fixed network); if they
   diverge, network change is driving the curve.
4. Report trends with their confidence interval and n (years used), not bare slopes.

## 6. Trends

### Linear OLS with autocorrelation-adjusted intervals (the standard)

- **Santer et al. (2000)** (JGR 105, 7337–7356): fit OLS; compute lag-1 autocorrelation
  r₁ of the residuals; effective sample size **n_e = n (1 − r₁)/(1 + r₁)**; inflate the
  slope's standard error using n_e (residual variance divided by n_e − 2 instead of n − 2)
  and test with a t-distribution on n_e − 2 degrees of freedom **[from the paper, not re-checked]**. Caveat: r₁ is poorly estimated and
  biased low on short series, and n_e gets tiny when r₁ is large; the method is
  unreliable below roughly 20–30 points **[assessment]**.
- **IPCC AR6 WG1 Chapter 2**: map trends are **OLS**, computed only where data exist in the
  **first and last decade and for at least 70 % of years**, with significance "assessed
  with AR(1) correction as described in Santer et al. (2008)" **[checked]**; significance shown at the **0.9 (90 %) level**
  with a two-sided t-test with correction **[checked]**. AR6 gives "very likely"
  (90 %) ranges **[checked]**. Cross-Chapter Box 2.3
  compares two metrics (linear trend vs difference between period means) and AR6 headline
  warming uses **differences of multi-decade means** (e.g. 1850–1900 to 2011–2020) rather
  than a linear trend, because warming is not linear over the full record **[from the paper, not re-checked]**.
- Alternative: generalised least squares with AR(1) errors (Beaulieu & Killick 2018 note
  both GLS and n_e adjustment avoid the "trend from red noise" misuse) **[checked]**.

### Non-parametric: Theil–Sen and Mann–Kendall

- **Sen (1968)** (JASA 63, 1379–1389): slope = median of all pairwise slopes; robust to
  outliers and to a few bad station-years; confidence interval from Kendall's tau
  distribution. **Mann–Kendall** tests for monotonic trend. Both assume independence;
  with autocorrelation use variance correction (Hamed & Rao 1998) or pre-whitening
  **[from the paper, not re-checked]**. Widely used for ETCCDI/HadEX indices and precipitation, where
  residuals are skewed **[from the paper, not re-checked]**. Good as a robustness check beside OLS.

### Change points and segmented regression

- **Cahill et al. (2015)** (ERL 10, 084002): Bayesian change-point model of *continuous*
  piecewise-linear segments for global temperature; found no detectable change in the
  warming trend since ~1970 **[checked]**.
- **Rahmstorf, Foster & Cahill (2017)** (ERL 12, 054001) **[checked]**: two pitfalls —
  (1) **multiple testing**: picking the period with the lowest/highest trend and then
  testing it as if randomly drawn makes "significance" meaningless (their dice analogy);
  (2) **broken trends**: a discontinuous two-segment fit adds an intercept jump as an
  extra degree of freedom; the proper test (Chow) accounts for it, and continuous
  segments should be required on physical grounds. Data are consistent with a steady
  trend since the 1970s plus stationary noise.
- **Beaulieu & Killick (2018)** (J. Climate 31, 9519–9543) **[checked]**: fit eight models
  (mean / trend, with or without change points, white noise or AR(1)/AR(2)); change points
  found with PELT using **MBIC** because **AIC systematically overestimates the number of
  changes**; final model chosen by AIC (BIC gives similar answers in their cases; they
  decline a universal AIC-vs-BIC recommendation). Ignoring autocorrelation produces
  spurious change points; staircase shifts can masquerade as trends and vice versa;
  **false alarms cluster near the start and end of a series**. Implemented in the R
  package **EnvCpt**.

### Assessment of the old method (polynomial degree 1–5 by 0.5·AIC + 0.5·BIC)

**Recommendation: drop it.** Reasons, with sources:

1. **AIC and BIC assume independent residuals.** Annual climate series have red noise;
   with r₁ > 0 the likelihood overstates information, so higher degrees look "supported"
   (Beaulieu & Killick 2018: ignoring AR(1) inflates detected structure; AIC
   overestimates changes) **[checked]**.
2. **Averaging AIC and BIC has no statistical basis.** AIC targets predictive accuracy,
   BIC targets the "true" model with a log(n) penalty; a 50/50 blend is neither, and with
   n ≈ 30–100 the two penalties differ little in absolute terms, so the blend mostly
   behaves like AIC (Burnham & Anderson 2002 discuss their different goals) **[from the paper, not re-checked]**.
3. **Polynomials of degree ≥ 3 misbehave at the ends** — exactly where readers look
   ("is it accelerating now?"). End-point wiggles are where false alarms concentrate
   (Beaulieu & Killick 2018) **[checked]**, and the curve can change shape when one year is
   added, which looks like a finding but is fitting noise **[assessment]**.
4. **Selection is a hidden multiple test.** Choosing among 5 degrees per country per
   variable, then presenting the chosen curve as if it were the only model, is the
   selection problem Rahmstorf et al. 2017 warn about **[checked]**.
5. **No uncertainty is attached** to a selected polynomial, and its coefficients have no
   readable meaning (°C/decade does).
6. **Nobody in the field publishes this.** AR6 uses OLS + AR(1) and period differences;
   Berkeley Earth uses linear trends over fixed periods plus moving averages; NOAA Climate
   at a Glance shows a linear trend in °/decade for a user-chosen period **[assessment,
   from the sources above]**.

The three-country test bears this out: the same rule picked a degree-5 curve for
Argentina, and on Chad's short series the chosen shape and break year changed with
every year added (see [the comparison](2026-12-03-country-series-comparison.md)).

**Suggested replacement**: (a) headline = OLS slope in °C/decade with AR(1)-adjusted 90 %
(or 95 %, stated) interval over a fixed, stated period, only if ≥ 70 % of years present
and data in first and last decade (AR6 rule); (b) Theil–Sen slope as a robustness check,
especially for precipitation and counts; (c) a visual smoother clearly labelled as such
(e.g. 10-year centred moving average, or LOWESS), not a fitted model; (d) optionally a
**difference between two 30-year means** (e.g. 1991–2020 minus 1961–1990), which is
robust and readable; (e) change-point analysis only for long series (≥ 60–70 years),
continuous segments, AR(1) noise, MBIC/BIC-type penalty, and stated as exploratory.

## 7. Presenting overlapping data sources

- **Copernicus Climate Bulletin** **[checked]**: one primary
  dataset, **ERA5** (reanalysis, 1940–), supplies all reported values and anomalies vs
  **1991–2020** (the WMO-recommended monitoring period). For pre-industrial comparison it
  adds an **offset** derived from other datasets: **0.88 °C** for annual global values
  (1850–1900 → 1991–2020 warming, average of **Berkeley Earth, HadCRUT5 ensemble mean and
  NOAAGlobalTemp**, three of the four AR6 Chapter 2 datasets); month-dependent offsets
  0.80–0.96 °C from a one-harmonic fit; Europe 1.45 °C (1.43 °C without GISTEMP). It states
  the spread between datasets (up to 0.19 °C in February, 0.14 °C annual). In annual
  highlights C3S lists the other datasets' values side by side (e.g. 2023: six datasets
  — ERA5, JRA-3Q, Berkeley, GISTEMPv4, HadCRUT5, NOAAGlobalTemp v6 — all ranking it warmest,
  1.44–1.48 °C above 1850–1900), and explains small differences as baseline differences
  (JRA-3Q's 1991–2020 mean is 0.02 °C warmer than ERA5's) **[checked]**.
- **NOAA Climate at a Glance**: one dataset (NOAAGlobalTemp) per product; global and
  hemispheric series shown vs **1901–2000** "for conceptual simplicity" (re-baselining does
  not change shape or trends); gridded data and precipitation vs **1991–2020**; other
  regional series vs **1910–2000**; user picks period and the tool reports a linear trend
  per decade or century **[checked]**.
- **Our World in Data**: main global chart uses **HadCRUT5**, re-baselined by OWID from
  1961–1990 to **1861–1890** to show warming since pre-industrial times, with the change
  explained in "What you should know about this indicator"; decadal and monthly
  country-level charts use **Copernicus (ERA5)** vs **1991–2020** "because it is the
  standard reference period used by our data source" **[checked]**.
- **WMO State of the Global Climate** uses a set of six datasets with the mean and range
  reported **[from the paper, not re-checked]**.

Pattern worth copying **[assessment]**: name **one primary source per measure with the
reason** (coverage, homogenisation, licence, update cadence); state its base period;
re-baseline any comparison series to the *same* period by subtracting its own mean over
that period (NOAA's stated recipe); show others as thin lines or a table with the spread;
explain differences as baseline/coverage/method, not "errors". For Climate Diary that
could mean GSOY-derived values as the primary (traceable, ours) with Berkeley Earth's
country series (homogenized, CC BY-NC) as a labelled comparison line — subject to licence.

## References



- Beaulieu, C. & Killick, R. (2018). Distinguishing trends and shifts from memory in
  climate data. *J. Climate* 31(23), 9519–9543. doi:10.1175/JCLI-D-17-0863.1 [checked]
- Burnham, K. P. & Anderson, D. R. (2002). *Model Selection and Multimodel Inference*, 2nd
  ed. Springer. [from the paper, not re-checked]
- Cahill, N., Rahmstorf, S. & Parnell, A. C. (2015). Change points of global temperature.
  *Environ. Res. Lett.* 10, 084002. doi:10.1088/1748-9326/10/8/084002 [cited in Rahmstorf et al. 2017]
- Copernicus C3S. Climate Bulletin – About the data and analysis.
  https://climate.copernicus.eu/climate-bulletin-about-data-and-analysis [checked]
- Dunn, R. J. H. et al. (2020). Development of an updated global land in situ-based data
  set of temperature and precipitation extremes: HadEX3. *JGR Atmos.* 125,
  e2019JD032263. doi:10.1029/2019JD032263; HadEX3 product user guide (v3.0.4):
  https://www.metoffice.gov.uk/hadobs/hadex3/hadex3_product_user_guide.pdf [checked]
- Harris, I., Osborn, T. J., Jones, P. & Lister, D. (2020). Version 4 of the CRU TS monthly
  high-resolution gridded multivariate climate dataset. *Sci. Data* 7, 109.
  doi:10.1038/s41597-020-0453-3 [checked]
- Hansen, J. & Lebedeff, S. (1987). Global trends of measured surface air temperature.
  *JGR* 92(D11), 13345–13372. doi:10.1029/JD092iD11p13345 [from the paper, not re-checked]
- Hansen, J., Ruedy, R., Sato, M. & Lo, K. (2010). Global surface temperature change.
  *Rev. Geophys.* 48, RG4004. doi:10.1029/2010RG000345 [from the paper, not re-checked]
- Hersbach, H. et al. (2020). The ERA5 global reanalysis. *QJRMS* 146, 1999–2049.
  doi:10.1002/qj.3803 [from the paper, not re-checked]
- IPCC (2021). AR6 WGI Chapter 2 (Gulev et al.) and Chapter 2 Supplementary Material.
  https://www.ipcc.ch/report/ar6/wg1/downloads/report/IPCC_AR6_WGI_Chapter02_SM.pdf [checked]
- Jones, P. D. et al. (2012). Hemispheric and large-scale land-surface air temperature
  variations: an extensive revision and an update to 2010 (CRUTEM4). *JGR* 117, D05127.
  doi:10.1029/2011JD017139 [checked]
- Lenssen, N. J. L. et al. (2019). Improvements in the GISTEMP uncertainty model. *JGR
  Atmos.* 124, 6307–6326. doi:10.1029/2018JD029522 [from the paper, not re-checked]; Lenssen et al. (2024) A
  GISTEMPv4 observational uncertainty ensemble. *JGR Atmos.* 129, e2023JD040179.
  doi:10.1029/2023JD040179 [checked]
- Menne, M. J. & Williams, C. N. (2009). Homogenization of temperature series via pairwise
  comparisons. *J. Climate* 22, 1700–1717. doi:10.1175/2008JCLI2263.1 [abstract checked]
- Menne, M. J. et al. (2012). An overview of the Global Historical Climatology
  Network-Daily database. *J. Atmos. Oceanic Technol.* 29, 897–910.
  doi:10.1175/JTECH-D-11-00103.1 [from the paper, not re-checked]
- Menne, M. J. et al. (2018). The Global Historical Climatology Network monthly
  temperature dataset, version 4. *J. Climate* 31, 9835–9854.
  doi:10.1175/JCLI-D-18-0094.1 [abstract checked]
- Morice, C. P. et al. (2021). An updated assessment of near-surface temperature change
  from 1850: the HadCRUT5 data set. *JGR Atmos.* 126, e2019JD032361.
  doi:10.1029/2019JD032361 [from the paper, not re-checked]
- NASA GISS. GISTEMP FAQ. https://data.giss.nasa.gov/gistemp/faq/ [checked]
- NOAA NCEI. GSOY readme (last updated 2020-01-15), mirrored at
  https://git.lsit.ucsb.edu/publicdata/NCEI-NOAA/src/branch/main/global-summary-of-the-year/doc/GSOYReadme.txt
  (original https://www.ncei.noaa.gov/pub/data/metadata/documents/GSOYReadme.txt, 503
  at time of check) [checked]; GSOM documentation PDF (2019) [checked]
- NOAA NCEI. NOAAGlobalTemp v6.1 catalog record (1991–2020 reference).
  https://catalog.data.gov/dataset/noaa-global-surface-temperature-dataset-noaaglobaltemp-version-6-1
  [checked]
- Osborn, T. J. et al. (2021). Land surface air temperature variations across the globe
  updated to 2019: the CRUTEM5 data set. *JGR Atmos.* 126, e2019JD032352.
  doi:10.1029/2019JD032352 [checked]
- Our World in Data. Temperature anomaly indicator pages.
  https://ourworldindata.org/grapher/temperature-anomaly [checked]
- Rahmstorf, S., Foster, G. & Cahill, N. (2017). Global temperature evolution: recent
  trends and some pitfalls. *Environ. Res. Lett.* 12, 054001.
  doi:10.1088/1748-9326/aa6825 [checked]
- Rohde, R. et al. (2013a). A new estimate of the average Earth surface land temperature
  spanning 1753 to 2011. *Geoinfor. Geostat.: An Overview* 1:1.
  doi:10.4172/2327-4581.1000101 [from the paper, not re-checked]
- Rohde, R. et al. (2013b). Berkeley Earth temperature averaging process. *Geoinfor.
  Geostat.: An Overview* 1:2. doi:10.4172/2327-4581.1000103 [from the paper, not re-checked]
- Rohde, R. A. & Hausfather, Z. (2020). The Berkeley Earth land/ocean temperature record.
  *Earth Syst. Sci. Data* 12, 3469–3479. doi:10.5194/essd-12-3469-2020 [checked]
- Berkeley Earth country file example:
  https://berkeley-earth-temperature.s3.us-west-1.amazonaws.com/Regional/TAVG/france-TAVG-Trend.txt [checked]
- Santer, B. D. et al. (2000). Statistical significance of trends and trend differences in
  layer-average atmospheric temperature time series. *JGR* 105(D6), 7337–7356.
  doi:10.1029/1999JD901105 [from the paper, not re-checked]
- Santer, B. D. et al. (2008). Consistency of modelled and observed temperature trends in
  the tropical troposphere. *Int. J. Climatol.* 28, 1703–1722. doi:10.1002/joc.1756
  [from the paper, not re-checked]
- Schneider, U. et al. (2014). GPCC's new land surface precipitation climatology based on
  quality-controlled in situ data and its role in quantifying the global water cycle.
  *Theor. Appl. Climatol.* 115, 15–40. doi:10.1007/s00704-013-0860-x [from the paper, not re-checked]
- Sen, P. K. (1968). Estimates of the regression coefficient based on Kendall's tau.
  *JASA* 63, 1379–1389. doi:10.1080/01621459.1968.10480934 [from the paper, not re-checked]
- WMO (2017). *WMO Guidelines on the Calculation of Climate Normals* (WMO-No. 1203)
  [the PDF could not be opened; rules taken from WMO CLINO 1991–2020 web-app guide
  https://dgm-meteo.github.io/wmo-clino/Docs/CLINO_WebApp_EN.pdf and the WMO normals
  submission annex hosted by NOAA, both read]
- World Bank CCKP metadata. https://climateknowledgeportal.worldbank.org/metadata [checked]
- Zhang, X. et al. (2011). Indices for monitoring changes in extremes based on daily
  temperature and precipitation data. *WIREs Clim. Change* 2, 851–870.
  doi:10.1002/wcc.147 [from the paper, not re-checked]; climdex.pcic manual (max.missing.days defaults)
  https://rdrr.io/cran/climdex.pcic/man/climdexInput.html [checked]
