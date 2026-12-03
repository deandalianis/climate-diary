# Reference countries sample

The yearly mean temperature (`TAVG`, measurement `temperature.mean`) of every GSOY station
the pipeline assigns to Greece, Argentina or Chad, for the reference test of
[`docs/design/country-yearly-series.md`](../../../../docs/design/country-yearly-series.md)
(`tests/test_aggregate_reference.py`). Written on 2026-12-03 by a full pipeline run
(`gsoy`, `quality`, `assign`) on `gsoy-latest.tar.gz` as last modified by NCEI on
2026-11-28 (archive SHA-256
`d82276d333d0fbba292959f704652c4f5121eb80bca55614542785f4204f4bc6`). Only values the
quality rules mark `used` are included.

| File | Rows | Columns |
|---|---|---|
| `values.csv` | 2,474: Greece 1,265 (30 stations, 1955–2022), Argentina 971 (32 stations, 1909–2025), Chad 238 (11 stations, 1950–1977) | `country` (ISO alpha-3), `station` (GHCN ID), `year`, `value` (°C), `box` (the 2.5° box the run placed the station in) |
| `boxes.csv` | one per box that holds part of each country | `country`, `box`, `weight_km2` (geodesic area of the country inside the box, rounded to 0.1 km²) |
| `countries.csv` | 3 | `country`, `area_km2` (geodesic area of the boundary file's country) |

## Source and terms

Source: Lawrimore, Jay H.; Ray, Ron; Applequist, Scott; Korzeniewski, Bryant; Menne,
Matthew J. (2016): Global Summary of the Year (GSOY), Version 1. NOAA National Centers for
Environmental Information. https://doi.org/10.7289/JWPF-Y430. Accessed 2026-12-03.

GSOY is computed from GHCN-Daily, which takes each value from a source that its GSOY
attribute names. In this sample: Greece `E` 1,192, `G` 52, `X` 20, `S` 1; Argentina `G`
956, `2` 8, `I` 7; Chad `I` 238. `E` is the European Climate Assessment & Dataset
(ECA&D), whose [data policy](https://www.ecad.eu/documents/ECAD_datapolicy.pdf) makes its
station data available "strictly for use in non-commercial research and education projects
only". So this folder is **not** under the repository's MIT licence: it may be used for
non-commercial research and education only, as a test of this project's method. When using
it, cite GSOY as above and acknowledge ECA&D:

> We acknowledge the data providers in the ECA&D project. Klein Tank, A.M.G. and
> Coauthors, 2002. Daily dataset of 20th-century surface air temperature and precipitation
> series for the European Climate Assessment. Int. J. of Climatol., 22, 1441-1453. Data and
> metadata available at https://www.ecad.eu

The terms of the other sources (`G` official GCOS or government data, `I` international
collection, `X`, `2`, `S`) are being checked in CLIMATEDIARY-52.

Berkeley Earth's series, which the test compares with, are not included (CC BY-NC 4.0);
the test uses only the trends the methodology records.
