# GSOY test fixtures

Six station files from NOAA NCEI's Global Summary of the Year (GSOY), copied byte for byte
from `gsoy-latest.tar.gz` as last modified by NCEI on 2026-11-28 (archive SHA-256
`d82276d333d0fbba292959f704652c4f5121eb80bca55614542785f4204f4bc6`). The archive and its
layout are described in [`docs/research/gsoy-archive.md`](../../../../docs/research/gsoy-archive.md).

Source: Lawrimore, Jay H.; Ray, Ron; Applequist, Scott; Korzeniewski, Bryant; Menne,
Matthew J. (2016): Global Summary of the Year (GSOY), Version 1. NOAA National Centers for
Environmental Information. https://doi.org/10.7289/JWPF-Y430. Accessed 2026-12-03.

Every value in these files comes from NOAA or other US government sources (GHCN-Daily
source codes `1`, `6`, `7`, `W`) or from the synoptic summaries NOAA compiles from reports
exchanged between weather services (`S`, in `SFM00068591`, which is South African data).

| File | Station | Years | Size | Covers |
|---|---|---|---|---|
| `USW00012979.csv` | San Marcos Municipal Airport, Texas, US | 2017–2026 (10 rows) | 5,442 B | A normal current station with 72 columns. Missing values: `TAVG` is empty in 6 of 10 years while other measurements are present. Extreme-value attributes with dates and `+`. A source change (`W` to `1` in 2025). An implausible `PRCP` of `0.0` with trace flag `T` in 2021. A partial current year (2026) |
| `USW00012953.csv` | Wharton Regional Airport, Texas, US | 2011–2026 (16 rows) | 8,621 B | A second US station, for "two stations of one country stay two rows". Trace `SNOW` (`T,W`) |
| `USC00047866.csv` | San Miguel Island, California, US | 1894–1941 (28 rows) | 10,418 B | Years before 1900 and before 1970. Gaps between years (1898 to 1900, 1921 to 1940). Digitised Cooperative data (source `6`) |
| `SFM00068591.csv` | Margate, South Africa | 2001–2022 (10 rows) | 3,167 B | A station outside the US, in the southern hemisphere (heating and cooling years run the other way). Name ends in the FIPS code only (`, SF`). A year with `TMIN` but no `TMAX` or `TAVG`. Source `S` |
| `RQC00664614.csv` | Humacao Natural Reserve, Puerto Rico | 2014–2025 (10 rows) | 3,315 B | A territory: ID prefix `RQ` (FIPS) but name ending `PR US` |
| `USC00506672.csv` | Nushagak, Alaska, US | 1902–1905 (2 rows) | 331 B | Smallest layout (12 columns, no temperature means). Empty `ELEVATION` written unquoted (`,,`), the only unquoted field in GSOY |

All six share the quirks of every GSOY file: values right-aligned with spaces inside their
quotes, `DATE` as a bare year, and an `HDSD_ATTRIBUTES` column that repeats the last digit
of `HDSD`.

The real archive has no malformed rows, no non-CSV entries and no empty files, so none is
included here. The undocumented CoCoRaHS form of `EMXP_ATTRIBUTES` (`" ,N,10  ,2"`, 33 rows
in the archive) is not included either, to keep every fixture to NOAA and US government
data. Tests that need these cases should build them from these files, for example by
cutting a row short or adding a text file to a test archive. That way a fixture never
claims to be real data when it is not.
