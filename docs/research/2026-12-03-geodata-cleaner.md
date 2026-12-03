# The removed `geoDataCleaner/` script

`geoDataCleaner/cleaner.py`, removed on 2026-12-03 (CLIMATEDIARY-10), read a
country-boundary GeoJSON (`geoData.json`, 177 admin-0 features with 168 properties
each), kept only the geometry and the `NAME` and `ISO_A2` properties, printed the
names of countries whose `ISO_A2` was `-99` (Norway, France, N. Cyprus, Somaliland,
Kosovo) and wrote the result to `output.json`.

The legacy map data in `diary/src/utils/geoData.js` has the same two properties for
175 of those countries: Norway, France and N. Cyprus carry the codes `NO`, `FR` and
`CY`, and Somaliland and Kosovo are absent. The script did not make those last
changes. Both removed files are in the git history up to commit `65477f4`.
