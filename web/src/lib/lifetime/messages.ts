// Every sentence of the lifetime page (docs/design/lifetime.md, "Words"). Each is whole, with
// its numbers as parameters and none joined from pieces, so that it can move into message
// files as it is.
import type { LifetimeMeasurement } from "./page";

/** First and last year of a period. */
export interface Years {
  first: number;
  last: number;
}

const span = ({ first, last }: Years) => (first === last ? `${first}` : `${first}–${last}`);

export const PAGE = {
  title: "Weather in your lifetime",
  description:
    "Choose a country and the year you were born, and see how hot days, frost days and rain " +
    "have changed since your first ten years.",
  lead:
    "Hot days, frost days and rain in your first ten years, against the latest ten. Choose a " +
    "country and the year you were born.",
  country: "Country",
  chooseCountry: "Choose a country",
  born: "Year you were born",
  bornHint: (years: Years) => `Four digits, ${years.first} to ${years.last}`,
  submit: "Show the change",
  private: "The year stays in your browser: it is not sent to us, and this page has no analytics.",
  privateTown:
    "The year and the town stay in your browser: they are not sent to us, and this page has no " +
    "analytics. For a town, the page asks us for the towns of its country and for the weather " +
    "stations of the area around it, which holds at least 100 towns or all of the country's. " +
    "The address of a result holds the town and the year, so a link you share does too.",
  loading: "Loading the comparison…",
  noScript:
    "This page needs JavaScript to compare. The pages of the countries have every yearly value " +
    "without it.",
  noScriptLink: "All countries",
  fromCountry: "Weather in your lifetime: compare your first ten years here with the latest ten",
} as const;

/** The field for a town (docs/design/lifetime.md, "Towns"). */
export const TOWN_FIELD = {
  label: "Town (optional)",
  hint: "Leave it empty for the whole country",
  list: "Towns",
  loading: "Loading the towns…",
  matches: (shown: number, found: number) =>
    found > shown
      ? `The first ${shown} of ${found} matches. Type more to narrow them.`
      : found === 1
        ? "1 match."
        : `${found} matches.`,
  noMatch: "No town in the list starts with this.",
  noTowns: (country: string) =>
    `No weather station can answer for a town in ${country}, so the comparison is the country's.`,
  credit: "Town names and places:",
  source: "GeoNames",
  licence: "CC BY 4.0",
} as const;

export const ERRORS = {
  townUnknown: (typed: string) =>
    `“${typed}” is not in the list of towns. Choose one from the list, or leave the field empty.`,
  townSeveral: (typed: string) =>
    `Several towns are called “${typed}”. Choose one from the list, or leave the field empty.`,
  townGone: "The town in this address is not in the list. Choose one, or leave the field empty.",
  towns: "The towns could not be loaded. Try again, or leave the field empty.",
  country: "Choose a country.",
  born: (years: Years) =>
    `Write the year you were born with four digits, from ${years.first} to ${years.last}.`,
  load: "The comparison could not be loaded. Check your connection and try again.",
} as const;

export const RESULT = {
  title: (country: string, born: number) => `${country}, for someone born in ${born}`,
  average: "Each number is an average over the country's weather stations; your town may differ.",
  none: (country: string) =>
    `${country} has no comparison for any birth year. Each measurement says why.`,
  overlap: (first: Years, latest: Years) =>
    `Your first ten years, ${span(first)}, share years with the latest ten, ${span(latest)}, so ` +
    `they cannot be compared yet. A comparison needs a birth year of ${latest.first - 10} or earlier.`,
  source: (source: string) => `Source: ${source}`,
  restricted: "Not for commercial use",
  countryPage: (country: string) => `Every year and more measurements for ${country}`,
} as const;

