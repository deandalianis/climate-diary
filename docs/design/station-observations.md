# Station observations and the GSOY adapter

Design for CLIMATEDIARY-13, the first stage of the pipeline. It fills in decision 8 of
[architecture.md](architecture.md) (one adapter per source, one common model) for station
data, and fixes review findings F1, F4, F12 and F16 of
[the 2023 codebase review](../research/2026-12-03-codebase-review.md) at the source. What
the archive holds is in [the GSOY archive research](../research/gsoy-archive.md).

## What the stage does

```mermaid
flowchart LR
  ncei["NCEI<br/>gsoy-latest.tar.gz"] -->|"conditional GET<br/>(ETag, Last-Modified)"| cache["Download cache<br/>archive + metadata"]
  cache -->|"stream, in memory<br/>every entry checked"| parse["Parse each station file"]
  parse --> obs["observations.parquet<br/>one row per station,<br/>year and measurement"]
  parse --> stations["stations.parquet<br/>one row per station"]
  parse --> report["report.json<br/>counts, rejected files,<br/>archive version"]
```

`uv run climate-diary gsoy --cache-dir <dir> --out <dir>` runs it. Nothing is aggregated,
averaged or overwritten here: every value in the archive for a listed measurement becomes
one row.

## The common tables

Every station source writes these two tables. Later stages (quality rules, country
assignment, aggregation) read only them.

**Observations**, one row per source, station, year and measurement:

| Column | Type | Meaning |
|---|---|---|
| `source` | string | Source adapter, `gsoy` or [`ghcnm`](ghcnm.md) |
| `station` | string | Station ID as the source gives it (`USW00012979`) |
| `year` | int16 | Calendar year the source labels the value with (any year, 1763 included) |
| `measurement` | string | Source-independent measurement ID from `measurements.json` (`temperature.mean`) |
| `source_measurement` | string | The source's own code (`TAVG`) |
| `value` | float64 | The value, in `unit`; never null |
| `unit` | string | Unit from `measurements.json` |
| `measurement_flag` | string, null | GSOY `M` part: `T` for a trace total. `L` is the adapter's own: a [frost-free season](frost-free-season.md) that the start or end of its year cuts off |
| `source_flag` | string, null | GHCN-Daily source code of the daily values (`W`, `S`, ...) |
| `extreme_month`, `extreme_day` | int8, null | Date of an extreme value; the day is null in the CoCoRaHS form and where GSOY writes day `99` (not known) |
| `extreme_repeated` | bool, null | `true` if the extreme happened more than once (`+`), `false` if blank, null otherwise |
| `attributes` | string, null | The source's raw attribute string, unchanged, so nothing is lost by parsing it (joined strings for a frost-free season, below) |

A missing value is a missing row: GSOY writes an empty field, and an empty field becomes no
row. GSOY's yearly files have no days-missing counts (see the research note), so the table
has no such column yet; a source that has them adds one.

**Stations**, one row per source and station: `source`, `station`, `name`, `latitude`,
`longitude`, `elevation` (null when the source has none). Location is kept here rather than
on every observation row; CLIMATEDIARY-14 builds the inventory and country assignment from
it.

## Measurements are data

- `pipeline/src/climate_diary/measurements.json` defines every source-independent
  measurement: ID, name and unit.
- `pipeline/src/climate_diary/sources/gsoy/measurements.json` maps each GSOY code the
  pipeline reads to one of those IDs, with its attribute layout (`S`, `M,S`, `S,MMDD,d` or
  `M,S,MMDD,d`, as in the research note).

The first list is what the methodology uses: mean and extreme temperature, precipitation,
snow, the threshold day counts and degree days. A GSOY column not in the list is not read,
but the run report counts its non-empty values per code, so nothing is dropped unseen.
One measurement is worked out rather than read: the [frost-free season](frost-free-season.md), from
the dates of `FZF5` and `FZF0` and the count `DT32` (`source_measurement` `FZF5+FZF0`); its
`attributes` are the raw strings of both dates and the source flags of the station, joined by `;`.
To read another GSOY code, edit these two files; to make country series of it, add it to
`aggregate/method.json` and give it a scale on the map ([map controls](map-controls.md)). The units are GSOY's own: the
archive is metric throughout.

