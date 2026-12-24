// The projections of a country page (docs/design/country-projections.md).
export default {
  ssp126: "Low emissions (SSP1-2.6)",
  ssp245: "Intermediate emissions (SSP2-4.5)",
  ssp370: "High emissions (SSP3-7.0)",
  heading: "Projections: what models show under different emission paths",
  // 2.8 °C is quoted from UNEP (lib/projections.ts).
  lead:
    "These are not forecasts. For {place}, they show how mean temperature changes in climate " +
    "models (CMIP6) if the world follows one of three emission paths. Current policies lead to " +
    "about 2.8 °C of global warming above pre-industrial levels this century, between the " +
    "intermediate and high paths (<a>UNEP, Emissions Gap Report 2025</a>). That figure is a " +
    "world average measured from another baseline, so it cannot be read off the values below, " +
    "which compare {place} with 1991–2020.",
  title: "Mean temperature, past and projected",
  axis: "{unit} compared with {base}",
  observedFrom: "Observed: {source}",
  legendBar: "Bar: range across models (10th to 90th percentile); tick: median",
  zoneProjected: "Projected, 20-year periods",
  zoneObserved: "Observed",
  zoneEra5: "ERA5 reanalysis",
  bar: "{scenario}, {period}: median {median} {unit}, range across models {low} to {high} {unit}",
  noObserved: "This data version shows no observed mean temperature series for {place}.",
  caption: "Median of the models, {axis}, and the range across models (10th to 90th percentile)",
  columnPeriod: "Period",
  upperEnd:
    "The upper end of each range comes partly from models that warm faster than other " +
    "evidence supports, so it is less likely than the lower end (IPCC, 2021).",
  offset:
    "The models give changes against {models}. To compare them with {base}, Climate Diary adds " +
    "the mean anomaly of {models} of one series, {source}. Here that is {shift} {unit}, from " +
    "{years, plural, one {# year} other {# years}}.",
  otherSeries: "That is not the series drawn here, which has too few years in that period.",
  stationArea:
    "The observed series covers the parts of the country that have weather stations; the " +
    "projections average the whole country.",
  restricted:
    "<strong>These projected values may not be used commercially.</strong> The terms of the " +
    "series that moves them to 1991–2020 apply to them too; these forbid it:",
  credit:
    "Projections: World Bank Climate Change Knowledge Portal, from NASA NEX-GDDP-CMIP6 and the " +
    "CMIP6 models (WCRP); <a>CC BY 4.0</a>. Re-based to 1991–2020 by Climate Diary. <a2>Full " +
    "credit and acknowledgements</a2>. The <a3>Data page</a3> has the downloads.",
} as const;
