// A country's trends beside its region's and the world's, on its page (docs/design/compare.md).
// `a` is the country, `b` what it is compared with.
export default {
  title: "Compared with its region and the world",
  titleWorld: "Compared with the world",
  bar: "Region and world",
  temperature: "Mean temperature, {first}–{last}, from the ERA5 reanalysis for every place:",
  columnSeries: "Series",
  columnTrend: "Trend per decade",
  columnInterval: "95 % interval",
  columnDifference: "{place} less this",
  columnMeasurement: "Measurement",
  columnAgainst: "Against {place:the}",
  ofStations: "{place}, weather stations",
  // `name` is a place or a measurement.
  ofEra5: "{name}, ERA5",
  ofGpcc: "{name}, GPCC",
  since: "Trends since 1971",
  difference: "{difference} ({low} to {high})",
  detail: "{rate} against {other} {unit} per decade, {first}–{last}",
  detailDifference: "difference {difference}, 95 % interval {low} to {high}",
  yearsAlone:
    "{years, plural, one {# year is} other {# years are}} left out, when the mean was {place} " +
    "alone",
  others: "Other measurements, from weather stations",
  othersMixed: "Other measurements, from weather stations unless marked ERA5",
  othersMarked: "Other measurements, from weather stations unless marked otherwise",
  stationTrend: "Its weather stations: {rate} {unit} per decade, {first}–{last}",
  noteTested:
    "A difference is called clear when the 95 % interval of the trend of the yearly " +
    "difference leaves out zero. The interval covers year-to-year chance, not faults in the " +
    "source.",
  notePart:
    "{place} has {share} of the land of {region:the} and is part of its mean, so the " +
    "difference is smaller than against the other countries alone.",
  notePartWorld:
    "{place} is part of the world's mean, so the difference is slightly smaller than against " +
    "the rest of the world.",
  noteMost:
    "{place} is {share} of the land of {region:the}, so the region's mean is mostly that " +
    "country's.",
  noteNoSeries:
    "A region has no series of a measurement where its countries with records cover less " +
    "than half of its land in too many years.",
  noteGauges:
    "GPCC is a grid made from rain gauges and ends in {last}. The intervals leave out changes of " +
    "the gauges, and part of a rise in snowy regions can come from gauges catching rain better " +
    "than snow.",
  noteNoGauges:
    "A region has no GPCC series where too little of its land has rain gauges in too many years.",
  ranking:
    "{place} is at place {rank} of {total} by ERA5 warming since 1971; its place could be " +
    "anywhere from {best} to {worst}.",
  toRanking: "See the ranking",
  toChart: "See them on one chart",

  warmedFaster: "Warmed faster",
  warmedFasterThan: "{a} warmed faster than {b:the}.",
  warmedSlower: "Warmed more slowly",
  warmedSlowerThan: "{a} warmed more slowly than {b:the}.",
  cooledSlower: "Cooled more slowly",
  cooledSlowerThan: "{a} cooled more slowly than {b:the}.",
  cooledFaster: "Cooled faster",
  cooledFasterThan: "{a} cooled faster than {b:the}.",
  // Of a measurement other than a temperature.
  roseMore: "Rose more",
  roseMoreThan: "It rose more in {a} than in {b:the}.",
  roseLess: "Rose less",
  roseLessThan: "It rose less in {a} than in {b:the}.",
  fellLess: "Fell less",
  fellLessThan: "It fell less in {a} than in {b:the}.",
  fellMore: "Fell more",
  fellMoreThan: "It fell more in {a} than in {b:the}.",
  // Where one rose and the other did not.
  higher: "Higher trend",
  higherThan: "The trend of {a} is higher than that of {b:the}.",
  lower: "Lower trend",
  lowerThan: "The trend of {a} is lower than that of {b:the}.",
  unclear: "No clear difference",
  unclearFrom: "There is no clear difference between the trends of {a} and {b:the}.",
  alone: "Nothing to compare",
  aloneIn: "The mean of {b:the} is {a} alone, so there is nothing to compare.",
  noSeries: "No series to compare with",
  noSeriesOf: "There is no series of {b:the}.",
  noTrend: "No comparison possible",
  noTrendWith: "The years {a} and {b:the} have in common do not allow a comparison.",
} as const;
