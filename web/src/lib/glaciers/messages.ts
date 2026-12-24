// Every sentence of the glacier pages and of the Glaciers section of a country page
// (docs/design/glaciers.md, "The pages"). Each is whole, with its numbers as parameters and
// none joined from pieces, so that it can move into message files as it is.
//
// A value is the "mass balance as reported": no sentence may call a value or a total all the
// ice a glacier gained or lost, since most sources do not say whether ice that breaks off
// (calving) is counted.
import type { Glaciers } from "../data/schema";

type Glacier = Glaciers["glaciers"][number];
export type Calving = Glacier["calving"];
export type Front = NonNullable<Glacier["front"]>;
export type NoTotal = NonNullable<Glacier["stretches"][number]["no_total"]>;

/** Years in a row. */
export interface Years {
  first: number;
  last: number;
}

export const span = ({ first, last }: Years) => (first === last ? `${first}` : `${first}–${last}`);

/** Ranges of years as a list: "1910–1913, 1915 and 1920–1925". */
export function spans(ranges: readonly Years[]): string {
  const parts = ranges.map(span);
  const end = parts.pop() ?? "";
  return parts.length ? `${parts.join(", ")} and ${end}` : end;
}

const years = (n: number) => `${n} ${n === 1 ? "year" : "years"}`;

const oneYear = (ranges: readonly Years[]) =>
  ranges.length === 1 && ranges[0]!.first === ranges[0]!.last;

export const GLACIER = {
  countries: "Countries",
  breadcrumb: "Breadcrumb",
  title: (name: string, country: string) => `${name} (${country}): glacier mass balance`,
  shortTitle: (name: string, country: string) => `${name}, ${country}`,
  description: (name: string, country: string, measured: Years, count: number) =>
    `${name}, a glacier in ${country}: yearly mass balance as reported, ${span(measured)}, ` +
    `${years(count)} measured. Data: WGMS.`,
  line: (country: string, measured: Years, count: number) =>
    `A glacier in ${country} · measured ${span(measured)}, ${years(count)} with a value`,

  factsLabel: "About this glacier",
  country: "Country",
  place: "Place",
  position: (latitude: number, longitude: number) =>
    `${Math.abs(latitude).toFixed(2)}° ${latitude < 0 ? "S" : "N"}, ` +
    `${Math.abs(longitude).toFixed(2)}° ${longitude < 0 ? "W" : "E"}`,
  measured: "Years measured",
  measuredValue: (measured: Years, count: number) => `${span(measured)} (${years(count)})`,
  front: "Front",
  frontUnknown: "Not known. That does not mean the glacier ends on land.",
  frontValue: (front: Front, year: number | null, uncertainty: number | null) => {
    const ends = {
      land: "On land",
      cliff: "In an ice cliff",
      lake: "In a lake",
      marine: "In the sea",
      shelf: "In an ice shelf",
    }[front];
    if (year === null) return ends;
    const margin = uncertainty ? `, give or take ${years(uncertainty)}` : "";
    return `${ends} (last recorded ${year}${margin})`;
  },
  calvingLabel: "Calving",
  calvingShort: (calving: Calving) =>
    ({
      included: "Included",
      left_out: "Left out",
      not_stated: "Not stated",
    })[calving],
  calving: (calving: Calving) =>
    ({
      included: "The source says that ice that breaks off (calving) is counted in these values.",
      left_out:
        "The source says that ice that breaks off (calving) is left out of at least some of " +
        "these values.",
      not_stated:
        "The source does not say whether ice that breaks off (calving) is counted in these " +
        "values.",
    })[calving],
  otherNames: "Other names",
  parent: "Linked glacier",
  parentNote: "The source links the two: one is, or once was, a part of the other.",
  wgmsNumber: "WGMS number",

  totalHeading: "Running total",
  lead: (measured: Years, total: string) =>
    `Running total of the mass balance as reported, ${span(measured)}: ${total}`,
  openTotal:
    "It holds preliminary values or values of the database's newest year, so it is open to " +
    "change.",
  totalStarts: (year: number) =>
    `The running total starts in ${year}: until then the glacier may still have ended in ` +
    "water, where ice breaks off.",
  noTotal: (reason: NoTotal, measured: Years) =>
    ({
      calving_left_out:
        `No running total is given for ${span(measured)}: the source says that ice lost by ` +
        "calving is not counted in some of these values.",
      ends_in_water:
        `No running total is given for ${span(measured)}: the glacier may have ended in water, ` +
        "where ice breaks off, and the source does not say that this loss is counted.",
    })[reason],
  stretchesHeading: "Stretches without a gap",
  stretchesNote:
    "A running total never crosses a missing year. Totals of different years cannot be " +
    "compared and are not added up.",
  stretchYears: "Years",
  stretchTotal: "Running total",
  stretchFrom: (year: number) => `from ${year}`,
  stretchNone: "None",
  stretchOpen: "Open to change",

  unitHeading: "What the numbers mean",
  unit:
    "Mass balance is what a glacier's mass gains and loses over a year, spread evenly over its " +
    "area and given as the depth of water it would make, in metres of water equivalent (m w.e.). " +
    "A balance of −1 m w.e. is as much as a layer of ice about 1.1 m thick taken from the " +
    "whole glacier. A positive balance means that what the value counts added more than it " +
    "took away. Not every value counts all of it.",
  hydrological:
    "Each year is a hydrological year, named after the calendar year in which its melt season " +
    "ends, or nearly always so. Do not set it against values of calendar years.",
  incomplete:
    "A value can miss ice in other ways too: for some glaciers the source reports more loss " +
    "in some years than the value holds. A value the source does not mark as preliminary is " +
    "not called final either, and any can change in a later version.",

  marksHeading: "Gaps and marked years",
  gaps: (ranges: readonly Years[]) =>
    oneYear(ranges)
      ? `No value was reported for ${spans(ranges)}. That year is not zero: the database gives ` +
        "no yearly value for it."
      : `No value was reported for ${spans(ranges)}. These years are not zero: the database ` +
        "gives no yearly value for them.",
  noGaps: "No year is missing between the first and the last.",
  preliminary: (ranges: readonly Years[]) =>
    `The source calls ${oneYear(ranges) ? "this year" : "these years"} preliminary: ` +
    `${spans(ranges)}.`,
  recent: (ranges: readonly Years[]) =>
    oneYear(ranges)
      ? `${spans(ranges)} is the newest year of the database version, which later versions ` +
        "often change."
      : `These years are from the newest year of the database version, which later versions ` +
        `often change: ${spans(ranges)}.`,
  spread: (ranges: readonly Years[]) =>
    oneYear(ranges)
      ? `The value of ${spans(ranges)} is part of a measurement of several years that was ` +
        "divided over them: their sum was measured, the single year was not."
      : `In ${spans(ranges)} a measurement of several years was divided over them: their sum ` +
        "was measured, the single years were not.",
  reconstructed: (ranges: readonly Years[]) =>
    `The source calls ${oneYear(ranges) ? "this year" : "these years"} reconstructed: ` +
    `${spans(ranges)}.`,

  sampleHeading: "A sample of the ice",
  sample: (country: string, measured: number, published: number) =>
    measured === 1
      ? `${country} has 1 glacier with a yearly mass balance in this database, the one with a ` +
        "page here. It is a sample, not all of the country's ice."
      : `${country} has ${measured} glaciers with a yearly mass balance in this database, ` +
        `${published} of them with a page here. They are a sample, not all of the country's ice.`,
  countryLink: (country: string) => `Climate records of ${country}`,

  sourceHeading: "Source",
  cite: "Cite as",
  dataPage: "Downloads and licences",
  wgms: "About the database at WGMS",
} as const;

