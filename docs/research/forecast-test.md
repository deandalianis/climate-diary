# Can Chronos-3 forecast yearly country temperatures?

Research for CLIMATEDIARY-133. The question, the measures and the rule for "clearly
better" below were written and committed before any forecast was made. Anything decided
later is listed under "Changes to the plan".

**Decision (Dean, 2026-12-24): drop it.** No forecast tool is built, because the model
does no better than continuing a country's own 30-year trend.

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

## Changes to the plan

Decided after the plan was committed, some of them after the first results were seen. None
of them touches the rule or the model it is judged on.

- Large was not run, because base is no better than mini.
- Chronos-2 was tuned with a shortest history of 25 years, where the package's default is
  5, to match the rule for taking part. The LoRA learning rate is the one the package
  recommends.
- The range error is given as twice the mean quantile loss, which puts it on the scale of
  the error. That changes no comparison.
- Two comparisons were added: the first and the second half of the cutoffs, and the
  30-year trend with the El Niño rise added by hand.

## Results

**No.** Chronos-3 is not better than continuing each country's own 30-year trend, let
alone clearly better. None of the three ways of feeding it passes the rule in either set.

The 30-year trend is the best of the five simple guesses in both sets, on error and on
range error. In the tables, "against the trend" is the difference in error: minus means
the method is **worse** than the trend.

### The decision: Chronos-3-Synth mini, cutoffs 1979 to 2024

Stations, 20,112 forecasts of a country and year:

| Method | Error °C | Range error | Hit rate | Against the trend (98.3 % interval) |
|---|---|---|---|---|
| **30-year trend** | **0.424** | **0.332** | 79 % | |
| Average of the trend and the 10-year mean | 0.437 | 0.341 | 78 % | −3.0 % (−8.0 to +1.0) |
| 10-year mean | 0.474 | 0.371 | 72 % | −11.8 % (−24.5 to −2.0) |
| Last year again | 0.541 | 0.422 | 80 % | −27.6 % (−37.1 to −20.1) |
| 30-year mean | 0.661 | 0.508 | 57 % | −55.8 % (−90.4 to −26.5) |
| Model, alone | 0.453 | 0.355 | 81 % | −6.9 % (−14.8 to −0.6) |
| Model, related series | 0.455 | 0.354 | 77 % | −7.4 % (−15.9 to −0.2) |
| Model, all countries together | 0.452 | 0.352 | 75 % | −6.5 % (−15.5 to +1.0) |

ERA5, 54,780 forecasts:

| Method | Error °C | Range error | Hit rate | Against the trend (98.3 % interval) |
|---|---|---|---|---|
| **30-year trend** | **0.331** | **0.259** | 79 % | |
| Average of the trend and the 10-year mean | 0.339 | 0.265 | 78 % | −2.3 % (−6.5 to +1.1) |
| 10-year mean | 0.366 | 0.287 | 73 % | −10.5 % (−20.6 to −2.0) |
| Last year again | 0.420 | 0.328 | 81 % | −26.8 % (−33.4 to −22.0) |
| 30-year mean | 0.505 | 0.389 | 60 % | −52.3 % (−79.8 to −28.8) |
| Model, alone | 0.349 | 0.275 | 85 % | −5.3 % (−10.4 to −0.8) |
| Model, related series | 0.342 | 0.267 | 82 % | −3.2 % (−8.2 to +1.4) |
| Model, all countries together | 0.334 | 0.261 | 83 % | −0.7 % (−5.5 to +3.6) |

The four conditions, for the best way of feeding the model in each set (all countries
together):

| Condition | Stations | ERA5 |
|---|---|---|
| 1. Error at least 5 % lower than the best guess | No, 6.5 % higher | No, 0.7 % higher |
| 2. The interval leaves out zero, in the model's favour | No | No |
| 3. No horizon more than 2 % worse | No, up to 11.2 % worse | Yes, up to 1.8 % worse |
| 4. Range error no higher, hit rate 70 to 90 % | No, the range error is higher | No, the range error is higher |

On stations the model falls further behind the trend the further it looks. In ERA5 it is
ahead for the first year only. Against the trend, by years ahead:

| | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Stations, all countries together | −0.9 % | −4.2 % | −6.9 % | −9.1 % | −11.2 % |
| ERA5, all countries together | +2.4 % | −1.3 % | −1.7 % | −1.0 % | −1.8 % |

It expects too little warming: its forecasts for stations are on average 0.22 to 0.24 °C
too cold, the trend's 0.12 °C. In ERA5 it is 0.14 °C against 0.08 °C. With all
countries together, that bias stayed about the same over the years, while the trend's
nearly vanished on stations and halved in ERA5. So the gap widened: the model is 2.1 %
worse than the trend on stations for cutoffs 1979 to 2001 and 12.4 % worse for 2002 to
2024 (ERA5: 2.3 % better, then 4.5 % worse).

### Other sizes and the normal models

Error against the 30-year trend, cutoffs 1979 to 2024. Years up to 2024 are **possibly
seen** in training by the normal models, which could only flatter them.

