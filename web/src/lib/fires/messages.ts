// Every sentence of the Fires section (docs/design/fires.md, "The section"). Each is whole,
// with its numbers as parameters and none joined from pieces, so that it can move into
// message files as it is. Numbers come in formatted.

/** A year of the fires with the area that burned in it, formatted. */
export interface YearArea {
  year: number;
  area: string;
}

const list = new Intl.ListFormat("en-GB", { type: "conjunction" });
const yearsAndAreas = (years: readonly YearArea[]) =>
  list.format(years.map(({ year, area }) => `${year} (${area} hectares)`));
const COUNTS = ["no", "one", "two", "three"];

export const FIRES = {
  heading: "Fires",
  /** The picker's group of the three measurements. */
  group: "Fires",
  /** How the list of countries marks one without a climate series. */
  onlyFires: "fires only",
  emissionsAndFires: "CO2 emissions and fires only",
  /** In the description of a country's dataset for search engines. */
  dataset: "Also the area burned by fires each year.",
  lead: (first: number, last: number) =>
    `The area burned in each year from ${first} to ${last}, as satellites marked it. It takes in ` +
    "fires of every kind, those on farmland too.",
  noData: (country: string) =>
    `The Global Wildfire Information System gives no fire values for ${country}. This is ` +
    "missing data, not a record of no fires.",
  chartTitle: "Area burned by fires",
  axis: "hectares",
  legendArea: "Area burned",
  legendCropland: "Of which cropland",
  legendNone: "None recorded",
  legendNoData: "No data",
  table: "Show as table",
  caption: "Area burned by fires, year by year",
  year: "Year",
  area: "Burned (ha)",
  cropland: "Cropland (ha)",
  season: "Months for 80 %",
  none: "None recorded",
  rowNoData: "No data",
  seasonTooLittle: "Under 10,000 ha",
  nothing: (country: string, first: number, last: number) =>
    `The satellites recorded no burned area in ${country} in any year from ${first} to ${last}. ` +
    "Small fires can still have burned.",
  worst: (years: readonly YearArea[]) => `The most area burned in ${yearsAndAreas(years)}.`,
  onlyYears: (years: readonly YearArea[]) =>
    `Burned area was recorded in only ${COUNTS[years.length]} ` +
    `${years.length === 1 ? "year" : "years"}: ${yearsAndAreas(years)}.`,
  tied: (count: number, area: string) =>
    `The most area burned in one year was ${area} hectares, reached in ${count} years.`,
  seasonLatest: (year: number, months: number) =>
    `In ${year}, 80 % of the area burned in ${months === 1 ? "one month" : `${months} months`}` +
    `${months === 1 ? "" : " of the year, which need not follow each other"}.`,
  seasonLatestTooLittle: (year: number) =>
    `Less than 10,000 hectares burned in ${year}, too little to say in how many months.`,
  seasonNever:
    "Less than 10,000 hectares burned in every year, too little to say in how many months.",
  limits: (first: number) =>
    `The satellite record starts in ${first}. It is too short to show a climate trend. The ` +
    "satellites miss much, small fires above all, so the areas here are in general smaller than " +
    "what burned.",
  end: (last: number) =>
    `The record ends in ${last}. A year is added only once all of it is in, so no year here is ` +
    "unfinished.",
  cropLimit:
    "Burned cropland is the least certain part: NASA rates the product's cropland values low in " +
    "confidence.",
  /** Where a country's area holds more, or less, than its name says. */
  parts: {
    SRB: "Serbia includes Kosovo here.",
    CYP: "Cyprus includes Northern Cyprus and the British bases of Akrotiri and Dhekelia here.",
    SYR: "Syria includes the Golan here.",
    ISR: "Israel is counted without the Golan here; the map draws it in Syria.",
    GRL: "The satellite product covers Greenland only up to 70° N.",
  } as Readonly<Record<string, string>>,
  creditLead: "Data:",
  creditSource: "Global Wildfire Information System",
  creditRest:
    "European Commission Joint Research Centre, from NASA's MODIS burned area product. Climate " +
    "Diary adds up the regions and months.",
  creditRestSeason:
    "European Commission Joint Research Centre, from NASA's MODIS burned area product. Climate " +
    "Diary adds up the regions and months and works out the fire season.",
  creditFull: "Full credit",
} as const;
