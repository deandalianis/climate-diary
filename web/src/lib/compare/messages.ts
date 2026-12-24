// Every sentence of the compare page, the ranking and the comparison on a country page
// (docs/design/compare.md). Each is whole, with its names and numbers as parameters, so that
// it can move into message files as it is.
import type { Compare } from "../data/schema";

type Comparison = NonNullable<Compare["measurements"][string]["comparisons"]>[number];
export type Result = Comparison["result"];

/** Places whose name takes an article inside a sentence. */
const IN_TEXT: Readonly<Record<string, string>> = {
  WLD: "the world",
  XAM: "the Americas",
  XCB: "the Caribbean",
};

/** The name of a place inside a sentence: "the world", "Greece". */
export const inText = (code: string, name: string): string => IN_TEXT[code] ?? name;

export const RESTRICTED = "Not for commercial use";

export const COMPARE = {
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
  remove: (name: string) => `Remove ${name}`,
  groups: {
    world: "World",
    continents: "Continents",
    regions: "Regions",
    countries: "Countries",
  },
  loading: "Loading the series…",
  noScript: "This page needs JavaScript to draw a chart. Without it, see",
  noScriptRanking: "the countries ranked by warming",
  noScriptOr: "or",
  noScriptCountries: "the pages of all countries and regions",
  toRanking: "All countries ranked by how fast they warmed",
} as const;

export const NOTICES = {
  load: "The series could not be loaded. Check your connection and try again.",
  choose: "Choose a place to add.",
  full: (most: number) => `The chart holds up to ${most} places. Remove one to add another.`,
  already: (name: string) => `${name} is on the chart already.`,
  empty: "No place is chosen. Add one to draw the chart.",
  unknown: (places: string) => `Left out, as this data has no such place: ${places}.`,
  repeated: "A place named twice is drawn once.",
  extra: (most: number) => `Only the first ${most} places are drawn.`,
  measurement: "This data has no such measurement to compare, so mean temperature is shown.",
  none: (measurement: string) =>
    `None of the chosen places has a series of this measurement: ${measurement}.`,
} as const;

export const CHART = {
  axis: (measurement: string, unit: string) =>
    `${measurement}: difference from the 1991–2020 mean of each place, ${unit}`,
  axisRatio: (measurement: string) => `${measurement}: percent of the 1991–2020 mean of each place`,
  lines:
    "Thin lines are the years, thick lines a smoothed (LOWESS) guide for the eye. A gap is a " +
    "year without a value.",
  trends: "Trend of each place since 1971",
  values: "Every value as a table",
  caption: (measurement: string, unit: string) => `${measurement}, ${unit}, by year`,
  year: "Year",
  columns: {
    place: "Place",
    trend: "Trend per decade",
    interval: "95 % interval",
    years: "Years",
    about: "About the series",
  },
  noTrend: (reason: string | null) => (reason ? `No trend: ${reason}` : "No trend"),
  noClearTrend: "no clear trend",
  interval: (low: string, high: string) => `${low} to ${high}`,
  land: (share: string, year: number) =>
    `A mean of the countries with records, which had ${share} of its land in ${year}.`,
  most: (country: string, share: string) => `${country} is ${share} of its land.`,
  missing: {
    country: "Not enough data for a series here.",
    region: "No series: in too few years do the countries with records cover half of the land.",
    world: "No series: in too few years do the countries with records cover a quarter of the land.",
    absent: "This data has no series of it here.",
    notApplicable: "Not applicable here.",
  },
  untested:
    "The page does not say which of the chosen places changed faster: intervals that overlap " +
    "do not settle it. The page of each country has a tested comparison with its region and " +
    "the world.",
} as const;

const inSentence = (name: string) => `${name.charAt(0).toLowerCase()}${name.slice(1)}`;
const list = new Intl.ListFormat("en-GB", { type: "conjunction" });

export const HOW = {
  title: "How to read this",
  /** `era5` names the measurements that are from ERA5 for every place. */
  sources: (era5: readonly string[]) => {
    if (era5.length === 0) return "Every measurement is from weather stations.";
    const names = list.format(era5.map(inSentence));
    return (
      `${names.charAt(0).toUpperCase()}${names.slice(1)} ${era5.length === 1 ? "is" : "are"} ` +
      "from the ERA5 reanalysis for every place, so all lines are made the same way. Every " +
      "other measurement is from weather stations. A country's own page may show its " +
      "temperature from stations instead, with a different trend" +
      (era5.length === 1
        ? "."
        : ". The two can differ clearly for the maximum and the minimum. Small islands have no " +
          "ERA5 maximum or minimum, since the model gives them the air over the sea.")
    );
  },
  paragraphs: [
    "For a region or the world, a measurement from stations is the mean of the countries with " +
      "records, weighted by their land. A region's year is shown only when those countries " +
      "cover at least half of its land, the world's when they cover a quarter.",
    "Each line is a difference from that place's own normal. It shows how much a place " +
      "changed, not whether it is warmer or wetter than another. The normal is always " +
      "1991–2020; another period would move the zero line but not the trends.",
    "The regions are those of the United Nations' M49 standard, a grouping for statistics that " +
      "implies no view on the political affiliation of any country or territory.",
  ],
  methodology: "How the numbers are made",
} as const;