## Download

- Conditional `GET` with `If-None-Match` (the cached `ETag`) and `If-Modified-Since` (the
  cached `Last-Modified`). `304` means the cached archive is used, after its SHA-256 is
  checked against the one recorded when it was downloaded; a mismatch downloads again.
- `200` (any other status fails): the body is streamed to a temporary file in the cache folder, asking for no
  content encoding. The download counts as complete only if the server sent
  `Content-Length` and exactly that many bytes arrived. Only then are the archive and its
  metadata (URL, `ETag`, `Last-Modified`, size, SHA-256, time) moved into place, archive
  first. A failed download leaves the previous archive as it was.
- Only `https` URLs are followed, redirects included. Sizes above a limit (2 GiB) and
  empty bodies are refused before reading. Each network read times out after 60 s and the
  whole download after an hour, checked as bytes arrive. Temporary files a killed run
  left are removed once they are older than that hour.
- The gzip checksum is checked at the end of the stream, and the tar must end in its
  zero blocks with nothing but zeros after them. `tarfile` stops reading quietly at a
  damaged header or a missing end, so without this check a damaged archive inside a valid
  gzip would look like a smaller complete one.

## Reading the archive safely

The archive is never extracted to disk. It is read once as a stream (gzip, then tar), and
each entry is read into memory, so no file name in it can write anywhere. Each entry must
also be:

- a regular file (no links, folders, devices or sparse files);
- flat and named `<station ID>.csv`, the ID being 11 characters: a two-letter country
  code, then letters, digits, hyphens or underscores (1,968 real IDs such as
  `BR00A6-0010` and `US10box_001` use lower case, `-` or `_`);
- at most 16 MiB (the largest real file is 134 KB), and the archive at most 8 GiB in
  total once decompressed (it is 0.99 GB), so a decompression bomb stops the run; tar's
  long-name and PAX records are limited to 64 KiB before `tarfile` reads them;
- the only entry with its name. If a station appears twice, both copies are rejected:
  which one is right is unknown.

An entry that breaks one of these rules is rejected and counted as a failed file. Its name
is shortened and made printable before it goes into the report. These
checks stand in for `tarfile.data_filter`, which guards extraction to disk: with nothing
extracted and only flat names allowed, it would add nothing, and on Windows it resolved
real paths for every entry, a third of the run time.

## Parsing a station file

Each file is ASCII CSV. Its header must start with the six fixed columns (`STATION`,
`DATE`, `LATITUDE`, `LONGITUDE`, `ELEVATION`, `NAME`) followed by value and `_ATTRIBUTES`
pairs. Values are stripped of the padding inside their quotes. The file is rejected,
with its name and the line, when:

- a row has a different number of fields from the header;
- `STATION` differs from the file name, or station name, coordinates or elevation change
  between rows, or coordinates are missing or out of range;
- `DATE` is not a four-digit year, or a year occurs twice;
- a value of a listed measurement is not a plain decimal number;
- its attribute string does not have the layout of its measurement (an empty one is
  allowed and means no attributes).

A rejected file contributes no rows at all, so no station ends up with part of its series.

## When the run fails

- A damaged archive (gzip or tar error, size limits) fails the run outright.
- Rejected files are listed in `report.json` with name, line and reason, and counted. If
  more than a configured share of the archive's entries is rejected (`--max-failed-share`,
  default 0.001, about 86 files), the run fails and writes no outputs. An archive with no
  station files fails too.
- Below that share the outputs are written, the report's status is `partial`, the
  command says how many files were rejected and exits with code 2; it never reports a
  clean run after losing a file. `publish` publishes such a run and lists the rejected
  files in the manifest ([published outputs](published-outputs.md), "Partial source runs"). A clean run has status `complete` and exits with 0; a
  failed run exits with 1.
- Outputs are written to temporary files and renamed into place, so a failed run leaves
  the previous outputs as they were. The old report is removed first and the new one,
  which holds the SHA-256 of each table, is moved in last: if renaming stops part-way (a
  file locked by another program), the folder has no report, and a table that does not
  match its report's checksum is not from that run.
