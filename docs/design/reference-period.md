# Reference period

Design for CLIMATEDIARY-100. Readers can choose the period the map and the country pages
compare against: 1991–2020 (the default, the current WMO standard normal), two older
standard periods, or any start and end year. The pipeline still publishes everything
against 1991–2020 ([methodology](methodology.md#station-normals-and-anomalies)); the
browser moves each series' zero line to the chosen period with documented arithmetic on
those published numbers, and never shows a number it could not trace to them.

## Method

The published anomaly of a series in year _y_ is `a(y)`: a difference from the series'
fitted 1991–2020 normal (°C, days, °C days), or a share of it (`% of normal`, the two
precipitation measurements). For a chosen period _P_ of _n_ years:

1. Take the years of _P_ in which the series has an anomaly. If they are fewer than
   70 % of _n_ (rounded up: 21 of 30, 14 of 20), the series has **no reference for
   these years** and nothing of it is shown against _P_.
2. `m` = the mean of `a(y)` over those years.
3. Re-based anomaly:
   - a difference: `a′(y) = a(y) − m`;
   - a share of the normal: `a′(y) = 100 × a(y) / m`, so _P_'s mean is 100 again.

Both are exact: the published anomalies already share one normal per series, so moving
that normal moves every year by the same amount (or factor). Within one series, ranks of
years, trends of differences and every value (°C, mm, days) stay as they are; only the
zero line, and with it each year's sign and colour, moves. Countries are re-based one by
one, each on its own mean, as the pipeline does for 1991–2020.

What follows from the two formulas:

| Published number                        | Difference                    | Share of the normal |
| --------------------------------------- | ----------------------------- | ------------------- |
| Yearly anomaly, 95 % range, decade mean | − m                           | × 100 / m           |
| Change against the decade before        | unchanged                     | × 100 / m           |
| Trend per decade and its interval       | unchanged                     | × 100 / m           |
| Trend line's position (`mean_anomaly`)  | − m                           | × 100 / m           |
| Value (°C, mm, days) and normal         | unchanged                     | unchanged           |
| 30-year normal entries (1961–1990, …)   | anomaly − m, change unchanged | not published       |

- **1991–2020 is the identity.** The default period is not computed: the browser shows
  the published numbers as they are, so nothing changes for a reader who does not choose.
- **Rounding.** Published anomalies are rounded, so `m` is the mean of rounded numbers
  and can differ from the pipeline's own mean over _P_ by half the last published digit
  of a year. The pipeline publishes one such mean, the anomaly of each series' 1961–1990
  normal entry (`normals`, 21 of 30 years, rounded to the measurement's decimals), which
  the unit tests use as the second period: in data version 2026.12.03.1 the two agree
  within that entry's rounding for all 847 entries.
- **Each line on its own mean.** A comparison line on a chart (ERA5 next to the weather
  stations) is re-based on its own mean over _P_, as the pipeline re-zeroes it on its own
  1991–2020 mean. A line without a reference is left out of the chart, and its caption
  says why.
- **ERA5 headline series** (countries without a station series) follow the same rules.
- **The world's series** (`WLD`, the timeline track with no country named) follows too.
- **Values never change.** The map's value view and every value column stay as
  published; only the words "against …" next to them follow the period.
- **The 70 % rule** matches the pipeline's rule for a 30-year normal (21 of 30 years,
  `normals` in the series files) and the decade rule (7 of 10).
- **Downloads stay against 1991–2020.** The CSV files, the release assets and the
  warming stripes files (SVG, PNG, embed snippet) are files of the release; the country
  page says so when another period is chosen. Each download carries the 1991–2020 normal, from
  which a user can move to any period ([methodology](methodology.md)).
- **Scales do not move.** The map's colour domains, the stripes' 2 °C reach and the chart
  axes' rules are the same for every period; the scale is centred on the chosen period's
  zero (or 100).

## Periods

- **Presets:** 1991–2020 (the default, labelled "WMO standard"), 1961–1990 (the previous
  WMO standard, and the IPCC's long-time base) and 1951–1980 (GISTEMP's base).
- **Custom:** a start and an end year, both whole years from 1850 to the last year of the
  data. A period must be **at least 20 years**: a shorter one is refused with "Choose at
  least 20 years: 19 years are too short for a stable reference." and nothing changes.
  The years must also be in order; reversed years are swapped, not refused.
- **Words:** every label names the period: "Difference from 1971–2000 (°C)", "Share of
  the 1971–2000 normal (%)", "+0.8 °C against 1971–2000", "warmer than their 1971–2000
  mean". The default keeps today's words.

## In the address

- `ref=1961-1990` on the map (`?m=…&ref=…`) and on a country page
  (`/country/ken/?ref=1961-1990`); the default leaves the address unchanged.
- An address with a period that breaks the rules (shorter than 20 years, out of bounds,
  not two years) opens the default.
- Links between the two keep the period: the map's link to a country page, the country
  page's "Show on the map" links. Other links (header search, list of countries) do not
  carry it.
- `readMapState` and `writeMapState` (`src/lib/map-state.ts`) read and write it with the
  rest of the map state; `src/lib/reference.ts` parses and formats it on its own for the
  country pages.

## Where the control sits

The night globe design ([visual-design](visual-design.md)) keeps the map's controls in the
panel (desktop) or the bottom sheet (phone). The period goes there, as one more row under
the view switch "Difference from … / Value":

```mermaid
flowchart TB
  picker["Measurement"] --> view["View: Difference from 1991–2020 · Value"]
  view --> ref["Compared with: [1991–2020 · WMO standard ▾]"]
  ref -->|Custom period| custom["From [1971] to [2000] · Apply<br/>message when refused"]
  ref --> sentence["Year sentence"]
```

- A `select` labelled "Compared with" lists the three presets and "Custom period…".
  Choosing a preset applies it at once. Choosing "Custom period…" shows two number
  fields (from, to) and an Apply button; Enter applies too. A refused period leaves the
  map as it was and says why under the fields (`role="alert"`).
- On a phone the row sits in the bottom sheet with the rest; the fields are
  `inputmode="numeric"`.
- A measurement is re-based when it is chosen; its map file is already in the browser, so
  re-basing is one pass over its arrays (about 250 countries × 270 years).

On a country page, a line under the fact tiles says "Compared with 1991–2020 (WMO
standard)" with the same control, so a reader who arrived with `?ref=` can see the period
and go back. Choosing there changes the page's address (`history.replaceState`) and the
page in place.

## What follows the period

On the map (`src/pages/[...lang]/index.astro`, `src/islands/world-map.ts`):

- the countries' colours, from the re-based anomalies of the measurement's map file;
  a country without a reference is drawn with the "no records" hatch and its card and
  tooltip say "No reference for 1971–2000";
- the legend's title;
- the view switch's label;
- the year sentence, counted in the browser from the re-based file (for the default,
  the counts made at build time);
- the timeline's stripes, for a named country and for the world;
- the country card and tooltip ("+0.8 °C against 1971–2000").

On a country page (`src/pages/[...lang]/country/[slug].astro`), when a period other than the
default is in the address, a script fetches the page's data file
(`/files/<version>/page/<code>.json`: the country's series entries and the measurement
and source details the charts need) and redraws in place:

- each chart, with the same model (`chartModel`) on the re-based entry, drawn with the
  same Observable Plot code in the browser. Plot is loaded only then (a dynamic import),
  so the default page keeps no chart script but the readout. This amends architecture
  decision 5 for this one case;
- each chart's axis words, finding, "How this is made" lines and tables;
- the warming stripes (at the top and in their section), drawn from the re-based
  anomalies with the same colours, as an SVG in the page;
- the fact tile of the latest year (above or below the period's mean); the trend tile
  stays as it is, since neither a trend of a difference nor the change between two
  published normals depends on the period;
- the "Latest values" table's "Against …" column.

A series without a reference shows "No reference for 1971–2000: fewer than 21 of its 30
years have values." in place of its chart's drawing, in its latest-values row and, for
mean temperature, in place of the stripes.

Projections stay against 1991–2020: they are changes from the models' own 1991–2020
climate, published as such by the World Bank portal. When another period is chosen, one
line under the control says that the CSV files, the warming stripes files and the
projections stay against 1991–2020.

## Tests

- Unit (`tests/reference.test.ts`): parsing and writing `ref`; the 20-year and 70 %
  rules; the identity for 1991–2020 on real series files; for 1961–1990, each series'
  re-based mean equals 0 and its shift equals the pipeline's 1961–1990 `normals`
  anomaly within its rounding; the share-of-normal formula; the map state with `ref`.
- End to end (`tests/e2e/reference-period.spec.ts`, desktop and phone): choosing a
  preset changes the legend and the address; a custom period of 15 years is refused
  with the message; a custom period of 30 years applies and survives a reload; a country
  page opened with `?ref=` names the period and redraws a chart.
