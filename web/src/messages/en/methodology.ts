// The Methodology page: the short version of docs/design/methodology.md. The numbers of the
// method come from the pipeline's method files. A parameter that is "yes" or "no" says
// whether the data set in use has the ERA5 series beyond the mean temperature (`more`).
export default {
  title: "Methodology",
  description:
    "How Climate Diary turns weather records into country values and trends, and where the " +
    "numbers are weak.",
  lead:
    "How weather records become one value per country and year, when a year is shown, and where " +
    "the numbers are weak.",
  short:
    "This page is the short version. The full method, with the tests behind each choice, is in " +
    "<a>the methodology note</a>.",

  sourcesTitle: "Where the data comes from",
  sourceMean:
    "<strong>Weather stations, mean temperature:</strong> NOAA's Global Historical Climatology " +
    "Network Monthly (GHCN-Monthly), version 4, in its adjusted form: NOAA corrects stations for " +
    "moves, new instruments and changed observing times. A station's year counts only when all " +
    "twelve months have a value.",
  sourceOthers:
    "<strong>Weather stations, everything else:</strong> NOAA's Global Summary of the Year " +
    "(GSOY): maximum and minimum temperature, extremes, rain and snow, day counts and degree " +
    "days. GSOY is quality checked but not adjusted for changes at the stations.",
  sourceEra5:
    "<strong>ERA5 reanalysis</strong> (Copernicus, through the World Bank): a reconstruction of " +
    "past weather made by a weather model fed with observations, for mean temperature{more, " +
    "select, yes {, maximum and minimum temperature and precipitation} other {}} in every " +
    "country. It is not a measurement.",
  sourceGpcc:
    "<strong>GPCC</strong> (Global Precipitation Climatology Centre, at Deutscher Wetterdienst): " +
    "monthly precipitation on a grid made from rain gauges, for the world, its regions and the " +
    "comparisons of countries with them.",
  sourceGlobal:
    "<strong>Atmospheric carbon dioxide</strong> from the NOAA Global Monitoring Laboratory and " +
    "<strong>sea ice extent</strong> from the National Snow and Ice Data Center. These are " +
    "global or polar series, not country values.",
  sourceEmissions:
    "<strong>Fossil CO2 emissions</strong> of each country from the Global Carbon Project. They " +
    "come from fuel statistics, not from weather records.",
  sourceShapes:
    "<strong>Country shapes</strong> from Natural Earth. A station belongs to the country whose " +
    "shape holds its coordinates, or else to the nearest one.",
  sourcesMore:
    "The <a>About page</a> credits every source and states its terms; the <a2>data page</a2> " +
    "says which version of the data this site was built from.",

  countTitle: "Which station values count",
  count:
    "GSOY gives a yearly value only when no month of the year is missing, but it lets a month be " +
    "missing up to five days. So yearly totals and day counts can be a little low where a " +
    "station has gaps, and the data does not say by how much. They are used as published.",
  dropped:
    "Values that cannot be right are dropped, such as a year with no rain at all at a station " +
    "that is normally wet, or a year whose rain amounts were recorded several times too small. " +
    "So is the precipitation of a few years that a check of the daily values proved wrong, " +
    "for example because months without data were entered as dry. " +
    "Some precipitation values taken from weather messages are dropped " +
    "too, as GSOY itself advises caution with them. The <a>quality rules</a> list every limit.",

  anomaliesTitle: "Normals and anomalies",
  anomalies:
    "Stations stand in warm valleys and on cold hills, and they open and close. Averaging their " +
    "raw values would make a country seem warmer or colder just because the list of stations " +
    "changed. So each station is compared with itself: its <strong>anomaly</strong> is the " +
    "difference between a year and the station's <strong>normal</strong>, its usual value. For " +
    "rain and the wettest day it is the year as a share of the normal, so that a wet and a dry " +
    "station weigh the same.",
  baseline:
    "Results are shown against {base}, the standard period of the World Meteorological " +
    "Organization. This is the <strong>baseline</strong>: an anomaly of zero, or 100 % of normal " +
    "for rain, means the same as that period.",
  normals:
    "A station does not need to cover the baseline. The pipeline estimates all station normals " +
    "of a country together, from the years the stations share, and then moves the whole series " +
    "so that the country's baseline mean is zero. A station needs at least {years} years of " +
    "values, overlapping those of other stations, to take part. After a gap of {gap} years or " +
    "more it is treated as a new station, because a long gap often means something changed.",

  countryTitle: "How a country's value is made",
  countryBoxes:
    "The country is cut into grid boxes of {degrees}° by {degrees}° (about 280 km across at the " +
    "equator).",
  countryMeans: "In each box, the anomalies of the stations in it are averaged.",
  countryWeights:
    "The boxes are averaged, each weighted by how much of the country's area it covers. A box " +
    "with many stations counts no more than a box with one, so a crowded city region cannot " +
    "speak for the whole country.",
  countryValue:
    "The value in its own unit (degrees, millimetres or days) is the country's normal for the " +
    "baseline combined with the anomaly.",

  coverageTitle: "When a year is shown",
  coverage: "A country's year is shown only when both of these hold:",
  coverageBoxes:
    "stations report in at least {share} of the grid boxes in which the country ever had one;",
  coverageStations:
    "at least {stations} stations report, or {few} for a country of at most {area} km².",
  coverageGap:
    "A year that fails is a gap. Nothing is guessed to fill it, neither from other years nor " +
    "from neighbouring countries. A series also needs {years} years of the baseline that pass, " +
    "and a country needs 30 shown years for its station series to be shown at all.",
  band:
    "With each year the data records how many stations and grid boxes stand behind it, and, " +
    "where more than one station reports, an <strong>uncertainty band</strong>: the {share} " +
    "range of the country value when the stations are drawn again at random, {times} times. It " +
    "shows how much the value depends on which stations happen to report. It does not cover " +
    "changes at the stations themselves.",

  trendsTitle: "Decades and trends",
  trendsDecade:
    "A <strong>decade's value</strong> is the mean of its shown years, given when at least " +
    "{shown} of its {years} years are shown.",
  trendsTrend:
    "A <strong>trend</strong> is the straight line that fits the shown years best (least " +
    "squares), as a change per decade, with a {share} confidence interval that is widened " +
    "because one warm year tends to follow another.",
  trendsSince:
    "Trends are given since {since}, the same window for every country, and over the whole " +
    "record. A trend needs shown years in the first and the last decade of its window, at least " +
    "{share} of its years and at least {years} years. Otherwise there is not enough data, and no " +
    "number is given.",
  trendsNormals:
    "The <strong>change between two normals</strong> is the difference between the means of " +
    "{base} and {early}, when both have at least {years} shown years.",
  trendsZero:
    "If a trend's interval includes zero, the right reading is that there is no clear trend.",
  trendsTheilSen:
    "A second estimate that is less swayed by unusual years (the Theil–Sen slope) goes into the " +
    "data tables, as a check.",
  trendsSmooth:
    "The pipeline looks for no turning points and fits no bending curves: on short or patchy " +
    "records those changed with every new year of data. It also computes a smoothed line over " +
    "{years} years, only as a guide for the eye.{drawn, select, yes { The country charts draw it " +
    "as a thick pale line and read no number from it.} other {}}",

  chosenTitle: "Stations, ERA5 and which one you see",
  chosenMean:
    "For mean temperature the adjusted GHCN-Monthly stations come first. Where they give fewer " +
    "than 30 shown years and GSOY gives at least 30, the country takes GSOY, and its page says " +
    "why.",
  chosenOthers:
    "For every other measurement the GSOY stations come first{more, select, yes {} other {; no " +
    "other source on this site covers them}}.",
  chosenEra5:
    "Where a country's stations give no series of mean{more, select, yes {, maximum or minimum} " +
    "other {}} temperature (fewer than 30 shown years, or no baseline), ERA5 stands in, under " +
    "its own name. It never fills a gap in a station series, and no trend mixes the two.",
  era5Extremes:
    "ERA5's maximum and minimum temperature are less sure than its mean, most of all in the " +
    "tropics. They are averages over a whole area, often milder than what a station measures, so " +
    "their change says more than their level. They are not sure enough to say whether days or " +
    "nights warmed faster in a country.",
  era5Islands:
    "Small islands have no ERA5 maximum or minimum: the model gives them the air over the sea, " +
    "where day and night hardly differ. The rule leaves out every place where the two are less " +
    "than {degrees} °C apart on average.",
  era5Rain:
    "ERA5's precipitation is only a line beside a station series, with a note on how closely it " +
    "follows the stations from year to year. It never stands in and has no trend here: over the " +
    "decades it shifts with the observations fed into the model, and disagrees with rain gauges.",
  era5Lines:
    "Beside a station series, ERA5 is a comparison line with trends of its own. Where the gap " +
    "between the two trends since 1971 is larger than their two 95 % margins of error added " +
    "together, the country page says so and gives both.",
  era5Map:
    "On the map, countries shown from ERA5 are dotted. The map holds only their anomalies, since " +
    "ERA5's values over a country's whole area are not mixed with the stations': the value view " +
    "shows no number for them, and their pages give the values.",
  era5Anomalies:
    "Only anomalies are compared. ERA5 averages the whole area of a country, while stations " +
    "stand where people live and measure, often lower and nearer the coast.",
  era5Agree:
    "ERA5 follows the stations closely where there are many of them, and can differ more where " +
    "they are few. The comparison is described in <a>the ERA5 section</a> of the methodology " +
    "note.",
  berkeley:
    "The method was also tested against Berkeley Earth, an independent analysis whose licence " +
    "does not allow its values to be shown here: the two agreed well where stations are many and " +
    "stable, and less where the station network changed. The figures are in <a>the test " +
    "results</a>.",

  worldTitle: "The world",
  worldEra5:
    "The world's mean{more, select, yes {, maximum and minimum temperature are} other { " +
    "temperature is}} ERA5's: the mean of every country weighted by its land area, Antarctica " +
    "included. It is the world's land, not land and ocean, so it warms faster than the global " +
    "figures in the news.",
  worldRain:
    "The precipitation of the world and its regions is GPCC's, {first}–{last}: the mean over all " +
    "their land, the world's without Antarctica. Where a grid cell has no gauge, the value is " +
    "estimated from gauges farther away or, with none within about 5°, set to the long-term " +
    "average, which hides any change there. A year is shown only when at least {share} of the land " +
    "is in cells with a gauge in at least {months} months.",
  worldRainCare:
    "GPCC's series end in {last}, since this edition is wrong in China after that, so their " +
    "normal rests on the {years} years {from}–{last}. The interval of a trend leaves out changes " +
    "of the gauges, and part of a rise in snowy regions can come from gauges catching rain better " +
    "than snow. More is in <a>the GPCC note</a>.",
  worldOthers:
    "For every other climate measurement on the map, the world's series is the mean of the " +
    "countries the map colours, weighted by their land area. A year is shown only when those countries cover " +
    "at least {share} of the world's land, and the World page says how much they cover. Weather " +
    "stations with long records are densest in North America, Europe and Australia, so these " +
    'series lean on them; they are called "countries with records".',
  worldWhy: "Why it is made this way is in <a>the world series note</a>.",

  stripesTitle: "Warming stripes",
  stripes:
    "A country page with yearly mean temperature anomalies shows them as <strong>warming " +
    "stripes</strong>: one stripe per year, blue where the year was colder than the {base} mean " +
    "and red where it was warmer. The idea comes from {author}, whose graphics at " +
    "<a>showyourstripes.info</a> are shared under <a2>CC BY 4.0</a2>. The pictures here are " +
    "drawn from this site's data.",
  stripesScale:
    "Every country has the <strong>same colour scale</strong>: nine steps of ColorBrewer's " +
    "red–blue palette, blended between steps, reaching {degrees} °C each side of the mean. A " +
    "year further out takes the end colour. So a shade means the same difference everywhere.",
  stripesDiffer:
    "This differs from showyourstripes.info, which centres each place on its 1961–2010 mean and " +
    "fits the colours to how much that place varies. The two pictures of a country can look " +
    "different.",
  stripesGap:
    "A year without a value, because it fails the <a>coverage rule</a>, is a gap that is " +
    "hatched. Nothing is filled in.",

  readTitle: "How each measurement is read",
  readMeasurement: "Measurement",
  readHow: "How to read it",
  readTemperature: "Mean, maximum and minimum temperature",
  readTemperatureHow:
    "Anomaly in °C. In GSOY the mean is halfway between the average daily high and the average " +
    "daily low, not an average over all hours.",
  readExtremes: "Highest and lowest temperature of the year",
  readExtremesHow:
    "Anomaly of each station's yearly extreme, averaged over the country. It is not the " +
    "country's record, which would rise just by adding stations.",
  readRain: "Precipitation and wettest day",
  readRainHow: "Percent of normal.",
  readDays: "Days above or below a threshold",
  readDaysHow:
    "Days per year. The thresholds are United States ones (such as 90 °F, 32.2 °C), not the " +
    "international climate indices. Where a threshold is never reached, or is " +
    "reached on more than {days} days a year, it does not apply: such a count could only move " +
    "by the days that stations miss.",
  readFrostFree: "Frost-free days in a row around summer",
  readFrostFreeHow:
    "Days per year: those between the last freeze of spring and the first freeze of autumn, a " +
    "freeze being a daily minimum of 0 °C or less. The year runs from January to December in " +
    "the northern hemisphere, and from August to July in the southern, named by the year it " +
    "ends in. A side without a freeze counts to that end of the year. No year is left out for " +
    "being mild, but none can count more than its 365 or 366 days, so where winters often pass " +
    "without a freeze the count can rise less than the season does. Where more than {limit} of " +
    "the station-years of {base} have no freeze on a side, it is not shown.",
  readDegreeDays: "Heating and cooling degree days",
  readDegreeDaysHow:
    "How far and how long temperatures were below or above 18.3 °C. A heating year runs from " +
    "July to June in the northern hemisphere, a cooling year in the southern; both are named by " +
    "the year they end in.",
  readSnow: "Snowfall",
  readSnowHow: "Kept per station, not combined into countries: too few stations record it.",
  readEmissions: "Fossil CO2 emissions, in total and per person",
  readEmissionsHow:
    "Values, not anomalies. {note} Per person is the total divided by the population the same " +
    "data set gives, from 1950 on. Kosovo's emissions are counted apart from Serbia's from 2000 " +
    "on and are not shown, since the map draws one shape. For countries that were part of a " +
    "larger state, such as the Soviet Union, the source also gives values for the years before " +
    "they were on their own.",

  limitsTitle: "Known limits",
  limitsAdjusted:
    "Except for mean temperature from GHCN-Monthly, station records are not adjusted for moves, " +
    "new instruments or changed observing times. Such changes can bend a trend.",
  limitsCities: "No adjustment is made for the extra warmth of cities.",
  limitsFew: "Where there are few stations, there are gaps, wide bands or no series.",
  limitsMissed:
    "Yearly totals and counts can be low where a station missed days, and an extreme can fall on " +
    "a missed day.",
  limitsTerms:
    "Many suppliers feed NOAA's collections, and the terms of some do not allow commercial use. " +
    "Published files that hold their values, or anything computed from them, are marked as not " +
    "for commercial use. For many other suppliers no terms of their own were found. See <a>the " +
    "suppliers</a>.",

  // What the pipeline computes and the data set in use lacks; `them` is "yes" for several.
  comingTitle: "Not on the site yet",
  coming:
    "The pipeline already works out {absent}, but the data this site reads does not carry {them, " +
    "select, yes {them} other {it}} yet.",
  comingEra5Trends: "the trends of the ERA5 series",
  comingEra5Lines: "an ERA5 comparison line beside each station series",
  comingEra5More:
    "ERA5's maximum and minimum temperature, and its precipitation beside the stations'",
  comingSmooth: "the smoothed line",
  comingProjections:
    "temperature projections (from the CMIP6 climate models, under five scenarios of future " +
    "emissions)",
  comingEmissions: "each country's fossil CO2 emissions",
  comingUndrawn: "Until it does, the country charts draw {undrawn}.",
  comingNoSmooth: "no smoothed line",
  comingNoLine: "no ERA5 line beside the station series",
  comingModels: "Projections are model results about the future, not observations.",
} as const;
