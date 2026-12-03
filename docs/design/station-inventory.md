# Station inventory and country assignment

Design for CLIMATEDIARY-14, the stage after the source adapters. It builds the boundary
file and gives every station a country by the rule agreed in CLIMATEDIARY-6
([boundaries](../research/boundaries.md), "The agreed rule"). It replaces the FIPS prefix
and the two hand-written code tables of 2023 (review finding F7).

## What the stage does

```mermaid
flowchart LR
  ne["Natural Earth 5.1.1 10m<br/>ISO view, default, Ukraine view<br/>(pinned SHA-256)"] --> build["Build the boundary file<br/>fill the blank areas"]
  build --> bnd["boundaries.geojson<br/>249 countries"]
  st["&lt;source&gt;-stations.parquet"] --> assign["Station rule<br/>sign check, inside,<br/>nearest, offshore"]
  obs["&lt;source&gt;-observations.parquet"] --> years["First and last year<br/>per station"]
  bnd --> assign
  years --> inv["stations.parquet<br/>the inventory"]
  assign --> inv
  assign --> rep["stations-report.json<br/>counts, unassigned,<br/>corrected, offshore, review"]
```

`uv run climate-diary assign` runs it after the station sources (`climate-diary gsoy`,
[`ghcnm`](ghcnm.md)), reading and writing
`data/out/` and caching the Natural Earth files in `data/cache/naturalearth/`. The code is
in `pipeline/src/climate_diary/assign/`.

## Boundary file

Natural Earth 5.1.1 is a fixed release, so the three zip files are pinned by size and
SHA-256 and downloaded once. A file that does not match fails the run. The build follows
the agreed rule:

1. Start from `ne_10m_admin_0_countries_iso`: 249 features, one per ISO 3166-1 code.
2. Each feature of the default file (`ne_10m_admin_0_countries`) that the ISO view does
   not cover leaves a blank piece. Pieces under 0.1 km² are slivers where the two files'
   borders differ by a few metres; they stay blank (a station there goes to the nearest
   country).
3. The piece the default file gives Russia is split by the Ukraine view
   (`ne_10m_admin_0_countries_ukr`): the part inside that view's Ukraine (Crimea and
   Sevastopol, 27,096 km²) goes to Ukraine, the rest (the southern Kurils) to Russia.
   Each part of the piece the default file gives Israel goes to the neighbour it borders:
   the Golan Heights (1,212 km²) to Syria; East Jerusalem (71 km²) and the Latrun area
   (50.5 km²) to Palestine (UN Security Council resolutions 478 and 2334; Dean,
   2026-12-03). A part that borders neither, or both, fails the build.
4. Western Sahara (`ESH`) becomes the whole territory as the Ukraine view draws it;
   Morocco loses what lies inside it.
5. Other pieces go to the ISO code of their default-file feature (`ISO_A3_EH`): India,
   Pakistan, China, Guyana and the rest of the administering countries.
6. Default-file features without an ISO code are listed by their `ADM0_A3`: Akrotiri,
   Dhekelia and the UN buffer zone to Cyprus, Guantánamo Bay to Cuba, Baikonur to
   Kazakhstan, the Siachen Glacier to India, Brazilian Island to Brazil. Bir Tawil, the
   Southern Patagonian Ice Field, the Spratly Islands, Scarborough Reef, Serranilla Bank
   and Bajo Nuevo stay without a country. A piece of any other feature without an ISO
   code fails the build, so a new Natural Earth release cannot drop an area silently.

Each country carries its ISO alpha-3 (`ISO_A3_EH`), alpha-2 (`ISO_A2_EH`) and English name
(`NAME_EN`), all from the ISO view; the build fails unless all 249 of each are present and
distinct. One exception, decided by Dean on 2026-12-03: the ISO view's Svalbard and Jan
Mayen entry has the `NAME_EN` of Jan Mayen alone, so `SJM` takes `NAME_LONG` ("Svalbard
and Jan Mayen"). No country code or name is typed into the code.

The build writes `boundaries.geojson` (unsimplified; for grid-box weights and the map
copy, which the map item simplifies) and logs every filled piece, its owner and its area
in the run report.

## Station rule

For every station of the stations table, in this order:

1. **No coordinates:** not assigned, reason `no coordinates`. (GSOY has none; other
   sources may.)
2. **Sign check.** If the station's source names a country (for GSOY, the FIPS prefix of
   the ID, see below), the station lies more than 25 km from that country, and the
   point with the longitude sign flipped (then the latitude, then both) lies inside that
   country, the flipped point is used. `coordinates_corrected` is set and the published
   coordinates are kept. Not applied to stations whose source country is Antarctica.
