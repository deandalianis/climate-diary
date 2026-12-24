// The charts of the country pages (docs/design/country-charts.md) and their readout, which the
// other charts share.
export default {
  groupTemperature: "Temperature",
  groupPrecipitation: "Precipitation",
  groupSnow: "Snow",
  groupOther: "Other",
  groupFires: "Fires",
  groupEmissions: "CO2 emissions",

  // `name` is a measurement.
  titleEra5: "{name}, ERA5 reanalysis",
  axisAgainst: "{unit} against {base}",
  axisShare: "{unit} ({base} = 100)",

  legend: "Legend",
  range: "95 % range",
  decadeMean: "Decade mean",
  trendSince: "Trend since {first}",
  trendYears: "Trend {first}–{last}",
  trendInterval: "{trend}, with its 95 % interval",
  smooth: "Smoothed line, a guide for the eye",

  howMade: "How this is made",
  showTable: "Show as table",
  caption: "{title}, year by year",
  columnYear: "Year",
  columnValue: "Value",
  columnAgainst: "Against {base}",
  columnStations: "Stations",
  notShown: "Not shown",
  notShownWhy: "Not shown: {reason}",
  // The ends of a range, the unit after the second.
  rangeOf: "{low} to {high} {unit}",
  percentagePoints: "percentage points",
  decades: "Decades with at least 7 of their 10 years shown",
  columnDecade: "Decade",
  columnYearsShown: "Years shown",
  columnChange: "Against the decade before",

  // The summary. `missing` is how many years of the span are not shown.
  madeShare:
    "Yearly values as a share of the {base} normal ({unit}), from {first} to {last}: {shown, " +
    "plural, one {# year} other {# years}} shown{missing, plural, =0 {} other {, # not shown}}. " +
    "Source: {source}.",
  madeAnomaly:
    "Yearly anomalies against the {base} mean, in {unit}, from {first} to {last}: {shown, " +
    "plural, one {# year} other {# years}} shown{missing, plural, =0 {} other {, # not shown}}. " +
    "Source: {source}.",
  madeValue:
    "Yearly values, in {unit}, from {first} to {last}: {shown, plural, one {# year} other {# " +
    "years}} shown{missing, plural, =0 {} other {, # not shown}}. Source: {source}.",
  highestLatest: "Highest: {high} in {highYear}. Latest: {latest} in {latestYear}.",
  highestLowest: "Highest: {high} in {highYear}. Lowest: {low} in {lowYear}.",
  latestDecade: "Mean of the latest decade with enough years, {first}–{last}: {value}.",
  latestDecadeChange:
    "Mean of the latest decade with enough years, {first}–{last}: {value}, {change} against " +
    "the decade before.",
  smoothLine:
    "The thick pale line is a smoothed (LOWESS) line through the yearly values, a guide for " +
    "the eye only.",
  lineDashed: "The dashed line is {source}, for comparison.",
  lineDotted: "The dotted line is {source}, for comparison.",
  correlation:
    "From year to year its correlation with the stations is {value}, where 1 is a perfect " +
    "match. Its long-term change is not reliable for this measurement, so it has no trend here.",
  bothTrends: "The trends of the two sources: {source}, {trend}; {otherSource}, {otherTrend}.",
  bothTrendsDiffer:
    "The trends of the two sources: {source}, {trend}; {otherSource}, {otherTrend}. They " +
    "differ by more than their margins of error added together.",
  era5Shown: "The weather station records here do not make a country series, so ERA5 is shown.",
  era5DayAndNight:
    "ERA5 is a model reconstruction of the weather, averaged over the whole area. Its daily " +
    "highs and lows can be clearly milder than those a station measures, so read their " +
    "change, not their level. Do not judge from ERA5 whether days or nights warmed faster: " +
    "it is not sure enough for that.",

  // The readout.
  prompt: "Point at the chart, or focus it and use the arrow keys, for a year's values.",
  chart: "Chart",
  roleDescription: "chart",
  readout: "{year}: {values}",
  readoutNone: "{year}: no value",
} as const;
