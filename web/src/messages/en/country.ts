// The page of a country or region (docs/design/country-pages.md).
export default {
  countriesWithRecords: "Countries with records, {source}",
  landShare:
    "The mean of the countries whose weather station series are shown, weighted by their land " +
    "area; in {year} they covered {share} % of the {of, select, world {world} other {region}}'s " +
    "land.",
  // `share` of the land of `of`, in percent.
  gaugedShare:
    "The mean over {of, select, world {all land but Antarctica} other {all the region's land}}, " +
    "from rain gauges. In {year}, {share} % of the land was in grid cells with a gauge; the rest " +
    "is estimated from gauges farther away or, where none is near, set to the long-term average.",
  gaugedTrend:
    "The 95 % interval of a trend leaves out changes of the gauges, and part of a rise in snowy " +
    "regions can come from gauges catching rain better than snow.",

  // The trend. `when` is "since" or, for the whole record, "record".
  trendRate:
    "{rate} {unit} per decade {when, select, since {since {first}} other {from {first} to {last}}}",
  trendUnclearShort:
    "no clear trend {when, select, since {since {first}} other {from {first} to {last}}}",
  trendNone: "This data version gives no trend for this series.",
  trendUnclear:
    "No clear trend in {name:low} {when, select, since {since {first}} other {from {first} to " +
    "{last}}} (95 % interval {low} to {high} {unit} per decade).",
  // `way`: a rise or fall, of a temperature or of anything else.
  trendClear:
    "{name} {way, select, warmed {warmed} cooled {cooled} fell {fell} other {rose}} by about " +
    "{rate} {unit} per decade {when, select, since {since {first}} other {from {first} to " +
    "{last}}} (95 % interval {low} to {high}).",
  trendMissing: "No trend since {first}.",
  trendMissingWhy: "No trend since {first}: {reason}.",
  trendWithInterval: "{rate} {unit} per decade, {first}–{last} (95 % interval {low} to {high})",

  normalsSame: "The {later} mean is the same as the {earlier} mean.",
  normalsChange:
    "The {later} mean is {amount} {unit} {way, select, up {higher} other {lower}} than the " +
    "{earlier} mean.",

  era5World:
    "This is the ERA5 reanalysis, a model reconstruction of the weather from observations, " +
    "averaged over all land, Antarctica included: the world's land, not land and ocean.",
  era5Region:
    "This is the ERA5 reanalysis, a model reconstruction of the weather from observations, " +
    "averaged over the land of the region's countries.",
  era5Country:
    "The weather station records here do not make a country series; this is the ERA5 " +
    "reanalysis, a model reconstruction of the weather from observations.",
  shownInstead:
    "Shown from {shown}: {primary} has no series here; the reason in most of its years: {reason}.",
  shownInsteadYears:
    "Shown from {shown}: {primary} has only {years, plural, one {# shown year} other {# shown " +
    "years}} here, too few for a series.",

  recordsNone: "This data version lists no weather station values of {name:low} here.",
  recordsYears: "{source} have values in {years, plural, one {# year} other {# years}}: {runs}.",
  recordsYearsStations:
    "{source} have values in {years, plural, one {# year} other {# years}}: {runs}, with at " +
    "most {most, plural, one {# station} other {# stations}} taking part in a year.",
  recordsNotApplicable: "The measurement does not apply to them.",
  recordsRules:
    "A station series needs a 1991–2020 baseline and at least 30 shown years; {shown, plural, " +
    "=0 {none of these years meets} one {only # of these years meets} other {only # of these " +
    "years meet}} the rules for showing a year.",
  recordsWhy: "Why station years are left out:",
  recordsReason: "{reason}: <span>{years}</span> {years, plural, one {year} other {years}}",

  // The tiles at the top.
  tileTrend: "{way, select, warming {Warming} cooling {Cooling} other {Trend}} since {first}",
  tileEra5: "{label}, ERA5",
  perDecade: "per decade",
  interval: "95 % interval {low} to {high} {unit}.",
  intervalUnclear: "No clear trend: 95 % interval {low} to {high} {unit}.",
  tileNormal: "{level, select, above {above} below {below} other {at}} the {period} normal",
  yearsCovered: "Years covered",
  stations: "Weather stations",

  // The line under the name.
  lineStripes: "Mean temperature, one stripe per year, {first}–{last}",
  lineStripesEra5: "Mean temperature from the ERA5 reanalysis, one stripe per year, {first}–{last}",
  lineRecords: "Climate records {first}–{last}",
  lineNone: "No climate series yet",
  lineStations: "{count, plural, one {# weather station} other {# weather stations}}",
  breadcrumb: "Breadcrumb",
  showOnMap: "Show {place} on the map →",
  showOnMapShort: "Show <span>{place}</span> on the map →",

  // The section bar and the headings.
  onThisPage: "On this page",
  barLeft: "Scroll the sections left",
  barRight: "Scroll the sections right",
  barLatest: "Latest values",
  barProjections: "Projections",
  barNearby: "Nearby countries",
  atAGlance: "At a glance",
  notCommercial: "Not for commercial use",
  restricted:
    "<strong>Not for commercial use.</strong> The data file behind the series of {place} " +
    "includes restricted values, which may not be used commercially. They are under {licences}. " +
    "The <a>Data page</a> marks each restricted file.",
  termsAsk: "What the terms ask",
  staysAgainst:
    "The CSV files, the warming stripes files and the projections stay against 1991–2020, as " +
    "the release gives them.",
  differ:
    "The weather stations and the ERA5 reanalysis differ on the trend since 1971: the gap is " +
    "larger than their two 95 % margins of error added together.",
  differYears: "The two were compared over the same years, those of the weather stations.",
  noTemperatureApplicable: "Mean temperature: not applicable here.",
  noTemperature: "Not enough data for a mean temperature series of {place}.",

  noDataTitle: "Not enough data",
  noData: "This data version has no climate series for {place}.",
  noDataNoStation: "No weather station is listed there.",
  noDataStations:
    "It lists {count, plural, one {<span>#</span> weather station} other {<span>#</span> " +
    "weather stations}} there, but no measurement meets the rules for a country series.",

  latestTitle: "Latest values",
  columnMeasurement: "Measurement",
  columnYear: "Year",
  columnValue: "Value",
  columnAgainst: "Against <span>1991–2020</span>",
  columnStations: "Stations that year",
  columnSource: "Source",
  degreeDays:
    "Degree days are summed over NOAA's heating and cooling years and named by the year they " +
    "end in: in the northern hemisphere a heating year runs from July to June, in the southern " +
    "hemisphere a cooling year does.",
  dayCounts:
    "Day counts use the thresholds of the United States; they are not the international ETCCDI " +
    "indices.",
  frostFree:
    "The frost-free days in a row are those between the last freeze of spring and the first " +
    "freeze of autumn (0 °C or less) within one year. Without a freeze on one side they count " +
    "to that end of the year, so a mild winter can add no more than that: where many years " +
    "have none, the real change may be larger.",
  charts: "Charts",
  emissionsNote:
    "CO2 from burning coal, oil and gas and from making cement, counted in the country where it " +
    "is given off. It leaves out land use, international ships and aircraft, and the goods a " +
    "country imports. CO2 mixes through the whole atmosphere, so a country's own emissions do " +
    "not set its own temperature.",
  emissionsData: "Data: <a>Global Carbon Project</a>, <a2>{licence}</a2>.",
  emissionsPerPerson: "Emissions per person are calculated by Climate Diary.",
  restrictedCharts: "<a>Not for commercial use</a>: {names}.",

  notShownTitle: "Not shown",
  notShownRule:
    "A country series needs a 1991–2020 baseline and at least 30 years with enough stations.",
  statusNotApplicable: "Not applicable",
  statusNoBaseline: "Not enough data: no 1991–2020 baseline",
  statusYears: "Not enough data: <span>{years}</span> {years, plural, one {year} other {years}}",

  sourcesTitle: "Sources",
  downloadCsv: "Download these series as CSV",
  notCommercialSentence: "Not for commercial use.",
  downloadRestricted:
    "It holds restricted values, from <a>suppliers</a> whose terms forbid commercial use, " +
    "under those terms.",
  columnsAndLicences: "Columns and licences",
  nearbyTitle: "Nearby countries",
} as const;
