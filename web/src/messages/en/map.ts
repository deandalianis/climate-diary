// The home page's map: its controls, legend, card and what it says aloud
// (docs/design/map-controls.md, docs/design/world-map.md).
export default {
  heading: "Climate Diary: world climate map",
  loading: "Loading the map…",
  loadingMeasurement: "Loading {name}…",
  failedMeasurement: "{name} could not be loaded.",
  retry: "Retry",
  failed: "The map could not be loaded. Every country is also on the <a>Countries page</a>.",
  noWebGl:
    "The map cannot be drawn in this browser, as it needs WebGL. Every country is on the " +
    "<a>Countries page</a>.",
  stationsFailed: "The weather stations could not be loaded.",

  view: "Map view",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  projection: "Projection",
  globe: "Globe",
  flat: "Flat",
  spin: "Keep the globe turning",

  legendShare: "Share of the {period} normal ({unit})",
  legendDifference: "Difference from the {period} normal ({unit})",
  legendValue: "{name} ({unit})",
  legendValueLog: "{name} ({unit}, logarithmic scale)",
  legendEra5: "ERA5 reanalysis, a model, not stations",
  legendEra5Value: "ERA5 reanalysis: only anomalies on this map",
  noRecords: "No records for this year",
  stationReported: "Station with a value",
  stationNone: "Without one",
  stationGroup: "Group: lighter if more have one",
  restricted: "Not for commercial use.",
  licences: "Licences",
  restrictedMap:
    "The map of {name} includes restricted values, which may not be used commercially.",
  restrictedFiles: "The <a>Data page</a> marks each restricted file.",
  close: "Close",
  creditsAndPrivacy: "Credits and privacy",
  dataVersion: "Data version <a>{version}</a>",
  dataSample: "Data version <span>{version}</span>",

  controls: "Map controls",
  measurementAndView: "Measurement and view",
  measurement: "Measurement",
  notMapped: "{name} (no map)",
  viewChoice: "View",
  viewDifference: "Difference from {period}",
  viewShare: "Share of the {period} normal",
  viewValue: "Value",
  stations: "Weather stations",
  play: "Play",
  pause: "Pause",
  year: "Year",
  yearOf: "{year}, {name}",
  nameYear: "{name}, {year}",
  yearsMenu: "Years: step and range",
  previousYear: "Previous year",
  previous: "Previous",
  nextYear: "Next year",
  next: "Next",
  yearsOnSlider: "Years on the slider",
  from: "From",
  to: "To",
  worldsLand: "The world's land",
  nameNoReference: "{name} · no reference for {period}",

  // The year's sentence.
  sentenceWarmer:
    "{year}: {above} of {shown, plural, one {# country} other {# countries}} with data {shown, " +
    "plural, one {was warmer than its} other {were warmer than their}} {period} normal.",
  sentenceColder:
    "{year}: {above} of {shown, plural, one {# country} other {# countries}} with data {shown, " +
    "plural, one {was colder than its} other {were colder than their}} {period} normal.",
  sentenceWetter:
    "{year}: {above} of {shown, plural, one {# country} other {# countries}} with data {shown, " +
    "plural, one {was wetter than its} other {were wetter than their}} {period} normal.",

  // The card and the live region.
  placeYear: "{place}, {year}: {text}",
  against: "{anomaly} against {period}",
  againstEra5: "{anomaly} against {period}, ERA5 reanalysis",
  era5ValueOnly: "ERA5 reanalysis, only anomalies on this map: {anomaly} against {period}",
  noReferenceInline: "no reference for {period}",
  supportStations: "{stations, plural, one {# station} other {# stations}}",
  support:
    "{stations, plural, one {# station} other {# stations}} in {boxes, plural, one {# grid " +
    "box} other {# grid boxes}}",
  open: "Open",
  openPlace: "Open {place}'s diary",
  allStations: "All stations in {place}",
  canvas:
    "World map. Arrow keys {projection, select, globe {turn the globe} other {move the map}}, " +
    "plus and minus zoom. The country at the centre is selected; Enter opens its page.",
  canvasStations:
    "World map. Arrow keys {projection, select, globe {turn the globe} other {move the map}}, " +
    "plus and minus zoom. The station or group at the centre is selected, or else the country; " +
    "Enter opens its page or zooms in on the group.",
  noCountry: "No country at the centre of the map.",

  stationText: "{place}. Elevation: {elevation}. Years with data: {years}.",
  stationTextRestricted:
    "{place}. Elevation: {elevation}. Years with data: {years}. Not for commercial use.",
  groupYear:
    "{stations, plural, one {# station} other {# stations}}, {reported, plural, =0 {none} " +
    "other {#}} with a value in {year}.",
  groupLoading:
    "{stations, plural, one {# station} other {# stations}}; the values of {year} are loading.",
  groupZoom: "Zoom in to see them one by one.",
  groupFailed: "They could not be loaded one by one; move the map to try again.",
} as const;
