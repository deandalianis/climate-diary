# Weather in your lifetime

Design for CLIMATEDIARY-116, with towns added in CLIMATEDIARY-121 ("[Towns](#towns)"). A
reader chooses the year they were born and a country, or a town in it, and reads in plain
sentences how hot days, frost days and rain there have changed since: their first ten years
of life against the latest ten. The pipeline works out every number; the
page picks the rows of the chosen birth year and puts them into words.

## What is compared

| | Measurement | Said on the page |
|---|---|---|
| Hot days | `days.max_at_least_32.2c` | days that reached 32.2 °C (90 °F) or more |
| Frost days | `days.min_at_most_0c` | days that fell to 0 °C (32 °F) or less |
| Rain | `precipitation.total` | rain in a year, with melted snow, in mm |

For a birth year _b_:

- **The first ten years**: _b_ to _b_ + 9, the birth year included.
- **The latest ten years**: _Y_ − 9 to _Y_. _Y_ is the last year shown in any country for the
  measurement, the end of its "since 1971" trends ([country trends](country-trends.md)):
  2016–2025 in data version 2026.12.03.1. It is the same for every country, so a record that
  ended long ago has no latest side. One that ended lately can still have one: Greece's hot
  days stop in 2022 and fill 7 of the ten years. The page then says "values for 2016–2022
  only", on either side, wherever the first or last year of a side has no value. _Y_ belongs
  to the measurement, so each card gives its own years.

