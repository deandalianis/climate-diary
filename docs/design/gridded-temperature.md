# Gridded temperature: ERA5 per country

Design for CLIMATEDIARY-42. Station data leaves many countries sparse, or empty for long
stretches: on the first real GSOY run, Argentina has no mean temperature after 2003 and
Chad none after 1977. A reanalysis covers every country every year. This note says which
gridded product the pipeline uses, how it turns the grid into country values, and how the
result was checked against the station series. Maximum and minimum temperature and
precipitation, which use the same adapter, are in [more from ERA5](era5-measurements.md). When the site shows which series is in
[methodology.md](methodology.md) ("When two sources give the same measurement").

## Source

Dean chose on 2026-12-03 between three ways to get ERA5 (the options are in
[the datasets research](../research/datasets.md)):

| Option | For | Against |
|---|---|---|
| **The World Bank's copy of the ERA5 grid** (chosen) | Public, no account; one 315 MB file; we weight it over our own country shapes | Yearly means only, from 1950; updated about once a year |
| ERA5 monthly from the Copernicus Climate Data Store | From 1940; a new month about 5 days after it ends | Needs an account, a licence accepted by hand and a token as a GitHub secret; 2–4 GB, queued requests |
| The World Bank's per-country ERA5 values (CCKP API) | No grid work at all | The World Bank's country shapes, not ours; the pipeline would not compute the weighting itself |

The file is the World Bank Climate Change Knowledge Portal's (CCKP) yearly mean 2 m
temperature from ERA5, on ERA5's 0.25° grid:

- **Where:** the public bucket `s3://wbg-cckp/` on AWS (no account; read over HTTPS at
  `https://wbg-cckp.s3.amazonaws.com/`), under
  `data/era5-x0.25/tas/era5-x0.25-historical/`, file
  `timeseries-tas-annual-mean_era5-x0.25_era5-x0.25-historical_timeseries_mean_1950-<last>.nc`.
  The last year is part of the name, so the adapter lists the folder and takes the file
  with the highest one. On 2026-12-03 that is 2025 (uploaded 28 June 2026, 315 MB); the
  2024 file, uploaded in November 2025, is still there.
- **What:** one value per 0.25° cell and year, 721 × 1440 cells, 1950 to the last full
  year, in °C. The file's attributes say how CCKP made it: ERA5 hourly 2 m temperature from
  NCAR's copy (RDA ds633.0, doi:10.5065/BH6N-5N20), averaged to days, months and years.
  ERA5 has no gaps, and the file has no missing cells.
- **Format:** classic NetCDF (format version 1), which the pipeline reads with a small
  reader of its own (`netcdf.py`) rather than adding a NetCDF library.