| Model | Stations: alone | related | all | ERA5: alone | related | all |
|---|---|---|---|---|---|---|
| Synth tiny | −6.6 % | −5.1 % | −1.6 % | −5.1 % | −2.9 % | +0.5 % |
| Synth mini | −6.9 % | −7.4 % | −6.5 % | −5.3 % | −3.2 % | −0.7 % |
| Synth small | −5.6 % | −11.4 % | −6.3 % | −4.3 % | −5.3 % | −3.2 % |
| Synth base | −5.8 % | −11.0 % | −6.0 % | −4.6 % | −3.1 % | −4.2 % |
| Normal tiny (possibly seen) | −6.2 % | −3.6 % | −5.9 % | −5.3 % | −1.6 % | −0.4 % |
| Normal mini (possibly seen) | −6.5 % | −4.9 % | −5.9 % | −4.1 % | −0.8 % | −2.8 % |
| Normal small (possibly seen) | −4.0 % | −4.4 % | −6.1 % | −4.1 % | −1.8 % | −1.7 % |
| Normal base (possibly seen) | −4.9 % | −9.4 % | −10.0 % | −3.7 % | −2.8 % | −3.3 % |

A larger model does not help. The best figure of all, +0.5 % for synth tiny, is well
within chance (98.3 % interval −4.0 to +4.5).

### 2025, the only clean year for the normal models

Error in °C when 2025 was forecast 1 to 5 years ahead. This is one year's weather, so it
is a check and not evidence of its own.

| Method | Stations: 1 | 2 | 3 | 4 | 5 | ERA5: 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|---|---|---|---|
| **30-year trend** | 0.31 | 0.30 | 0.31 | 0.32 | 0.33 | 0.24 | 0.24 | 0.24 | 0.26 | 0.26 |
| 10-year mean | 0.34 | 0.38 | 0.44 | 0.51 | 0.55 | 0.27 | 0.31 | 0.36 | 0.39 | 0.42 |
| Normal mini, alone | 0.37 | 0.30 | 0.35 | 0.36 | 0.39 | 0.28 | 0.23 | 0.27 | 0.29 | 0.31 |
| Normal mini, related | 0.33 | 0.30 | 0.38 | 0.42 | 0.41 | 0.26 | 0.25 | 0.29 | 0.30 | 0.30 |
| Normal mini, all | 0.33 | 0.32 | 0.42 | 0.47 | 0.47 | 0.25 | 0.26 | 0.31 | 0.33 | 0.34 |
| Synth mini, alone | 0.38 | 0.32 | 0.36 | 0.37 | 0.40 | 0.30 | 0.25 | 0.29 | 0.30 | 0.32 |
| Synth mini, related | 0.35 | 0.31 | 0.39 | 0.43 | 0.39 | 0.29 | 0.25 | 0.30 | 0.32 | 0.31 |
| Synth mini, all | 0.33 | 0.30 | 0.41 | 0.45 | 0.41 | 0.27 | 0.24 | 0.31 | 0.31 | 0.30 |

The true 2025 value fell in the 80 % range for 81 to 87 % of the normal mini's station
forecasts and 88 to 90 % of its ERA5 forecasts (the trend: 88 % and 87 %). The normal
model is worse in 2025 than the trend, on average over the five horizons, in both sets
and all three ways, so the clean year agrees with the rest.

### Chronos-2 tuned on our data

Tuned on values up to 2004, cutoffs 2004 to 2024. Years up to 2024 are possibly seen by
Chronos-2 itself.

| Model | Stations: error | Against the trend (98.3 %) | ERA5: error | Against the trend (98.3 %) |
|---|---|---|---|---|
| **30-year trend** | 0.393 | | 0.316 | |
| Chronos-2, all | 0.438 | −11.6 % (−25.8 to −1.0) | 0.343 | −8.7 % (−16.0 to −2.4) |
| Tuned in full, alone | 0.433 | −10.2 % (−20.6 to +0.9) | 0.338 | −6.9 % (−12.0 to −0.9) |
| Tuned in full, all | 0.425 | −8.2 % (−18.6 to +2.7) | 0.331 | −4.9 % (−9.9 to +0.6) |
| Tuned with LoRA, alone | 0.413 | −5.2 % (−12.8 to +2.1) | 0.316 | +0.1 % (−3.4 to +3.3) |
| Tuned with LoRA, all | 0.401 | −2.1 % (−8.8 to +4.1) | 0.311 | +1.6 % (−0.8 to +4.3) |
| Chronos-3-Synth mini, all | 0.443 | −12.7 % (−25.6 to −1.1) | 0.331 | −4.8 % (−10.8 to +1.2) |

Tuning helps, and the LoRA version is the closest any model comes over these cutoffs. It
draws level with the trend and does not beat it.

For 2025 only, one year ahead, all countries together:

| Model | Stations: error °C | ERA5: error °C |
|---|---|---|
| **30-year trend** | 0.31 | 0.24 |
| Tuned with LoRA up to 2024 | 0.29 | 0.24 |
| Tuned with LoRA up to 2004 | 0.30 | 0.23 |
| Tuned in full up to 2024 | 0.31 | 0.27 |

