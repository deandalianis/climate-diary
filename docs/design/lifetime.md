# Weather in your lifetime

Design for CLIMATEDIARY-116. A reader chooses the year they were born and a country, and
reads in plain sentences how hot days, frost days and rain there have changed since: their
first ten years of life against the latest ten. The pipeline works out every number; the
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

**Words.** Every sentence is in `web/src/lib/lifetime/messages.ts`, whole sentences with
their numbers as parameters and none joined from pieces, so that CLIMATEDIARY-44 can move
them into message files.

**Countries only.** The world has no day counts of its own, only a mean of anomalies. Towns
may follow.

## Options considered

| Choice | Taken | Main alternative | Why not |
|---|---|---|---|
| Years | The first ten of life, the latest ten | The trend since birth | A trend is more sensitive, but "4 more days a decade" says less to most readers than "23 then, 44 now", and the country pages have it |
| Latest years | The same for every country | Each country's own last ten | A record that ended in 2012 would be called "latest" |
| Chance | Welch's interval with persistence | Plain Welch; a spread pooled over the record | Too narrow (above); pooling assumes that hot days vary as much where there were 2 as where there are 12 |
| Computed | Pipeline | Browser | See above |
| Address | After `#` | Query, as on the map | A shared link would send the birth year to the host |

## Tests

- Pipeline: the interval against worked cases (Welch's own at _r_ = 0, persistence, gaps, no
  spread), 6 against 7 years on either side, overlap, rare days, rounding, restricted files,
  the schema.
- Site, unit: the address and its rules, the sentence of every `result` and of every kind of
  missing record, the chart's marks, a set without the files.
- End to end, on desktop and phone: choose by keyboard and by touch, read the result, reload
  the address, a thin record and a country without records.

## Decisions

- 2026-12-24, CLIMATEDIARY-116: settled as above while building the item, under Dean's
  standing instruction to go ahead with the most correct option; Dean can change any of it.
