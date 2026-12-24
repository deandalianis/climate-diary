// What the scripts of a country or glacier page say before the page has fetched the rest of
// its words (docs/design/translations.md, "In the browser"): keep it short, as every such page
// carries it.
export default {
  // The readout of a chart.
  prompt: "Point at the chart, or focus it and use the arrow keys, for a year's values.",
  chart: "Chart",
  roleDescription: "chart",
  readout: "{year}: {values}",
  readoutNone: "{year}: no value",
  stationsLoading: "Loading the stations…",
  stationsFailed: "The stations could not be loaded.",
  stationsAgain: "Try again",
} as const;
