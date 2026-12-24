# Stations on the map and on country pages

Design for CLIMATEDIARY-35: the weather stations behind each country, as points on the
[world map](world-map.md) and as a list on each [country page](country-pages.md), each with
its name, elevation, years with data and its value for the chosen year and measurement.

## Data

Before this item the published set held stations only in the inventory table and the
station-years tables (3 MB and 83 MB), which a browser cannot read in parts. So the
publish stage writes station files for the site (`publish/stations.py`). They are cut so that
a visitor loads the stations of one country and the values of one measurement at a time.

| File | Holds |
|---|---|
| `station-counts/<measurement>.json` | For every country: how many stations ever measured it, and how many did in each year. One small file per mapped measurement; the map's low zooms need nothing else |
| `stations/<CODE>.json` | The country's stations: ID, name, place, elevation, years with data, and which measurements each has; and, per measurement, the source and the value files there are |
| `stations/<CODE>/<measurement>/<first year>.json` | The values of those stations for a run of years |

- **Which stations.** Every station the inventory assigns to the country, once, by its ID.
  A station that both sources have takes its name and place from GSOY.
- **Which values.** Only values the quality rules kept (`used`), of measurements with a map.
  A value the rules dropped counts as no value. They are the station's own values rounded
  as everywhere ([published outputs](published-outputs.md), "Rounding").
- **Which source.** The station source of the country's own series (`series_source`:
  GHCN-Monthly, adjusted, for most mean temperatures, else GSOY), so the stations are those
  behind the number the country shows. Where ERA5 is the headline, the station source it
  stands in for.
- **Years with data.** The first and last year with a used value of any measurement and
  the number of such years.
- **Years in one file.** All years where that is at most 60,000 values, else decades
  (1991–2000), else runs of five years. On the GSOY archive of 2026-11-28 only nine
  countries are cut, and the largest file is about 215 KB gzipped. The station list of the
  United States is the largest of its kind, about 800 KB gzipped; 191 of the 201 are under
  20 KB. In all about 4,200 files and 167 MB, of the host's 20,000 files.
- **No data version inside.** Other files name their version. These do not, so that a
  release that changes nothing in a country gives the same bytes, and the host uploads
  only the files that changed. The manifest ties each file to its set by SHA-256.

### Restricted values

A value file holds all stations of a country for one measurement, so it follows the rule of
the other site files ([published outputs](published-outputs.md), "Restricted values"): with
one restricted value in it, it lists the source in `restricted`, carries the restricted
licences and goes to `site-data-restricted.zip`. It also names the stations whose values are
restricted (`restricted`), and the map and the list say "Not for commercial use" with each of
those values. The station lists and counts hold names, places and years, no values, like
the `<source>-stations` tables, and are free.

### Sets without station files

The files are optional and `schema_version` stays 1. A set without them builds the site
without the map's switch and without the list; the country page then gives only the count,
as before.

## On the map

A checkbox "Weather stations" in the panel, off by default, `stations=1` in the URL. The
layer's code is a chunk of its own (`islands/station-layer.ts`), loaded with the counts file
when the switch is first turned on.

- **Points.** A station that has measured the chosen measurement in any year is a point:
  filled when it has a value in the chosen year, a hollow ring when it has none, so the two
  differ in shape as well as in colour. Stations that never measured it are left out: nine
  in ten Australian stations only measure rain.
- **Groups.** Points near each other are drawn as one circle with their number, darker the
  fewer of them have a value that year. Below zoom 4 each country is one point that already
  stands for all its stations, from the counts file. From zoom 4 the countries in view are
  loaded and split into their stations; until a country's files are there it stays one point,
  and back below zoom 4 it is one again.
  MapLibre does the grouping, on the sums of both kinds.
- **Zoom.** With the layer on the map zooms two steps further (to 9), to part near stations.
- **Mouse.** Hovering a station shows the card: its name, the measurement and year, the
  value, and its elevation and years with data. A click opens the country's page at its
  station list. A click on a group zooms in to it.
- **Touch.** A tap shows the card, a second tap opens the page; a tap on a group zooms in.
- **Keyboard.** The map selects what is at its centre. With the layer on that is the station
  or group nearest the centre, within 72 pixels (an arrow key moves the map 100), else the
  country. The card and the live region say the same words; Enter zooms in on a group and
  opens the page for a station. The list on the country page is the full keyboard way in.
- **Playing.** The next year is drawn from the loaded files. When a new run of years is
  needed, the points keep the year before until it arrives, and a card says so: a station's
  names the year its value is of, a group's that the values are loading.
- **Another measurement.** The points go until its counts are there, so no value stands under
  another measurement's name. The country page's list likewise keeps the heading of the
  values it shows until the new ones arrive.
- **Failure.** A country whose files do not load stays one point, whose card says so; the
  next move of the map tries again. If the layer itself does not load the switch goes back
  to off and the panel says so.

## On the country page

A section "Weather stations" for every country with stations, also those without enough data
for a series (CLIMATEDIARY-66). The page gives the count; a button loads the list, so nothing
is fetched for a reader who does not ask, and a link to `#stations` opens it at once. Then
(`islands/station-list.ts`):

- the measurement, the year and a name filter;
- a sentence: how many of the stations that measure it have a value that year;
- a table: station, elevation, years with data, value; those with a value first, then by
  name, 50 at a time with "Show more".

Without scripts the section links the stations table of the release.

## Tests

- Pipeline: the station files of the fixture set against their schemas, the source chosen,
  dropped values left out, restricted files and stations marked, the cut into runs of years.
- Web: reading values, words and points (`lib/stations.ts`) in unit tests; the switch, a
  station's card and the list in the end-to-end tests, on the sample set's made-up stations.

## Decisions

- 2026-12-23, CLIMATEDIARY-35: one point per country at low zoom from a counts file rather
  than all 86,000 stations; values cut by country, measurement and years.
