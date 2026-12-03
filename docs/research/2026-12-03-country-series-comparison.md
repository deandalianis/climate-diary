# Country series: a three-country test against Berkeley Earth

CLIMATEDIARY-7, 2026-12-03. Supports [the methodology note](../design/methodology.md).

The question: if we build a country's yearly temperature from station data with the
candidate methods, how close do we get to a published, carefully made reference
series? And where do we fail?

## Setup

- **Station data.** NOAA's GSOY servers (NCEI) were down for maintenance all day
  (HTTP 503 on every data URL). GSOY's annual values are computed from GHCN-Daily, so
  the test rebuilds annual mean temperature from GHCN-Daily station files instead,
  from NOAA's copy on AWS (`noaa-ghcn-pds`, `csv.gz/by_station/`). Only daily values
  without a quality flag are used. A month counts when it has at least 25 days; a year
  counts when all 12 months count. GSOY's own rule is close: a month is missing when
  more than 5 days, or more than 3 in a row, are missing, and a year is missing when
  any month is. So the numbers estimate what the pipeline will produce; they are not a
  preview of it.
- **Two ways to get a station's mean temperature.** "max/min": the mean of TMAX and
  TMIN, as most climate datasets do. "TAVG element": GHCN-Daily's own daily mean,
  reported by synoptic stations.
- **Countries.** Every GHCN-Daily station that has TMAX, by the country code in its
  ID (good enough for a test; CLIMATEDIARY-6 does it properly by coordinates).
  - large: **Argentina** (2.8 million km², 87 stations with TMAX),
  - small: **Greece** (132,000 km², 32 stations with TMAX),
  - sparse: **Chad** (1.3 million km², 14 stations with TMAX).
- **Reference.** Berkeley Earth's country series (land, monthly anomalies against
  1951–1980; the annual value is the January–December mean, reported at June). Berkeley
  Earth's regional files end in 2020. For comparison the reference is re-zeroed to its
  own 1991–2020 mean.
- **Methods compared.**

| Name | What it does |
|---|---|
| `raw` | Mean of the absolute annual values of whichever stations report that year, minus that series' own 1991–2020 mean. What a "fixed" 2023 site would do. |
| `anom_mean` | Each station's anomaly against its own 1991–2020 mean (station needs at least 20 of the 30 years), then a plain mean over stations. |
| `grid` | Same station anomalies, averaged per 2.5° × 2.5° box, then boxes weighted by cos(latitude). |
| `ls_grid` | Station offsets fitted by least squares (each station value = station normal + year effect, solved by alternating means), so stations that miss the baseline period still count; anomalies then averaged as in `grid` and re-zeroed to 1991–2020. |

Trends are ordinary least squares over 1971–2020 with a 95 % interval widened for
lag-1 autocorrelation (effective sample size), plus Theil–Sen as a robust check.

## Results

### Greece (small, well observed)

Max/min, 29 stations with complete years, 12 with at least 20 baseline years.

| Method | Years | Correlation with Berkeley | RMS difference (°C) | Mean difference (°C) | Trend 1971–2020 (°C/decade) |
|---|---|---|---|---|---|
| `raw` | 66 | 0.851 | 0.35 | +0.16 | +0.28 ± 0.08 |
| `anom_mean` | 66 | 0.985 | 0.11 | +0.04 | +0.35 ± 0.07 |
| `grid` | 66 | 0.988 | 0.10 | 0.00 | +0.39 ± 0.07 |
| `ls_grid` | 66 | 0.991 | 0.08 | +0.01 | +0.39 ± 0.07 |
| Berkeley Earth | | | | | +0.36 ± 0.07 |

With a decent network, any anomaly method reproduces the reference to about 0.1 °C a
year and the trend within its interval. Averaging raw values underestimates the
warming by a fifth (+0.28 against +0.36) because stations join and leave the network:
exactly the effect review finding F2 warned about.

### Argentina (large, network with a break)

The max/min series stops in 2003: from 2004 GHCN-Daily has TMIN for most Argentine
stations but complete TMAX months for only about 6 % of station-months (checked for 2012–2013), so no station has 20 complete
baseline years and only `raw` and `ls_grid` give a series at all.

| Method | Years | Correlation | RMS difference | Mean difference | Trend 1971–2020 |
|---|---|---|---|---|---|
| `raw` (max/min) | 53 | 0.58 | 0.62 | +0.48 | −0.07 ± 0.15 (only 33 years) |
| `ls_grid` (max/min) | 53 | 0.90 | 0.29 | +0.24 | +0.11 ± 0.11 (only 33 years) |
| `raw` (TAVG element) | 57 | −0.08 | 1.10 | +0.56 | −0.12 ± 0.15 |
| `anom_mean` (TAVG element) | 57 | 0.72 | 0.35 | −0.01 | +0.05 ± 0.07 |
| `grid` (TAVG element) | 57 | 0.70 | 0.36 | +0.01 | +0.03 ± 0.08 |
| `ls_grid` (TAVG element) | 57 | 0.68 | 0.43 | −0.02 | +0.04 ± 0.08 |
| Berkeley Earth | | | | | +0.15 ± 0.06 |