/** The Glaciers section of a country page. */
export const SECTION = {
  bar: "Glaciers",
  heading: "Glaciers",
  lead: (country: string, measured: number, published: number, minYears: number) => {
    const run = `at least ${minYears} years without a gap`;
    const divided = "not counting years divided from longer measurements";
    return measured === 1
      ? `${country} has 1 glacier with a yearly mass balance in the World Glacier Monitoring ` +
          `Service's database. It has ${run}, ${divided}, and is listed here. It is a ` +
          "sample, not all of the country's ice."
      : `${country} has ${measured} glaciers with a yearly mass balance in the World Glacier ` +
          `Monitoring Service's database. ${published} of them ` +
          `${published === 1 ? "has" : "have"} ${run}, ${divided}, and ` +
          `${published === 1 ? "is" : "are"} listed here. They are a sample, not all of the ` +
          "country's ice.";
  },
  note: (minYears: number) =>
    "The running total is the sum of the mass balance as reported, over the latest stretch of " +
    `years without a gap that holds at least ${minYears} years not divided from longer ` +
    "measurements. It can start later than that stretch, after the years in which the glacier " +
    "may have ended in water. −1 m w.e. is as much as a layer of ice about 1.1 m thick taken " +
    "from the whole glacier. Totals of different years cannot be compared and are not added up.",
  glacier: "Glacier",
  measured: "Years measured",
  total: "Running total",
  calving: "Calving",
  front: "Front",
  noFront: "Not known",
  open: "Open to change",
  none: (reason: NoTotal, years: Years) =>
    ({
      calving_left_out: `None for ${span(years)}: calving is not counted`,
      ends_in_water: `None for ${span(years)}: may have ended in water, calving not stated`,
    })[reason],
  totalValue: (total: string, years: Years) => `${total}, ${span(years)}`,
  source: "Data: World Glacier Monitoring Service (WGMS).",
  sourceLink: "Downloads and licences",
} as const;

export const CHART = {
  totalTitle: "Running total of the mass balance",
  balanceTitle: "Yearly mass balance",
  totalAxis: "m w.e., summed from the first year of each stretch",
  balanceAxis: "m w.e. in the year",
  totalLegend: "Running total",
  balanceLegendLoss: "Negative balance",
  balanceLegendGain: "Positive balance",
  balanceLegendZero: "Balance of zero (a mark on the zero line)",
  legend: "Legend",
  gapLegend: "No value",
  openLegend: "Open to change (hollow)",
  spreadLegend: "Divided over years",
  reconstructedLegend: "Reconstructed",
  table: "Show as table",
  totalCaption: "Running total, year by year",
  balanceCaption: "Yearly mass balance, year by year",
  year: "Year",
  totalColumn: "Running total (m w.e.)",
  balanceColumn: "Balance (m w.e.)",
  markColumn: "Mark",
  calvingColumn: "Calving",
  notMeasured: "No value reported",
  noTotalYear: "No running total",
  markPreliminary: "Preliminary",
  markRecent: "Newest year",
  markSpread: "Divided",
  markReconstructed: "Reconstructed",
} as const;
