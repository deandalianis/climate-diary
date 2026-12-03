# Country boundaries and station-to-country assignment

Research for CLIMATEDIARY-6, done on 2026-12-03. The station numbers below were measured on
the GSOY archive NCEI last modified on 2026-11-28 (86,215 stations, SHA-256
`d82276d3…4bc6`, see [gsoy-archive.md](gsoy-archive.md)), using the coordinates in each
station file. The aim is one boundary dataset for both the pipeline and the map, and one
rule that puts every station in a country. The 2023 importer used the FIPS prefix of the
station ID and two hand-written code tables (review finding F7); the 2023 map used a
753 KB GeoJSON derived from Natural Earth 1:110m
([geodata-cleaner note](2026-12-03-geodata-cleaner.md)).

## Summary

- **Boundary file.** Natural Earth 5.1.1, Admin 0 countries at 1:10m, ISO point of view
  (`ne_10m_admin_0_countries_iso`): one feature per ISO 3166-1 code, 249 in all, keyed by
  ISO alpha-3. Its blank disputed areas are filled by the rule below. The pipeline assigns
  stations and weights grid boxes on the unsimplified file. The map ships the same file
  simplified to 2% of its vertices: **250 KiB raw, 84 KiB gzip, 57 KiB brotli**.
- **Rule.** A station belongs to the country polygon that contains it. Outside every
  polygon, it belongs to the nearest one, flagged as offshore beyond 25 km. A longitude or
  latitude sign error is corrected when the FIPS prefix proves it. Coordinates decide; the
  FIPS prefix is only a check.
- **Result on the real archive.** 84,438 stations inside a polygon, 1,689 within 25 km of
  one, 88 offshore, 7 corrected sign errors, none unassigned. 200 of the 249 countries have
  at least one station; 167 have a station with yearly mean temperature (`TAVG`).
- **FIPS against coordinates.** After the rule, 205 stations sit in a different country
  from their ID prefix. 164 of them are within 25 km of the prefix country (border
  precision). The other 41 are territories the prefix does not separate, South Sudan,
  mislabelled IDs and offshore platforms (listed below).
- **Dean agreed the rule on 2026-12-03** (see "Decision").

## The candidates

| | Natural Earth 1:10m | Natural Earth 1:50m | Natural Earth 1:110m | geoBoundaries CGAZ ADM0 | GADM 4.1 |
|---|---|---|---|---|---|
| Licence | Public domain | Public domain | Public domain | CC BY 4.0 / ODbL; credit "geoBoundaries" with a link | Non-commercial use only; "Redistribution or commercial use is not allowed without prior permission" |
| Features (default file) | 258 | 242 | 177 | 218 | not downloaded |
| ISO 3166 keys | `ISO_A3_EH`; ISO view file has all 249 codes once | `ISO_A3_EH`, some `-99` | `ISO_A3_EH`, some `-99` | `shapeGroup` = ISO alpha-3 for 199 features; 19 disputed areas coded `111` to `129` | ISO alpha-3 (not checked) |
| Territories | Default: own features for most (Greenland, Puerto Rico), but French overseas departments, Svalbard, Cocos and Christmas Is. inside their sovereign. ISO view: split out | As 10m default | Fewer; small territories missing | Merged into the sovereign (Puerto Rico, Guam, US Virgin Is. in USA) | not checked |
| Disputed areas | Default: de facto control. Point-of-view files for about 30 governments plus an ISO view, **10m only** | De facto only | De facto only | US Department of State view; disputed zones as separate unnamed features | not checked |
| Stations outside every polygon | 1,784 | 2,514 | 3,018 | 1,377 | – |
| Raw size | 8.9 MB GeoJSON (ISO view) | 1.6 MB | 186 KB | 401 MB | – |
| Simplified to 2% (raw / gzip / brotli) | 245 / 80 / 55 KiB | 80 / 22 / 17 KiB | 37 / 7 / 6 KiB | 2,690 / 861 / 518 KiB | – |
| Simplified to 5% | 539 / 184 / 119 KiB | 130 / 42 / 30 KiB | 42 / 9 / 7 KiB | 6,560 / 1,982 / 1,149 KiB | – |

Sizes are GeoJSON written by mapshaper 0.8.17 with `-simplify <n>% weighted keep-shapes`
(Visvalingam, no feature dropped) and `precision=0.001` (about 100 m), keeping only the
code and name. Every simplification keeps shared borders shared (mapshaper simplifies
the topology, not each polygon), so neighbouring countries never overlap or gap.

What follows from the table:

- **GADM is out.** A static site ships the boundary file to every visitor, which is
  redistribution.
