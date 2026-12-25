# CO2 emissions per country

Design for CLIMATEDIARY-41: each country's yearly fossil CO2 emissions, in total and per
person, on the map and on the country pages. Why this source was picked is in
[the datasets research](../research/datasets.md). It is the first measurement that is not a
climate record: it comes from fuel statistics, not from weather stations, and the site must
not say of it what is true only of those ("What an emissions series does not have").

## The source

The [Global Carbon Project's fossil CO2 emissions dataset](https://doi.org/10.5281/zenodo.5569234)
(Andrew & Peters), the national data of the Global Carbon Budget, on Zenodo. Checked on
2026-12-24 at the 2026v11 record, [23667912](https://zenodo.org/records/23667912):

- **Licence:** CC BY 4.0, stated on the record and so for every file in it, the population
  file among them. The adapter reads the record's licence on every run and stops when it is
  another one.
- **Files:** `GCB<version>_MtCO2_flat.csv` (country, year, total and its parts, 1750–2025,
  in million tonnes of CO2) and `GCB<version>_population_flat.csv` (country, year, people).
- **What it counts:** CO2 from burning coal, oil and gas, from flaring and from making
  cement and a few other industrial products, where they are burnt or made. It leaves out
  land use such as deforestation, the fuel of international ships and aircraft, what is
  imported in goods, and other greenhouse gases.
- **Population:** the authors take it from the United Nations from 1950 on, partly from
  official statistics, and from Maddison's estimates before. The newest year or two are
  projections.

### Per person from 1950 only

The per-person value is the published total divided by the people of the population file.
It starts in 1950. Before that the record's own per-person column and its population file
disagree in 22 countries (the Netherlands' column is a thousand times too high until 1949),
and the terms of the older population estimates are not stated. From 1950 on the two agree in
every row, and the adapter stops if a later edition breaks that.

## What the stage does

```mermaid
flowchart LR
  concept["Zenodo record 5569234<br/>(always the newest edition)"] -->|"version, licence,<br/>MD5 of each file"| check{"cached copy<br/>has that MD5?"}
  check -->|yes| parse
  check -->|no| get["Download,<br/>check the MD5"] --> parse["Parse both files,<br/>check every line"]
  shapes["boundaries.geojson<br/>(assign)"] --> match
  parse --> match["Keep the codes<br/>of the boundary file"]
  match --> series["gcb_fossil_co2-country-series.parquet"]
  match --> report["gcb_fossil_co2-report.json<br/>edition, files, credit,<br/>countries without a match"]
```

`uv run climate-diary gcb-fossil-co2` runs it, after `assign`.

- **Finding the edition.** Every edition is a new record with new file names, so the adapter
  asks for the concept record, which Zenodo answers with the newest one.
- **Only when changed.** Zenodo sends no `ETag` or `Last-Modified` with these files, so the
  conditional download of the other sources does not work. The record gives each file's MD5
  instead: a cached copy with that MD5 is used as it is, and a download with another MD5 is
  refused. Zenodo sends some answers in chunks, without a length (one of three tries on
  2026-12-25), so the MD5 is also what shows that a file is complete. The report gives the
  time the record was made as the files' `last_modified`, which dates them in the manifest.
- **Parsing.** A run fails, and writes nothing, when a header differs, a line has another
  number of fields, a year is out of order or appears twice, a number is negative or is no
  number, or the two files are of different editions. An empty total is a year without data
  and gives no row.
- **Zeros.** A 0 is a value when coal, oil or gas has a number beside it (New Zealand before
  1878). Beside three blank fuels it is not: there the source fills only cement or flaring with 0
  in years it has nothing for, such as Antarctica from 2008 and India before 1858. In 2026v11 that
  is 503 rows, and they are read as years without data.
- **Two measurements:**

| Measurement | Name | Unit | Years |
|---|---|---|---|
| `co2.emissions.fossil` | Fossil CO2 emissions | million tonnes | 1750 on |
| `co2.emissions.fossil_per_person` | Fossil CO2 emissions per person | tonnes per person | 1950 on |

A country without a population (Antarctica and Christmas Island) has totals only.

### Countries without a match

The adapter keeps the codes of the boundary file, the same as every other source. The run
report lists the rest under `not_in_boundaries` (name, code, years) and the countries of the
boundary file without emissions under `without_emissions`. In 2026v11:

- **In the data, not in the boundaries:** the world, international aviation and
  international shipping, which are not countries; Kosovo, which the data counts apart from Serbia
  from 2000 on and the boundary file draws as part of it; and three entries without a code (Kuwaiti
  Oil Fires, Pacific Islands (Palau), Ryukyu Islands). None of them is added to a country.
- **In the boundaries, not in the data:** 29 small territories, such as Gibraltar, Guam and the
  Vatican. Where the data counts them within another country, the site does not say so country
  by country; they have no emissions of their own on the map.

## Published outputs

Both measurements are a source's own series (`kind` is `series`) without anomalies, as CO2
in the air and sea ice are, but of countries, so they have a map file. `map` in
`measurements.json` is now true for a measurement with station-derived series **or with an own
series of a country**. Their map file has the values, and `null` for every anomaly. No normals,
decades, trends or smoothed lines are published. Values have 3 decimals, a thousand tonnes
and a kilogram.

## What an emissions series does not have

| Not there | So the site |
|---|---|
| Weather stations | Shows no station count, and hides the map's Weather stations switch |
| A 1991–2020 normal | Offers no "Difference" view and no reference period on the map; the map and the chart show the value |
| A warming trend | Gives no trend sentence; the chart names the highest year and the latest one |
| A place in the climate record | Leaves it out of "Years covered", of "Climate records from …" and of whether a country has climate data: a country with emissions only still says that it has no climate series |
| A world series | Leaves the map's timeline plain until a country is named |

## On the map

- **View.** For these measurements the panel hides the two view choices, the reference
  period and the station switch. A visitor's choices are kept, and come back with a
  measurement that has them.
- **Colours.** A ramp of its own, gold, which no climate measurement uses: more emissions is
  neither "warmer" nor "wetter".
- **Totals on a logarithmic scale**, 1 to 10,000 million tonnes with 100 in the middle. On an even
  scale China and the United States would take all the colour and most countries
  none: the median country emits about 10 million tonnes. The legend's three numbers show it, and
  its title says "logarithmic scale".
- **Per person on an even scale**, 0 to 20 tonnes. The world's mean is under 5; a few oil
  states go past the end and take its colour.
- **The card** shows the value as its large figure, where a climate measurement shows the
  difference from the normal, and its unit below.

## On a country page

Both have a chart in a group of their own, "CO2 emissions", after the climate groups, with a note that
says what is counted and that a country's emissions do not set its own temperature: CO2 mixes
through the whole atmosphere.

A line under the note names the source and its licence, and that the values per person are
calculated by Climate Diary. The Methodology page adds that the source also gives values for the
years before a country was a state of its own, such as those of the Soviet Union.

## Before a release has them

The site is built from the newest data release. Until one holds emissions, there is no map,
no chart and no credit in the pages' source lists. The Methodology page says that they are
still to come, and the About page already credits the source. The
[scheduled refresh](refresh.md) runs the adapter with the rest of the pipeline, so the first
run after this change in which NOAA's or NSIDC's data changed publishes them. No release is
made by hand. A failure of this source stops the whole refresh, like that of any other: the live
data stays as it is and the failed run is seen. Leaving the source out instead would take the
emissions off the site. A new GCB edition alone does not start a refresh, as ERA5 does not: it comes
out once a year and is read with the next change of the others.

## Licence and credit

> Andrew, R. M. & Peters, G. P. (2026). The Global Carbon Project's fossil CO2 emissions
> dataset (2026v11) [Data set]. Zenodo. doi:10.5281/zenodo.23667912

The adapter builds this citation from the record, so it names the edition that was read. The credit is
the Global Carbon Project and says that the per-person values are calculated by Climate Diary,
since CC BY 4.0 asks that changes be named.

## Decisions

- 2026-12-24, CLIMATEDIARY-41: per person from 1950 only; no world, aviation or shipping
  series; Kosovo listed, not added to Serbia; logarithmic colours for the totals; the refresh
  publishes the first set with emissions.
