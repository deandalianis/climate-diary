// A made-up comparison file of the published layout, to add to a sample set.

const closeness = (years: number, first: number, correlation: number, rms: number) => ({
  years,
  first_year: first,
  last_year: first + years - 1,
  correlation,
  rms_difference: rms,
  mean_offset: 1.5,
});

const trend = (perDecade: number) => ({
  per_decade: perDecade,
  low: Math.round((perDecade - 0.07) * 1000) / 1000,
  high: Math.round((perDecade + 0.07) * 1000) / 1000,
});

export function sampleComparison() {
  return {
    schema_version: 1,
    data_version: "2000.01.01",
    measurement: "temperature.mean",
    unit: "°C",
    source: "cckp_era5",
    trend_first_year: 1971,
    countries: [
      {
        code: "GRC",
        name: "Greece",
        station_source: "sample",
        all_years: closeness(76, 1950, 0.912, 0.234),
        shown_years: closeness(66, 1960, 0.923, 0.221),
        trend_end_year: 2025,
        trend_since_1971: { station: trend(0.21), era5: trend(0.42) },
        trends_differ: true,
      },
      {
        code: "TCD",
        name: "Chad",
        station_source: "sample",
        all_years: closeness(29, 1950, 0.5, 0.4),
        shown_years: null,
        trend_end_year: 2025,
        trend_since_1971: { station: null, era5: trend(0.3) },
        trends_differ: null,
      },
    ],
  };
}