- **Licence:** CC BY 4.0. The World Bank Data Catalog entry for CCKP's ERA5 0.25° data
  ([dataset 0065626](https://datacatalog.worldbank.org/search/dataset/0065626)) says
  "Creative Commons Attribution 4.0" and sends readers to the
  [AWS registry entry](https://registry.opendata.aws/wbg-cckp/) for the grids. That
  registry page names the "World Bank Open Database License (ODbL)" but links to the CC BY
  4.0 deed; we follow the catalogue, as [the datasets research](../research/datasets.md)
  did. The data are Copernicus data, which are
  [CC BY 4.0 since 2 July 2025](https://forum.ecmwf.int/t/cc-by-licence-to-replace-licence-to-use-copernicus-products-on-02-july-2025/13464).
- **Credit** (in the run report, NOTICE.md, the Data page and beside the series on
  country pages; the home page's "i" and the footer give the notice word for word and
  link this full credit, as CC BY 4.0 section 3(a)(2) allows, CLIMATEDIARY-102):
  "Contains modified Copernicus Climate Change Service information [year]", the
  Copernicus disclaimer, "ERA5 from ECMWF, Copernicus Climate Data Store
  (https://cds.climate.copernicus.eu), accessed through the World Bank Climate Change
  Knowledge Portal" with the access date (the file's own request), and that Climate Diary averaged it over country shapes. Citation:
  Hersbach, H. et al. (2020), "The ERA5 global reanalysis", *Q. J. R. Meteorol. Soc.* 146,
  1999–2049, doi:10.1002/qj.3803. The World Bank's terms forbid suggesting that it endorses
  the site.

Copernicus Climate Change Service data are what the methodology already named for the
comparison line ("ERA5 reanalysis, Copernicus").

## What the stage does

```mermaid
flowchart LR
  bucket["CCKP bucket on AWS<br/>yearly ERA5 grids, 0.25°"] -->|"list, download the newest<br/>if it is new or changed"| read
  boundaries["boundaries.geojson<br/>(assign run)"] --> weights
  read["Read the grid<br/>check units, years,<br/>plausible values"]
  read --> weights["Area of each cell<br/>inside each country"]
  weights --> averages["Country averages<br/>kept in the download cache"]
  averages --> series["cckp_era5-country-series.parquet<br/>one row per country, measurement and year"]
  averages --> report["cckp_era5-report.json<br/>file version, licence,<br/>credit, citation"]
  series --> compare["compare-era5<br/>with each country's headline<br/>station series and its trends"]
  compare --> comparison["cckp_era5-comparison.json"]
```

`uv run climate-diary cckp-era5 --data-dir <dir> --cache-dir <dir>` runs it after
`assign`; `uv run climate-diary compare-era5 --data-dir <dir>` compares it with the
station series after `aggregate` and `trends` of both station sources. The grid itself is deleted
after reading: only its country averages stay in the cache
([why](era5-measurements.md#the-refresh-keep-the-averages-not-the-grids)).

## From the grid to a country

- **Cells.** Each value stands for a 0.25° × 0.25° cell centred on its grid point. The
  cell edges are taken halfway between grid points, the polar cells stop at the pole, and
  the cells go once around the globe. The bounds stored in CCKP's file are not used: there
  the cell centred on −180° is cut to half its width, and the strip from 179.75° to 180°
  belongs to no cell, which would lose part of Russia, Fiji and the other countries on the
  antimeridian.
- **Weights.** A country value is the mean of the cells weighted by the **geodesic area
  of each cell's part inside the country** (WGS84, the same boundary file and area function
  as the station grid boxes in [the country series](country-yearly-series.md)). A cell
  inside the country counts with its whole area, a cell on the border with the part
  inside. Every country gets a value, however small: the Vatican is one cell, weighted by
  its 0.44 km².
- **How it is computed.** The country is clipped to ever smaller blocks of cells, halving
  the longer side each time; a block that lies wholly inside counts whole, and only
  border cells are measured piece by piece. On the real boundary file the weights of all
  249 countries take about 20 seconds, and for every country tried the weights add up to
  its own area within 0.001 %.
- **The world.** The run also writes the world's series (`WLD`): each year, every country's
  mean weighted by the area of its cells inside it, so every land cell counts once, Antarctica
  included ([world series](world-series.md)). A year with a missing country-year has none.
  The report gives the number of the world's years (`world_years`).
- **Missing cells.** A country-year with any missing cell is left out and listed in the
  report, rather than averaged over the rest. ERA5 has none, so this only guards against
  a broken file.
- **Checks.** The run fails, and writes nothing, if the file is not classic NetCDF, the
  temperature is not in °C or K, the time axis is not days since a date, a year appears
  twice, a yearly mean lies outside −90 to 60 °C, or the boundary file does not match the
  `assign` run that wrote it.

The output is the common country-series table (see
[atmospheric CO2](atmospheric-co2.md#the-country-series-table)): source `cckp_era5`,
measurement `temperature.mean` in °C (and those of [the other grids](era5-measurements.md)), no uncertainty. The value is ERA5's mean of hourly
2 m temperature over the whole country. That is not quite what the station series
measures: air temperature at the stations' own heights and places, with a yearly mean built
from monthly means. The two differ by a roughly constant offset (Greece: the GHCN-Monthly
series is 1.6 °C warmer than the country's area average, likely because the stations stand
lower and nearer the coast than the average square kilometre), so the site compares them as
anomalies, each against its own 1991–2020 mean.

**Cross-check.** Our values for Argentina, Chad and Russia are within 0.03 °C of CCKP's
own country averages from its API in every year 1950–2025; for Greece ours are a steady
0.12–0.18 °C warmer, which comes from the coastline (Natural Earth 1:10m with its
islands, weighted by area inside, against CCKP's own shapes and weighting). The
year-to-year changes, which are what the site shows, agree.

Anomalies, decades, trends and the smoothed line of this series are written by `trends --source cckp_era5`
([decadal values and trends](country-trends.md#the-era5-series)).

## Comparison with the station series

`compare-era5` runs after `aggregate`, `trends` and `cckp-era5`, and checks each input
against the run report that wrote it. The station series of a country is the one that
stands for it on the site (`climate_diary.headline`): GHCN-Monthly, or GSOY where
GHCN-Monthly has fewer than 30 shown years and GSOY has at least 30. A country where
neither has 30 is compared with GHCN-Monthly if it has a series there, else with GSOY. It
therefore needs `aggregate` and `trends` of both station sources. For every country that has
both a station series and an ERA5 series it writes:

- **Which station source** the row compares (`station_source`).
- **How closely they follow each other**, twice: over every year where both have a value,
  shown or not (at least 10), and over the station series' shown years only. Hidden years
  rest on a changing or too small set of stations, so the first set is the looser test.
  For each: the **correlation** of the two yearly series, the **RMS difference** after each
  series has its own mean over those years removed (so a constant offset does not count),
  and that **mean offset**.
- **Both trends since 1971**, by the trends stage's method
  ([decadal values and trends](country-trends.md)): least squares per decade with a 95 %
  interval widened for persistence, from 1971 to the last year shown anywhere by the row's
  station source (`trend_window` gives that year per source). The station trend is the one
  `trends` published for that source; the ERA5 trend is computed over the same window by the
  code that makes the ERA5 series' own
  ([the ERA5 series](country-trends.md#the-era5-series)). The two **differ** when they are
  further apart than the sum of their half-intervals.

The three reference countries come first. On the run of 3 December 2026 (GHCN-Monthly
4.0.1.20261202, the GSOY archive of 28 November 2026, ERA5 1950–2025; both station sources'
windows end in 2025), all three compared with GHCN-Monthly, over every year with a value:

| Country | Years compared | Correlation | RMS difference (°C) | Trend since 1971, stations (°C/decade) | Trend since 1971, ERA5 (°C/decade) |
|---|---|---|---|---|---|
| Greece | 76 (1950–2025) | 0.98 | 0.13 | +0.39 (+0.31 to +0.46) | +0.35 (+0.28 to +0.43) |
| Argentina | 76 (1950–2025) | 0.95 | 0.14 | +0.18 (+0.12 to +0.23) | +0.20 (+0.14 to +0.25) |
| Chad | 29 (1950–1978) | 0.71 | 0.32 | not enough data | +0.35 (+0.28 to +0.42) |

Greece's 75 shown years give the same correlation (0.98) and RMS difference (0.13 °C),
Argentina's 74 give 0.95 and 0.14 °C; Chad has no shown years. Berkeley Earth's trends for
1971–2020, from the methodology's test, are +0.36 ± 0.07 (Greece), +0.15 ± 0.06 (Argentina)
and +0.24 ± 0.06 (Chad); over its slightly longer window ERA5 is within the sum of the two
intervals of each.

Over all 224 countries where both have at least 10 years in common (220 compared with GHCN-Monthly; Guatemala, Palau,
North Korea and the US Virgin Islands with GSOY, which stands in for them) the median
correlation is 0.91 and the median RMS difference 0.24 °C; over the 126 with at least 10
shown years, 0.95 and 0.21 °C. 109 countries have a station trend since 1971, and ERA5
differs from it by more than the two intervals for ten: Bahrain, Barbados, Belize, the Cocos
(Keeling) Islands, Mayotte, Puerto Rico, Réunion, Saint Helena, the Seychelles and Trinidad
and Tobago. In all but Belize the stations warm faster than ERA5. Nine of the ten are
islands, where ERA5's grid cells likely take in much open ocean.

The stand-ins follow ERA5 less closely: the correlation is 0.89 for North Korea but 0.45 for
the US Virgin Islands, 0.38 for Palau and −0.05 for Guatemala.

So ERA5 follows the station series closely where stations are many (Greece, Argentina), and
gives Chad a trend its stations cannot.

## Not done here

- **Monthly and live values.** The yearly file arrives once a year, about six months
  after the year ends. A newest-month value needs ERA5 from the Copernicus Climate Data
  Store, with an account.
- **1940–1949.** CCKP's grid starts in 1950.
- **CRU-CY cross-check.** The datasets research suggests it; its ODbL licence keeps it out
  of our outputs, and ERA5 against the stations and Berkeley Earth's trends was enough
  here.
