# Glaciers

Design for CLIMATEDIARY-114: the yearly mass balance of each measured glacier, as reported, and
its running total. [The pages](#the-pages) that show it came with CLIMATEDIARY-119.

## The source

The [World Glacier Monitoring Service](https://wgms.ch/) (WGMS) collects the measurements of
glaciologists all over the world in its
[Fluctuations of Glaciers database](https://wgms.ch/data_databaseversions/) and publishes a new
version about once a year. Checked on 2026-12-24 in version 2026-02-10
(`DOI-WGMS-FoG-2026-02-10.zip`, SHA-256 `60e925b5…`):

- **Terms:** the file says "Open access under the requirement of correct citation", which WGMS
  says [corresponds to CC BY 4.0](https://wgms.ch/data_policy/). It asks users to check the data,
  which can hold errors.
- **Size:** 39 MB, and 869 MB unpacked, of which 815 MB is a table of elevation changes that is
  not used.
- **Layout:** 12 CSV tables, a machine-readable description of them (`datapackage.json`: version,
  citation, terms, and every column with its unit) and a PDF of the same. Three tables are read:
  - `data/mass_balance.csv`: one row per glacier and hydrological year;
  - `data/glacier.csv`: one row per glacier, with its names, country and position;
  - `data/state.csv`: surveys of the glacier, for the kind of front it ends in.

The mass balance table has 8,444 yearly values of 512 glaciers in 36 countries, 1885 to 2025.

## The value

**`annual_balance`, in metres of water equivalent (m w.e.)**: the change in mass of a glacier
over a year, spread evenly over its area and given as the depth of water it would make. It is
mostly the snow that stayed less the ice and snow that melted; −1 m w.e. is about 1.1 m of ice
gone from every part of the glacier. The source has at most three decimals, and three are
published.

- **Ice that breaks off (calving) is counted for some glaciers only**, and the source has no
  column that says for which. **No page may call a value or a total all the ice a glacier gained or
  lost**; it is the "mass balance as reported" ([calving](#calving-and-the-glaciers-front)).
- **The year** is the source's hydrological year: the calendar year in which the melt season
  ends, or nearly always so. It is not a calendar year, so a glacier's year is not compared with
  the calendar-year values of its country. The dates of the measurements are not published; 208
  rows give a period far from a year (some name only the days of the survey), and the source's
  own year is taken for all.
- **Only the yearly balance of the whole glacier.** Winter and summer balances are not used, and
  not added up where the yearly one is missing. Neither are length, area or satellite elevation
  changes (the item's scope).
- **The source's uncertainty** goes into the download table where there is one (2,087 values). It
  is not summed into the running total: the source does not say how the errors of one year depend
  on those of the next, and a sum that ignored it would look too certain.
- **Values are kept as WGMS gives them.** Some were not measured in their year. Two kinds that the
  remarks name in fixed words are marked in `method`:

  | `method` | Rule | Values |
  |---|---|---|
  | `spread` | The remark says that a measurement of several years was divided over them ("Multi-annual observation", "two-year balance", "half of the total balance", "half of 2019–2021 balance", "average value inferred from measurements over two years", "inferred average balance", "obtained from the 2010-12 mass balance", "estimated from geodetic mass balance measured between" two dates; the dates are not looked at). The sum is right, the single years were not measured | 105, 20 glaciers |
  | `reconstructed` | The remark says "annual balance = reconstructed" (also with "winter balance") | 74, 8 glaciers |
  | empty | Neither. **Not a promise that the value was measured in the usual way** | the rest |

  Other remarks tell of values that were estimated in part or as a whole (from a neighbouring
  glacier, a regression, a melt model; 52 values of Stubacher Sonnblickkees follow from the share of
  the glacier that kept its snow) or that cover only a part of the glacier (12 rows of Oberes
  Wurtenkees, 3 of Venediger Kees), each in its own words, so no rule finds them all.
- **The remarks are not published**, since they also hold contact details; the glacier's WGMS
  number and the year find them in the source.

## Calving and the glacier's front

A glacier that ends in water also loses ice that breaks off there. Where a balance leaves that out,
the glacier can lose more than its values show: Johnsons would have a running total of about
+4 m w.e. without the ice it lost to the sea. So the data says what the source says, and no more.

**`calving`** has three values, for each year, each stretch and each glacier. It is read from the
remarks on the year and on the glacier:

| `calving` | The remarks it rests on (version 2026-02-10) |
|---|---|
| `included` | Austdalsbreen, all 38 years: "SUMMER_BALANCE/ANNUAL_BALANCE: Include calving", "Include -120 mm from calving", "Includes 0.1 m w.e. calving" and the like. Claridenfirn, 1915–2014 and 2017: "Mass balance includes estimates for frontal calving" |
| `left_out` | Johnsons, on the glacier: "Includes only surface mass balance. Calving flux is excluded". Kronebreen, 2013–2017: "Ba + calving: -1220 mm w.e." or "Net + calving = -420 mm w.e.", a second number beside the value; 2019–2021: "Balances exclude calving", "Excludes calving". Anvers Island, 1966–1967: "Ignores mass loss from calving at coastal cliffs" |
| `not_stated` | Everything else |

- For a stretch or a glacier it is `left_out` when any of its years is, `included` only when all are,
  and otherwise `not_stated`. So Claridenfirn as a whole is `not_stated`: ten of its years do not
  say.
- Remarks that name calving without saying what the value holds stay `not_stated`: Storglombreen,
  2000–2005 ("calving"), and Claridenfirn, 2015 ("Frontal break-off of ice attributed to two lowermost
  elev. bands") and 2016 ("Glacier influenced by dry calving"). So do Langjökull and Vatnajökull, whose
  remarks give a second, 0.05 to 0.21 m lower balance "including nonsurface mass loss": that can be
  calving or melt under the ice, and the source does not say which.
- Hurd's remark says "Surface mass balance for the area spanned by 3 RGI 6.0 glaciers" and nothing of
  calving, so it is `not_stated` too.
- The run report lists every remark that names calving, a frontal break-off, surface mass balance or
  nonsurface loss, with how it was read, so a new wording shows.

**`front`** is what the glacier ends in: `land`, `cliff`, `lake`, `marine` or `shelf` (an ice shelf),
with `front_year`. It is the last one the source recorded in `state.csv`. `front_year_uncertainty` is
how many years earlier or later that can have been: some dates are the middle of a wide range, such as
1961 ± 61 for Hansbreen. Only 58 of the 226 glaciers with ten years in a row have a front, and some
are decades old. An empty one means "not known", not "ends on land".

**No running total where calving is known or likely to be missing.** The yearly values are the
source's; the total is Climate Diary's own sum, so it is our claim. It is not given, and `no_total`
says why, when

- `calving_left_out`: the source says so of any year of the stretch; or
- `ends_in_water`: the glacier ends in the sea, a lake or an ice shelf, and `calving` is not
  `included` in every year of the stretch. A recorded front holds until the next record, and the
  first one also for the years before it.

A glacier can leave the water. Then its total starts after the last year it may still have ended there,
and `total_from` gives that first year. Taku's fjord filled with sediment and it has ended on land since
1948, so its stretch of 1946–2025 has a total from 1949. Gries had a lake from 1966 until a time before
its next record, of 2002, so its total starts in 2003. Judging the whole stretch by its worst year would
have hidden 77 years of Taku for three. Rhone has a total for 1885–1909 but none for 2007–2025, with a
lake since 2005. In this version 10 glaciers that qualify have no leading total: Johnsons and Kronebreen
(left out), and Alerce, Artesonraju, Hansbreen, Kongsvegen, Lynch, Nordenskiöldbreen, Rhone and Ward Hunt
Ice Rise (in water).

The yearly values stay. Every total carries the `calving` of the years in it, nearly always
`not_stated`, and a page that shows the total must show that beside it.

**A total can still miss ice in other ways.** The source reports more loss than its value holds for
Langjökull (2023–2025) and Vatnajökull (2023, 2025), under "nonsurface mass loss", and for Peyto and Place
(2022), where satellites saw 0.6 to 0.7 m w.e. more. Each says so in its own words, so there is no mark
for it.

## Preliminary values

The source has **no column** for this, so each value gets one of three marks:

| `status` | Rule | Values in this version |
|---|---|---|
| `preliminary` | A remark on the row has a word that starts with "prelim" or "provis" | 95 |
| `recent` | No such remark, and the year is the one before the release's or later (2025 for a release of 2026) | 133 |
| `reported` | Neither. The source does not call it preliminary; **it does not call it final either** | the rest |

**Why the remarks are not enough.** Each release was compared with the version of 2026-02-10. Of
the values of the newest year in it, about a quarter had changed since; of the older ones, few:

| Release | Newest year | Changed since | The year before it | Changed since | Older than ten years | Changed since |
|---|---|---|---|---|---|---|
| 2022-09 | 2021 | 26 % | 2020 | 11 % | to 2011 | 4 % |
| 2023-09 | 2022 | 23 % | 2021 | 6 % | to 2012 | 4 % |
| 2024-01 | 2023 | 22 % | 2022 | 3 % | to 2013 | 0.5 % |
| 2025-02b | 2024 | 24 % | 2023 | 2 % | to 2014 | 0.4 % |

Half of those changes were larger than about 0.1 m w.e. Of the 162 values of 2025 only 29 have a
remark, so without `recent` the other 133 would look as settled as those of 1990.

**Limits, which the pages must respect:**

- The rule was read against all 1,057 different remarks of the version. It finds every one that
  calls a value preliminary or provisional, in English, the only language they use for it.
- It marks too much rather than too little: two values of Cathedral Glacier (1977 and 1978) are
  marked because their long remark calls an old survey network "preliminary". A remark on another column of
  the row marks the row as well.
- A remark can be out of date: most of the values marked in 2022 still are. The mark is the
  source's, so it stays.
- WGMS calls all values on its page of
  [the latest balances](https://wgms.ch/latest-glacier-mass-balance-data/), which has had the
  years from 2022 on, "tentative". That page is not part of a release and its span has no rule,
  and the years before the newest changed hardly more often than old ones, so they are not
  marked. Any value can change in a later version. So no page and no file says that a value is
  final: `reported` means "not marked", no more.

The run report counts the values of each status and lists every remark that marked one, so a new
wording can be seen.

## The running total and missing years

The running total is the sum of the yearly balances, **within a stretch of years without a gap
only**. After a missing year it starts again from zero, as a new stretch.

- A missing year is not zero: a glacier loses ice in years nobody measured. A total carried over
  a gap would leave that loss out while looking complete. Filling the gap with a mean would
  publish a number nobody measured, which this project does not do.
- A stretch's total after its first year is that year's balance, so a chart starts at 0 at the
  end of the year before.
- A stretch in which ice is known to be missing has no total
  ([above](#calving-and-the-glaciers-front)).
- Totals of two stretches, or of two glaciers with different years, do not compare and are never
  added.
- A total that includes a `preliminary` or `recent` value is itself open to change, and says so.

Of the 512 glaciers 101 have gaps, some of decades: Rhone Glacier has 48 values from 1885 to 2025
and 93 missing years.

## Which glaciers qualify

**A glacier is in the site's files when it has a stretch without a gap that holds at least 10
years whose value is not `spread`.** 223 glaciers in 29 countries do. Three more have ten years in
a row only by dividing measurements of two years in half: Finsterwalderbreen, Naimona Nyi and
Rikha Samba.

- WGMS asks more than 10 years of ongoing measurements of its
  [benchmark glaciers](https://wgms.ch/products_ref_glaciers/), and more than 30 of its reference
  glaciers. That would keep 84 glaciers in 18 countries and drop most of the Andes and the
  Himalaya, where series are young.
- Ten years **in a row**, not ten in all (248 glaciers), since the running total is what the pages
  show, and a total over a few years says little: the balance changes a lot from year to year.
- A glacier that qualifies is published with all its years and stretches, short ones included.
- It need not still be measured; its last year says when it ended. Some have vanished.
- The **download tables hold all measured glaciers**, with a column that says which qualify.

The total a page leads with is that of the **latest stretch that qualifies**, always with its
years, not that of the longest: Rhone Glacier has 25 years up to 1909 and 19 up to 2025, and the
newer ones are what a reader asks about. The two differ for 11 glaciers. Where that stretch has no
total, the page says why instead; it does not fall back to an older one.

There is no total for a country: a few measured glaciers do not stand for all of its ice.

## Names, countries and positions

- **Name.** The source has a short name in capitals without accents (`HINTEREIS F.`) and a list of
  full names in several languages. The published name is the first full name in Latin letters that
  has every word of the short name (a word may be longer: `HOCHJOCH F.` is Hochjoch Ferner), written
  without accents as the source describes (Ü as UE, Å as AA) and without what the short name has in
  brackets or after a slash. Where none has, it is the first in Latin letters, and without one the
  short name. Two measured glaciers of a country with the same name get their WGMS number:
  `Columbia Glacier (WGMS 76)`. The short name and all full names are published too, and the run
  report lists the glaciers whose name is not their first in Latin letters.
- **Country** is the one the source gives, matched by its two-letter ISO code to the boundary file
  of the last `assign` run. All 36 match. A glacier whose code does not match is left out and
  listed in the run report. The position does not decide: 16 points lie just outside their country
  on the map (at most 0.04° across a border, or on ice shelves and islands the map does not draw),
  since glaciers sit on borders.
- **Position** is as the source gives it: a point on the upper part of the glacier's tongue.
- **Parent.** Some glaciers are, or once were, a part of another (the two branches of Urumqi
  Glacier No. 1; Adler, which broke away from Findelen in the 1990s). `parent` and `parent_name`
  give that glacier; the source does not say which of the two it is. The parent may have no
  values of its own.

## A table of its own

Glaciers do not go into the station observations. Everything after that table (quality rules for
station values, averages per country and grid box, 1991–2020 normals, trends) is wrong for them:
their year is not a calendar year, a mean of a country's glaciers is not wanted, and the running
total has no place there. They are not a country series either. So the adapter writes two tables
of its own beside the common ones, as the projections do
([architecture](architecture.md), decision 8), and `measurements.json` does not list them.

```mermaid
flowchart LR
  page["Page of database versions"] --> zip["Newest zip<br/>(39 MB, cached)"]
  zip -- "three tables, read in memory" --> run["climate-diary wgms-fog"]
  bounds["boundaries.geojson"] --> run
  run --> g["wgms_fog-glaciers.parquet"]
  run --> b["wgms_fog-glacier-balance.parquet"]
  run --> r["wgms_fog-report.json"]
  g --> pub["publish"]
  b --> pub
  r --> pub
  pub --> json["glaciers/&lt;CODE&gt;.json<br/>(glaciers that qualify)"]
  pub --> tables["tables/wgms_fog-*.parquet, .csv<br/>(all glaciers)"]
```

### `wgms_fog-glaciers`: one row per glacier

`source`, `glacier` (the WGMS number), `name`, `short_name`, `full_names` (separated by ` | `),
`country`, `latitude`, `longitude`, `parent`, `parent_name`, `front`, `front_year`,
`front_year_uncertainty`, `calving`, `first_year`, `last_year`, `years` (with a value), `qualifies`, and
of the leading stretch, empty where none qualifies, `lead_first_year`, `lead_last_year`,
`lead_total_from`, `lead_total`, `lead_no_total` and `lead_calving`; `unit`.

### `wgms_fog-glacier-balance`: one row per glacier and year with a value

`source`, `glacier`, `country`, `year`, `balance`, `uncertainty`, `status`, `method`, `calving` (of the
year), `stretch` (1 for the first), `total` (running), `total_from` (its first year), `total_calving`
(of the years in it so far), `total_open` (it includes a `preliminary` or `recent` value), `no_total`
(why there is none), `unit`. A missing year has no row.

### `glaciers/<CODE>.json`: one per country with a glacier that qualifies

`glaciers.schema.json`. `schema_version`, `data_version`, `code`, `name`, `source`, `unit`,
`min_years` (10), `measured` (how many glaciers of the country are in the tables) and `glaciers`,
by name. Each has `id`, `name`, `short_name`, `full_names`, `latitude`, `longitude`, `parent`,
`parent_name`, `front`, `front_year`, `front_year_uncertainty`, `calving`, `years`, `first_year`, and
arrays with one entry per year from `first_year` on, `null` in a missing year: `balance`, `total`,
`status`, `method` (also `null` where empty) and `calving_by_year`. `stretches` lists every stretch with
`first_year`, `last_year`, `total_from`, `total`, `no_total`, `calving` (of the years in the total, or of
the whole stretch without one) and the years in it that are `preliminary`, `recent`, `spread` and
`reconstructed`; `lead` is the place of the leading one in that list, from 0.

The files are optional, so `schema_version` stays 1. The site ignores files it does not know, so
it builds from releases without them and with them.

## The run

`uv run climate-diary wgms-fog`, after `assign`:

1. **The newest version.** The page of database versions names the current DOI and links a zip per
   version. The run takes the zip of the current DOI. The page is read every time (it has no `ETag`).
2. **Download** only when the zip changed: the cached copy's `ETag` and `Last-Modified` are sent,
   and a new version has a new address.
3. **Read** the four files needed straight from the zip, in memory; nothing is unpacked to disk.
   Each has a size limit.
4. **Check.** The version is refused when the version in the file is not the one asked
   for, the terms are not the sentence read above, a column is missing or has another unit than
   m w.e. (releases before 2025 used mm), a glacier and year comes twice, a balance has no
   glacier or no number, or is beyond ±20 m w.e. (the largest is 5.6). It is also refused
   when it is an older version than that of the live release, ends in an earlier year, or has more
   than 5 % fewer glaciers that qualify (without glaciers in the live release: than the last accepted
   version). `check-drop` would stop the refresh for such a drop, station records included; this way
   the run goes on with the good version. If WGMS ever takes out that many on purpose, a person who
   agrees reads that zip with `--file` and publishes a release from it; later versions are then
   compared with that one. Not compared: glaciers that do not qualify, and the values themselves.
5. **Fall back.** When the new version cannot be found, downloaded or accepted, for whatever reason,
   the run uses the last one it accepted and says so in its report and with a warning on the
   workflow run. This source changes once a year; it must not stop the refresh of the station
   records twice a week. The accepted zip stays in the cache until a newer one is accepted. If the
   cache is lost, `--previous` names the manifest of the live release, which has the address of the
   zip it was made from (after `--file`, the version in its citation gives it), and the run downloads
   that one. Without either it fails, and it does so too when WGMS withdraws the live version and the
   cache is lost.
6. **Report**: version, checksum, licence, credit and the citation of that version (from the
   file), glaciers and values, those that qualify, gaps, statuses, methods and calving with
   the remarks behind them, stretches without a total, glaciers without a country of the site, and
   why a newer version was not used.

**In the refresh** it runs with the other slow-changing sources, after the change check
([data refresh](refresh.md)): a new version alone does not start a run. Its zip adds 39 MB to the
0.5 GB download cache; the repository's caches used 4.9 of 10 GB on 2026-12-24. `check-drop` also
fails when more than 5 % of the published glaciers are gone, which the check of the version above
should have kept from happening.

## The pages

Built from the glacier files by CLIMATEDIARY-119; a set without them has none of these pages,
and the loader checks each file against `glaciers.schema.json` as it does the others. No number
is computed by the site: the values and running totals are the pipeline's.

- **`/glacier/<WGMS number>/`**, one per glacier of the files. The number stays when a release
  renames a glacier. The page has a breadcrumb under Countries, the facts (country, position,
  years measured, front, calving, linked glacier, other names), the latest stretch's running
  total with its calving, or why there is none, two charts, the stretches where there are several,
  the gaps and marked years in words, the unit explained, the sample statement and the credit.
- **Charts.** The running total of each stretch that has one, each from zero, and the yearly
  balances of every year; a glacier with no running total has the second alone. A missing year
  is shaded, a `preliminary` or `recent` value hollow (with a hollow dot on its bar), a
  balance of zero a dot, a `spread` year a triangle and a
  `reconstructed` one a square. Each chart has the readout and a table of the same values; a
  run of missing years is one row. The yearly table says the calving of each year only where
  the years differ.
- **Country pages.** A country with a glacier file has a Glaciers section, after Fires and
  linked from the section bar: the sample statement, then a table with each glacier's years,
  its latest running total with the years it covers or why there is none, calving and front,
  and the credit. WGMS is among the page's sources. Other countries say nothing of glaciers.
- **Titles and sitemap.** The title names the glacier and its country, the description also its
  years. Every glacier page is in the sitemap. They share the site's preview image; an image per
  glacier would add 223 drawings to every build.
- **Words.** All of them are in the message files (`web/src/messages/<locale>/glacier.ts`,
  [translations](translations.md)).

## Licence and credit

The licence `wgms` is its own entry, not `cc-by-4.0`: WGMS names no licence, it says that its terms
correspond to one. Commercial use is allowed. The credit says what Climate Diary did: the running
totals, the marks and the choice of glaciers.

## Decisions

All on 2026-12-24 under CLIMATEDIARY-114, made by the session while Dean had delegated them; Dean
can change them.

- Glaciers have two tables and site files of their own.
- A running total never crosses a missing year.
- A glacier qualifies with 10 years in a row, not counting divided measurements; the downloads hold
  all. A page leads with the latest stretch that qualifies.
- Divided and reconstructed years are marked.
- The values are published as reported, with what the source says of calving, and there is no
  running total for a glacier known to end in water unless calving is in its values. This one was
  settled by the session that coordinates the items, under the same delegation; that a total may
  start after the glacier has left the water came from the review of this note.
- A value is `preliminary` by the source's remark, `recent` in the release's newest year, and
  otherwise `reported`, never "final".
