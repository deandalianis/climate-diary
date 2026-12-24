# The GSOY archive

Research for CLIMATEDIARY-5, done on 2026-12-03. Every number below was measured on the
archive NCEI last modified on 2026-11-28, unless it says otherwise. The aim is to know what
the 2023 importer threw away (review findings F1, F2 and F4 in
[2026-12-03-codebase-review.md](2026-12-03-codebase-review.md)) before the new pipeline reads
the archive (CLIMATEDIARY-13).

## Summary

- **What it is.** NOAA NCEI's *Global Summary of the Year* (GSOY), version 1: yearly values
  of up to 105 measurements per station. NCEI computes them every week from GHCN-Daily (daily
  station data), going through the monthly product GSOM.
- **Size.** One flat `tar.gz` of 141,982,465 bytes (135 MiB). It holds 86,215 CSV files, one
  per station, totalling 920,160,024 bytes (878 MiB) and 2,624,366 station-year rows.
- **Years.** 1763 (Milan, `ITE00100554`) to 2026. Yearly mean temperature (`TAVG`) exists
  for 32,938 stations and 886,600 station-years.
- **Updates.** NCEI says weekly. The observed `Last-Modified` dates are 1 to 3 weeks apart.
  Each update replaces the whole archive (a new `ETag`), so a run either downloads nothing or
  downloads all 142 MB.
- **Quality information.** There are **no "days missing" counts in the yearly files**,
  although the readme says there are. A yearly temperature is published only when all 12
  months are complete. A month counts as complete with at most 5 days missing or flagged, and
  at most 3 in a row. The `_ATTRIBUTES` columns hold the data source of the daily values, a
  trace flag, and the date of extreme values.
- **Stations.** Each file carries its own ID, name, coordinates and elevation, constant
  within the file. The country appears only as a FIPS 10-4 code (the first two letters of the
  ID, and repeated at the end of the name), not ISO. No separate station inventory is needed
  for location. A country still has to be assigned (CLIMATEDIARY-6, CLIMATEDIARY-14).
- **Licence.** NCEI attaches no licence or use restriction to GSOY. It asks to be cited (DOI
  `10.7289/JWPF-Y430`) and disclaims liability.
- **Surprises for the parser.** Values are space-padded inside their quotes. The
  `HDSD_ATTRIBUTES` column holds a stray digit, not an attribute. CoCoRaHS rain-gauge
  stations use an undocumented `EMXP_ATTRIBUTES` form. The current year has partial rows.
  The real archive has no malformed rows and no non-CSV entries.

## Where it is

| What | URL |
|---|---|
| Archive (all stations) | `https://www.ncei.noaa.gov/data/global-summary-of-the-year/archive/gsoy-latest.tar.gz` |
| Same archive, older path used by the 2023 importer | `https://www.ncei.noaa.gov/data/gsoy/archive/gsoy-latest.tar.gz` (still served in February 2026) |
| One file per station | `https://www.ncei.noaa.gov/data/global-summary-of-the-year/access/<STATION>.csv` |
| Documentation folder | `https://www.ncei.noaa.gov/data/global-summary-of-the-year/doc/` |
| Dataset landing page | `https://www.ncei.noaa.gov/metadata/geoportal/rest/metadata/item/gov.noaa.ncdc:C00947/html` |
| Station list (GHCN-Daily) | `https://www.ncei.noaa.gov/pub/data/ghcn/daily/ghcnd-stations.txt`, also `ftp://ftp.ncei.noaa.gov/pub/data/ghcn/daily/` |

On 2026-12-03 every `www.ncei.noaa.gov/data/` and `/pub/` URL answered
`503 Service Unavailable` ("maintenance downtime or capacity problems") all day. NCEI's FTP
server still worked, but it carries only the documentation and the GHCN-Daily station files,
not GSOY. The archive measured here is the copy the Internet Archive saved from NCEI on
2026-12-02 13:46 UTC:
`https://web.archive.org/web/20261202134645id_/https://www.ncei.noaa.gov/data/global-summary-of-the-year/archive/gsoy-latest.tar.gz`.
Its length and the saved NCEI headers match (`Content-Length: 141982465`, and the ETag's size
part `0x8767b01` = 141,982,465). Its SHA-256 is
`d82276d333d0fbba292959f704652c4f5121eb80bca55614542785f4204f4bc6`. When NCEI is back, a
`HEAD` request should show the same `ETag` unless it has been updated since.

Outages like this one are a design input for CLIMATEDIARY-27: a failed download must leave
the published data as it was.

## How it is made

```mermaid
flowchart LR
  daily["GHCN-Daily<br/>daily values from ~100,000 stations,<br/>QC flags per day"]
  gsom["GSOM<br/>monthly summaries<br/>(month dropped if >5 days or<br/>>3 consecutive days missing or flagged)"]
  gsoy["GSOY<br/>yearly summaries<br/>(year dropped if any month is missing)"]
  tar["gsoy-latest.tar.gz<br/>one CSV per station"]
  access["access/&lt;STATION&gt;.csv<br/>same files, one by one"]
  daily -->|"weekly, Wednesday to Thursday"| gsom --> gsoy --> tar
  gsoy --> access
```

From NCEI's description document (GSOM/GSOY Dataset Description Document v1.0.2) and the readme:

- Daily values that fail GHCN-Daily quality control are left out before monthly values are
  computed.
- A monthly temperature or precipitation value is set to missing if more than 5 daily
  values are missing or flagged, or more than 3 in a row (precipitation: more than 5 days of
  accumulation in a row).
- Yearly means are the average of the 12 monthly means, months weighted equally. **A yearly
  value is missing if one or more months are missing.**