/** What a country's trend is against another place's, in a sentence. */
type Verdict = (country: string, other: string) => string;
interface VerdictWords {
  sentence: Verdict;
  short: string;
}

const clear = (short: string, sentence: Verdict): VerdictWords => ({ short, sentence });

/** By direction of both rates and of their difference; `mixed` where one rose and one did not. */
export const VERDICTS = {
  temperature: {
    rose: {
      higher: clear("Warmed faster", (a, b) => `${a} warmed faster than ${b}.`),
      lower: clear("Warmed more slowly", (a, b) => `${a} warmed more slowly than ${b}.`),
    },
    fell: {
      higher: clear("Cooled more slowly", (a, b) => `${a} cooled more slowly than ${b}.`),
      lower: clear("Cooled faster", (a, b) => `${a} cooled faster than ${b}.`),
    },
  },
  other: {
    rose: {
      higher: clear("Rose more", (a, b) => `It rose more in ${a} than in ${b}.`),
      lower: clear("Rose less", (a, b) => `It rose less in ${a} than in ${b}.`),
    },
    fell: {
      higher: clear("Fell less", (a, b) => `It fell less in ${a} than in ${b}.`),
      lower: clear("Fell more", (a, b) => `It fell more in ${a} than in ${b}.`),
    },
  },
  mixed: {
    higher: clear("Higher trend", (a, b) => `The trend of ${a} is higher than that of ${b}.`),
    lower: clear("Lower trend", (a, b) => `The trend of ${a} is lower than that of ${b}.`),
  },
  unclear: clear(
    "No clear difference",
    (a, b) => `There is no clear difference between the trends of ${a} and ${b}.`,
  ),
  alone: clear(
    "Nothing to compare",
    (a, b) => `The mean of ${b} is ${a} alone, so there is nothing to compare.`,
  ),
  no_series: clear("No series to compare with", (_, b) => `There is no series of ${b}.`),
  no_trend: clear(
    "No comparison possible",
    (a, b) => `The years ${a} and ${b} have in common do not allow a comparison.`,
  ),
} as const;

export const SECTION = {
  title: "Compared with its region and the world",
  titleWorld: "Compared with the world",
  bar: "Region and world",
  temperature: (first: number, last: number) =>
    `Mean temperature, ${first}–${last}, from the ERA5 reanalysis for every place:`,
  columns: {
    place: "Series",
    trend: "Trend per decade",
    interval: "95 % interval",
    difference: (country: string) => `${country} less this`,
    measurement: "Measurement",
    against: (place: string) => `Against ${place}`,
  },
  stations: (country: string) => `${country}, weather stations`,
  era5: (place: string) => `${place}, ERA5`,
  since: "Trends since 1971",
  difference: (difference: string, low: string, high: string) =>
    `${difference} (${low} to ${high})`,
  detail: (rate: string, other: string, unit: string, first: number, last: number) =>
    `${rate} against ${other} ${unit} per decade, ${first}–${last}`,
  detailDifference: (difference: string, low: string, high: string) =>
    `difference ${difference}, 95 % interval ${low} to ${high}`,
  yearsAlone: (years: number, country: string) =>
    years === 1
      ? `1 year is left out, when the mean was ${country} alone`
      : `${years} years are left out, when the mean was ${country} alone`,
  others: "Other measurements, from weather stations",
  othersMixed: "Other measurements, from weather stations unless marked ERA5",
  stationTrend: (rate: string, unit: string, first: number, last: number) =>
    `Its weather stations: ${rate} ${unit} per decade, ${first}–${last}`,
  notes: {
    tested:
      "A difference is called clear when the 95 % interval of the trend of the yearly " +
      "difference leaves out zero. The interval covers year-to-year chance, not faults in the " +
      "source.",
    part: (country: string, region: string, share: string) =>
      `${country} has ${share} of the land of ${region} and is part of its mean, so the ` +
      "difference is smaller than against the other countries alone.",
    partWorld: (country: string) =>
      `${country} is part of the world's mean, so the difference is slightly smaller than ` +
      "against the rest of the world.",
    most: (country: string, region: string, share: string) =>
      `${country} is ${share} of the land of ${region}, so the region's mean is mostly ` +
      "that country's.",
    noSeries:
      "A region has no series of a measurement where its countries with records cover less " +
      "than half of its land in too many years.",
  },
  ranking: (country: string, place: number, total: number, best: number, worst: number) =>
    `${country} is at place ${place} of ${total} by ERA5 warming since 1971; its place could ` +
    `be anywhere from ${best} to ${worst}.`,
  toRanking: "See the ranking",
  toChart: "See them on one chart",
} as const;

