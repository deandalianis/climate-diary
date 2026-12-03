# Homogenised mean temperature: the GHCN-Monthly adapter

Design for CLIMATEDIARY-51. [The methodology](methodology.md) ("When two sources give the
same measurement") makes a homogenised station source primary for mean temperature once it
has passed the three-country test, which it has
([results](../research/2026-12-03-country-series-comparison.md)): it is primary for mean
temperature, with GSOY as the comparison line. This note says how NOAA's GHCN-Monthly
version 4, adjusted (QCF), becomes a station source (decision 8 of
[architecture.md](architecture.md)).

## What the stage does

```mermaid
flowchart LR
  ncei["NCEI<br/>ghcnm.tavg.latest.qcf.tar.gz"] -->|"conditional GET"| cache["Download cache"]
  cache -->|"stream, in memory"| parse["Station list (.inv)<br/>and monthly data (.dat)"]
  parse --> obs["ghcnm-observations.parquet<br/>one row per complete station-year"]
  parse --> stations["ghcnm-stations.parquet"]
  parse --> report["ghcnm-report.json<br/>version, checksum, licence,<br/>citation, counts"]
```

`uv run climate-diary ghcnm` runs it. Then `quality --source ghcnm`, `assign` and
`aggregate --source ghcnm` treat the tables as they treat GSOY's: the same fitted station
normals, 2.5° boxes, coverage rule and baseline. Nothing after the adapter reads GHCN-M's
format.

## The source files

One archive, `ghcnm.tavg.latest.qcf.tar.gz`, under
`https://www.ncei.noaa.gov/pub/data/ghcn/v4/`, rebuilt daily. It holds one folder,
`ghcnm.v4.<x>.<y>.<YYYYMMDD>/`, with two fixed-width files described in the
[GHCN-M readme](https://www.ncei.noaa.gov/pub/data/ghcn/v4/readme.txt):

- `.qcf.inv`: ID, latitude, longitude, elevation and name of every station. The readme
  gives −999.0 for a missing elevation; the file (2026-12-02) writes 9999.0. Both are read
  as missing. A `*` after the name on some lines is not described and is not read.
- `.qcf.dat`: one line per station and year with twelve monthly mean temperatures in
  hundredths of a degree Celsius (−9999 = missing), each with a measurement flag, a quality
  control flag and a source flag.

Measured on version 4.0.1.20261202: 27,901 stations in the list, 27,734 with data,
1,490,080 station-years from 1701 to 2026, of which 1,018,761 have all twelve months.

## Which months and years count

A station-year gets an annual value, the mean of its twelve monthly means weighted equally
(as GSOY's annual TAVG is), only when **all twelve months count**. A month counts when:

- it has a value (not −9999);
- its quality control flag is blank or `A` (adjusted by the alternative method). Every
  other flag marks a value that failed a check or that the homogenisation removed. In QCF
  NCEI already sets those values to −9999: the 2026-12-02 file has 871,081 months flagged
  `X` and 275,904 flagged `Q` (a letter the readme does not list), all without a value. A
  value that did carry another flag would not be used, and the report would count it;
- it is not marked estimated (measurement flag `E`, used in the QFE files only). Nothing is
  filled in.

The measurement flags `a`–`i` (1–9 days missing from the month) are accepted, as the
methodology accepts GSOY's up to 5 missing days: they are GHCN-M's own completeness rule,
which is looser than GSOY's. The 2026-12-02 QCF file sets none, so it does not say how many
days are missing from a month.

## The common tables

As in [station-observations.md](station-observations.md), with `source` `ghcnm`,
`measurement` `temperature.mean`, `source_measurement` `TAVG` and unit °C:

- `source_flag`: the month source flag if all twelve months have the same one, else null;
- `attributes`: the raw flags of the twelve months, three characters (measurement, quality,
  source) each, 36 characters in all;
- `measurement_flag` and the extreme columns: null.

The stations table has every station of the list, including those with no complete year.

## Ships and buoys

The list holds 13 ocean weather ships and buoys (prefix `XX`, "Unknown"; values from 1946
to 1987), 410 to 1,789 km from the nearest country. The station rule would count their sea
air temperatures for that country (Greenland, Canada or Portugal, for example), so their
values are not written (Dean, 2026-12-03). Their IDs are in
`sources/ghcnm/excluded_stations.json`; the report counts them and their station-years.

## Failing

The archive is two files, not tens of thousands, so there is no partial run: any of these
fails it and leaves the previous outputs as they were:

- a damaged or cut-off archive, a member other than the two files of one version folder, or
  a member above its size limit;
- a line that does not have the fixed layout, an unknown measurement flag, a station-year
  or station listed twice, coordinates out of range, data for a station that is not in the
  list;
- no complete station-year at all.

The archive is read as a stream and never extracted, as the GSOY archive is.

## Countries

The first two characters of a station ID are a FIPS 10-4 country code, as in GSOY, so
`assign` reads them with the same table for its coordinate sign check and review list. Two
prefixes name no single country, `NT` (the former Netherlands Antilles) and `XX`
("Unknown": a few islands, besides the ships and buoys); those stations get no check. The
country itself comes from the coordinates.

## Licence and citation

Read on 2026-12-03 on NCEI's pages. The
[dataset record](https://www.ncei.noaa.gov/access/metadata/landing-page/bin/iso?id=gov.noaa.ncdc:C00950)
(`gov.noaa.ncdc:C00950`) **states no licence**: it asks for a citation and disclaims any
warranty. Neither it nor the
[product page](https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-monthly)
names a restriction on use. The citation it asks for:

> Menne, Matthew J.; Gleason, Byron E.; Lawrimore, Jay; Rennie, Jared; Williams, Claude N.
> (2017): Global Historical Climatology Network - Monthly Temperature, mean temperature,
> adjusted (QCF), version [version]. NOAA National Centers for Environmental Information.
> doi:10.7289/V5XW4GTH. Accessed [date].

The method paper is Menne et al. (2018), doi:10.1175/JCLI-D-18-0094.1. Much of the data
comes through GHCN-Daily, whose source flags include the European Climate Assessment &
Dataset (`E`), with non-commercial terms. GHCN-Monthly's `E` values follow the same rule as
GSOY's ([methodology](methodology.md), "Station sources and their terms"; Dean,
2026-12-03); they are published in separate files
([published outputs](published-outputs.md), "Restricted values"). So do its `S` values of
stations outside the United States: in GHCN-Monthly `S` is the Global Summary of the Day,
from synoptic reports, as in GSOY (`2` is an Argentine collection here, not a synoptic
one). Its flags `k`, `]`, `h` and `:` (ECA&D monthly, HadISD, HISTALP, SACA&D) are
published the same way, and every other collection under its own terms or, where none were
found, on NCEI's distribution
([GHCN-Monthly source terms](../research/ghcnm-source-terms.md);
[published outputs](published-outputs.md#licences)). The citation is written into
`ghcnm-report.json` for the manifest's source list; the licence text there is replaced by
the one in `publish/sources.json`.
