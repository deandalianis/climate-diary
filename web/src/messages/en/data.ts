// The Data page (docs/design/data-downloads.md); the columns of the tables are in columns.ts.
export default {
  title: "Data",
  lead:
    "Everything on this site comes from one published data set. Download it as Parquet, CSV or " +
    "JSON: below are every file, its terms and what each column means.",
  version: "Data version",
  published: "Published",
  publishedAt: "<time>{day}</time> (UTC)",
  pipeline: "Pipeline",
  pipelineAt: "<span>{version}</span> at commit <a>{commit}</a>",

  useTitle: "Using the data",
  use:
    "The values are calculated by Climate Diary from the sources below; the <a>Methodology</a> " +
    "page says how, and what they can and cannot tell. The code of Climate Diary is MIT " +
    "licensed. The data has no single licence: each file follows the terms of the sources it is " +
    "made from, and every licence listed for a file applies to it.",
  someRestricted: "Some files may not be used commercially.",
  citeTitle: "How to cite",
  citeSample: "The sample data is made up and cannot be cited.",
  citeSources:
    "Cite the sources as well, as their terms ask: their citations are under <a>Sources</a>.",

  downloadsTitle: "Downloads",
  downloadsSample: "The sample data has no downloads.",
  downloads:
    "Every file of data version <span>{version}</span> is an asset of the release " +
    "<a>data-{version}</a>. The file's own link is versioned: it keeps serving the same bytes, " +
    'and a later version is a new release. The "latest" link, <code>{address}</code>, always ' +
    "leads to the file of the version this site shows. <a2>manifest.json</a2> gives the SHA-256 " +
    "of every file.",
  latestExample: "file",
  perSource:
    "Each table holds the rows of one source and is named <code>{pattern}</code>, so it carries " +
    "the terms of that source and of the country boundaries, not those of other sources. The " +
    "projection tables are the exception: they also carry the terms of the series that gave each " +
    "country's offset.",
  caption: "Data version <span>{version}</span>, published {day}",
  columnFile: "File",
  columnFormat: "Format",
  columnHolds: "Holds",
  columnSize: "Size",
  columnLicences: "Licences",
  columnLatest: "Latest",
  unzipped: "{size} <span>unzipped</span>",
  latest: "latest",
  latestOf: "Latest {file}",
  noCsvYet:
    "This version has no CSV tables yet: they come with the next release. Each country's CSV " +
    "below already has the series the site shows.",
  formatZip: "ZIP of JSON files",
  holdsManifest: "The version, sources and licences, and every file with its size and SHA-256",
  holdsFiles:
    "{count, plural, one {# JSON file} other {# JSON files}} the site reads, {restricted, " +
    "select, yes {with} other {without}} restricted values",
  // `source` is an ID, or "none" for a table of several sources.
  holdsTable:
    "{table}{source, select, none {} other { of {source}}}{restricted, select, yes { " +
    "(restricted rows)} other {}}",
  sizeB: "{n} B",
  sizeKB: "{n} KB",
  sizeMB: "{n} MB",
  sizeGB: "{n} GB",

  countryTitle: "One country as CSV",
  country:
    "Each country page links a CSV of the series it shows, made from the published series file " +
    "of this version: the same numbers, one row per measurement, line and year. It carries the " +
    "licences of that series file. A CSV whose series hold restricted values, from " +
    "<a>suppliers</a> whose terms forbid commercial use, has <code>-restricted</code> in its " +
    "name, as the restricted tables do, and may not be used commercially. The address of a " +
    "country's CSV stays the same from version to version unless that changes.",
  countryList: "The CSV of every country and region ({count})",
  columnPlace: "Country or region",

  columnsTitle: "Columns",
  columns:
    "Rows are sorted by their key, and an empty cell is a missing value. Values are rounded by " +
    "unit, the same in every format; the bands and station counts say how far a value can be " +
    "trusted. Where the unit is a column, such as <code>unit</code>, each row gives its own; the " +
    "measurements and their units are listed below.",
  noFile: "No file of it in this version.",
  files: "Files: {files}, as {formats}.",
  key: "Key: <code>{key}</code>.",
  columnColumn: "Column",
  columnType: "Type",
  columnUnit: "Unit",
  columnMeaning: "Meaning",
  // A unit that another column gives, and that unit per decade.
  unitIn: "in <code>{column}</code>",
  unitInPerDecade: "in <code>{column}</code> per decade",
  typeString: "string",
  typeInteger: "integer",
  typeNumber: "number",
  typeBoolean: "boolean",
  typeList: "list of strings",
  unitYear: "year",
  unitYears: "years",
  unitStations: "stations",
  unitBoxes: "grid boxes",
  unitFraction: "fraction",
  unitNorth: "degrees north",
  unitEast: "degrees east",
  unitMonth: "month",
  unitDay: "day of month",

  measurementsTitle: "Measurements",
  columnMeasurement: "Measurement",
  columnAnomalyUnit: "Anomaly unit",
  columnDecimals: "Decimals",
  decimals:
    "Decimals of the value; where there are anomalies, then of the anomaly and of a trend rate " +
    "per decade.",

  jsonTitle: "JSON files",
  json:
    "The site reads these files, which the two zips hold. A JSON Schema describes each, and " +
    "<a>published outputs</a> explains every field.",
  jsonFile: "<code>{file}</code>: {holds}. Schema: <a>{schema}</a>",
  jsonManifest: "the version, sources, licences and every file",
  jsonMeasurements: "every measurement with its units",
  jsonCountries: "every country and region with its series",
  jsonSeries: "the series of a country or region",
  jsonMap: "every country's anomalies and values of a measurement",
  jsonStations: "a country's weather stations",
  jsonStationValues: "their values of a measurement, for a run of years",
  jsonStationCounts: "how many stations of each country have a value in each year",

  sourcesTitle: "Sources",
  credit: "Credit",
  licence: "Licence",
  citation: "Citation",
  newestFile: "Newest file",
  licencesTitle: "Licences",
  licences: "Every licence listed for a file applies to it.",
} as const;