export const REGION = {
  own: "Region with series of its own",
  continent: "Continent, with its regions",
  regionOf: (continent: string) => `Region of ${continent}`,
  regions: "Regions",
  worldAndPoles: "The world and the polar regions",
  notShown:
    "A measurement needs a 1991–2020 baseline and at least 30 years in which the countries " +
    "with records cover half of the region's land.",
  countries: "Countries",
  heading: (region: string) => `Countries of ${region}`,
  subregions: (region: string) => `Regions of ${region}`,
  share: (share: string) => `${share} of the land`,
  most: (country: string, share: string) =>
    `${country} is ${share} of the land, so the mean is mostly that country's.`,
  m49:
    "The grouping is the United Nations' M49 standard, made for statistics. It implies no view " +
    "on the political affiliation of any country or territory.",
  toChart: "Compare this region with others",
  toRanking: "Its countries ranked by warming",
} as const;

export const RANKING = {
  title: "Countries ranked by warming",
  description: (total: number, first: number, last: number) =>
    `How fast ${total} countries and territories warmed from ${first} to ${last}, with how sure ` +
    "each place is and the weather stations behind it.",
  lead: (total: number, first: number, last: number) =>
    `${total} countries and territories by the trend of their mean temperature, ` +
    `${first}–${last}. The order is less certain than it looks.`,
  sureTitle: "How sure is a place?",
  sure: (upper: number, lower: number, total: number, median: number) =>
    `The ranges of places are wide: half of them span ${median} places or more. Only ${upper} of ` +
    `the ${total} are clearly in the upper half, and ${lower} in the lower half. Ranges that ` +
    "overlap do not settle which of two countries warmed faster.",
  region: "Region",
  allRegions: "All regions",
  hide: "Hide countries without a station trend",
  showing: (shown: number, total: number) =>
    `Showing ${shown} of ${total}. Places stay those among all ${total}.`,
  none: "No country fits this choice.",
  columns: {
    place: "Place",
    country: "Country",
    rate: "ERA5 trend, °C per decade",
    range: "Range of places",
    station: "Weather stations' trend",
    less: "Stations less ERA5",
    records: "Station records",
  },
  noStationTrend: "No station trend",
  why: {
    no_stations: "no station series",
    not_enough_data: "not enough data for a series",
    not_applicable: "not applicable",
  },
  range: (best: number, worst: number) => (best === worst ? `${best}` : `${best}–${worst}`),
  interval: (low: string, high: string) => `${low} to ${high}`,
  noRecords: (years: number) =>
    years === 0
      ? "No station in a typical year"
      : `No station in a typical year; ${years} ${years === 1 ? "year has" : "years have"} a value`,
  records: (stations: number, years: number, land: string) =>
    `${stations} ${stations === 1 ? "station" : "stations"}, ${years} ` +
    `${years === 1 ? "year" : "years"}, ${land} of land near one`,
  how: "How to read this",
  paragraphs: (window: number) => [
    "The order is by the ERA5 reanalysis, a model reconstruction of the weather from " +
      "observations. It is made the same way for every country and has no gaps, so the rates can " +
      "be compared. The page of a country may give the trend of its weather stations instead.",
    "The range of places holds the true place of a country about 95 times in 100, for one " +
      "country at a time. It comes from testing the difference between every two countries, with " +
      "a correction for the many tests. Equal rates share a place.",
    "ERA5 has a number everywhere, also where hardly anyone measured. The station columns show " +
      `what stands beside it: the stations in a typical year, how many of the ${window} years have a ` +
      "value, and the share of the country's land in grid boxes with a station in a typical " +
      "year. A row without a station trend rests on the model alone.",
    "“Stations less ERA5” is the difference between the two trends over the same years, with its " +
      "95 % interval. Where the interval leaves out zero, the two sources differ.",
    "The ranges do not cover errors of ERA5 itself. Those are larger where few observations feed " +
      "it, and shifts are likeliest around 1979, when satellites came in.",
    "The list has Antarctica, uninhabited islands and many small territories. The smallest take " +
      "the value of the few grid cells they touch, which can be mostly sea.",
  ],
  toCompare: "Compare places on a chart",
} as const;
