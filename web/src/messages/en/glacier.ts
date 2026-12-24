// The glacier pages and the Glaciers section of a country page (docs/design/glaciers.md, "The
// pages").
//
// A value is the "mass balance as reported": no sentence may call a value or a total all the
// ice a glacier gained or lost, since most sources do not say whether ice that breaks off
// (calving) is counted. `span` is a year or a range of years, `spans` several of them, and
// `count` the number of their years.
export default {
  countries: "Countries",
  breadcrumb: "Breadcrumb",
  title: "{name} ({place}): glacier mass balance",
  shortTitle: "{name}, {place}",
  description:
    "{name}, a glacier in {place}: yearly mass balance as reported, {span}, {years, plural, " +
    "one {# year} other {# years}} measured. Data: WGMS.",
  line:
    "A glacier in {place} · measured {span}, {years, plural, one {# year} other {# years}} " +
    "with a value",

  factsLabel: "About this glacier",
  country: "Country",
  place: "Place",
  position:
    "{latitude}° {north, select, no {S} other {N}}, {longitude}° {east, select, no {W} other {E}}",
  measured: "Years measured",
  measuredValue: "{span} ({years, plural, one {# year} other {# years}})",
  front: "Front",
  frontUnknown: "Not known. That does not mean the glacier ends on land.",
  frontLand: "On land",
  frontCliff: "In an ice cliff",
  frontLake: "In a lake",
  frontMarine: "In the sea",
  frontShelf: "In an ice shelf",
  frontRecorded: "{front} (last recorded {year})",
  frontRecordedAbout:
    "{front} (last recorded {year}, give or take {margin, plural, one {# year} other {# years}})",
  calvingLabel: "Calving",
  calvingIncluded: "Included",
  calvingLeftOut: "Left out",
  calvingNotStated: "Not stated",
  calvingIncludedLong:
    "The source says that ice that breaks off (calving) is counted in these values.",
  calvingLeftOutLong:
    "The source says that ice that breaks off (calving) is left out of at least some of " +
    "these values.",
  calvingNotStatedLong:
    "The source does not say whether ice that breaks off (calving) is counted in these values.",
  otherNames: "Other names",
  parent: "Linked glacier",
  parentNote: "The source links the two: one is, or once was, a part of the other.",
  wgmsNumber: "WGMS number",

  totalHeading: "Running total",
  // `total` has its unit: metres of water equivalent.
  metres: "{total} m w.e.",
  lead: "Running total of the mass balance as reported, {span}: {total}",
  openTotal:
    "It holds preliminary values or values of the database's newest year, so it is open to " +
    "change.",
  totalStarts:
    "The running total starts in {year}: until then the glacier may still have ended in " +
    "water, where ice breaks off.",
  noTotalCalving:
    "No running total is given for {span}: the source says that ice lost by calving is not " +
    "counted in some of these values.",
  noTotalWater:
    "No running total is given for {span}: the glacier may have ended in water, where ice " +
    "breaks off, and the source does not say that this loss is counted.",
  stretchesHeading: "Stretches without a gap",
  stretchesNote:
    "A running total never crosses a missing year. Totals of different years cannot be " +
    "compared and are not added up.",
  stretchYears: "Years",
  stretchFrom: "from {year}",
  stretchNone: "None",
  open: "Open to change",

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
  gaps:
    "No value was reported for {spans}. {count, plural, one {That year is not zero: the " +
    "database gives no yearly value for it.} other {These years are not zero: the database " +
    "gives no yearly value for them.}}",
  noGaps: "No year is missing between the first and the last.",
  preliminary:
    "The source calls {count, plural, one {this year} other {these years}} preliminary: {spans}.",
  recent:
    "{count, plural, one {{spans} is the newest year of the database version, which later " +
    "versions often change.} other {These years are from the newest year of the database " +
    "version, which later versions often change: {spans}.}}",
  spread:
    "{count, plural, one {The value of {spans} is part of a measurement of several years that " +
    "was divided over them: their sum was measured, the single year was not.} other {In " +
    "{spans} a measurement of several years was divided over them: their sum was measured, " +
    "the single years were not.}}",
  reconstructed:
    "The source calls {count, plural, one {this year} other {these years}} reconstructed: " +
    "{spans}.",

  sampleHeading: "A sample of the ice",
  sample:
    "{measured, plural, =1 {{place} has 1 glacier with a yearly mass balance in this database, " +
    "the one with a page here. It is a sample, not all of the country's ice.} other {{place} " +
    "has # glaciers with a yearly mass balance in this database, {published} of them with a " +
    "page here. They are a sample, not all of the country's ice.}}",
  countryLink: "Climate records of {place}",

  sourceHeading: "Source",
  cite: "Cite as: {citation}",
  dataPage: "Downloads and licences",
  wgms: "About the database at WGMS",

  // The section of a country page.
  heading: "Glaciers",
  sectionLeadOne:
    "{place} has 1 glacier with a yearly mass balance in the World Glacier Monitoring " +
    "Service's database. It has at least {minYears} years without a gap, not counting years " +
    "divided from longer measurements, and is listed here. It is a sample, not all of the " +
    "country's ice.",
  sectionLead:
    "{place} has {measured} glaciers with a yearly mass balance in the World Glacier " +
    "Monitoring Service's database. {published} of them {published, plural, =1 {has} other " +
    "{have}} at least {minYears} years without a gap, not counting years divided from longer " +
    "measurements, and {published, plural, =1 {is} other {are}} listed here. They are a " +
    "sample, not all of the country's ice.",
  sectionNote:
    "The running total is the sum of the mass balance as reported, over the latest stretch of " +
    "years without a gap that holds at least {minYears} years not divided from longer " +
    "measurements. It can start later than that stretch, after the years in which the glacier " +
    "may have ended in water. −1 m w.e. is as much as a layer of ice about 1.1 m thick taken " +
    "from the whole glacier. Totals of different years cannot be compared and are not added up.",
  glacier: "Glacier",
  noFront: "Not known",
  noneCalving: "None for {span}: calving is not counted",
  noneWater: "None for {span}: may have ended in water, calving not stated",
  totalValue: "{total}, {span}",
  sectionSource: "Data: World Glacier Monitoring Service (WGMS). <a>Downloads and licences</a>",

  // The charts.
  chartTotal: "Running total of the mass balance",
  chartBalance: "Yearly mass balance",
  axisTotal: "m w.e., summed from the first year of each stretch",
  axisBalance: "m w.e. in the year",
  legendTotal: "Running total",
  legendLoss: "Negative balance",
  legendGain: "Positive balance",
  legendZero: "Balance of zero (a mark on the zero line)",
  legendGap: "No value",
  legendOpen: "Open to change (hollow)",
  legendSpread: "Divided over years",
  legendReconstructed: "Reconstructed",
  captionTotal: "Running total, year by year",
  captionBalance: "Yearly mass balance, year by year",
  columnYear: "Year",
  columnTotal: "Running total (m w.e.)",
  columnBalance: "Balance (m w.e.)",
  columnMark: "Mark",
  notMeasured: "No value reported",
  noTotalYear: "No running total",
  markPreliminary: "Preliminary",
  markRecent: "Newest year",
  markSpread: "Divided",
  markReconstructed: "Reconstructed",
} as const;
