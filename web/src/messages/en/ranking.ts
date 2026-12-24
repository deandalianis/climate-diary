// The countries ranked by warming (docs/design/compare.md, "The ranking").
export default {
  title: "Countries ranked by warming",
  description:
    "How fast {total} countries and territories warmed from {first} to {last}, with how sure " +
    "each place is and the weather stations behind it.",
  lead:
    "{total} countries and territories by the trend of their mean temperature, {first}–{last}. " +
    "The order is less certain than it looks.",
  sureTitle: "How sure is a place?",
  sure:
    "The ranges of places are wide: half of them span {median} places or more. Only {upper} of " +
    "the {total} are clearly in the upper half, and {lower} in the lower half. Ranges that " +
    "overlap do not settle which of two countries warmed faster.",
  region: "Region",
  allRegions: "All regions",
  hide: "Hide countries without a station trend",
  showing: "Showing {shown} of {total}. Places stay those among all {total}.",
  none: "No country fits this choice.",
  columnPlace: "Place",
  columnCountry: "Country",
  columnRate: "ERA5 trend, °C per decade",
  columnRange: "Range of places",
  columnStation: "Weather stations' trend",
  columnLess: "Stations less ERA5",
  columnRecords: "Station records",
  noStationTrend: "No station trend",
  whyNoStations: "no station series",
  whyNotEnoughData: "not enough data for a series",
  whyNotApplicable: "not applicable",
  noRecords:
    "No station in a typical year{years, plural, =0 {} one {; # year has a value} other {; # " +
    "years have a value}}",
  records:
    "{stations, plural, one {# station} other {# stations}}, {years, plural, one {# year} other " +
    "{# years}}, {land} of land near one",
  how: "How to read this",
  howOrder:
    "The order is by the ERA5 reanalysis, a model reconstruction of the weather from " +
    "observations. It is made the same way for every country and has no gaps, so the rates can " +
    "be compared. The page of a country may give the trend of its weather stations instead.",
  howRange:
    "The range of places holds the true place of a country about 95 times in 100, for one " +
    "country at a time. It comes from testing the difference between every two countries, with " +
    "a correction for the many tests. Equal rates share a place.",
  howStations:
    "ERA5 has a number everywhere, also where hardly anyone measured. The station columns show " +
    "what stands beside it: the stations in a typical year, how many of the {window} years " +
    "have a value, and the share of the country's land in grid boxes with a station in a " +
    "typical year. A row without a station trend rests on the model alone.",
  howLess:
    "“Stations less ERA5” is the difference between the two trends over the same years, with " +
    "its 95 % interval. Where the interval leaves out zero, the two sources differ.",
  howErrors:
    "The ranges do not cover errors of ERA5 itself. Those are larger where few observations " +
    "feed it, and shifts are likeliest around 1979, when satellites came in.",
  howTerritories:
    "The list has Antarctica, uninhabited islands and many small territories. The smallest take " +
    "the value of the few grid cells they touch, which can be mostly sea.",
  toCompare: "Compare places on a chart",
} as const;