Using the TAVG element, 46 stations qualify and the series runs to 2025, but it
agrees with Berkeley Earth far less well than Greece does, and its trend is a third
of the reference. Likely reasons: the daily TAVG is a mean of synoptic hours, whose
number and timing changed over the years (an inhomogeneity we cannot correct); and
Berkeley Earth adjusts breaks and also draws on stations outside GHCN-Daily. The raw
average is useless here (correlation near zero).

### Chad (sparse)

Max/min data exist for 1950–1977 only (about 10 stations). After that GHCN-Daily has
only the TAVG element, from one or two stations, from 1993.

| Method | Years | Correlation | RMS difference | Mean difference | Trend 1971–2020 |
|---|---|---|---|---|---|
| `ls_grid` (max/min, 1950–1977) | 24 | 0.87 | 0.87 | +0.85 | too few years |
| `anom_mean`/`grid` (TAVG element, one station) | 23 | 0.87 | 0.21 | −0.09 | +0.33 ± 0.18 |
| `ls_grid` (TAVG element, 1–2 stations) | 23 | 0.89 | 0.17 | −0.09 | +0.25 ± 0.21 |
| Berkeley Earth | | | | | +0.24 ± 0.06 |

The two periods share no years, so they cannot be joined into one series on the same
baseline. The 1950–1977 part has no stations in 1991–2020 and, re-zeroed to
1961–1990 instead, sits 0.85 °C away from the reference on average. One or two
stations do follow the reference's year-to-year changes, but a country more than twice
the size of France, shown from one station, is what F1 criticised.

## What this tells the method

1. **Anomalies, not raw averages.** Raw means are off by a fifth in the best case and
   meaningless in the others.
2. **Gridding helps a little where stations cluster** (Greece: RMS 0.11 → 0.10, mean
   difference 0.04 → 0.00) and costs almost nothing; it matters more for large
   countries with uneven networks.
3. **A fixed 1991–2020 station baseline throws away stations** whose records stop
   before 2020 or start after 1991 (Argentina max/min: all of them). Fitting station
   offsets by least squares keeps them and did as well or better wherever there was
   overlap. Results are still shown against 1991–2020.
4. **Network breaks and changes of measurement method are the main source of error**,
   not the averaging method. We cannot homogenise; we must show station counts, hide
   country-years with too little coverage, and not join series across a gap with no
   overlap.
5. **Sparse countries need a minimum**: one or two stations for a large country should
   not be published as the country's value, however well they correlate.

## Break points and the old AIC/BIC idea

The unmerged `trend_fix` branch fitted polynomials of degree 1 to 5 and kept the one
with the lowest 0.5·AIC + 0.5·BIC. The same rule, and a single-break segmented line
with the break chosen by BIC, were run on the `ls_grid` series up to different end
years:

| Series | Ends in | Polynomial degree chosen | Fitted value in the last year | Break year chosen | Slope after the break (°C/decade) |
|---|---|---|---|---|---|
| Greece | 2010 | 2 | +0.36 | 1982 | +0.45 |
| Greece | 2015 | 2 | +0.61 | 1982 | +0.44 |
| Greece | 2020 | 2 | +0.91 | 1982 | +0.46 |
| Argentina (TAVG element) | 2010 | 5 | −0.04 | 1974 | −0.05 |
| Argentina (TAVG element) | 2020 | 5 | +0.11 | 1974 | +0.04 |
| Chad (TAVG element) | 2010 | 1 | +0.41 | 2000 | +0.73 |
| Chad (TAVG element) | 2015 | 2 | +0.12 | 2005 | −0.01 |
| Chad (TAVG element) | 2018 | 2 | +0.18 | 2008 | −0.07 |
| Chad (TAVG element) | 2020 | 2 | +0.08 | 2009 | −0.18 |

On a long, well-observed series both choices are stable (Greece: a break near 1982,
then about +0.45 °C/decade), although the polynomial's last value moves by 0.55 °C as
ten years are added: polynomials are unreliable at the ends, which is where visitors
look. On a gappy series the rule picks a degree-5 wiggle (Argentina). On a short one
the "best" break moves with every new year and the recent slope swings from +0.73 to
−0.18 °C/decade (Chad). Automatic model choice on noisy country series would make the
site's headline trend change shape from one data release to the next.

## Reproducing

The test script was a throwaway prototype and is not in the repository; the pipeline
items implement the chosen method with tests. Inputs: `ghcnd-stations.txt`,
`ghcnd-inventory.txt` and `csv.gz/by_station/<ID>.csv.gz` from
`https://noaa-ghcn-pds.s3.amazonaws.com/`, and
`https://berkeley-earth-temperature.s3.us-west-1.amazonaws.com/Regional/TAVG/<country>-TAVG-Trend.txt`
for argentina, greece and chad, all fetched on 2026-12-03.