/** What a town's result says of the stations behind it. */
export const TOWN = {
  title: (town: string, country: string, born: number) =>
    `${town}, ${country}, for someone born in ${born}`,
  oneStation:
    "Each card shows the record of one weather station near the town. It is not adjusted for " +
    "times when the station moved, got new instruments or was read at another hour.",
  notTheTown:
    "The numbers and their intervals are the station's, not the town's. The town can differ, " +
    "more so by the sea or at another height, and a neighbouring station may show no clear change.",
  differentStations: "The cards come from different stations.",
  station: (name: string) => `Station: ${name}`,
  stationAbroad: (name: string, country: string) => `Station: ${name}, in ${country}`,
  /** `km` is a whole number, 0 for less than half a kilometre. */
  distance: (km: number) => (km < 1 ? "Less than 1 km from the town" : `${km} km from the town`),
  height: (higher: number) =>
    higher === 0
      ? "At about the height of the town"
      : higher > 0
        ? `${higher} m higher than the town`
        : `${-higher} m lower than the town`,
  record: (record: Years, years: number) =>
    `Record: ${span(record)}, ${years} ${years === 1 ? "year" : "years"} with a value`,
  none: (town: string) =>
    `No weather station can answer for ${town}. It takes one within 75 km and 200 m of the ` +
    "town's height, with 30 years of records or more that reach into the latest ten. The " +
    "stations near may be too far, too high or too low, have too few years, or have ended.",
  noneForThis:
    "No weather station within 75 km and 200 m of the town's height has a long enough record " +
    "of this that reaches into the latest ten years.",
  noneForYear: (first: Years) =>
    `No station near has a record to use for your first ten years, ${span(first)}. It takes ` +
    "values in 7 of them, and no gap of 10 years or more since.",
  country: (country: string, born: number) =>
    `The average of the weather stations of ${country}, for someone born in ${born}`,
} as const;

/** The headings, which give the answer, and what is counted. */
export const MEASUREMENTS: Record<
  LifetimeMeasurement,
  {
    more: string;
    fewer: string;
    unclear: string;
    rare: string;
    noComparison: string;
    about: string;
    chart: string;
    means: (first: string, firstYears: Years, latest: string, latestYears: Years) => string;
  }
> = {
  "days.max_at_least_32.2c": {
    more: "More hot days",
    fewer: "Fewer hot days",
    unclear: "No clear change in hot days",
    rare: "Hot days are rare here",
    noComparison: "Hot days: no comparison",
    about: "A hot day reaches 32.2 °C (90 °F) or more.",
    chart: "Hot days in each year. The lines are the averages of the two ten-year periods.",
    means: (first, firstYears, latest, latestYears) =>
      `On average ${first} hot days a year in your first ten years (${span(firstYears)}), and ` +
      `${latest} in the latest ten (${span(latestYears)}).`,
  },
  "days.min_at_most_0c": {
    more: "More frost days",
    fewer: "Fewer frost days",
    unclear: "No clear change in frost days",
    rare: "Frost days are rare here",
    noComparison: "Frost days: no comparison",
    about: "A frost day falls to 0 °C (32 °F) or less.",
    chart: "Frost days in each year. The lines are the averages of the two ten-year periods.",
    means: (first, firstYears, latest, latestYears) =>
      `On average ${first} frost days a year in your first ten years (${span(firstYears)}), and ` +
      `${latest} in the latest ten (${span(latestYears)}).`,
  },
  "precipitation.total": {
    more: "More rain",
    fewer: "Less rain",
    unclear: "No clear change in rain",
    rare: "Rain is rare here",
    noComparison: "Rain: no comparison",
    about: "Rain includes melted snow, in millimetres a year.",
    chart:
      "Millimetres of rain in each year. The lines are the averages of the two ten-year periods.",
    means: (first, firstYears, latest, latestYears) =>
      `On average ${first} mm of rain a year in your first ten years (${span(firstYears)}), and ` +
      `${latest} mm in the latest ten (${span(latestYears)}).`,
  },
};