- GSOM is recomputed for the whole period of record every week, after GHCN-Daily's weekly
  update (computation starts Wednesday 17:00 local time and ends by Thursday 17:00).
- The data are not homogenised: unlike GHCN-Monthly, nothing is corrected for station moves
  or instrument changes.

## Size and contents

| Measure | Value |
|---|---|
| Archive (`gsoy-latest.tar.gz`) | 141,982,465 bytes |
| Uncompressed tar | 986,614,272 bytes |
| Extracted CSV files | 920,160,024 bytes |
| Entries in the tar | 86,215, all regular `.csv` files, flat (no folders), mode 0644, owner uid 0 |
| Non-CSV entries, empty files, unreadable rows | none |
| File sizes | 226 bytes to 133,966 bytes |
| Encoding and line ends | ASCII, LF, every file ends with a newline |
| Station-year rows | 2,624,366 |
| Rows with a different field count from the header | 0 |
| Station ID in the file differs from the file name | 0 |
| File modification times inside the tar | 2026-11-26 19:44 UTC (38 distinct seconds) |

Growth: the archive was about 104 MB in May 2017, 129 MB in 2021, 140 MB in February 2025
and 142 MB in November 2026. The per-station folder held 85,105 files on 2025-02-05 and
86,015 on 2026-05-16, against 86,215 in the archive now.

## How often it changes

Observed `Last-Modified` times of `gsoy-latest.tar.gz`. Most come from Internet Archive
captures of NCEI's directory listing (times in US Eastern) or of the file itself (the
original HTTP headers, in GMT):

| Captured | Last-Modified | Size (bytes) | Source |
|---|---|---|---|
| 2021-04-30 | 2021-04-28 08:38 ET | 129M | listing, `/data/gsoy/archive/` |
| 2021-12-10 | 2021-12-07 02:05 ET | 129M | listing |
| 2022-02-15 | 2022-02-08 01:46 ET | 130M | listing |
| 2025-01-16 | Wed, 08 Jan 2025 02:42:40 GMT | 139,870,994 | file headers, ETag `"8564312-62b28d0b5c2e2"` |
| 2025-02-02 | 2025-01-28 21:00 ET | 133M | listing |
| 2025-02-08 | Thu, 06 Feb 2025 13:57:24 GMT | 140,114,836 | file headers, ETag `"859fb94-62d799f2ad4a3"` |
| 2025-02-25 | Thu, 20 Feb 2025 02:24:28 GMT | 140,139,946 | file headers, ETag `"85a5daa-62e8992c64cbd"` |
| 2026-02-17 | 2026-02-06 12:46 ET | 141,394,501 | listing, `/data/gsoy/archive/` |
| 2026-08-31 | 2026-08-26 09:22 ET | 141,734,782 | listing, `/data/global-summary-of-the-year/archive/` |
| 2026-12-02 | Sat, 28 Nov 2026 05:01:23 GMT | 141,982,465 | file headers, ETag `"8767b01-6614f1178229b"` |

The per-station folder is rewritten as a whole too. Every one of its 85,105 files had the
same date, 2025-02-05 23:23, in the February 2025 listing. All 86,015 had 2026-05-16 02:54
in the May 2026 listing.

What this means:

- The documented cadence is weekly. In January and February 2025 the archive changed after
  20, 9 and 14 days, so a refresh can skip a week. There is no fixed weekday to schedule
  against.
- The server is Apache. Its `ETag` is `"<size in hex>-<mtime in microseconds, hex>"`, so it
  changes whenever the file is rewritten, even if the content were identical. A
  conditional request (`If-None-Match` or `If-Modified-Since`) is the cheap check. Apache
  answers those with `304` for static files, but this could not be tried on 2026-12-03
  because of the outage. Check it once before relying on it.
- An update is a full replacement. Past values can change at any time, because the whole
  period of record is recomputed weekly from GHCN-Daily, which also receives corrections.
  A refresh must re-read everything, not append new years.

## Station IDs and the station list