- **geoBoundaries CGAZ is usable but a poor fit.** It needs a credit, it merges
  territories into their sovereign (the 180 Puerto Rico stations would count for the
  USA), it follows one government's view of disputes, and its source file is 45 times
  larger than Natural Earth's for little gain at web scale. It does draw coastlines in more
  detail, which is why fewer stations fall outside it.
- **Natural Earth 1:110m is too coarse.** 3,018 stations fall outside its polygons and 425
  of them by more than 100 km; it has no polygon at all for many island states.
- **1:10m over 1:50m, even though the architecture note named 1:50m.** Only the 10m
  series has the ISO view (one feature per ISO code, territories split out) and the other
  point-of-view files. The 10m file simplified to 2% has slightly more vertices than the
  50m file simplified to 10% (13,900 against 11,773), and the pipeline gets the detailed
  coastline for assignment. The 50m point-of-view URLs return HTTP 403.

Natural Earth 5.1.1 (files dated May 2022) was the current release on 2026-12-03. Its terms
say "Crediting the authors is unnecessary"; [NOTICE.md](../../NOTICE.md) already credits it.

## Assigning by FIPS prefix or by coordinates

The GSOY station ID begins with a FIPS 10-4 country code. Natural Earth carries FIPS codes
(`FIPS_10`), so a FIPS-to-ISO table can be built from it, but 20 of the 198 prefixes in
the archive have no match there: Norway (`NO`, 461 stations; Natural Earth has `-99`),
Israel (`IS`, 12), the French overseas departments (`FG`, `GP`, `MB`, `RE`, `MF`), US
Pacific islands (`JQ`, `LQ`, `MQ`, `WQ`), Svalbard and Jan Mayen (`SV`, `JN`) and others.
`NT` (Netherlands Antilles) maps to two current countries. A prefix table therefore needs
hand-written entries again, the F7 problem.

Prefixes are also coarser and older than the map:

- they do not separate territories with their own ISO code: Svalbard stations are `NO`,
  Faroe `DA`, Jersey, Guernsey and the Isle of Man `UK`, Åland `FI`, Kerguelen `FR`,
  Hong Kong `CH`;
- they predate South Sudan: Juba, Wau and Malakal are `SU` (Sudan);
- a few are wrong: `BOM00026701` Baltijsk and `BOM00026706` Zheleznodorozhnyj are in the
  Kaliningrad region of Russia but carry Belarus's prefix; `KG000036953` Narynkol is a
  Kazakh village with Kyrgyzstan's prefix.

Coordinates have their own errors, which the prefix exposes (see "Coordinate errors").

### Counts on the real archive

Point in polygon against the default Natural Earth 1:10m file:

| | Stations | With `TAVG` |
|---|---|---|
| Inside a polygon | 84,431 | 31,823 |
| Outside, nearest polygon within 1 km | 974 | |
| within 5 km | 1,498 | |
| within 25 km | 1,690 | 1,047 |
| Outside by more than 25 km | 94 | 68 |

With the final boundary file and rule, 205 stations are assigned to a different country
from their FIPS prefix (119 with `TAVG`):

| Distance from the station to the prefix country | Stations | What they are |
|---|---|---|
| up to 1 km | 101 | Border precision. Examples: `ROE00100903` Drobeta-Turnu Severin (Romania, 115 `TAVG` years) lands 360 m inside Serbia; `USC00107264` Porthill, Idaho, 770 m inside Canada; `GME00127786` Rheinfelden lands in Switzerland; `TI000038954` Khorog in Afghanistan, across the Panj river. |
| 1 to 25 km | 63 | Mostly border regions with coarse coordinates (two decimals or fewer): USA/Canada, India/Nepal, Mexico/Guatemala, India/Bangladesh. |
| more than 25 km | 41 | Territories (24): 6 Svalbard (SJM), 10 Åland (ALA, 9 with Finland's prefix and an islet with Sweden's), Faroe, Jersey, Guernsey, Isle of Man, Kerguelen (ATF), Hong Kong, Grand Turk (TCA, prefix Bahamas). South Sudan: 3. Mislabelled IDs (5): 2 in Kaliningrad with Belarus's prefix, Narynkol, and Ruhnu and Sõrve (Estonia) with Latvia's prefix. Märket, the lighthouse islet Åland shares with Sweden (2, nearest polygon Swedish). Offshore and nearest to another country (6): 2 Dutch platforms nearest Britain, a German Bight station nearest the Netherlands, 3 Torres Strait islands (Australian, nearest polygon Papua New Guinea, none with `TAVG`). Coordinate errors the sign check cannot catch (2): `NOE00109840` Rygge (latitude 58.38 instead of 59.38, lands in Swedish waters) and `NOE00156940` Kruta Fjellstue II (inside Sweden). |

