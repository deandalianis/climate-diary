# Sea ice extent and the NSIDC adapter

Design for CLIMATEDIARY-50. It adds yearly Arctic and Antarctic sea ice extent from the
NSIDC Sea Ice Index (G02135, version 4) to the country-series table
([atmospheric CO2](atmospheric-co2.md), "The country-series table"). Why this source was
picked is in [the datasets research](../research/datasets.md).

## What the stage does

```mermaid
flowchart LR
  nsidc["NSIDC Sea Ice Index<br/>24 monthly CSVs<br/>(2 regions x 12 months)"] -->|"conditional GET<br/>(ETag, Last-Modified)"| cache["Download cache<br/>files + metadata"]
  cache -->|"every line checked"| parse["Parse each file"]
  parse --> year["Years with all<br/>twelve months:<br/>mean, lowest, highest"]
  year --> series["nsidc_sea_ice-country-series.parquet"]
  year --> report["nsidc_sea_ice-report.json<br/>file versions, licence,<br/>citation, years left out"]
```

`uv run climate-diary nsidc-sea-ice --cache-dir <dir> --out <dir>` runs it.

## Source values

Each file, `{north|south}/monthly/data/{N|S}_<month>_extent_v4.0.csv`, holds one calendar
month of one region, one row a year, from November 1978. The adapter publishes `extent`,
in million square kilometres: the area inside the ice edge, where the month's mean ice
concentration is at least 15 %. In the Arctic it includes the area around the pole that
the satellites do not see, taken to be ice. The file's `area` column is not published: its
values jump where the sensor changes, in August 1987 and from January 2008 (NSIDC's user
guide).

From January 2025 NSIDC computes the values from another satellite sensor (AMSR2, data set
NSIDC-0803) than before (NSIDC-0051 and, for the Antarctic in May 2024, also NSIDC-0081).
The adapter does not adjust for this; NSIDC makes the series continuous. NSIDC also
cautions that single extent values mean little outside the series, since they depend on
the algorithm.

## Yearly values

| Measurement | Value of a calendar year |
|---|---|
| `sea_ice.extent.mean` | Mean of the twelve monthly extents, each month counting once |
| `sea_ice.extent.lowest_month` | Smallest monthly extent (in the Arctic usually September) |
| `sea_ice.extent.highest_month` | Largest monthly extent (in the Arctic usually March) |

- Rows are under the area codes `XAR` (Arctic, NSIDC's north) and `XAN` (Antarctic,
  south). They come from the range ISO 3166-1 leaves to its users, so no country can be
  given them; `ATA` is the country entry for Antarctica and is not used here.
- **A year needs all twelve months.** A missing month is not estimated, as
  [methodology.md](methodology.md) says for missing years, because the season moves the
  extent by many million square kilometres. This leaves out 1978 (the record starts in
  November), 1987 and 1988 (a satellite gap over December 1987 and January 1988) and the
  running year until its December is published. The report lists every such year with its
  missing months.
- The lowest and highest values are of monthly means, so they are less extreme than the
  lowest and highest day that NSIDC announces each year.
- `uncertainty` is empty: the files give none.

## Download and parsing

- The 24 files are fetched with the same conditional download as the other sources
  ([station-observations.md](station-observations.md), "Download"), each with a size limit
  of 1 MiB.
- A file is the header `year, mo,source_dataset, region, extent,   area` and one row a
  year; `-9999` marks a missing value. `source_dataset` is quoted where a month was made
  from two data sets. The run fails if a file is not ASCII, the header differs, a row has
  other than six fields, the month or region is not the file's own, the years do not
  follow each other one by one, the series does not start in its known first year (1978
  for November and December, else 1979), an extent or area is neither above 0 up to 25 nor
  `-9999`, or the last line is not ended.
- Within a region every month from November 1978 to the newest one needs a row, so a file
  that stops a year early is caught.
- All 24 files must be read, or nothing is written and the previous outputs stay.
- The file names carry the version (`v4.0`). If NSIDC replaces these files with those of a
  new version, the download fails until the adapter has been checked against it. If it left
  them in place unchanged, only their `Last-Modified` in the report would show it.
- NSIDC has moved the data set to its "Basic" level of service because of funding, so it
  may stop being updated. The report records when each file last changed.

## Licence and citation

NSIDC names no licence; citing the data set is a condition of use
([data use](https://nsidc.org/about/data-use-and-copyright)):

> Fetterer, F., Knowles, K., Meier, W. N., Savoie, M., Windnagel, A. K. & Stafford, T.
> (2025). Sea Ice Index (G02135, Version 4) [Data set]. National Snow and Ice Data Center,
> Boulder, Colorado, USA. Monthly sea ice extent.
> [doi:10.7265/a98x-0f50](https://doi.org/10.7265/a98x-0f50)

The report records the licence, the credit and citation of every series, and the version of
every file (URL, `ETag`, `Last-Modified`, size, SHA-256, download time, which is the date
accessed). The output manifest (CLIMATEDIARY-18) takes its entry for this source from
there, so these texts live in one place: `sources/nsidc_sea_ice/`.

## Decisions

- 2026-12-03, CLIMATEDIARY-50: Dean chose the yearly mean together with the lowest and
  highest month, and the area codes `XAR` and `XAN`.