Each side is the mean of the country's shown yearly values
([when a country-year is shown](methodology.md#when-a-country-year-is-shown)).

Why these years:

- **From birth on, not around it.** Years centred on birth would be half years the reader
  did not live through, and the page speaks of their lifetime.
- **Ten years, not one.** One year is mostly chance: Greece's hot days swing by ten or more
  from one year to the next. Ten years is the decade the methodology already averages over.
  Thirty, the length of a climate normal, would leave out everyone under 60, since the two
  sides must not overlap; twenty would leave out everyone under 40.
- **No choice made after seeing the result.** Both sides follow from the birth year and the
  data alone, so neither can be picked because it looks striking.

### Which birth years

- From 1900 to the last year of the data; anything else is refused in words.
- The two sides must not share a year, so a comparison needs _b_ ≤ _Y_ − 19 (2006 now).
  Someone born later is told that their first ten years and the latest ten overlap, and
  which birth years can be compared.

## Fewest years with values

**Each side needs values in at least 7 of its 10 years**, the methodology's rule for a
decade. With fewer, there is a sentence in place of the number, saying which side is short,
how many of its years have values and, where some birth years of that country can be
compared, which. Years without a value are left out, never filled. A country that has no
series of a measurement says why: no baseline in 1991–2020, or fewer than 30 shown years. One
where the threshold is never reached says in how many years with records that holds, as they
can be few.

When _Y_ moves on a year and a country's new values are late, its latest side can fall to 6
years and every comparison of that measurement with it. The publish step therefore names the
countries whose latest side is too short in its report.

## When a change may be chance

A few warm years by luck can move a ten-year mean. So each change has a **95 % interval**,
and the words follow it, as they do for trends:

| Interval of the change | Words |
|---|---|
| Above zero | "More hot days" and the change with its interval |
| Below zero | "Fewer hot days", the same way |
| Includes zero | "No clear change in hot days": the two means, that a difference this size can come from the ordinary ups and downs between years, and that the real change could be anywhere in the interval |
| Both means under 1 day a year | "Hot days are rare here", the two means, no change and no interval: differences this small mean little, and the test could seldom detect them |

"No clear change" does not say that nothing changed, and the page says that too. With a
yearly spread of 8 days, a true rise of 10.8 is called clear in about 78 % of cases with ten
years a side, and in 51 to 66 % with seven. The rule for rare days is for the two day counts
only.

The interval, for the shown values of the two sides:

1. **Persistence.** Neighbouring years resemble each other, which makes ten years worth
   fewer than ten independent ones. _r_ is the lag-1 autocorrelation of the residuals of a
   straight line through the country's whole shown record, by the trends' own code
   (`lag1_autocorrelation`; a negative _r_ counts as 0). Ten values are too few to estimate
   it from the sides themselves.
2. **Each side.** With _n_ shown years, _f_ = (1 / _n_) Σᵢ Σⱼ _r_^|yearᵢ − yearⱼ| is how much
   persistence inflates the variance of their mean, gaps taken into account. The variance of
   a year is the sum of squares about the side's mean divided by (_n_ − _f_), which is
   unbiased under persistence; that of the mean is this times _f_ / _n_, and the side counts as
   _n_ / _f_ years.
3. **The change** has the two variances added, and Student's _t_ with Welch–Satterthwaite
   degrees of freedom from the two effective counts less one (each at least 0.5, the total at
   least 1). The sides keep separate variances because counts vary more where they are
   higher. Where neither side varies at all, the interval is the change itself, with no width.

The covariance between the sides is left out, which makes the interval slightly too wide
where they are close in time (their means correlate by 0.02 at _r_ = 0.2 and 0.11 at 0.6 for
neighbouring decades).

With _r_ = 0 this is Welch's test. On made-up series without any change, the interval held
zero in about 94 to 98 % of runs on 60-year records, for _r_ from 0 to 0.6, ten or seven
years a side, normal or skewed values. Welch's test without step 1 held it in 81 % at
_r_ = 0.4 and 66 % at 0.6. It holds less on short, persistent records (30 years: 91 to 95 % at
_r_ = 0.4, 89 to 94 % at 0.6; 3 of the 139 series have under 40 years) and where one side
varies several times more than the other and is strongly skewed (87 to 90 %). Real hot-day
years drawn at random gave 95 to 98 %. Most countries' _r_ is 0 to 0.3; about a quarter of the
hot-day series are above that, and three above 0.6.

### What the interval does not cover

The page's "How this is worked out" says these:

- It is about year-to-year chance only. Station moves, new instruments and stations that
  open or close are not in it ([methodology](methodology.md#what-we-do-not-do-and-say-so)).
- Each value is an average over the areas that have stations, and the stations behind the two
  sides can differ. A short line next to the results says it too: "An average over the
  country's weather stations; your town may differ."
- A yearly count or total can miss up to 60 days, and nothing is added for them, so it can be
  low. If one period has more gaps than the other, that alone makes a difference.
- Three measurements are tested at once. Even if nothing had changed, up to about one page in
  seven would call at least one of them clear, and trying more years or countries adds
  chances.
- It uses twenty years of the record. A trend uses them all, so the country page can show a
  clear trend where this page finds no clear change: they answer different questions, so they
  can differ.
- It says that something changed, not why.

## Where the numbers are computed

**In the pipeline**, for every birth year, when the output set is written
(`publish/lifetime.py`, its constants in `publish/lifetime.json`). The browser's re-basing
of anomalies ([reference period](reference-period.md)) is allowed because a reader can
choose any of thousands of periods. Here the choices are few, about a hundred birth years,
so nothing needs an exception to the architecture's rule that the site only displays the
pipeline's numbers, the interval has one implementation, and anyone can download the result.

It works from the rounded country series the set publishes, so each number can be checked
against the downloads. The means and interval ends are rounded as the measurement's values
are; the change is the difference of the two rounded means, so the sentence always adds up;
and the verdict is read from the rounded interval, so words and numbers cannot disagree.
"Rare" is read from the rounded means. Rounding is half to even, as in the rest of the
[published outputs](published-outputs.md).

### `lifetime/<CODE>.json`

One for each country with a shown series of at least one of the three
(`lifetime.schema.json`), restricted where the series it is made from is
([published outputs](published-outputs.md#restricted-values)). `measurements` holds, by ID:

| Field | Meaning |
|---|---|
| `source`, `unit` | Of the series, as in the series file |
| `latest` | The latest side: `first_year`, `last_year`, `years` (how many have values), `first_shown` and `last_shown` (the first and last of those, null without any), `value` (mean, null under 7 years) |
| `births` | One row for each birth year from 1900 to _Y_ − 19 with a value in its first ten years: `birth_year`, `years`, `first_shown`, `last_shown`, `value` (null under 7 years), `change`, `change_low`, `change_high` (null without a comparison and for `rare`), `result` |

`result` is `more`, `fewer`, `unclear`, `rare`, or why there is no change: `few_first_years`,
`few_latest_years` (which wins where both are short, as it holds for every birth year). A
birth year without a row has no values at all in its first ten years.

A set made before this file existed has none. The site then builds without the page, its
links and its sitemap entry, as it does without projections, so nothing waits on a data
release and nothing promises what is not there.

## Where it sits

A page of its own, **`/lifetime/`**, "Lifetime" in the navigation after Countries: the
question starts from the reader, not from a country, and a page can be shared. Each country
page whose country has a comparison for at least one birth year links to it with the country filled in.

```mermaid
flowchart TB
  band["Night band: Weather in your lifetime"] --> form["Country ▾ · Year you were born · Show the change"]
  form -->|refused| error["Why, next to the field"]
  form --> sum["Greece, for someone born in 1980"]
  sum --> hot["Hot days: sentence, chart, years, source"]
  sum --> frost["Frost days"]
  sum --> rain["Rain"]
  hot & frost & rain --> method["How this is worked out · country page"]
```

- **The form** is a plain `<select>` of countries and a four-digit text field with a number
  pad on phones, sent with a button or Enter. Native controls work by mouse, touch, keyboard
  and screen reader without code of ours. After the button, focus moves to the result's
  heading.
- **The address** is `/lifetime/#country=grc&born=1980`. Everything after `#` stays in the
  browser: it reaches neither the host's logs nor another site as referrer. Google's tag
  would read it, as it records address changes and form use with the whole address
  ([analytics](analytics.md)), so this page has no analytics at all and its visits are not
  counted. A birth year is
  personal, so it does not go in the query the map uses. Opening such an address shows the
  result; one that breaks a rule fills in what it can and says what is wrong.
- **Each measurement** has a card: a heading that gives the answer, the sentence with both
  means, the interval, a chart, the years behind each side ("1980–1989: 10 of 10 years have
  values"), the source, and "Not for commercial use" where the file is restricted.
- **The chart** shows each year as a dot, the two sides as shaded spans with their means as
  lines, and gaps as gaps. It is a small SVG drawn by the page's own code, from the series'
  published values: the reader's choice makes it, so it cannot be drawn at build time, and
  Observable Plot would be the page's largest download for one simple picture. It has a text
  alternative; the country page has every year in a table.
- **Without a script** the page says that it needs one and links to the countries.
- The page fetches one file, `/files/<version>/lifetime/<code>.json`: the pipeline's rows, the
  yearly values the chart needs and each series' status, for every country, so that one
  without a series can say why.

**Words.** Every sentence is in the message files (`web/src/messages/<locale>/lifetime.ts`,
[translations](translations.md)), whole sentences with their numbers as parameters and none
joined from pieces.

**No world.** The world has no day counts of its own, only a mean of anomalies.

## Towns

A reader may also name a town. The page then shows the record of **the nearest weather
station that can answer for it**, for each measurement on its own, instead of the country's
average. The sides, the 7 of 10 years, the interval, "rare" and the words are those above;
this section holds what differs. The numbers below were measured on the GSOY archive of
2026-11-28, for people born in 1975 against 2016–2025.

### How a town is found

From a **bundled list**, never by asking a geocoding service, so that no one learns what a
reader typed. After the country is chosen, a town field offers matches as the reader types.

- **The list** is [GeoNames](https://www.geonames.org/)' `cities1000`: 172,000 places with
  1,000 people or more, or the seat of a district, with place, height, region and population.
  Its licence is CC BY 4.0, read on 2026-12-24 in the
  [readme of the files](https://download.geonames.org/export/dump/readme.txt); it is credited
  next to the form and with the other sources. Places marked abandoned, destroyed or
  historical are left out.
- **It is a snapshot in the repository** (`publish/towns.tsv.xz`, about 3.5 MB, with the
  addresses, dates and SHA-256 of the files it was made from in `publish/towns.json`), written
  by `climate-diary towns`. GeoNames changes every day and keeps no old versions: a download on
  each refresh would alter the set each time and stop it when GeoNames is down, and towns do
  not move. Run the command again when towns are missing or misnamed.
- **Names in several scripts.** Each town has its main name and, from GeoNames' names by
  language, those in the site's languages (English, French, Greek) and in the languages of its
  country, each with its language; historic names and nicknames are left out. So "Athens",
  "Athènes", "Αθήνα" and "αθηνα" find one town. A new language of the site is added to the
  command's list. Names without a language are left out: they double the United States' list
  for spellings such as "Neu Jorck".
- **Typed plainly.** Case, accents and the Greek final sigma do not matter, letters without an
  accent of their own count as their plain ones (ı, ł, ø, đ, ß, æ), and hyphens and apostrophes
  count as spaces: "diyarbakir", "plock" and "saint etienne" find their towns.
- **Matches** start a name, or a word in it; larger towns come first. Each shows the
  name that matched, the main name where that is another, and its region, since there are 23
  Clintons in the United States. Where a region has several of one name (3,600 towns, among
  them the Prestons of England), each also names the nearest larger town, which leaves about 50
  pairs alike.
- **Its country** is GeoNames', where the site has that country; otherwise (Kosovo, which has
  no ISO code) the country whose shape holds the town, as for stations. A town in neither is
  left out.

### Which station

A station can answer for a town, a measurement and a birth year when:

| Rule | Limit | Why |
|---|---|---|
| Distance | 75 km at most | See below |
| Height | At most 200 m above or below the town | See below |
| Length of record | Values in 30 years or more, with no gap of 10 years or more | A country's series needs 30 too, and the interval was tested down to 30. A gap that long usually means that the station changed ([methodology](methodology.md#station-normals-and-anomalies)), so only the record after the last such gap is used |
| Each side | Values in 7 of its 10 years | As for a country |

**The nearest one is taken**, not the best looking. For someone born in 1950 that can be another
station than for someone born in 1990, as records start in different years, and
another for rain than for hot days.

A station over a border counts, as weather does not stop there, and its country is named. The
station's years and values are those of GSOY that passed the quality rules, rounded as
published; the latest ten years are the same as for the countries.

**Why 75 km and 200 m.** Pairs of stations show how far one can stand in for another. The
median difference between the two, for the latest ten years:

| Between them | Hot days (of all pairs with some) | Frost days | Rain |
|---|---|---|---|
| 20–30 km, under 50 m of height | 3.4 days | 9.4 days | 5.5 % |
| 50–75 km, under 50 m | 4.0 days | 10.0 days | 7.3 % |
| 100–150 km, under 50 m | 5.4 days | 11.1 days | 9.3 % |
| 50–75 km, 100–200 m | 6.0 days | 14.7 days | 13.9 % |
| 50–75 km, 200–300 m | 8.5 days | 20.6 days | 19.6 % |
| 50–75 km, 300–500 m | 12.7 days | 30.3 days | 24.2 % |

Distance matters little up to 75 km; height matters much more, and beyond 200 m the difference
is over twice that of level neighbours. Going from 50 to 75 km raises the share of towns with
a station from 55 to 81 % in France and from 71 to 95 % in Great Britain (hot days). Weighing
height against distance within the limits was tried and made the typical difference at most a
tenth smaller, so the nearest stays: it can be said in one word.

**What stays different within the limits.** Over all pairs within them:

| | Hot days | Frost days | Rain |
|---|---|---|---|
| Difference in level, median and 90th percentile | 4.5 and 17 days | 10.8 and 31 days | 7.5 and 26 % |
| Difference in the change since 1975–1984, the same | 4.4 and 17 days | 7.8 and 21 days | 6.2 and 16 % |
| Typical size of that change itself | 7.1 days | 12.7 days | 8.4 % |

Even stations under 10 km apart differ by 3.7 hot days in their change. A coast makes more of a
difference: between a station within 5 km of the sea and one over 25 km inland the median is
9.1 hot days (52 pairs) and 18 frost days (81 pairs), about twice that of two inland ones. A
rule for coasts would rest on those few pairs, so there is none. Instead the page says beside
every result that the numbers and the interval are the station's, not the town's, and that the
town can differ, more so by the sea or at another height; and it gives the distance and the
height difference.

**A missing height.** A station without one cannot be checked and is left out. For 387 towns
(Thessaloniki among them) GeoNames' height model has none, because their cell is sea: every
one lies within 8 km of a coast. They take the elevation GeoNames gives separately, or 0 m.

**How many towns.** For some birth year, 38 % of the list (68 countries) have a station for hot
days, 37 % (60 countries) for frost days and 37 % (54 countries) for rain. That is nearly every
town in the United States, Germany and Great Britain and four in five in France. In Greece it is 52 % for
hot days, 39 % for frost days and none for rain. India and Japan have none: their records in
GSOY stop too early or have too many gaps.

**Stations drop out.** The latest ten years move on, and a record that has ended stops
answering. The stations in Greece for hot and frost days all have exactly 7 of 2016–2025: without
newer values, they stop answering when the latest years become 2017–2026, which leaves only
the few towns near a Bulgarian station. That
is right, since the record is then no longer about the latest years. The refresh check names
the countries that lose all their towns, and stops nothing.

### Does the interval hold for one station?

A station's years vary more than a country's average. With the years of 1,000 to 1,200 real
stations a measurement put in random order, so that nothing changes, a change was wrongly
called clear in 2.9 % (hot days), 3.4 % (frost days) and 4.3 % (rain) of cases; with each
station's own persistence kept, in 3.3, 4.1 and 4.6 %. All are within the 5 % promised.

In the real order, this is what the nearest other station within the limits says where a
station's change is clear:

| | Hot days | Frost days | Rain |
|---|---|---|---|
| Clear in the same direction | 62 % | 62 % | 22 % |
| Clear in the opposite direction | 0.9 % | 1.9 % | 0.6 % |

So the page says that a neighbouring station may well show no clear change.

What it does not cover weighs more here: nothing averages out a station that moved, changed its
instruments or changed the hour of its daily reading. Neighbours can share such a change, so
comparing them does not reveal it. In the United States the kind of station matters: for people
born in 1950, stations of the volunteer network (`USC`) have a median change of −3.4 hot days
and airports and other first-order stations (`USW`) +3.5; paired within the limits the
volunteers' is lower in 79 % of 467 cases, by 6 days in the median. For 1975 it is lower by 4.3
days. A move of the daily reading from the afternoon to the morning is a known cause of such a
gap, but the data here does not prove it is this one. The page names moves, instruments and
reading hours with every result, not only under "How this is worked out".

### When no station answers

| Case | What the page says |
|---|---|
| The country has no town with a station | Under the country, as soon as it is chosen: no weather station there can answer for a town, so the comparison is the country's. No town field |
| The town has no station for any of the three | One sentence in place of the cards, with the limits, and that the record may be too short or have ended |
| None for one measurement | The same in that card |
| Stations are near, but none for this birth year | That none has a record to use, what it takes (7 of the ten years and no gap of 10 years since), and which birth years they can answer for |

Under every town result, also one without a station, is a link to the country's result for the
same birth year, but only where the country has one. In Belgium, Italy, Czechia and Poland
among others a town can have a station while the country has too few for an average; there the
town is the only answer.

**Different stations.** Three in ten towns with all three measurements do not get them from one
station. A line above the cards says so where it happens, and "How this is worked out" says that
another birth year can use another station.

### Files

The pipeline chooses the stations and works out every number (`publish/towns.py`); the browser
takes the first station of the town's list that has a row for the birth year.

| File | Holds |
|---|---|
| `towns/<CODE>.json` | The towns of a country, largest first: GeoNames ID, name, other names, region, the nearest larger town where name and region are shared, and which file below is for it, also without a station |
| `town-stations/<CODE>/<part>.json` | For the towns of one part of the country: each town's stations by measurement, nearest first, with distance and height difference; and each station's name, country, elevation, yearly values and rows by birth year |

- **Only countries with a town that has a station** have files.
- **A town's list is short.** A station is listed only if it answers for a birth year that no
  nearer one does.
- **Rows by column.** The rows of a station's birth years are one list per field, which takes
  a third of the space of one object per year.
- **Parts.** All of the United States would be over 40 MB. A country whose file is over 1.2 MB is
  halved, by the middle town from west to east or from south to north, whichever is longer,
  until each part is under it, but never into parts of fewer than 100 towns, which wins over
  the size. That gives 132 parts, 42 of them in the United States, the largest 283 KB gzipped.
- **Terms.** Both kinds of file are made from GSOY, GeoNames (CC BY 4.0) and Natural Earth. A
  town list holds no climate values. A part holds values, so it is restricted where one of its
  records is, as station files are ([stations](stations.md#restricted-values)). The mark is per
  station and measurement: such a card says "Not for commercial use".
- The files are optional and name no data version, as the station files. A set without them
  has no town field.

### Privacy

The town goes after the `#` with the birth year, `#country=grc&town=264371&born=1980`, by its
GeoNames ID, which stays the same in the next release. Matching happens in the browser. What
the host sees is a request for the country's list and for one part: the country, and in a
country cut into parts which one. Every town of the country belongs to a part, also one without a station, so a part
stands for 100 towns or more or for the whole country, and the request does not tell whether
the town has a station. The page says that, and that a
link you share holds the town and the year. Cutting by town or by birth year would have been
smaller and would have told the host both.

## Options considered

| Choice | Taken | Main alternative | Why not |
|---|---|---|---|
| Years | The first ten of life, the latest ten | The trend since birth | A trend is more sensitive, but "4 more days a decade" says less to most readers than "23 then, 44 now", and the country pages have it |
| Latest years | The same for every country | Each country's own last ten | A record that ended in 2012 would be called "latest" |
| Chance | Welch's interval with persistence | Plain Welch; a spread pooled over the record | Too narrow (above); pooling assumes that hot days vary as much where there were 2 as where there are 12 |
| Computed | Pipeline | Browser | See above |
| Town names | A bundled list of towns | The stations' own names | "LARISSA, GR" is an airport's; most towns have no station of their name, and none is in Greek |
| Town list | GeoNames, 1,000 people or more | Natural Earth's populated places (public domain) | 7,300 for the whole world: too few |
| Which station | The nearest that can answer | An average of several near ones | Stations that start and stop would shift the average, which the country's method corrects and ten years of a few stations cannot |
| Address | After `#` | Query, as on the map | A shared link would send the birth year to the host |

## Tests

- Pipeline: the interval against worked cases (Welch's own at _r_ = 0, persistence, gaps, no
  spread), 6 against 7 years on either side, overlap, rare days, rounding, restricted files,
  the schema.
- Site, unit: the address and its rules, the sentence of every `result` and of every kind of
  missing record, the chart's marks, a set without the files.
- Towns, pipeline: the limits of distance and height, the gap and the 30 years, the nearest
  first and only while it adds a birth year, a station over a border, a height at sea, parts,
  restricted stations, names; the country of a town.
- Towns, site: matching in Greek, French and without accents, the station chosen for a birth
  year, every case without one, the address; end to end on desktop and phone, with no request
  that holds the town or the birth year.
- End to end, on desktop and phone: choose by keyboard and by touch, read the result, reload
  the address, a thin record and a country without records.

## Decisions

- 2026-12-24, CLIMATEDIARY-116: settled as above while building the item, under Dean's
  standing instruction to go ahead with the most correct option; Dean can change any of it.
- 2026-12-24, CLIMATEDIARY-121: towns, settled as in "Towns" under the same instruction.