### Text steering

It does not pass. One year ahead, ERA5, the 15 El Niño and 14 La Niña cutoffs. For the
two "always warm" rows, all 46 cutoffs count, where no text has an error of 0.324 with
both models. Minus means a **lower** error here.

| Model | What it is told | Error °C | Against no text (95 %) | Against by hand (95 %) |
|---|---|---|---|---|
| Synth mini | No text | 0.349 | | |
| | Right | 0.341 | −0.008 (−0.021 to +0.005) | −0.007 (−0.018 to +0.004) |
| | Opposite | 0.382 | +0.032 (+0.024 to +0.041) | +0.033 (+0.006 to +0.060) |
| | Always warm | 0.316 | −0.007 (−0.014 to −0.001) | −0.007 (−0.022 to +0.008) |
| | Free text | 0.353 | +0.003 (−0.002 to +0.008) | +0.004 (−0.014 to +0.022) |
| | By hand | 0.349 | −0.001 (−0.021 to +0.020) | |
| Normal mini | No text | 0.351 | | |
| | Right | 0.380 | +0.030 (−0.007 to +0.064) | +0.029 (+0.009 to +0.046) |
| | Opposite | 0.502 | +0.151 (+0.119 to +0.187) | +0.151 (+0.108 to +0.195) |
| | Always warm | 0.336 | +0.012 (−0.004 to +0.027) | +0.011 (−0.010 to +0.033) |
| | Free text | 0.353 | +0.003 (−0.007 to +0.013) | +0.002 (−0.012 to +0.017) |
| | By hand | 0.351 | +0.001 (−0.019 to +0.020) | |

- The model does follow a statement: the wrong sign makes the forecast clearly worse.
- What it adds is a **generic bump** sized by how much the series varies, not by where El
  Niño is felt. Synth mini moves the forecast by 0.07 °C in the tropics and 0.12 °C
  elsewhere; the normal model by 0.23 and 0.35 °C. What really happened, against the
  forecast without text, was the other way round: 0.16 °C in the tropics and 0.03 °C
  elsewhere.
- In the tropics the right statement does help: synth mini's error falls from 0.259 to
  0.235. Adding the same rise by hand, with no model, helps more (0.223). Elsewhere both
  make the forecast worse (0.458 without text, 0.470 with it, 0.500 by hand).
- Telling synth mini "warm" every year, whatever El Niño does, also lowers its error a
  little. That is a correction of its cold bias, not knowledge of El Niño.
- Plain wording about El Niño, with no size given, is all but ignored. The package does
  not promise otherwise: it expects a language model to turn such wording into its fixed
  sentence forms first.
- The 30-year trend with no text at all (0.344) is as good as the steered model. Adding
  the rise to the trend by hand helps in the tropics (0.257 to 0.222) and hurts elsewhere
  (0.449 to 0.488).

### Cost on an ordinary computer

Processor only, on a 12-core AMD Ryzen 9 5900X, with a made-up series of 125 years and,
for "related", six made-up related series. Other programs kept the processor 88 to 100 %
busy in every round, so **the times are rough**: they show what a busy computer gives, and
an idle one should be faster. Four rounds, three with 4 threads and one with 3.

| | Tiny | Mini |
|---|---|---|
| Model download | 50 MB | 93 MB |
| Peak memory | 0.84 to 0.89 GB | 0.94 to 0.99 GB |
| Load the libraries | about 30 s | about 30 s |
| Load the model | 0.3 to 4.3 s | 0.3 to 4.7 s |
| One country, alone (median) | 0.15 to 0.70 s | 0.26 to 1.5 s |
| One country, related series (median) | 0.6 to 3.9 s | 0.8 to 1.2 s, and 21 s in one round |

About 0.7 GB of the memory is the libraries. Text steering also needs a 1.2 GB text
encoder. The trend needs no download and no measurable time.

### How it was run

`chronos-forecasting` 3.0.0, `torch` 2.14.1, `peft` 0.22.0, `transformers` 5.27.1, on an
RTX 3060 Ti (the costs above excepted). Model versions on Hugging Face:

| Model | Normal | Synth |
|---|---|---|
| Chronos-3 tiny | `54f1ce6` | `9340913` |
| Chronos-3 mini | `beab35f` | `3570314` |
| Chronos-3 small | `970fce7` | `af4bca2` |
| Chronos-3 base | `b65dbfd` | `4fd8fc6` |
| Chronos-2 | `915ec43` | |
| Qwen3-Embedding-0.6B (text encoder) | `97b0c61` | |

Downloaded in all: 4.5 GB of models, of which 1.2 GB is the text
encoder. Models, environment and scripts are outside the repository, and nothing was added
to `pipeline/`. A second, separately written calculation from the release files gave the same
simple guesses, the same figures for mini in all three ways, and the same text and 2025
tables.

Limits: the published series are today's corrected version, the best simple guess was
picked on the same years it is judged on (all five are shown above), and only
yearly mean temperature was tested, not rain and not monthly values.
