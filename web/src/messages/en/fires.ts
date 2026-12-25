// The Fires section of a country page (docs/design/fires.md, "The section").
export default {
  heading: "Fires",
  // How the list of countries marks one without a climate series.
  onlyFires: "fires only",
  emissionsAndFires: "CO2 emissions and fires only",
  lead:
    "The area burned in each year from {first} to {last}, as satellites marked it. It takes in " +
    "fires of every kind, those on farmland too.",
  noData:
    "The Global Wildfire Information System gives no fire values for {place}. This is missing " +
    "data, not a record of no fires.",
  chartTitle: "Area burned by fires",
  axis: "hectares",
  legendArea: "Area burned",
  legendCropland: "Of which cropland",
  legendNone: "None recorded",
  legendNoData: "No data",
  caption: "Area burned by fires, year by year",
  year: "Year",
  area: "Burned (ha)",
  cropland: "Cropland (ha)",
  season: "Months for 80 %",
  none: "None recorded",
  rowNoData: "No data",
  seasonTooLittle: "Under 10,000 ha",
  nothing:
    "The satellites recorded no burned area in {place} in any year from {first} to {last}. " +
    "Small fires can still have burned.",
  yearArea: "{year} ({area} hectares)",
  worst: "The most area burned in {years}.",
  onlyYears:
    "Burned area was recorded in only {count, plural, one {one year} =2 {two years} =3 {three " +
    "years} other {# years}}: {years}.",
  tied: "The most area burned in one year was {area} hectares, reached in {count} years.",
  seasonLatest:
    "In {year}, 80 % of the area burned in {months, plural, one {one month} other {# months of " +
    "the year, which need not follow each other}}.",
  seasonLatestTooLittle:
    "Less than 10,000 hectares burned in {year}, too little to say in how many months.",
  seasonNever:
    "Less than 10,000 hectares burned in every year, too little to say in how many months.",
  limits:
    "The satellite record starts in {first}. It is too short to show a climate trend. The " +
    "satellites miss much, small fires above all, so the areas here are in general smaller " +
    "than what burned.",
  end:
    "The record ends in {last}. A year is added only once all of it is in, so no year here is " +
    "unfinished. Burned cropland is the least certain part: NASA rates the product's cropland " +
    "values low in confidence.",
  // Where a country's area holds more, or less, than its name says, by code.
  partsSRB: "Serbia includes Kosovo here.",
  partsCYP: "Cyprus includes Northern Cyprus and the British bases of Akrotiri and Dhekelia here.",
  partsSYR: "Syria includes the Golan here.",
  partsISR: "Israel is counted without the Golan here; the map draws it in Syria.",
  partsGRL: "The satellite product covers Greenland only up to 70° N.",
  // Under the map's controls, with the share of the land that burned.
  mapNote:
    "Satellites have marked burned land since {first}. They miss many small fires, and take in " +
    "fires of every kind, those on farmland too. 0 means that they marked nothing in the " +
    "country that year. Land north of 70° N is not mapped, so it is not counted in the share. " +
    "Data: <a>Global Wildfire Information System</a>, European Commission Joint Research Centre; " +
    "Climate Diary works out the share. <a2>{licence}</a2>. <a3>Full credit</a3>.",
  mapGreenland:
    "The satellite product covers Greenland only up to 70° N, so this is the share of its land " +
    "south of there.",
  credit:
    "Data: <a>Global Wildfire Information System</a>, European Commission Joint Research " +
    "Centre, from NASA's MODIS burned area product. Climate Diary adds up the regions and " +
    "months. <a2>{licence}</a2>. <a3>Full credit</a3>.",
  creditSeason:
    "Data: <a>Global Wildfire Information System</a>, European Commission Joint Research " +
    "Centre, from NASA's MODIS burned area product. Climate Diary adds up the regions and " +
    "months and works out the fire season. <a2>{licence}</a2>. <a3>Full credit</a3>.",
} as const;