The file name is the station's GHCN ID plus `.csv`, and the `STATION` column repeats it on
every row. An ID has 11 characters: two capital letters, then letters, digits, `-` or `_`.
1,968 IDs use lower case, `-` or `_` (`BR00A6-0010`, `US10box_001`; found by
CLIMATEDIARY-13's parser). Most look like this:

```mermaid
flowchart LR
  id["USW00012979"] --> cc["US<br/>FIPS 10-4 country code<br/>(not ISO 3166)"]
  id --> net["W<br/>network code"]
  id --> num["00012979<br/>station number in that network"]
```

Network codes in the archive: `N` national meteorological service 27,152 files, `C` US
Cooperative Observer 19,999, `1` CoCoRaHS volunteer rain gauges 13,914, `0` unspecified
13,097, `E` ECA&D 4,983, `M` WMO number 2,596, `W` WBAN 2,138, `R` RAWS 1,475, `S` SNOTEL 858,
`P` 3. The GSOY readme lists all but `P`, which the GHCN-Daily readme defines as "Pre-Coop".

There are 198 country prefixes, all of them in `ghcnd-countries.txt` (219 codes). The
largest are US 37,473 files, AS (Australia) 15,973, CA 6,583, BR 5,913, MX 4,965 and IN 3,792.

**How countries appear.** Only as FIPS codes: in the ID, and at the end of `NAME`
(`"MARGATE, SF"`, or `"WHARTON REGIONAL AIRPORT, TX US"` with a US state or Canadian
province first). Taking the suffix as the last two characters after `, ` (or after `, XX `
when a state code comes first), it matches the ID prefix in 86,010 files. The other 205 are
territories and oddities: Puerto Rico stations have ID prefix `RQ` but names ending
`PR US`, `UKW00015027` is `"WARRINGTON, ENG UK"`, and `POW00013201` is `"LAJES AB, Y3"`. FIPS is
not ISO (FIPS `AS` is Australia, ISO `AS` is American Samoa). The 2023 importer's
hand-written FIPS-to-ISO table was review finding F7.

**How coordinates appear.** Every row has `LATITUDE`, `LONGITUDE` and `ELEVATION`. They are
the same on every row of a file (no file has more than one set), and no file lacks
latitude or longitude. The values are decimal degrees and metres, written with 1 to 13
decimals. The datum is not stated. `ELEVATION` is empty in 4,098 files. All 86,215 stations
are in `ghcnd-stations.txt` (GHCN-Daily 3.35-upd-2026112918, 133,041 stations). Coordinates
agree to within 0.0001° (the last digit of the 4-decimal station list) for 84,240 stations and
to within 0.01° for another 1,735. 240 differ by more than 0.01°, nearly a degree for
`AQC00914188` (American Samoa).

**Is a separate inventory needed?** Not for location: each file carries ID, name,
coordinates and elevation, and first and last years follow from the rows. Use the
coordinates in the GSOY files, because they belong to the data being shown.
`ghcnd-stations.txt` adds only network flags (GSN, HCN/CRN), a WMO number and a US state,
and `ghcnd-countries.txt` gives FIPS country names. Neither is needed for the map. The
country must come from coordinates and the boundary rule of CLIMATEDIARY-6, with the FIPS
prefix at most a cross-check. NCEI's own station metadata is in HOMR
(`https://www.ncei.noaa.gov/access/homr/`).

## CSV layout

Every file starts with the same six columns, then one value column and one `_ATTRIBUTES`
column per measurement. Only the measurements the station has ever reported appear, in
alphabetical order:

```text
"STATION","DATE","LATITUDE","LONGITUDE","ELEVATION","NAME","DX32","DX32_ATTRIBUTES","DX70","DX70_ATTRIBUTES",...
"AEM00041218","1996","24.262","55.609","264.9","AL AIN INTERNATIONAL, AE","         0","S","       339","S",...
```

- **Every field is quoted except an empty `ELEVATION`**, which is written as nothing
  between two commas (`"-158.48444",,"NUSHAGAK, AK US"`, 4,098 files). All other empty
  fields are `""`. **Values are right-aligned with
  spaces inside the quotes** (`"     35.93"`). 80% of non-empty values are padded, so strip
  before parsing numbers.
- `DATE` is the year only (`"1996"`), never `YYYY-MM`. The readme's `YYYY-MM` describes
  GSOM.
- Missing value: an empty field. No sentinel values (`-9999`) occur in value columns.
- A row exists only for years with at least one value. Years are missing in between: there
  are 197,297 gaps inside files. Within a row, each measurement is independent. A year can
  have `TMIN` but no `TMAX` or `TAVG`, while a year with `TAVG` always has both.
- The column count varies from 8 to 180 per file (1 to 87 measurements). 216 distinct
  column names occur, which is 105 measurements. The most common layout (40,083 files) is
  precipitation-only: `PRCP`, `DP01`, `DP10`, `DP1X`, `EMXP`.
- The CSV sample NCEI links (`gsoy_sample_csv.csv`, 2016) has another column order, US
  units and `DATE` third. It is not what the archive holds.

### Units in the archive

The archive is metric. The readme says "Celsius or Fahrenheit depending on user
specification", but that applies only to orders made through NCEI's Climate Data Online
service. The value ranges in the archive confirm metric throughout (for example `TMAX`
-51.18 to 42.93, `PRCP` 0 to 18,805).

| Group | Measurements | Unit | Files with it | Range seen |
|---|---|---|---|---|
| Mean temperature | `TAVG`, `TMAX`, `TMIN` (2 decimals) | °C | 32,938 / 33,632 / 33,305 | -62.18 to 42.93 |
| Extreme temperature | `EMXT`, `EMNT` (1 decimal) | °C | 33,632 / 33,305 | -85.0 to 56.7 |
| Temperature day counts | `DX90` ≥ 32.2 °C, `DX70` ≥ 21.1 °C, `DX32` max ≤ 0 °C, `DT32` min ≤ 0 °C, `DT00` min ≤ -17.8 °C | days | about 33,500 | 0 to 366 |
| Degree days | `HTDD`, `CLDD` (base 18.3 °C), and the season-to-date `HDSD`, `CDSD` | °C-days | about 32,300 | 0 to 27,137.8 |
| Precipitation | `PRCP` total, `EMXP` wettest day | mm | 82,708 / 82,072 | 0 to 18,805 |
| Precipitation day counts | `DP01` ≥ 0.254 mm (stored as ≥ 0.3), `DP10` ≥ 2.54 mm, `DP1X` ≥ 25.4 mm | days | 82,072 | 0 to 365 |
| Snow | `SNOW` total, `EMSN` deepest snowfall day, `EMSD` deepest snow depth | mm | 26,593 / 26,579 / 23,642 | 0 to 28,079 |
| Snow day counts | `DSNW` snowfall ≥ 25.4 mm, `DSND` depth ≥ 25.4 mm | days | 26,579 / 23,642 | 0 to 366 |
| Freeze | `FZF0` to `FZF4` first autumn freeze at 0, -2.2, -4.4, -6.7, -8.9 °C; `FZF5` to `FZF9` last spring freeze at the same thresholds | °C, date in attributes | 24,000 to 30,000 | -35.6 to 0 |
| Weather days | `DYTS` thunder, `DYFG` fog, `DYHF` heavy fog | days | 16,188 / 16,725 / 1,263 | 1 to 355 |
| Wind | `AWND` mean speed; `WSF1`, `WSF2`, `WSF5`, `WSFG`, `WSFM` fastest speeds (the readme also lists `WSFI`, which does not occur); `WDF*` their directions | m/s, degrees | up to 1,676 | 0 to 113.1 m/s |
| Sunshine | `TSUN` total, `PSUN` % of possible | minutes, % | 206 / 194 | |
| Evaporation | `EVAP`, `WDMV` pan wind movement, `MNPN`/`MXPN` pan water temperature | mm, km, °C | up to 421 | |
| Soil temperature | `HNyz`, `HXyz`, `LNyz`, `LXyz`, `MNyz`, `MXyz` (y = ground cover, z = depth code) | °C | up to 371 | |

`HTDD` and `HDSD` are summed over July to June in the northern hemisphere and labelled with
the ending year. `CLDD` and `CDSD` are the other way round. So the newest heating-degree
values belong to a year the other measurements do not cover yet (see "The current year").

### The `_ATTRIBUTES` columns

The readme promises a "days missing" count (1 to 5) in several attributes. **Not one
attribute in the yearly archive has it.** The days-missing counts exist only in GSOM, the
monthly files. What the yearly attributes actually contain, measured over all 86,215 files:

| Measurement | Attribute layout | Meaning | Example |
|---|---|---|---|
| `TAVG`, `TMAX`, `TMIN`, `CLDD`, `HTDD`, day counts, wind, sunshine, `EVAP` | `S` | GHCN-Daily source code of the daily values | `"E"`, `"0"`, `"W"` |
| `PRCP`, `SNOW` | `M,S` | `M` = `T` for a trace total (otherwise blank); `S` = source | `" ,W"`, `"T,W"` |
| `EMXT`, `EMNT` | `S,MMDD,d` | source; month and day of the extreme (the last day if it happened more than once); `d` = `+` if more than once, else blank | `"W,0813,+"` |
| `EMXP`, `EMSN`, `EMSD` | `M,S,MMDD,d` | as above with a measurement flag first | `" ,W,0626, "` |
| `EMXT`, `EMNT`, mostly Australian (`a`) | `S,MM99,d` | **undocumented**: day `99`, month given; read as "day not known" (148 rows, found by CLIMATEDIARY-13) | `"a,0899,+"` |
| `EMXP` from CoCoRaHS stations | `M,S,MM␠␠,n` | **undocumented**: month only, day blank, last part a digit (2, 3 and 4 seen) or `+` | `" ,N,10  ,2"` |
| `FZF0` to `FZF9` | `S,MMDD` | source; date of the freeze | `"0,1003"` |
| Soil temperature | `S,y,z` | source; ground cover code; depth code | `"7,3,2"` |
| `DYTS`, `DYFG`, `DYHF` | blank | no attributes | `" "` |
| `CDSD`, `DSND` | always empty | | |
| `HDSD` | one digit | **not an attribute**: it always equals the last digit of the `HDSD` value (866,090 of 866,090 rows) | `HDSD "2895.3"`, attribute `"3"` |

Source codes seen (meaning from the GHCN-Daily readme): `0` US Cooperative, `1` NWS CF6
summaries, `6` CDMP digitised Cooperative, `7` US Cooperative via WxCoder3, `A` ASOS
real-time, `a` Australian Bureau of Meteorology, `C` Environment Canada, `E` ECA&D (European
Climate Assessment & Dataset), `I` international personal contacts, `K` digitised paper forms,
`m` Mexico CONAGUA, `N` CoCoRaHS, `r` Russia (RIHMI-WDC), `S` Global Summary of the Day from
synoptic reports ("use with caution", especially for precipitation), `s` China CMA, `T`
SNOTEL, `U` RAWS, `W` WBAN/ASOS from ISD, `X` US first-order stations, `Z` Datzilla
corrections. Where a month mixes sources, the most frequent one is shown.

Trace totals: 41 station-years have `PRCP` `0.0` with flag `T`. Most are Antarctic plateau
stations, where that is plausible. Some are not: `USW00012979` (San Marcos, Texas) reports
`0.0`/`T` for 2021. Quality rules (CLIMATEDIARY-15) need a plausibility check as well as the
completeness built into GSOY.

### The current year

The newest year, 2026, has rows in 8,669 files, but the only values in them are:

- `HTDD`/`HDSD` (7,300) and `CLDD`/`CDSD` (381): complete heating or cooling years that
  end mid-2026;
- `DYTS` (2,471), `DYFG` (2,462) and `DYHF` (789): counts with no completeness rule, so
  they are partial-year counts.

No `TAVG`, `TMAX`, `TMIN` or `PRCP` value exists for 2026. Weather-day counts for the
current year must be dropped or marked partial.

## Every measurement: coverage and choice

Added for CLIMATEDIARY-39 on 2026-12-24, from the same archive. Dean can change the choice.

**Chosen: `DP1X`, days with 25.4 mm (one inch) of precipitation or more, and `DX70`, days with a
maximum of 21.1 °C (70 °F) or more.** With them 17 of the 105 measurements make country series.
The other 88 were left out. CLIMATEDIARY-142 has since added the days between the dates of two of
them, `FZF5` and `FZF0`: the [frost-free season](../design/frost-free-season.md).

How to read the table:

- **Countries**: with at least one station; "3 long records" are those with at least 3 stations
  of 10 or more years; "reporting" are those with a value in 2020 to 2025.
- **Country series**: how many countries get a series on the site (30 shown years or more) by
  [the project's method](../design/country-yearly-series.md), from a run of the pipeline's own
  aggregate code on each measurement. "+ US" means that the United States was left out of
  the trial to save time; "—" that no trial was made.
- `SNOW`, `EMSN` and `EMSD` were tried as shares of the normal, as precipitation is.

| Code | Stations | In the US | Countries | 3 long records | Reporting | Years | Station-years | Country series | Choice |
|---|---|---|---|---|---|---|---|---|---|
| `TAVG` | 32,938 | 49 % | 167 | 96 | 102 | 1763–2025 | 886,600 | 46 | Published |
| `TMAX` | 33,632 | 49 % | 178 | 106 | 109 | 1763–2025 | 932,373 | 53 | Published |
| `TMIN` | 33,305 | 49 % | 172 | 99 | 111 | 1763–2025 | 921,430 | 47 | Published |
| `EMXT` | 33,632 | 49 % | 178 | 106 | 109 | 1763–2025 | 932,373 | 53 | Published |
| `EMNT` | 33,305 | 49 % | 172 | 99 | 111 | 1763–2025 | 921,430 | 47 | Published |
| `PRCP` | 82,708 | 42 % | 194 | 131 | 104 | 1781–2025 | 2,377,308 | 49 | Published |
| `EMXP` | 82,072 | 42 % | 194 | 131 | 104 | 1781–2025 | 2,309,455 | 50 | Published |
| `DX90` | 33,632 | 49 % | 178 | 106 | 109 | 1763–2025 | 932,373 | 50 | Published |
| `DX32` | 33,632 | 49 % | 178 | 106 | 109 | 1763–2025 | 932,373 | 44 | Published |
| `DT32` | 33,305 | 49 % | 172 | 99 | 111 | 1763–2025 | 921,430 | 40 | Published |
| `DT00` | 33,305 | 49 % | 172 | 99 | 111 | 1763–2025 | 921,430 | 34 | Published |
| `DP01` | 82,072 | 42 % | 194 | 131 | 104 | 1781–2025 | 2,309,455 | 49 | Published |
| `DP10` | 82,072 | 42 % | 194 | 131 | 104 | 1781–2025 | 2,309,455 | 49 | Published |
| `HTDD` | 32,223 | 50 % | 163 | 94 | 67 | 1765–2026 | 865,874 | 44 | Published |
| `CLDD` | 32,494 | 50 % | 163 | 95 | 95 | 1764–2026 | 868,066 | 44 | Published |
| `DP1X` | 82,072 | 42 % | 194 | 131 | 104 | 1781–2025 | 2,309,455 | 49 | **Add** |
| `DX70` | 33,632 | 49 % | 178 | 106 | 109 | 1763–2025 | 932,373 | 53 | **Add** |
| `SNOW` | 26,593 | 78 % | 46 | 19 | 8 | 1846–2025 | 615,534 | 1 | Skip |
| `EMSN` | 26,579 | 78 % | 46 | 19 | 8 | 1846–2025 | 612,766 | 2 | Skip |
| `EMSD` | 23,642 | 78 % | 60 | 24 | 24 | 1864–2025 | 519,749 | 9 | Skip |
| `DSNW` | 26,579 | 78 % | 46 | 19 | 8 | 1846–2025 | 612,766 | 2 | Skip |
| `DSND` | 23,642 | 78 % | 60 | 24 | 24 | 1864–2025 | 519,749 | 9 | Skip |
| `HDSD` | 32,224 | 50 % | 163 | 94 | 67 | 1765–2026 | 866,090 | — | Skip |
| `CDSD` | 32,495 | 50 % | 163 | 95 | 95 | 1764–2026 | 868,095 | — | Skip |
| `FZF0` | 29,620 | 54 % | 99 | 55 | 72 | 1763–2025 | 796,595 | — | Dates used |
| `FZF1` | 28,534 | 56 % | 88 | 54 | 67 | 1765–2025 | 749,583 | — | Skip |
| `FZF2` | 27,267 | 57 % | 81 | 50 | 64 | 1767–2025 | 695,577 | — | Skip |
| `FZF3` | 25,647 | 59 % | 74 | 47 | 57 | 1774–2025 | 634,401 | — | Skip |
| `FZF4` | 24,282 | 60 % | 70 | 45 | 53 | 1774–2025 | 574,354 | — | Skip |
| `FZF5` | 29,739 | 54 % | 99 | 54 | 75 | 1763–2025 | 806,410 | — | Dates used |
| `FZF6` | 28,617 | 56 % | 93 | 53 | 71 | 1763–2025 | 765,390 | — | Skip |
| `FZF7` | 27,494 | 57 % | 85 | 52 | 63 | 1763–2025 | 723,346 | — | Skip |
| `FZF8` | 26,098 | 59 % | 79 | 48 | 60 | 1766–2025 | 677,095 | — | Skip |
| `FZF9` | 24,867 | 60 % | 73 | 46 | 58 | 1767–2025 | 634,366 | — | Skip |
| `DYTS` | 16,188 | 97 % | 52 | 17 | 7 | 1844–2026 | 314,348 | 6 + US | Skip |
| `DYFG` | 16,725 | 98 % | 47 | 12 | 8 | 1843–2026 | 284,708 | 1 + US | Skip |
| `DYHF` | 1,263 | 96 % | 21 | 2 | 5 | 1900–2026 | 35,937 | 0 + US | Skip |
| `AWND` | 1,283 | 98 % | 21 | 2 | 8 | 1984–2025 | 28,341 | 6 + US | Skip |
| `WSF1` | 266 | 96 % | 8 | 1 | 0 | 1965–1995 | 4,331 | — | Skip |
| `WSF2` | 1,146 | 99 % | 10 | 2 | 8 | 1994–2025 | 23,884 | 0 + US | Skip |
| `WSF5` | 1,037 | 99 % | 9 | 2 | 5 | 1994–2025 | 22,521 | 0 + US | Skip |
| `WSFG` | 1,676 | 33 % | 34 | 5 | 2 | 1948–2025 | 18,974 | 0 + US | Skip |
| `WSFM` | 173 | 94 % | 9 | 2 | 0 | 1965–1994 | 2,651 | — | Skip |
| `WDF1` | 266 | 96 % | 8 | 1 | 0 | 1965–1995 | 4,324 | — | Skip |
| `WDF2` | 1,146 | 99 % | 10 | 2 | 8 | 1994–2025 | 23,851 | — | Skip |
| `WDF5` | 1,036 | 99 % | 9 | 2 | 5 | 1994–2025 | 22,488 | — | Skip |
| `WDFG` | 1,657 | 32 % | 34 | 5 | 2 | 1948–2025 | 18,689 | — | Skip |
| `WDFM` | 173 | 94 % | 9 | 2 | 0 | 1965–1994 | 2,651 | — | Skip |
| `TSUN` | 206 | 94 % | 10 | 2 | 1 | 1965–2024 | 5,114 | 0 + US | Skip |
| `PSUN` | 194 | 94 % | 9 | 2 | 1 | 1965–2024 | 3,076 | 0 + US | Skip |
| `EVAP` | 238 | 93 % | 7 | 2 | 1 | 1917–2025 | 2,606 | 1 + US | Skip |
| `WDMV` | 421 | 96 % | 8 | 2 | 1 | 1890–2025 | 4,957 | — | Skip |
| `MNPN` | 130 | 91 % | 7 | 2 | 1 | 1964–2025 | 1,322 | — | Skip |
| `MXPN` | 140 | 91 % | 7 | 2 | 1 | 1964–2025 | 1,527 | — | Skip |

The 51 soil temperature codes are all from the United States. A code is a kind (`HN`, `HX`
highest, `LN`, `LX` lowest, `MN`, `MX` mean of the daily minimum and maximum), a ground cover (always `0`,
unknown) and a depth. The three `N` codes of a depth cover the same station-years, and so do
the three `X` codes:

| Depth | Codes | Stations (`N` / `X`) | Station-years (`N` / `X`) | Years | Choice |
|---|---|---|---|---|---|
| 1 | `HN01` `HX01` `LN01` `LX01` `MN01` `MX01` | 367 / 371 | 5,178 / 5,220 | 1982–2025 | Skip |
| 2 | `HN02` `HX02` `LN02` `LX02` `MN02` `MX02` | 101 / 101 | 1,258 / 1,275 | 1982–2025 | Skip |
| 3 | `HN03` `HX03` `LN03` `LX03` `MN03` `MX03` | 45 / 46 | 564 / 565 | 1982–2025 | Skip |
| 4 | `HN04` `HX04` `LN04` `LX04` `MN04` `MX04` | 16 / 17 | 163 / 173 | 1982–2025 | Skip |
| 5 | `HN05` `HX05` `LN05` `LX05` `MN05` `MX05` | 6 / 7 | 41 / 47 | 1982–2024 | Skip |
| 6 | `HN06` `HX06` `LN06` `LX06` `MN06` `MX06` | 4 / 4 | 20 / 16 | 1982–2023 | Skip |
| 7 | `HN07` `HX07` `LN07` `LX07` `MN07` `MX07` | 2 / 2 | 10 / 10 | 1983–2023 | Skip |
| 8 | `HN08` `HX08` `LN08` `LX08` `MN08` `MX08` | 2 / 2 | 8 / 6 | 1983–2021 | Skip |
| 9 | `HN09` `LN09` `MN09` | 1 / 0 | 1 / 0 | 2015 | Skip |

### Why these two

- **`DP1X`, heavy rain days.** The site says how much it rains, how often it rains at all
  and how much falls on the one wettest day, but not how often heavy rain comes, which is
  what people ask about a warmer climate. Coverage is that of the precipitation total: 49
  countries, 44 with values since 2015. It is not a copy of what is there: the median
  correlation of its yearly anomalies is 0.78 with the total, 0.53 with the wettest day and
  0.54 with days of 2.5 mm, where days of 2.5 mm and the total, both published, have 0.88.
  The nearest international index is R20mm (20 mm). Limits: heavy rain is rare in much of
  Europe (1 to 4 days a year), so single years jump and few trends are clear (12 of 50
  series since 1971, all upwards, 18 of 50 under 0.1 days per decade). Wet parts of a country
  or region weigh most in a mean of days.
- **`DX70`, warm days.** The published hot-day limit, 32.2 °C, is hardly ever reached in
  cooler countries: the normal is about 0.1 days a year or less in Norway, Sweden, Finland,
  Denmark, Ireland and the United Kingdom, whose maps and charts say nothing. There 21.1 °C is
  reached on 23 to 41 days, which is what summer feels like, and all six have a clear rise
  since 1971. It overlaps with what is there more than `DP1X` does: the median correlation is
  0.75 with cooling degree days (0.75 to 0.89 in those cool countries), 0.72 with the mean
  maximum and 0.51 with days of 32.2 °C. It is added because a number of warm days needs no
  explaining, and degree days do. The nearest international index is SU (summer days, above
  25 °C).
- **Where `DX70` is not shown.** In the tropics nearly every day reaches 21.1 °C. Of the
  countries that would have a series, 9 are such places (Thailand, the
  Philippines, Puerto Rico, Guatemala, the US Virgin Islands, the Marshall Islands, Guam, Palau
  and American Samoa). Such a count can only fall, by the
  days its stations miss: at stations where every day should count, values from synoptic
  reports (source `S`) average 352 days and most others 363 to 365, so a change of source
  made a false trend of −6.3 days per decade since 1991 in the Philippines. A count with a
  normal over 350 days is therefore not shown and takes no part in the world's and regions'
  means ([country series](../design/country-yearly-series.md), "When a row is shown"). That
  leaves 44 of the 53 countries. None of these is near the limit: the lowest
  above it is Thailand's normal, 355 days, and the next below it Mexico's, 314. Among countries
  with too few years for a series some lie close (Senegal 349, New Caledonia 353). Below the limit the missing days stay a limit of the count, as in the
  counts already published: leaving out the `S` values changed the trends since 1971 by 1.4
  days per decade in Israel and by 0.5 or less in the other countries that still have a series
  without them. Japan, New Zealand, South Africa and others have none without them, so there
  the effect is unknown.
- ERA5 gives neither ([more from ERA5](../design/era5-measurements.md)), so both rest on stations
  alone, for the world and the regions too.
- Both have GSOY's completeness rule, the same as the counts already published, and share
  their limit: up to 5 missing days a month are not made up for.

### What the two cost

From one run of every stage but the projections, on the archive above, with and without them:

| | Without | With |
|---|---|---|
| Files in the output set | 5,194 | 5,763 |
| Size of the set | 400 MB | 432 MB |
| Its JSON files, zipped | 68 MB | 74 MB |
| Measurements in the map's list | 25 | 27 |

Most of the growth is in the station files. The publish step's peak memory did not change by
more than two runs can differ (13.0 and 13.9 GB on Windows): the peak
is the sorting of all of GSOY's station values for the downloads, which held the two already.
(Since CLIMATEDIARY-142 they are sorted in groups of stations, in half the memory.)
The effect on the pages is in [performance](../design/performance.md#what-a-country-pages-largest-paint-waits-for).

### Why not the others

| Measurements | Reason |
|---|---|
| `SNOW`, `EMSN`, `DSNW` | Stations in 46 countries, but 8 still report, and 1 or 2 countries (the United States, Canada to 2011) make a series. As shares of the normal, the fit does not even settle for Italy and Mexico, where many records are nearly all zeros. They stay station values. |
| `EMSD`, `DSND` | Days with snow on the ground is a good measurement for readers, but only 9 countries make a series (Sweden, Norway, Estonia, Czechia, Germany, Switzerland, Belgium, the Netherlands and the United States), and neither the world nor any region does. Those nine are sound and run to 2025, and Canada misses only the baseline (18 of the 21 years needed), so this is a choice, not a fault: a map with most snowy countries blank says little. They stay station values. |
| `HDSD`, `CDSD` | The same numbers as `HTDD` and `CLDD`, which are published: where both have a value (all but about 250 station-years) none differs. |
| `FZF0` to `FZF9` | The value is the temperature on the day of the first or last freeze, which says little; the date, in the attributes, says more. The time from the last spring freeze to the first autumn freeze (`FZF5` to `FZF0`) would be a real frost-free season, with 33 countries in a trial. But a year without a freeze on one side has no value, and those are mostly the warm years: in the Netherlands they went from none in the 1960s to 21 % since 2020. In 23 of the 33 countries they are 3 % or less, but where they are more, the mean of what is left hides part of the change. The [frost-free season](../design/frost-free-season.md) (CLIMATEDIARY-142) has a rule for such years and a season for the southern hemisphere, and is published. |
| `DYTS`, `DYFG`, `DYHF` | 96 to 98 % of the stations are in the United States. Thunder and fog have no completeness rule, a zero is never written (the lowest value is 1), and the stations that report change: the mean of `DYFG` over all stations goes from 19 days in the 1940s to 116 in the 1970s and 35 in the 1980s, with a quarter of the station-years in the 1970s. |
| `AWND`, `WSF*`, `WDF*` | Wind is measured almost only in the United States (and gusts in Canada), mean speed since 1984; its 6 countries besides the United States, like those of `DYTS`, are islands tied to it. `WSFG` has reached 2 countries since 2020. A mean direction of a country has no meaning. |
| `TSUN`, `PSUN` | 206 stations, 194 in the United States; 2 still report. |
| `EVAP`, `WDMV`, `MNPN`, `MXPN` | Evaporation pans and their instruments: up to 421 stations, over 90 % in the United States. |
| Soil temperature | The United States only. |

## Years covered

| First year in the file (by decade) | Files |
|---|---|
| 1763 to 1799 | 4 |
| 1800s to 1840s | 21 |
| 1850s to 1890s | 6,387 |
| 1900s to 1940s | 25,626 |
| 1950s to 1990s | 33,724 |
| 2000s to 2020s | 20,453 |

`TAVG` by decade (station-years): 7 in the 1760s, 113 in the 1850s, 8,348 in the 1890s,
16,229 in the 1900s, 73,092 in the 1950s, then about 100,000 per decade from the 1960s to
the 2010s, and 50,459 for 2020 to 2025. 2,242 stations have a `TAVG` before 1900. If the
2023 API did hide everything before 1970 (finding F4), that was 330,771 of the 886,600
`TAVG` values, 37%.

Station counts fall off at the recent end: 12,171 files end in 2025 and 8,669 have a 2026
row. Many stations have closed, and many current ones (CoCoRaHS, US Cooperative) report
only precipitation.

## Licence and attribution

GSOY's metadata record (ISO 19115-2 `gov.noaa.ncdc:C00947`) gives no licence and no use
restriction. Its "Use Constraints" are a citation request and a liability disclaimer:

> Cite as: Lawrimore, Jay H.; Ray, Ron; Applequist, Scott; Korzeniewski, Bryant; Menne,
> Matthew J. (2016): Global Summary of the Year (GSOY), Version 1. [indicate subset used].
> NOAA National Centers for Environmental Information. https://doi.org/10.7289/JWPF-Y430.
> [access date].

The disclaimers: NOAA and NCEI give no warranty of accuracy, reliability or completeness,
users decide whether the data fit their purpose, and NCEI can only certify that what it
distributes is an authentic copy of its archive. Downloads are free.

The GHCN-Daily readme asks users to cite the daily dataset as well: Menne et al. 2012,
*An overview of the Global Historical Climatology Network-Daily Database*, J. Atmos. Oceanic
Technol. 29, 897–910, doi:10.1175/JTECH-D-11-00103.1. Also the dataset itself,
doi:10.7289/V5D21VHZ.

For the site this means a credit line naming NOAA NCEI and GSOY with the DOI and the access
date (the data version), plus the disclaimer, on the About page and in downloaded files.
Works of the US federal government are not under copyright in the US (17 U.S.C. § 105).
GHCN-Daily also carries data that national services supplied (sources `E`, `C`, `a`, `m`,
`r`, `s` and others). NCEI states no extra terms for them, but some suppliers publish their
own data policies. Whether the site should name them is a question for the credits work,
not settled here.

## Test fixtures

Six real station files from this archive, copied unchanged, are in
[`pipeline/tests/fixtures/gsoy/`](../../pipeline/tests/fixtures/gsoy/README.md). Their README
says what each one covers. All six come only from NOAA or other US government sources (and
the synoptic summaries NOAA compiles from reports exchanged on the WMO Global
Telecommunication System). One of them, `SFM00068591`, is South African weather service data
reaching NOAA that way, so the partner question above applies to it in principle. The
archive has no malformed rows and no non-CSV entries, and the undocumented CoCoRaHS `EMXP`
form (33 rows) was left out to keep the fixtures to NOAA and US government data. Tests for
those cases (CLIMATEDIARY-13) have to build them, for example by truncating a fixture's row or adding a text file to a
test archive.

## What this changes for later items

- **CLIMATEDIARY-13 (download and parse).** Strip padding inside quotes. Parse the header
  per file (alphabetical, 8 to 180 columns). Parse attributes per measurement by the layout
  table above, keeping the raw string too. Do not read `HDSD_ATTRIBUTES` as an attribute.
  Treat the undocumented CoCoRaHS `EMXP` form as valid. Read an unquoted empty field as
  empty (`ELEVATION`, 4,098 files). Check the download against
  `Content-Length`. Expect a flat archive of regular `.csv` files and reject anything else.
  `DATE` is a year.
- **CLIMATEDIARY-14 (inventory and country).** Coordinates are in every file and constant
  per station. The country is only a FIPS prefix, with territory quirks (`RQ` vs `PR US`).
  4,098 stations have no elevation. Coordinates differ from `ghcnd-stations.txt` by more than
  0.01° for 240 stations, so use the GSOY values.
- **CLIMATEDIARY-15 (quality rules) and CLIMATEDIARY-7 (method).** There is no per-year
  days-missing count to threshold. GSOY has already dropped any year with an incomplete
  month (more than 5 days or 3 in a row missing). Stricter or different completeness rules
  need GSOM (monthly) or GHCN-Daily. Plausibility checks are still needed (`PRCP` `0.0`
  trace years). The source code identifies `S` values (synoptic-derived, "use with caution"
  for precipitation).
- **CLIMATEDIARY-16 (country series).** Yearly means weight months equally. No
  homogenisation. `TAVG` exists for 32,938 stations, 2,242 of them before 1900.
- **CLIMATEDIARY-27 (refresh).** Use a conditional request against `ETag` or
  `Last-Modified`. Expect a change every 1 to 3 weeks, and a full 142 MB download and full
  recompute each time. NCEI can be unavailable for a day or more: keep the last good data.

## Documentation used

- GSOY readme, last updated 2020-01-15 (served 2023-01-27):
  `https://www.ncei.noaa.gov/data/global-summary-of-the-year/doc/GSOYReadme.txt`, also
  `ftp://ftp.ncei.noaa.gov/pub/data/metadata/documents/GSOYReadme.txt`. Parts are drafts
  (it contains the authors' internal notes, and some attribute layouts in it do not match
  the archive).
- GSOM/GSOY Dataset Description Document v1.0.2 (2020-02-19):
  `https://www.ncei.noaa.gov/data/global-summary-of-the-year/doc/GSOM_GSOY_Description_Document_v1.0.2_20200219.pdf`.
- GSOY documentation PDF: `https://www.ncei.noaa.gov/data/global-summary-of-the-year/doc/GSOY_documentation.pdf`,
  also `ftp://ftp.ncei.noaa.gov/pub/data/cdo/documentation/GSOY_documentation.pdf`.
- Dataset landing page and ISO metadata (citation, use constraints, "Data Update
  Frequency: Weekly"): `https://www.ncei.noaa.gov/metadata/geoportal/rest/metadata/item/gov.noaa.ncdc:C00947/html`
  (read from the Internet Archive capture of 2026-10-05; page last modified 2025-12-03).
- GHCN-Daily readme (version 3.35; station file format, source codes, citation):
  `https://www.ncei.noaa.gov/pub/data/ghcn/daily/readme.txt`, read from
  `ftp://ftp.ncei.noaa.gov/pub/data/ghcn/daily/readme.txt`.
- `ghcnd-stations.txt` and `ghcnd-countries.txt`, same folder, version 3.35-upd-2026112918.
- Internet Archive captures of the NCEI archive and access listings, at the dates in the
  update table above.
- A February 2025 copy of NCEI's GSOY folder at UC Santa Barbara's public-data mirror
  (`https://git.lsit.ucsb.edu/publicdata/NCEI-NOAA`), used for the 2025 listings and the
  documentation folder.

The measurements were made with two short Python scripts. They read the archive in memory
(`tarfile` stream mode), count headers, attribute shapes, value ranges and years, and
compare stations with `ghcnd-stations.txt`. They are not part of the repository: the parser
of CLIMATEDIARY-13 replaces them.
