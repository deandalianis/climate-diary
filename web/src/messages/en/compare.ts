// The compare page (docs/design/compare.md, "The compare page"). `place` is a country, a
// region or the world.
export default {
  title: "Compare countries and regions",
  description:
    "Chart the yearly climate of up to five countries, world regions or the whole world side " +
    "by side, each against its own 1991–2020 normal, with the trend of each since 1971.",
  lead:
    "Up to five countries, regions or the whole world for one measurement, each against its " +
    "own 1991–2020 normal.",
  measurement: "Measurement",
  place: "Country or region",
  choosePlace: "Choose a place",
  add: "Add",
  chosen: "Places on the chart",
  remove: "Remove {place}",
  groupWorld: "World",
  groupContinents: "Continents",
  groupRegions: "Regions",
  groupCountries: "Countries",
  loading: "Loading the series…",
  noScript:
    "This page needs JavaScript to draw a chart. Without it, see <a>the pages of all countries " +
    "and regions</a>.",
  noScriptRanking:
    "This page needs JavaScript to draw a chart. Without it, see <a2>the countries ranked by " +
    "warming</a2> or <a>the pages of all countries and regions</a>.",
  toRanking: "All countries ranked by how fast they warmed",

  noticeLoad: "The series could not be loaded. Check your connection and try again.",
  noticeChoose: "Choose a place to add.",
  noticeFull: "The chart holds up to {most} places. Remove one to add another.",
  noticeAlready: "{place} is on the chart already.",
  noticeEmpty: "No place is chosen. Add one to draw the chart.",
  noticeUnknown: "Left out, as this data has no such place: {places}.",
  noticeRepeated: "A place named twice is drawn once.",
  noticeExtra: "Only the first {most} places are drawn.",
  noticeMeasurement: "This data has no such measurement to compare, so mean temperature is shown.",
  noticeNone: "None of the chosen places has a series of this measurement: {name}.",

  figure: "{name}: {places}",
  figurePlace: "{place:the}",
  axis: "{name}: difference from the 1991–2020 mean of each place, {unit}",
  axisRatio: "{name}: percent of the 1991–2020 mean of each place",
  lines:
    "Thin lines are the years, thick lines a smoothed (LOWESS) guide for the eye. A gap is a " +
    "year without a value.",
  trends: "Trend of each place since 1971",
  values: "Every value as a table",
  caption: "{name}, {unit}, by year",
  year: "Year",
  columnPlace: "Place",
  columnTrend: "Trend per decade",
  columnInterval: "95 % interval",
  columnYears: "Years",
  columnAbout: "About the series",
  noTrend: "No trend",
  noTrendWhy: "No trend: {reason}",
  noClearTrend: "no clear trend",
  land: "A mean of the countries with records, which had {share} of its land in {year}.",
  gauged: "In {year}, {share} of its land was in grid cells with a rain gauge.",
  most: "{place} is {share} of its land.",
  missingCountry: "Not enough data for a series here.",
  missingRegion:
    "No series: in too few years do the countries with records cover half of the land.",
  missingWorld:
    "No series: in too few years do the countries with records cover a quarter of the land.",
  missingGauges: "No series: in too many years too little of the land has rain gauges.",
  missingAbsent: "This data has no series of it here.",
  missingNotApplicable: "Not applicable here.",
  untested:
    "The page does not say which of the chosen places changed faster: intervals that overlap " +
    "do not settle it. The page of each country has a tested comparison with its region and " +
    "the world.",

  how: "How to read this",
  howStations: "Every measurement is from weather stations.",
  // `names` starts the sentence: the measurements that are from ERA5 for every place.
  howEra5:
    "{names} {count, plural, one {is} other {are}} from the ERA5 reanalysis for every place, so " +
    "all lines are made the same way. {rain, select, yes {Except for precipitation, every} other {Every}} other measurement is " +
    "from weather stations. A " +
    "country's own page may show its temperature from stations instead, with a different " +
    "trend{count, plural, one {.} other {. The two can differ clearly for the maximum and the " +
    "minimum. Small islands have no ERA5 maximum or minimum, since the model gives them the " +
    "air over the sea.}}",
  howGpcc:
    "Precipitation is from GPCC, a grid made from rain gauges, for every place compared, " +
    "and ends in {last}. A country has it only where its weather stations make a series. A country's own page shows its weather stations instead, with a trend that can " +
    "differ. The intervals leave out changes of the gauges, and part of a rise in snowy regions " +
    "can come from gauges catching rain better than snow.",
  howMeans:
    "For a region or the world, a measurement from stations is the mean of the countries with " +
    "records, weighted by their land. A region's year is shown only when those countries " +
    "cover at least half of its land, the world's when they cover a quarter.",
  howNormal:
    "Each line is a difference from that place's own normal. It shows how much a place " +
    "changed, not whether it is warmer or wetter than another. The normal is always " +
    "1991–2020; another period would move the zero line but not the trends.",
  howRegions:
    "The regions are those of the United Nations' M49 standard, a grouping for statistics that " +
    "implies no view on the political affiliation of any country or territory.",
  toMethodology: "How the numbers are made",
} as const;
