# The removed `geoDataCleaner/` script

`geoDataCleaner/cleaner.py`, removed on 2026-12-03 (CLIMATEDIARY-10), read a
country-boundary GeoJSON (`geoData.json`, 177 admin-0 features with 168 properties
each), kept each feature's type and geometry and only the `NAME` and `ISO_A2`
properties, printed the names of countries whose `ISO_A2` was `-99` (Norway, France, N. Cyprus, Somaliland,
Kosovo) and wrote the result to `output.json`.

The 2023 map data in `diary/src/utils/geoData.js`, removed with the 2023 stack, kept
the same two properties for 175 of those countries. Unlike the source, it gave Norway,
France and N. Cyprus the codes `NO`, `FR` and `CY`, and it left out Somaliland and
Kosovo; the script did not make those changes. The script and its input are in the git history, for
example at commit `65477f4`.