3. **Inside a country polygon:** that country. A point on a shared border takes the first
   country in the file's order.
4. **Outside every polygon:** the nearest country by geodesic distance on the WGS84
   ellipsoid. Within 25 km that is the answer; beyond 25 km it is still the answer, with
   `offshore` set.
5. **Review list:** a station whose assigned country is more than 25 km from its source
   country is listed in the report for review. The source country never assigns a
   country by itself.

Distances are geodesic. For a station outside a polygon, the polygon is cut to the
longitude-latitude boxes that hold every point within a bound of the station, its edges
are split into 0.01° pieces, and it is projected azimuthal equidistant around the station
(PROJ `aeqd` on the WGS84 ellipsoid), where the distance from the centre is the geodesic
distance. The bound is the geodesic length to the polygon point nearest in degrees, which
can only be longer than the true distance. For the nearest country, the bound comes from
the country nearest in degrees, and every country reaching into the boxes is measured, so
a short degree of longitude at high latitude cannot hide a nearer country. The boxes wrap
across the 180th meridian and span all longitudes near the poles. Measured this way the
North Sea platform P11 B is 61.9 km from the Netherlands; a planar nearest point gave
75.1 km.

**Source country for GSOY and GHCN-Monthly.** The first two letters of a GSOY station ID are a FIPS 10-4
code. The ISO view's `FIPS_10` field maps 187 of the archive's 198 prefixes to an ISO code
(more than the default file, which lacks Norway's `NO`, for example). The 11 it lacks,
such as Israel (`IS`), Svalbard (`SV`) and the US Pacific islands, are listed in
`sources/gsoy/fips.json`. A code Natural Earth gives to two countries (`NT`, the former
Netherlands Antilles) is not guessed. A prefix that is in neither fails the run instead
of skipping the check, except GHCN-Monthly's `NT` and `XX`, which name no single country
([ghcnm.md](ghcnm.md)). Antarctica is `AY`. Other sources name no country, so the sign
check and the review list do not apply to them.

## The inventory

`stations.parquet`, one row per source and station:

| Column | Type | Meaning |
|---|---|---|
| `source`, `station`, `name` | string | As in the source's stations table |
| `latitude`, `longitude` | float64, null | Coordinates used, after any sign correction |
| `elevation` | float64, null | Metres, null when the source has none |
| `first_year`, `last_year` | int16, null | First and last year with a value in the observations table; null for a station with no value of a measurement the pipeline reads (588 on 2026-12-03); taken before the quality rules, so a station whose values they all drop still has years |
| `country_iso3`, `country_iso2`, `country_name` | string, null | The assigned country; null only for unassigned stations |
| `distance_km` | float64, null | Distance to the assigned country, 0 inside it |
| `offshore` | bool | More than 25 km outside the assigned country |
| `coordinates_corrected` | string, null | `longitude`, `latitude` or `both` when a sign was flipped |
| `published_latitude`, `published_longitude` | float64, null | The source's coordinates |
| `source_country_code` | string, null | The country code the source gives (GSOY: FIPS prefix; `fips_prefix` in the research note) |
| `source_country_iso3` | string, null | That code as ISO alpha-3 |
| `source_country_km` | float64, null | Distance from the station to that country, 0 inside it |
| `unassigned_reason` | string, null | Why a station has no country (`no coordinates`) |

Unassigned stations stay in the table with no country, so the inventory lists every
station the source has. The rows are sorted by source and station.

The run first checks the source's station tables against the SHA-256 its run report
(`gsoy-report.json`) gives, and stops if they differ or the report is missing.

`stations-report.json` has the input tables and their SHA-256, the Natural Earth files
(name, size, SHA-256), the filled
pieces, the counts (inside, within 25 km, offshore, corrected, unassigned, countries
with stations) and four lists: unassigned stations with the reason, corrected stations
with both coordinates, offshore stations with their distance, and the review list. The
command prints the unassigned count last.
