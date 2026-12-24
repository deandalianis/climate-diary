# Can Chronos-3 forecast yearly country temperatures?

Research for CLIMATEDIARY-133. The question, the measures and the rule for "clearly
better" below were written and committed before any forecast was made. Anything decided
later is listed under "Changes to the plan".

## The question

Climate Diary may offer a local tool that forecasts a country's yearly mean temperature a
few years ahead with [Chronos-3](https://huggingface.co/amazon/chronos-3-mini), an open
forecasting model from Amazon. Is it clearly better, 1 to 5 years ahead, than guesses
anyone can make without a model? If not, the tool should not be built around it.

## The plan

### Data

Published release `data-2026.12.23`, mean temperature as anomalies in °C against
1991–2020, in two sets that are scored apart:

- **Stations**: GHCN-Monthly country series, shown years only, the series the site shows
  for most countries. A country takes part at a cutoff if it has a shown value in the
  cutoff year and in at least 25 of the 30 years up to it.
- **ERA5**: every country, every year from 1950.

A forecast is made at the end of each year from 1979 to 2024 (46 cutoffs), using only
values up to that year, for the next 5 years up to 2025. The published values are today's
version: past years include NOAA's later corrections and a 1991–2020 normal. That is a
small advantage over a real forecast, and every method gets the same one.

### The model may already know the answers

The training data of Chronos-3 runs to 15 January 2025 and lists NOAA, USHCN and
Weatherbench. So a forecast of any year up to 2024 may be remembered, not forecast, and
only 2025 is clean. One year cannot decide this: all countries share its weather.

Amazon also publishes **Chronos-3-Synth**, the same models trained only on synthetic
data, with no real-world series. Those cannot have seen any of our years, and Amazon
reports them within 0.3 to 1.3 points of the normal ones on its benchmarks. So:

- the decision rests on Chronos-3-Synth over all cutoffs;
- the normal models are reported beside it, with years up to 2024 marked "possibly seen";
- 2025 is reported separately for both.

### Simple guesses

1. Mean of the last 10 years.
2. Trend of the last 30 years (least squares) continued.
3. The average of guesses 1 and 2.
4. Mean of the last 30 years.
5. The last year again.

Each has a range from the spread of the same past years: the usual prediction interval of
a mean or a line (Student's t); for guess 3 the average of the two ranges; for guess 5
the spread of past changes over the same number of years.

### What the model is given

- **Alone**: the country's own series.
- **Related series**: also CO2 at Mauna Loa, the ERA5 world mean, the three nearest
  countries in the same set and, for stations, the country's own ERA5 series. Past values
  only.
- **All countries together**: every country of the set in one batch, which is how the
  model shares information between series.

The package's defaults are used, including those `predict_df` sets for yearly data. The
main size is **mini**. Tiny, small and base are run to see whether size matters; large
only if base is clearly better than mini.

**Chronos-2 tuned on our data**: tuned (full and LoRA, with the package's default
settings) on values up to 2004 and tested on cutoffs 2004 to 2024, beside untuned
Chronos-2 and the others on the same cutoffs. A second tuning on values up to 2024 gives
its 2025 forecast one year ahead. Chronos-2 was itself trained on real data, so its
years before 2025 are "possibly seen" too.

### Measures

- **Error** (main measure): mean absolute error of the middle forecast in °C. Averaged
  over the countries of a cutoff, then over cutoffs, then over the 5 horizons.
- **Range error**: the mean quantile loss over the nine levels 0.1 to 0.9, which rewards
  a range that is both narrow and right.
- **Hit rate**: how often the true value falls inside the 80 % range (0.1 to 0.9).
- **Uncertainty**: a block bootstrap over cutoffs (blocks of 5 years, 5,000 draws). A
  drawn cutoff brings all its countries, because countries share a year's weather and
  are not independent evidence.

### What counts as "clearly better"

One of the three ways of feeding Chronos-3-Synth mini must meet all of these, in both
sets:

1. Its error over 1 to 5 years is at least **5 % lower** than that of the **best** of the
   five simple guesses. Typical errors are a few tenths of a degree, so less than that is
   a hundredth or two of a degree, which no reader would notice.
2. The interval of that difference leaves out zero. The intervals are 98.3 %, not 95 %,
   because three ways are tried.
3. At no single horizon is it more than 2 % worse than the best simple guess.
4. Its range error is no higher than that of the best simple guess, and its hit rate is
   between 70 % and 90 %.

Better in one set only, or by less, is reported as "not clearly better". The 2025 result
of the normal model is a check: if it is worse there than the best simple guess, the note
says so, but one year does not overturn the rest.

### Text steering

Chronos-3 can read ready-made statements beside a series. The test uses El Niño, whose
state is known when the forecast is made: NOAA's Oceanic Niño Index for September to
November of the cutoff year, El Niño from +0.5, La Niña from −0.5. The year after a
developing El Niño is usually warmer. One year ahead only, Chronos-3-Synth mini and
normal mini, alone, ERA5 set (it has every tropical country):

| Forecast | What the model is told |
|---|---|
| No text | Nothing, with the options text switches off also off |
| Right | A one-year rise after El Niño, a one-year fall after La Niña, height 0.1 of the series' range, in the sentence form the package documents |
| Opposite | The same with the signs swapped |
| Always warm | The rise every year |
| Free text | "El Niño conditions are under way at the start of the forecast window." (or La Niña), which gives no size |
| By hand | The no-text forecast plus or minus 0.1 of the range, with no model involved |

Text helps only if "right" beats both "no text" and "by hand" with a 95 % interval that
leaves out zero. If "right" is no better than "by hand", or the shift is the same size in
the tropics (within 23.5° of the equator) and elsewhere, the statement only adds a
generic bump.

### Cost on an ordinary computer

For tiny and mini on the processor only: download size, peak memory, load time and time
for one country's forecast, alone and with related series, with 4 threads.
