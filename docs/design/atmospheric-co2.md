# Atmospheric CO2 and the NOAA GML adapter

Design for CLIMATEDIARY-47. It adds the first source that writes the country-series table
of decision 8 in [architecture.md](architecture.md), and the first series that belongs to
no country. Why this source was picked is in
[the datasets research](../research/datasets.md).

## What the stage does

```mermaid
flowchart LR
  gml["NOAA GML<br/>co2_annmean_gl.csv<br/>co2_annmean_mlo.csv"] -->|"conditional GET<br/>(ETag, Last-Modified)"| cache["Download cache<br/>files + metadata"]
  cache -->|"every line checked"| parse["Parse each file"]
  parse --> series["noaa_gml-country-series.parquet<br/>one row per measurement<br/>and year"]
  parse --> report["noaa_gml-report.json<br/>file versions, licence,<br/>credit, citation"]
```

`uv run climate-diary noaa-gml --cache-dir <dir> --out <dir>` runs it.

## The country-series table

Every source that does not come per station writes this table, one file per source
(`<source>-country-series.parquet`) with its report (`<source>-report.json`).

| Column | Type | Meaning |
|---|---|---|
| `source` | string | Source adapter, `noaa_gml` |
| `country` | string | ISO 3166-1 alpha-3 code, or a reserved code (below) |
| `year` | int16 | Year of the value |
| `measurement` | string | Source-independent measurement ID from `measurements.json` |
| `value` | float64 | The value, in `unit`; never null |
| `uncertainty` | float64, null | The source's own uncertainty of the value, in `unit`; null when it gives none |
| `unit` | string | Unit from `measurements.json` |

One source, country, year and measurement is one row. The shared writer
(`climate_diary/country_series.py`) refuses a table with other columns, no rows, a repeated
row, a value that is not finite, a negative uncertainty, a code that is not three capital
letters, or a measurement or unit that `measurements.json` does not have.

## Series that are not a country

- **`WLD`** marks a global series. It is not an ISO 3166-1 code, and the World Bank uses it
  for the world in the same way. Steps that map or rank countries leave it, and every other
  reserved code, out.
- **Only areas get codes.** A region or hemisphere series gets its own reserved code, added
  to this list and to `country_series.py` by the item that first needs it. A reserved code
  must not be one ISO 3166-1 assigns to a country. `XAR` is the Arctic and `XAN` the
  Antarctic ([sea ice](sea-ice.md)).
- **A site that stands for the world is a measurement, not an area.** Mauna Loa is one
  observatory whose record is read as a measure of the global atmosphere. It is stored
  under `WLD` with a measurement ID of its own, so it can never be averaged with the global
  mean or counted as a value of the United States:

| Measurement | GML file | Years | Unit |
|---|---|---|---|
| `co2.concentration.global_marine_surface` | `co2_annmean_gl.csv` | 1979 on | ppm |
| `co2.concentration.mauna_loa` | `co2_annmean_mlo.csv` | 1959 on | ppm |

ppm is the mole fraction in dry air (micromol/mol), as GML writes it.

## What is in the Mauna Loa record

From the file's own header: values from March 1958 to April 1974 were measured by C. David
Keeling of the Scripps Institution of Oceanography, and from December 2022 to 4 July 2023,
while an eruption had stopped the observatory, at the Maunakea Observatories about 21 miles
north. GML notes that the last year is subject to change, and earlier years occasionally
too, so each run replaces the whole series.

## Download and parsing

- The files are fetched with the same conditional download as GSOY
  ([station-observations.md](station-observations.md), "Download"), now in
  `climate_diary/sources/download.py`, with a size limit of 1 MiB.
- A file is `#` comment lines, the header `year,mean,unc`, then one row a year. The run
  fails if the file is not ASCII, the header differs, the series does not start in its
  known first year (1979 global, 1959 Mauna Loa), a row has other than three fields,
  the years do not follow each other one by one, the mean is outside 200–1000 ppm, the
  uncertainty is outside 0–10 ppm, or the last line is not ended. GML writes missing
  values as negative numbers, which these rules refuse.
- Both files must be read, or nothing is written and the previous outputs stay. With two
  small files there is no partial result.

## Licence and credit

The data are in the public domain, with credit asked
([disclaimer](https://gml.noaa.gov/about/disclaimer.html)); credit must not suggest that
NOAA endorses Climate Diary.

| Series | Credit | Citation |
|---|---|---|
| Global mean | NOAA Global Monitoring Laboratory, Boulder, Colorado, USA | Lan, Tans & Thoning, doi:10.15138/9N0H-ZH07 |
| Mauna Loa | NOAA Global Monitoring Laboratory, Boulder, Colorado, USA, and Scripps Institution of Oceanography | none given beyond the credit |

The report records the licence and, per file, the credit, the citation and the version
(URL, `ETag`, `Last-Modified`, size, SHA-256, download time). The output manifest
(CLIMATEDIARY-18) takes its entry for this source from there, so these texts live in one
place: `sources/noaa_gml/`.

## Decisions

- 2026-12-03, CLIMATEDIARY-47: Dean chose to keep Mauna Loa under `WLD` with its own
  measurement, and to record credit and citation in the run report until the manifest
  exists.