/** What follows the two means. `change`, `low` and `high` carry their sign and unit. */
export const CHANGE = {
  clear: (change: string, low: string, high: string) =>
    `That is a change of ${change} a year. Allowing for the ups and downs between years, it is ` +
    `between ${low} and ${high} (95 % interval).`,
  unclear: (change: string, low: string, high: string) =>
    `The difference of ${change} a year can come from the ordinary ups and downs between years: ` +
    `the real change could be anywhere from ${low} to ${high} (95 % interval). That does not ` +
    "mean that nothing changed.",
  rare: "With so few days a difference means little, so none is given.",
} as const;

/** The years behind one side. `shown` is where its values start and end, if that is short. */
export function sideYears(side: Years, years: number, shown: Years | null): string {
  if (years === 0) return `${span(side)}: no year has a value`;
  if (shown) return `${span(side)}: ${years} of 10 years have a value, for ${span(shown)} only`;
  return `${span(side)}: ${years} of 10 years have a value`;
}

/** Why a measurement has no number. */
export const MISSING = {
  firstYears: (first: Years, years: number) =>
    years === 0
      ? `None of your first ten years, ${span(first)}, has a value here.`
      : `Only ${years} of your first ten years, ${span(first)}, ${years === 1 ? "has" : "have"} a ` +
        "value here; a comparison needs 7.",
  latestYears: (latest: Years, years: number) =>
    years === 0
      ? `None of the latest ten years, ${span(latest)}, has a value here, so no birth year can ` +
        "be compared."
      : `Only ${years} of the latest ten years, ${span(latest)}, ${years === 1 ? "has" : "have"} a ` +
        "value here; a comparison needs 7, so no birth year can be compared.",
  comparable: (births: readonly Years[]) =>
    `Birth years that can be compared here: ${births.map(span).join(", ")}.`,
  noneComparable: "No birth year can be compared here.",
  tooFewYears: (years: number) =>
    years === 0
      ? "No year can be shown here, for want of records; a country needs 30."
      : `Only ${years} ${years === 1 ? "year" : "years"} can be shown here, for want of records; ` +
        "a country needs 30.",
  noBaseline:
    "The records here cover too little of 1991–2020, the years every country series needs.",
  neverReached: (years: number) =>
    years === 1
      ? "The one year with records here has no such day."
      : `None of the ${years} years with records here has such a day.`,
  nearlyEveryDay:
    "Nearly every day of the year is such a day here, so the count cannot show a change.",
  absent: "The data has no usable values of this here.",
} as const;

/** "How this is worked out", in paragraphs. */
export const HOW = {
  title: "How this is worked out",
  paragraphs: [
    "Your first ten years start with the year you were born. The latest ten are the same for " +
      "every country. Each number is the average of the years that have a value, and each side " +
      "needs at least 7 of its 10. Years without a value are left out, never filled in.",
    "The interval says how far chance alone could move the difference between two sets of ten " +
      "years, allowing for neighbouring years being alike. A change is called clear only when " +
      "the whole interval lies on one side of zero.",
    "Three measurements are tested at once. Even if nothing had changed, up to about one page in " +
      "seven would call at least one of them clear, and trying more years or countries adds " +
      "chances.",
    "The interval covers chance between years only. It does not cover stations that moved, " +
      "changed instruments, opened or closed, so the stations behind the two sides can differ. " +
      "A yearly count or total can miss up to 60 days, and nothing is added for them, so it can " +
      "be low. Where one period has more gaps than the other, that alone makes a difference.",
    "Twenty years of the record are used here, and all of them in the trends on the country " +
      "pages. They answer different questions, so they can differ. Neither says why something " +
      "changed.",
  ],
  /** After the others, where the set has towns. */
  towns:
    "For a town, the page takes the nearest weather station within 75 km and 200 m of its " +
    "height that has 30 years of records or more, with enough of your first ten years and of " +
    "the latest ten. Only the record after its last gap of 10 years or more counts. It can be " +
    "another station for rain than for hot days, and another one for another birth year, so " +
    "two results can differ because their stations do. Stations " +
    "near each other can share a change of instruments or of the hour of reading, so their " +
    "agreeing does not prove a change of the weather.",
  methodology: "The methodology",
} as const;
