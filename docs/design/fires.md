# Fires per country

Design for CLIMATEDIARY-118: the area that burns in each country every year, how much of it is
cropland, and how long the fire season lasts; and for CLIMATEDIARY-157: the share of the country's
land that burns, on the map. Why this source was picked is in
[the datasets research](../research/datasets.md#fire). The country pages show the areas in a section of
their own ("The section"), and the world map shows the share ("On the map").

## The source

The [Global Wildfire Information System](https://gwis.jrc.ec.europa.eu/) (GWIS) of the European
Commission's Joint Research Centre publishes, with its
[country profiles](https://gwis.jrc.ec.europa.eu/apps/country.profile/downloads), the monthly
burned area of every first-level region of the world, 2002 to 2025, in hectares and split by land
cover. It comes from NASA's MODIS burned area product, MCD64A1: 500 m pixels (about 21 ha) that a
computer marked as burned from before and after images of the Terra and Aqua satellites.

Checked on 2026-12-24 in the real file (`MCD64A1_burned_area_full_dataset_2002_2025.zip`, 12.4 MB,
last changed on 2026-08-25, SHA-256 `279a356d…`):

- **Licence:** [CC BY 4.0](https://gwis.jrc.ec.europa.eu/about-gwis/data-license), with credit and
  changes named. The file has no licence text of its own.
- **Layout:** one CSV with 1,039,680 rows: 3,610 regions of 228 areas × 288 months. Every region
  has a row for every month, and no cell is empty. The smallest value above zero is 21.466 ha, one
  pixel.
- **What it misses:** much. NASA's validation found that the product [misses 72.6 % of what burned
  and that 40.2 % of what it marks had not
  burned](https://modis-fire.umd.edu/files/MODIS_C61_BA_User_Guide_1.1.pdf) when compared pixel by
  pixel with sharper images, and that it maps about half the area (−54 %), mostly because small
  fires are lost. The same guide calls burned cropland "low confidence".
- **Version:** the GWIS guide names Collection 6 of the product, which NASA replaced with
  Collection 6.1 in 2023. Which one each year of the file comes from is not stated. NASA calls the
  two consistent enough to mix for many purposes. The error rates are for Collection 6, from
  images of 2014 and 2015.

## What is published

Per country of the site and complete year:

| Measurement | Name | Unit | From |
|---|---|---|---|
| `fires.burned_area` | Area burned by fires | hectares | All land cover classes, regions and months |
| `fires.burned_area.cropland` | Cropland burned by fires | hectares | The `croplands` class, which includes mixed cropland and natural vegetation; part of the first |
| `fires.burned_share` | Share of land burned by fires | % of land | The first, divided by the country's land that the product maps ("The share of the land") |
| `fires.season_length` | Length of the fire season | months | The rule below |

Areas are whole hectares and seasons whole months. A pixel is 21 ha, so rounding never turns a
burned area into zero. The share has 6 decimals for the same reason ("The share of the land").

Not published: a **trend** (24 years are too few for a statement about the climate, and the burned
area also follows farming and the satellites' age), a **normal**, decades or anomalies (the
reference period 1991–2020 starts before the record), a **world total**, the **number of fires**
(the source for it drops small ones), and a **map** of the areas or
of the season: a total of hectares mostly tells how large a country is, and the season is missing for
every country year with little fire. Only the share of the land has a map.

### The share of the land

> The burned area of the year, divided by the area of the country's land south of 70° N, in percent.

- **The land** is the country's shape in the site's
  [boundary file](../research/boundaries.md#the-agreed-rule), measured on the WGS84 ellipsoid (`area_km2` in
  `assign/boundaries.py`). It is the shape the map draws and the one that says which country a burned
  area belongs to ("Matching the site's countries"), so for Serbia, Cyprus, Syria and Israel
  both sides of the division cover the same land. The one exception is small: land that burns in
  East Jerusalem or Latrun counts in Israel's area but not in its land, for the reason given there.
  The shapes take in lakes and rivers.
- **Only the land that the product maps.** Its tiles end at 70° N ("Zero, too little and no data"),
  and land nobody looked at cannot be called unburned. So land north of there is left out of the
  division, by one rule for every country:

  | Country | Its land south of 70° N |
  |---|---|
  | Greenland | 32 % |
  | Canada | 91 % |
  | Russia | 92 % |
  | Norway | 92 % |
  | United States | 99.5 % |
  | Finland | 99.97 % |

  Of its whole land, Greenland's share would come out three times too low. The other way to treat it, no
  value, would say that nobody looked, where its page shows the fires of 2017 and 2019. Both years are
  under 0.01 %, so the map gives them the colour of 0, and the card says "< 0.01" and which land the
  share is of. Outside these six, the tiles miss only islands of New Zealand and Fiji
  (under 0.3 % of their land), which stay in the division. The report lists the six under
  `partly_mapped`, with both areas.
- **6 decimals.** One pixel is 0.0000014 % of Russia, the largest country, and 0.000013 % of
  Libya, where a year with a single pixel occurs three times. With fewer decimals such a year would
  read 0, which means that nothing was marked. The decimals are no claim of accuracy: the site shows
  two, and "< 0.01" for anything smaller that is not 0.
- **Land that burns twice** in a year counts in each month it burns, as in the area. The highest
  share is 56 % (South Sudan). One over 100 % stops the run, since the two areas would then not be
  of the same land.

### The fire season

> The fewest months of the calendar year that together hold at least 80 % of the area that
> burned in it.

This is the rule of the source ([Archibald et al. 2013](https://doi.org/10.1073/pnas.1211466110)).
The months need not follow each other. That matters where the season runs over the New Year, as in
the Sahel: November, December, January and February count as four months, although the calendar
year holds the end of one season and the start of the next. It also means that the number is a
length only; the site must not name a first or last month from it.

The 80 % are tested on whole pixels, so no rounding decides a month.

**Only from 10,000 ha a year on.** With few fires, the number mostly says when those few happened to
burn. How few is too few was tested on the file. From the months of the 1,725 country years with
more than 100,000 ha, fires were drawn at random until they made up a small year, and its season
was compared with the full one:

| Area drawn | Within one month of the full year (fires of 100 / 300 / 600 ha on average) | Mean error in months |
|---|---|---|
| 1,000 ha | 60 / 33 / 26 % | −1.4 / −2.1 / −2.4 |
| 5,000 ha | 89 / 71 / 54 % | −0.5 / −1.0 / −1.5 |
| 10,000 ha | 96 / 84 / 71 % | −0.3 / −0.7 / −1.0 |
| 20,000 ha | 99 / 92 / 84 % | −0.2 / −0.4 / −0.7 |

On average a small year looks too short. At 10,000 ha (about 470 pixels) the mean error is a month
or less where fires are of 600 ha or smaller. It is larger where a few very large fires make up
the year (−1.6 months for fires of 1,500 ha on average, −2.1 for 3,000 ha), and no limit cures
that: a year in which most of the area burned in one month has a length of 1 however much burned.
89 country years are like that, among them Greece in 2021 (129,031 ha) and Portugal in 2025
(266,906 ha). The number is then right by its definition, and the site must word it as that
definition, "80 % of the area burned in one month", not as "the season lasted a month".

A limit of 20,000 ha would lower the error a little and take the season from 8 more countries (127
instead of 135) and 234 more country years. The lower limit is kept: 71 % of the country years with
any burned area reach it. 89 countries never do, and have no season at all.

Below the limit the season is **left out while the burned area is given**, which is how a reader of
the data tells "too little burned" from "no data". The gaps are not random: they are a country's
quiet years. So an average of the given years would describe its years with much fire only, and
the site must not show one.

## Zero, too little and no data

| In the data | Means |
|---|---|
| `fires.burned_area` is 0 | The product covers the country and marked nothing in it as burned. Small fires can still have burned |
| Burned area given, no `fires.season_length` | Less than 10,000 ha burned |
| No row for a country, or for a year | No data |

The source writes 0 also where nobody looked. NASA makes the product for a fixed set of 268 tiles
of its 10° grid (the same ones in March 2002, July 2019 and July 2025, by [NASA's
catalogue](https://cmr.earthdata.nasa.gov/search/granules.json?short_name=MCD64A1&version=061)).
Compared with the site's country shapes:

- **Svalbard and Jan Mayen** lies wholly outside them. Its 0 is not a measurement, so it gets no
  values, and the run report lists it under `not_mapped`. It is the only such area in the file.
  If the source ever gives it a value above 0, the run stops, since the tiles have then changed.
- **Greenland** is mapped only up to 70° N, a third of its area (32 %). Most of the rest is ice, and the
  mapped part holds the south and west, where its fires of 2017 and 2019 were. It keeps its
  values. So do Canada, Russia, Norway and the United States, of which only land north of 70° N is
  missing (0.5 to 10 % of the area). Finland misses 0.03 %. The share of the land is of the
  mapped part only.

35 more countries, such as Malta, Singapore and the United Arab Emirates, lie in the tiles and
have 0 in every year. It is published as what it is: nothing was marked as burned there.

What cannot be told from the file: how much of a country was seen. Pixels hidden by cloud or polar
night for a whole month are unmapped in NASA's product, as may be the land of atolls such as
Tokelau and Tuvalu, which is smaller than a pixel or two across; both count as not burned here.
The source draws the unmapped share in its charts but does not give it in the file.

## Unfinished years

A year is published only when all of it is there. The adapter leaves the newest year out, and
lists it under `unfinished_years` in the report, when a month of it

- has no rows, or
- burned less, all over the world, than half of the lowest value of that calendar month in the
  years before. That catches months to come filled in with 0, and months processed for a part
  of the world. In the file no month fell below 75 % of the lowest one before it.

A month missing from an earlier year, or 0 there all over the world, means a broken file and stops
the run.

The current year is not filled in from GWIS's weekly figures: they come from another method and
differ from the yearly file (for Greece in 2025, 42,189 against 49,565 ha).

## The satellites

The product uses both Terra and Aqua, and neither is steady over the record:

- **The first half of 2002 has Terra alone;** Aqua was launched in May 2002. The world's total of
  those months (134 million ha) is within the range of the later years (114 to 161), so 2002 is
  published.
- **Aqua lost two weeks in August 2020.** NASA [expects no significant
  loss](https://modis-fire.umd.edu/files/MODIS_C61_BA_User_Guide_1.1.pdf) in the product, since
  Terra went on. 2020 is published.
- **Terra's orbit drifted** at the end of its life, as NASA says in the notice below. Neither the
  source nor NASA's guide says what that does to the burned area. It is one more reason for
  publishing no trend.
- **Terra was due to stop on [1 December
  2026](https://science.nasa.gov/blogs/science-news/2026/11/17/nasas-terra-mission-to-end/).**
  What the source will do after that is not known. The adapter therefore publishes **no year after
  2025**, even if a file holds it, and lists such years under `held_back_years`. Raising the limit
  (`LAST_YEAR`) is a decision to take once GWIS says how later years are made; if they come from
  another satellite, they are another series and are not joined to this one.

The VIIRS file beside this one starts in 2013 and gives other totals. It is not used to extend or
fill this one.

## Matching the site's countries

The source names areas by the codes of GADM 3.6, which are ISO 3166-1 alpha-3 codes except for
three. A burned area is a sum over land, so parts can be added. Each area goes to the country that
the site's [boundary file](../research/boundaries.md#the-agreed-rule) draws its land in, which is
also the land its temperatures are averaged over:

| In the source | Added to | Why |
|---|---|---|
| `XKO` Kosovo | Serbia | The boundary file follows ISO 3166-1, which has no code for it |
| `XNC` Northern Cyprus | Cyprus | The same |
| `XAD` Akrotiri and Dhekelia | Cyprus | The same |
| The region Golan of `ISR` | Syria | Security Council resolution 497, which the boundary file follows. It is a region of its own in the source, and holds 46 % of what the source counts as burned in Israel |

Months are added before the season is worked out. The site names the parts wherever it shows a
value of these four countries (CLIMATEDIARY-122), and the report lists them under `moved`. This
differs from the [CO2 emissions](co2-emissions.md), where Kosovo is left out: those are the
accounts of a state, these are what burned on the land the map shows.

Any other code that the boundary file lacks, should its countries change, gets no values and is
listed with its burned area under `not_in_boundaries`. There is none today. 24 countries of the
boundary file are not in the source, among them Antarctica, the Maldives, Monaco and Kiribati.
They have no data, not 0, and are listed under `without_values`.

Where the two sources draw a border differently inside a region, the source's line stands. Crimea
is in Ukraine in both, and Kashmir is divided the same way. East Jerusalem and Latrun, which the
site draws in Palestine, are inside regions of Israel in the source and stay there. No GADM shape
is downloaded, used or published; its licence forbids passing them on.

## What the stage does

```mermaid
flowchart LR
  zip["GWIS zip<br/>(address names 2002–2025)"] -->|"If-None-Match,<br/>If-Modified-Since"| check{"changed?"}
  check -->|no| cached["cached copy"] --> parse
  check -->|yes| get["Download"] --> parse["Parse,<br/>check every row"]
  parse --> years["Leave out unfinished years<br/>and those after 2025"]
  shapes["boundaries.geojson<br/>(assign)"] --> match
  years --> match["Match areas,<br/>move the four parts"]
  match --> series["gwis_burned_area-country-series.parquet"]
  match --> report["gwis_burned_area-report.json"]
```

`uv run climate-diary gwis-burned-area` runs it, after `assign`.

- **Only when changed.** The server sends `ETag` and `Last-Modified`, so an unchanged file is not
  downloaded again.
- **The address holds the years.** The files of earlier editions (2002–2022 to 2002–2024) are
  still at their own addresses, so this one is expected to stay. A new edition is taken by
  changing the address by hand, together with the decision on later years above. If the file
  disappears the run fails, as for every other source, and the live data stays.
- **Checks.** The run stops, and writes nothing, when the zip does not hold exactly the one
  expected file or that file is far larger than expected; when the header differs or a row does
  not parse; when a region has a month twice or lacks one that other regions have; when a region
  belongs to two areas; when the file does not have the 228 areas and 3,610 regions of today,
  which a dropped region or a newer edition of GADM would change; or when a value is negative, no
  number, or above zero but less than a pixel, which would mean another unit.
- **The report** gives the edition (its years), address, `ETag`, size and SHA-256 of the file,
  licence, credit, citation, the season rule, and the lists named above.

## Published outputs

The four are a source's own series of countries (`kind` is `series`), without anomalies. They are
in the country series table, in `measurements.json`, `countries.json` and `series/<CODE>.json`.
The units `hectares` and `months` have no decimals, `% of land` has 6.

`fires.burned_share` has a map file, `map/fires.burned_share.json`, with values and no anomalies (18 kB
gzipped), as the [CO2 emissions](co2-emissions.md) have. For the other three `map` is `false` in
the published `measurements.json` and there is no map file: the pipeline's own `measurements.json`
says `"map": false` for them.

The [scheduled refresh](refresh.md) runs the adapter with the rest of the pipeline. A new file from
GWIS does not start a refresh; it is read with the next change of the others, like ERA5 and the
CO2 emissions.

## On the map

CLIMATEDIARY-157: the picker lists `fires.burned_share` under Fires, and the other three there as
"(no map)". The map shows values only, as for the
[CO2 emissions](co2-emissions.md#on-the-map): no "Difference" view, reference period or station
switch. The timeline runs over the record's years.

- **A logarithmic scale, 0.01 to 100 % of the land**, with 1 % in the middle, so that each of its five
  colours stands for ten times the share of the one before. It was chosen from the 5,376 values
  of 2002 to 2025. 1,641 of them (31 %) are 0. The others run from 0.00001 to 56 %, with a median of
  0.41 %, and spread over the scale like this:

  | Share of the land | Country years above 0 |
  |---|---|
  | Under 0.01 % | 10 % |
  | 0.01 to 0.1 % | 19 % |
  | 0.1 to 1 % | 32 % |
  | 1 to 10 % | 27 % |
  | Over 10 % | 12 % |

  On an even scale to 50 %, nine in ten would share the lowest fifth of the colours, and Greece's worst
  year (2007, 2.4 %) would look like one without fire. Ending the scale at 10 % would give one
  colour to the savanna countries, which burn 10 to 56 %. The top end is all of the land, so
  the legend has no "≥" there.
- **Magenta**, a ramp of its own: more fire is neither "warmer" nor "wetter". Orange would be the
  obvious colour, but the values of the temperature measurements have it, red and blue are the
  temperature differences, brown and green precipitation and gold the emissions. A test keeps the
  ramp's inner colours apart from every other ramp. To a colour-blind eye magenta is closer to
  the blues of the temperature map; there the picker, the legend's title and the large name over the
  year tell the maps apart. The bars of the country page's section have the same colour.
- **0 is the lowest colour, no data is the hatch.** 0 shares its colour with shares up to 0.01 %, and
  the card tells them apart: "0" or "< 0.01". The lowest colour is light enough to stand out from
  the hatch for every kind of colour vision (a test checks it).
- **The card** shows the share as its large figure and the unit below. For Serbia, Cyprus, Syria and
  Israel it names the parts, as the country page does, and for Greenland the land the share is of.
- **The note** in the panel, where other measurements have the year's sentence, says that the record starts
  in 2002, misses many small fires and takes in fires of every kind, on farmland too, what 0 means,
  and that land north of 70° N is not counted. It credits GWIS with its licence.

A release from before the share has no map file for it: the picker then does not list it, and the
map has no note.

## The section

CLIMATEDIARY-122: a country page has a **Fires** section after its charts, linked from the
section bar. Regions and the world have none, since no total of theirs is published. A set
without fire values gives no section at all, so the site builds from older releases as before.

```mermaid
flowchart LR
  series["series/&lt;code&gt;.json"] --> model["lib/fires/section.ts<br/>pick and sort"]
  model --> chart["lib/charts/fires.ts<br/>SVG at build time, two sizes"]
  model --> words["Sentences<br/>messages/(language)/fires.ts"]
  chart --> page["components/Fires.astro"]
  words --> page
```

From the top:

- What the values are, their first and last year, and that they take in fires of every kind.
- The added or missing parts, for Serbia, Cyprus, Syria and Israel, and for Greenland that the
  product stops at 70° N.
- **The chart:** a bar a year, its cropland part solid inside it. A year with none recorded is a
  ring on the axis; a year without data is a shaded column. A country with nothing recorded has a
  low drawing with rings only. The readout for pointer and keyboard is the other charts'.
- **The worst years** in a sentence: the three with the most area burned, with those tied with the
  third up to five in all; where more tie, only those above it, and where all the top ones tie,
  their number. With three years of burning or fewer, it names them as the only ones. With none,
  it says that none was recorded and that small fires can still have burned.
- **The months:** the latest year's season as the rule words it ("80 % of the area burned in 3
  months of the year, which need not follow each other"), or that too little burned to say. No
  average, and no first or last month.
- **The table:** each year's area, cropland part and months, the last only where the set publishes
  the season length.
- **What the record cannot say,** in view and not folded away: it starts in 2002, is too short to
  show a climate trend and misses small fires above all; it ends in the last year published, and a
  year is added only once all of it is in; cropland is the least certain part. The pipeline leaves
  unfinished years out, so the site has none to mark.
- The credit, with links to the source, its licence and the full credit on the About page.

A country the source gives no values of has a short section that says this is missing data, not a
record of no fires.

Fires are no climate record, so they are left out of the latest values, the climate charts, the
years a page covers and the reference period. The series CSV holds them, the share of
the land included, which the page itself does not show.

Every sentence of the section is in the message files (`messages/<locale>/fires.ts`,
[translations](translations.md)). The site works out only which years had the most; every number is the
pipeline's.

## Licence and credit

> European Commission, Joint Research Centre (2026). GWIS Country Profile: MODIS Global Monthly
> Burned Area, 2002–2025 [Data set]. Global Wildfire Information System.

> Giglio, L., Boschetti, L., Roy, D. P., Humber, M. L. & Justice, C. O. (2018). The Collection 6
> MODIS burned area mapping algorithm and product. Remote Sensing of Environment 217, 72–85.
> [doi:10.1016/j.rse.2018.08.005](https://doi.org/10.1016/j.rse.2018.08.005)

The credit names GWIS and the Joint Research Centre and says that Climate Diary added up the
regions and months and worked out the share of the land and the season.

## Decisions

- 2026-12-25, CLIMATEDIARY-157: one map, of the share
  of the land; the share of the land south of 70° N for every country, Greenland included; a
  logarithmic magenta scale.
- 2026-12-24, CLIMATEDIARY-118, taken under Dean's delegation of that day and open to change: the
  season rule of the source on calendar years; none below 10,000 ha; no year after 2025; Svalbard
  and Jan Mayen without data; Kosovo, Northern Cyprus, the British bases and the Golan added to
  the countries the map draws them in; no trend, world total or map.