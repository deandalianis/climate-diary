// The weather stations on the map and on the country pages (docs/design/stations.md).
export default {
  notKnown: "Not known",
  noYears: "None",
  years: "{span} ({years, plural, one {# year} other {# years}})",
  summary:
    "{reported} of the {every} stations that have measured {name:low} have a value in {year}.",
  matches: "{count, plural, one {# matches} other {# match}} the name.",

  // The list of a country page.
  heading: "Weather stations",
  lead:
    "This data version lists <span>{count}</span> weather {total, plural, one {station} other " +
    "{stations}} in {place}.",
  noneMeasured: "None has a value of a measurement on the map.",
  needsScript: "The list needs JavaScript. The stations table is among the <a>downloads</a>.",
  show: "Show the stations",
  measurement: "Measurement",
  year: "Year",
  name: "Station name",
  station: "Station",
  elevation: "Elevation",
  yearsWithData: "Years with data",
  value: "Value",
  valueOf: "{name}, {year}",
  terms: "Not for commercial use: the value comes from a <a>supplier</a> whose terms forbid it.",
  termsMark: ", not for commercial use",
  more: "Show more",
  about:
    "Years with data count any measurement. Values that failed the <a>quality checks</a> are " +
    "left out.",
  loading: "Loading the stations…",
  failed: "The stations could not be loaded.",
  again: "Try again",
} as const;