In every case except the last three groups the coordinates give the better answer.

### Coordinate errors

Seven stations have the longitude sign flipped. Each is more than 25 km from its prefix
country, and the point with the opposite sign lies inside it:

| Station | Published | Corrected | `TAVG` years |
|---|---|---|---|
| `SP000008416` Valencia | 39.4806, 0.3664 | -0.3664 | 86 |
| `SPE00101043` Alicante | 38.3725, 0.4942 | -0.4942 | 84 |
| `SP000007038` Torrevieja | 37.9769, 0.7106 | -0.7106 | 75 |
| `SPE00120584` Valencia Aeropuerto | 39.4867, 0.4731 | -0.4731 | 59 |
| `SPE00101035` Alicante El Altet | 38.2828, 0.5706 | -0.5706 | 57 |
| `UKE00105894` High Mowthorpe | 54.105, 0.6417 | -0.6417 | 57 |
| `UVM00065505` Dedougou (Burkina Faso) | 12.467, 3.483 | -3.483 | 0 |

The six European ones are ECA&D stations near the prime meridian. As published, the
Spanish stations lie in the Mediterranean and Dedougou lies in Niger. The same test also
"fixes" three Antarctic stations on ice shelves (flipping a longitude in Antarctica stays in
Antarctica), so Antarctica is excluded from it. `ghcnd-stations.txt` has the same signs, so
the error is upstream of GSOY (checked in version 3.35-upd-2026112918). The two Norwegian stations above have errors the sign test
cannot catch; they stay in the review list.

### Stations off the coast

Of the 1,784 stations outside every 1:10m polygon, 1,689 are within 25 km of one (median
0.8 km, 90th percentile 5.7 km, 99th percentile 21 km): coastal stations where the generalised coastline
cuts a pier, a cape or a small island. The 88 beyond 25 km (62 with `TAVG`) are:

- Dutch North Sea platforms (`NLE…`, 11 stations, the farthest 247 km out), German Bight
  stations, and the Norwegian weather ship *Mike* (66° N, 2° E);
- atolls and reefs too small for Natural Earth: Woleai, Pingelap, Ulithi and Mokil
  (Micronesia), Enewetak and Utirik (Marshall Islands), Willis Island, Lady Elliot and
  Heron Islands (Australia), St Brandon (Mauritius), Cayo Arenas and Cayo Arcas (Mexico),
  French Frigate Shoals (Hawaii), Juan Fernández (Chile);
- lighthouses and islets: Skomvær, Myken, Utö, Svenska Högarna;
- Antarctic stations on ice shelves (Little America, Ellsworth), outside Natural Earth's
  land polygon.

Their nearest country is the right one for all but the 3 Torres Strait islands and 3 North
Sea stations, and the sign check has already moved the Spanish and British stations back. That matters little: in the methodology a station contributes through its
2.5° grid box, and a box counts for a country only by the share of its area inside the
country, so a platform 150 km offshore adds nothing to the Dutch series. Assigning these
stations keeps them on the country's station list instead of losing them.

## Territories and disputed areas

### Territories

The ISO view gives every ISO 3166-1 code its own feature, including the ones Natural
Earth's default file keeps inside their sovereign: French Guiana, Guadeloupe, Martinique,
Réunion, Mayotte, Svalbard and Jan Mayen, Bouvet Island, Cocos and Christmas Islands,
Tokelau, Caribbean Netherlands, Åland. Greenland, Puerto Rico, Hong Kong, Macao, Faroe and
the US territories are separate in both files.

Stations in territories (assigned by coordinates): Puerto Rico 180 (74 with `TAVG`),
Greenland 60 (41), US Virgin Islands 50 (13), Antarctica 25 (18), Guam 17 (6), Svalbard 9
(9), Åland 8 (6), US Minor Outlying Islands 8 (8), French Southern Territories 7 (3), and
1 or 2 each in Hong Kong, Macao, French Guiana, Réunion, Faroe, Jersey, Guernsey and the
Isle of Man.

### Disputed areas

Natural Earth's ISO view leaves areas blank that ISO 3166 does not settle. Measured against
the default file, the blanks cover 583,000 km² and hold 99 stations, 14 with `TAVG`:

| Area (default file's owner) | km² | Stations |
|---|---|---|
| Jammu and Kashmir, Ladakh, Arunachal Pradesh (India) | 185,275 | 63 |
| Essequibo (Guyana) | 156,715 | 1 |
| Gilgit-Baltistan, Azad Kashmir (Pakistan) | 77,207 | 8 |
| East coast of Sabah (Malaysia) | 38,481 | 2 |
| Aksai Chin and other areas (China) | 36,325 | 1 |
| Crimea (Russia, de facto) and southern Kuril Islands (Russia) | 27,096 and 4,930 | 19 and 0 |
| Hala'ib Triangle (Egypt), Abyei (Sudan), Belize, Ilemi Triangle (Kenya), Transnistria (Moldova), Golan Heights (Israel, de facto), Korean DMZ, and smaller pieces | about 52,000 | 5 |
| Siachen Glacier, Bir Tawil, Southern Patagonian Ice Field, Spratly reefs (no owner in the default file) | 5,529 | 0 |

The ISO view also gives the Moroccan-held part of Western Sahara (177,849 km²) to Morocco
and keeps only the rest as Western Sahara (90,495 km²), as the default file does. It merges Northern Cyprus into Cyprus, Somaliland into Somalia and Kosovo into Serbia,
since ISO 3166 has no code for them (no station lies in any of the three).

Leaving the blanks would draw two thirds of Guyana and all of Kashmir and Crimea as no
country. The agreed rule fills them.

## The agreed rule

### Boundary file

Built by the pipeline from Natural Earth 5.1.1 10m files, keyed by `ISO_A3_EH`:

1. Start from `ne_10m_admin_0_countries_iso` (249 features, one per ISO 3166-1 code).
2. **Where the UN has ruled, follow it.** Crimea and Sevastopol go to Ukraine (UN General
   Assembly resolution 68/262). The Golan Heights go to Syria (Security Council resolution
   497). Western Sahara is one entry, the whole territory, taken from Natural Earth's
   `ne_10m_admin_0_countries_ukr` file (the UN lists it as a non-self-governing
   territory); Morocco loses the 177,849 km² it gains in the ISO view.
3. **Elsewhere, the administering country.** Every other blank area goes to the country
   that holds it in the default file: Kashmir split along the Line of Control, Arunachal
   Pradesh to India, Aksai Chin to China, Essequibo to Guyana, the Kurils to Russia.
4. **Areas the default file gives no ISO country:** leased areas to their sovereign
   (Guantánamo Bay to Cuba, Baikonur to Kazakhstan); Akrotiri, Dhekelia and the UN buffer
   zone to Cyprus; the Siachen Glacier to India; Brazilian Island to Brazil. Bir Tawil, the
   undemarcated strip of the Southern Patagonian Ice Field and the Spratly reefs
   (3,440 km², no stations) stay without a country and are drawn as such.

The result has 249 features and 249 distinct ISO codes. The map's copy is the same file
run through `mapshaper -simplify 2% weighted keep-shapes -o precision=0.001`, keeping
`iso3` and `name`: 13,900 vertices, 250 KiB raw, 84 KiB gzip, 57 KiB brotli. At 3% it
would be 349 / 119 / 79 KiB, at 5% 545 / 188 / 121 KiB; 2% is the proposal, to be checked
by eye when the map is built (CLIMATEDIARY-8 onwards) and raised if small countries look
wrong. The simplified file is for drawing only; assignment and grid-box weights use the
unsimplified one.

### Station rule

```mermaid
flowchart TD
  s["Station coordinates<br/>from the GSOY file"] --> ant{"FIPS prefix is<br/>Antarctica?"}
  ant -- no --> chk{"More than 25 km from<br/>its FIPS country, and the point<br/>with longitude or latitude sign<br/>flipped lies inside it?"}
  chk -- yes --> fix["Use the flipped point,<br/>flag coordinates_corrected"]
  chk -- no --> pip
  ant -- yes --> pip
  fix --> pip{"Inside a country<br/>polygon?"}
  pip -- yes --> c1["That country"]
  pip -- no --> near["Nearest polygon<br/>(geodesic distance)"]
  near --> d{"Within 25 km?"}
  d -- yes --> c2["That country"]
  d -- no --> c3["That country,<br/>flag offshore"]
  c1 & c2 & c3 --> rep["Every run: list stations whose<br/>country is more than 25 km from<br/>their FIPS country, for review"]
```

1. **Sign check.** If a station lies more than 25 km from the country of its FIPS prefix,
   or outside every polygon by more than 25 km, and flipping the sign of its longitude (or
   latitude, or both) puts it inside that country, use the flipped coordinates and set
   `coordinates_corrected` with the original values in the station table. Not applied to
   Antarctica. Today this fixes the 7 stations above.
2. **Inside a polygon:** that country (84,438 stations).
3. **Outside every polygon:** the nearest polygon by geodesic distance. Within 25 km
   (1,689 stations) that is the answer. Beyond 25 km (88 stations) it is still the answer,
   with `offshore = true`; the station counts for its country's series only through grid
   boxes that overlap the country's land, and the country page lists it as offshore.
4. **Review list.** Each run writes the stations whose assigned country is more than 25 km
   from their FIPS country (41 today) to the run report. The FIPS-to-ISO lookup for this
   check comes from Natural Earth's `FIPS_10` plus 21 entries for the prefixes it lacks
   (listed in "Assigning by FIPS prefix"); a prefix missing from it fails the run loudly
   instead of dropping stations. The prefix never assigns a country by itself.

A point exactly on a shared border takes the first matching polygon in file order.
Stations without coordinates are not
used (methodology); the archive has none.

## Decision

2026-12-03, CLIMATEDIARY-6: Dean agreed to the four parts of the rule as proposed:

- disputed areas follow the UN where it has ruled, otherwise the administering country,
  with no blank areas (rather than de facto lines everywhere, or leaving them blank);
- stations off the coast go to the nearest country, flagged offshore beyond 25 km (rather
  than no country beyond 25 km, or the FIPS prefix beyond 25 km);
- coordinate sign errors that the FIPS prefix proves are corrected automatically and
  flagged (rather than excluded, or used as published);
- every ISO 3166-1 code is its own entry, 249 in all (rather than territories merged into
  their sovereign).

The boundary file (Natural Earth 10m ISO view, simplified to 2% for the map) follows from
these and from the comparison above.

2026-12-03, CLIMATEDIARY-14: the area the default file gives Israel and the ISO view leaves
blank is not only the Golan Heights (1,212 km²) but also East Jerusalem (71 km²) and the
Latrun area (50.5 km²). Dean decided that these two go to Palestine, the UN having ruled
on them (Security Council resolutions 478 and 2334). One station is affected:
`ISE00100480` Jerusalem St. Anne.

## What this changes for other items

- **CLIMATEDIARY-14 (station inventory and country):** implement the boundary build and
  the station rule above; the station table gets `country` (ISO alpha-3), `offshore`,
  `coordinates_corrected` with the published coordinates, and `fips_prefix`. Test with
  the cases named here: Valencia (sign fix), Drobeta-Turnu Severin (border), Svalbard and
  Jersey (territories), Baltijsk (wrong prefix), a North Sea platform (offshore), Simferopol
  (Crimea to Ukraine).
- **Architecture decision 4:** the boundary source is the 1:10m ISO view built as above,
  simplified to 2%, not 1:50m. Recorded in `architecture.md`.
- **Methodology:** grid-box area shares per country use the unsimplified boundary file.
- **Zonal statistics for gridded sources** (`datasets.md`) reuse the same file.
- **The site** draws the three ownerless areas without a country, and says on the
  Methodology page that borders follow the UN where it has ruled and the administering
  country elsewhere, that this is a statement about data, not about sovereignty.
- **Countries without stations.** 49 of the 249 entries have no GSOY station at all,
  among them Nigeria, the Democratic Republic of the Congo, Ghana, Yemen, Taiwan,
  Cambodia, Haiti and Palestine. The 2023 site did not show them either. The map needs a
  "no stations" state, and a gridded source (`datasets.md`) is the only way to fill them.

## Method

Stations: one row per GSOY file (ID, name, latitude, longitude, `TAVG` years), read from
the archive in memory. Spatial work with GeoPandas 1.x and Shapely 2 (point-in-polygon with
`intersects`, nearest polygon with `sjoin_nearest`, distances on the WGS84 ellipsoid with
pyproj). Natural Earth files from `https://naciscdn.org/naturalearth/10m/cultural/`
(`ne_10m_admin_0_countries.zip`, `_iso`, `_ukr`, `_usa`, `_grc`, `_deu`, `_tlc` and
`ne_10m_admin_0_map_units.zip`), and the 50m and 110m country files.
geoBoundaries CGAZ ADM0 from
`https://github.com/wmgeolab/geoBoundaries/raw/main/releaseData/CGAZ/geoBoundariesCGAZ_ADM0.geojson`.
Simplification with mapshaper 0.8.17. The scripts were throwaway analysis run outside the
repository; CLIMATEDIARY-14 replaces them.

Other point-of-view files checked against the default file, by the stations they move:
the Greek and Ukrainian views move the 19 Crimean stations to Ukraine and one station from
the Cyprus buffer zone to Cyprus; the US view does the same and also puts 11 Georgian
stations into two separate features for Abkhazia and South Ossetia. The German, Greek and
Ukrainian views draw Western Sahara in one piece.
