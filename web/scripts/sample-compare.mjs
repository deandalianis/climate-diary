// The regions, comparisons and ranking of the sample set (docs/design/compare.md), shaped as
// the pipeline's and made up by a formula like the rest of it (sample-set.mjs). A trend here
// is a plain least-squares line with an interval of two standard errors.

const WORLD = "WLD";
const NORMAL = [1991, 2020];
const SINCE = 1971;
const TEMPERATURE = "temperature.mean";
const RAIN = "precipitation.total";

/** The regions of the sample's countries; each stands for more countries than the set has. */
const REGIONS = {
  XAF: { name: "Africa", m49: "002", continent: null, countries: { KEN: 0.02, TCD: 0.04 } },
  XEF: { name: "Eastern Africa", m49: "014", continent: "XAF", countries: { KEN: 0.08 } },
  XEU: { name: "Europe", m49: "150", continent: null, countries: { GRC: 0.01, ISL: 0.01 } },
  XMF: { name: "Middle Africa", m49: "017", continent: "XAF", countries: { TCD: 0.6 } },
  XNE: { name: "Northern Europe", m49: "154", continent: "XEU", countries: { ISL: 0.06 } },
  XUE: { name: "Southern Europe", m49: "039", continent: "XEU", countries: { GRC: 0.1 } },
};

/** The made-up warming of each place, in °C per decade. */
const WARMING = {
  GRC: 0.36,
  ISL: 0.3,
  KEN: 0.2,
  TCD: 0.27,
  XAF: 0.24,
  XEF: 0.21,
  XEU: 0.41,
  XMF: 0.26,
  XNE: 0.42,
  XUE: 0.42,
  WLD: 0.3,
};

/** The areas with a mean of the rain of their countries, and the land those cover. */
const RAIN_AREAS = { XNE: 0.62, XUE: 0.55, WLD: 0.31 };

const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

/**
 * @param {Record<string, any>} files the set so far, with the series files of its countries;
 *   the series of the regions are added to it
 * @param {Record<string, any>} countries countries.json, to which the regions are added
 * @param {any} tools what sample-set.mjs makes its series with
 */
export function addComparisons(files, countries, tools) {
  const { version, first: firstYear, years, measurements, source, era5, round, smoothed } = tools;

  /** The least-squares trend of values by year, over the window since 1971. */
  function trendOf(values, digits) {
    const points = years
      .map((year, i) => ({ year, y: values[i] }))
      .filter((p) => p.year >= SINCE && p.y !== null);
    const x0 = mean(points.map((p) => p.year));
    const y0 = mean(points.map((p) => p.y));
    const spread = points.reduce((s, p) => s + (p.year - x0) ** 2, 0);
    const slope = points.reduce((s, p) => s + (p.year - x0) * (p.y - y0), 0) / spread;
    const left = points.reduce((s, p) => s + (p.y - y0 - slope * (p.year - x0)) ** 2, 0);
    const half = 2 * Math.sqrt(left / (points.length - 2) / spread);
    return {
      first: points[0].year,
      last: points.at(-1).year,
      years: points.length,
      rate: round(slope * 10, digits),
      low: round((slope - half) * 10, digits),
      high: round((slope + half) * 10, digits),
    };
  }

  function entryOf(id, from, anomaly, landShare) {
    const m = measurements[id];
    const { values, lines } = smoothed(anomaly, m);
    const trend = trendOf(anomaly, m.trend_decimals);
    return {
      source: from,
      status: "shown",
      anomaly_unit: m.anomaly_unit,
      first_year: firstYear,
      anomaly,
      anomaly_smooth: values,
      smooth_line: lines,
      ...(landShare && { land_share: landShare }),
      trend: {
        first_year: trend.first,
        last_year: trend.last,
        years: trend.years,
        rate: trend.rate,
        rate_low: trend.low,
        rate_high: trend.high,
        reason: null,
      },
    };
  }

  const inNormal = (year) => year >= NORMAL[0] && year <= NORMAL[1];
  const wave = (year, phase) => Math.sin(year * 0.9 + phase) * 0.25 + Math.sin(year * 0.37) * 0.2;
  function warming(code) {
    const raw = years.map(
      (year) => (WARMING[code] / 10) * (year - 1990) + wave(year, code.charCodeAt(1) / 9),
    );
    const normal = mean(raw.filter((_, i) => inNormal(years[i])));
    return raw.map((v) => round(v - normal, measurements[TEMPERATURE].anomaly_decimals));
  }

  // Every place's like-for-like series: ERA5 for temperature, stations for rain.
  /** @type {Record<string, Record<string, any>>} */
  const places = {};
  for (const code of Object.keys(WARMING)) {
    places[code] = { [TEMPERATURE]: entryOf(TEMPERATURE, era5, warming(code)) };
    const own = files[`series/${code}.json`]?.measurements[RAIN];
    if (code in RAIN_AREAS) {
      // Southern Europe has Greece's records only, so there is nothing to compare Greece with.
      const base = files[`series/${code === "XUE" ? "GRC" : "ISL"}.json`].measurements[RAIN];
      const anomaly = base.anomaly.map((v, i) =>
        v === null || code === "XUE" ? v : round(v * 0.9 + 10 + 2 * Math.sin(i), 1),
      );
      const share = anomaly.map((v) => (v === null ? null : RAIN_AREAS[code]));
      places[code][RAIN] = entryOf(RAIN, source, anomaly, share);
    } else if (own?.status === "shown") {
      places[code][RAIN] = entryOf(RAIN, source, own.anomaly);
    } else {
      places[code][RAIN] = { source, status: "not_enough_data" };
    }
  }

  function against(id, code, other) {
    const [own, others] = [places[code][id], places[other][id]];
    if (others.status !== "shown") return { with: other, result: "no_series" };
    if (id === RAIN && other === "XUE") return { with: other, result: "alone" };
    const both = (values, i) =>
      own.anomaly[i] === null || others.anomaly[i] === null ? null : values[i];
    const digits = measurements[id].trend_decimals;
    const mine = trendOf(
      years.map((_, i) => both(own.anomaly, i)),
      digits,
    );
    const theirs = trendOf(
      years.map((_, i) => both(others.anomaly, i)),
      digits,
    );
    const gap = trendOf(
      years.map((_, i) =>
        both(
          own.anomaly.map((v, j) => v - others.anomaly[j]),
          i,
        ),
      ),
      digits,
    );
    return {
      with: other,
      result: gap.low > 0 ? "higher" : gap.high < 0 ? "lower" : "unclear",
      share: REGIONS[other]?.countries[code] ?? 0.001,
      years_alone: 0,
      first_year: gap.first,
      last_year: gap.last,
      years: gap.years,
      rate: mine.rate,
      other_rate: theirs.rate,
      difference: round(mine.rate - theirs.rate, digits),
      low: gap.low,
      high: gap.high,
      reason: null,
    };
  }

  for (const [code, entries] of Object.entries(places)) {
    const country = countries[code]?.kind === "country";
    const region = Object.keys(REGIONS).find(
      (r) => REGIONS[r].continent !== null && code in REGIONS[r].countries,
    );
    files[`compare/${code}.json`] = {
      schema_version: 1,
      data_version: version,
      code,
      name: REGIONS[code]?.name ?? countries[code].name,
      kind: code === WORLD ? "world" : country ? "country" : "region",
      measurements: Object.fromEntries(
        Object.entries(entries).map(([id, entry]) => [
          id,
          country && entry.status === "shown"
            ? {
                ...entry,
                comparisons: [region, WORLD].map((other) => against(id, code, other)),
              }
            : entry,
        ]),
      ),
    };
  }

  // The regions' own series files and pages, from the same numbers.
  const empty = years.map(() => null);
  for (const [code, { name }] of Object.entries(REGIONS)) {
    const own = Object.fromEntries(
      Object.entries(places[code])
        .filter(([, entry]) => entry.status === "shown")
        .map(([id, { trend, ...entry }]) => [
          id,
          {
            ...entry,
            unit: measurements[id].unit,
            normal: null,
            value: empty,
            anomaly_low: empty,
            anomaly_high: empty,
            // ERA5's own series, or a mean of the countries' station series.
            ...(id === TEMPERATURE
              ? { uncertainty: empty }
              : {
                  stations: entry.anomaly.map((v) => (v === null ? 0 : 12)),
                  boxes: entry.anomaly.map((v) => (v === null ? 0 : 5)),
                  reason: entry.anomaly.map((v) => (v === null ? "too little land covered" : null)),
                }),
            decades: [],
            normals: [],
            trends: [
              {
                period: "since_1971",
                ...trend,
                mean_year: mean(years.filter((y, i) => y >= SINCE && entry.anomaly[i] !== null)),
                mean_anomaly: round(
                  mean(entry.anomaly.filter((v, i) => years[i] >= SINCE && v !== null)),
                  3,
                ),
              },
            ],
          },
        ]),
    );
    files[`series/${code}.json`] = {
      schema_version: 1,
      data_version: version,
      code,
      name,
      kind: "region",
      measurements: own,
    };
    countries[code] = {
      name,
      kind: "region",
      stations: 0,
      measurements: Object.fromEntries(
        Object.entries(places[code]).map(([id, { source: from, status }]) => {
          const entry = own[id];
          if (!entry) {
            const none = { source: from, status, shown_years: 0 };
            return [id, { ...none, first_year: null, last_year: null }];
          }
          const shown = years.filter((_, i) => entry.anomaly[i] !== null);
          return [
            id,
            {
              source: entry.source,
              status: "shown",
              shown_years: shown.length,
              first_year: shown[0],
              last_year: shown.at(-1),
            },
          ];
        }),
      ),
    };
  }
  files["regions.json"] = {
    schema_version: 1,
    data_version: version,
    regions: Object.fromEntries(
      Object.entries(REGIONS).map(([code, region]) => [
        code,
        { ...region, level: region.continent ? "subregion" : "continent", land_km2: 1_000_000 },
      ]),
    ),
  };

  const ranked = Object.keys(WARMING)
    .filter((code) => countries[code].kind === "country")
    .sort((a, b) => places[b][TEMPERATURE].trend.rate - places[a][TEMPERATURE].trend.rate);
  files["ranking.json"] = {
    schema_version: 1,
    data_version: version,
    measurement: TEMPERATURE,
    source: era5,
    anomaly_unit: measurements[TEMPERATURE].anomaly_unit,
    first_year: SINCE,
    last_year: years.at(-1),
    interval: 0.95,
    upper_half: 1,
    lower_half: 1,
    median_range: 3,
    rows: ranked.map((code, i) => {
      const { trend } = places[code][TEMPERATURE];
      const headline = files[`series/${code}.json`].measurements[TEMPERATURE];
      const stations = headline.source === source ? headline : null;
      const since = stations?.trends.find((t) => t.period === "since_1971");
      return {
        code,
        name: countries[code].name,
        region: Object.keys(REGIONS).find(
          (r) => REGIONS[r].continent !== null && code in REGIONS[r].countries,
        ),
        place: i + 1,
        best: Math.max(1, i),
        worst: Math.min(ranked.length, i + 2),
        rate: trend.rate,
        rate_low: trend.rate_low,
        rate_high: trend.rate_high,
        station: {
          source,
          status: stations ? "shown" : "not_enough_data",
          stations: stations ? 9 : 2,
          land_share: stations ? 0.8 : 0.15,
          years: stations
            ? years.filter((y, j) => y >= SINCE && stations.value[j] !== null).length
            : 0,
          ...(stations && {
            trend: {
              first_year: since.first_year,
              last_year: since.last_year,
              rate: since.rate,
              rate_low: since.rate_low,
              rate_high: since.rate_high,
              reason: since.reason,
            },
          }),
          ...(since?.rate != null && {
            less_era5: {
              first_year: SINCE,
              last_year: years.at(-1),
              years: years.filter((y, j) => y >= SINCE && stations.value[j] !== null).length,
              rate: since.rate,
              other_rate: trend.rate,
              difference: round(since.rate - trend.rate, 3),
              low: round(since.rate - trend.rate - 0.05, 3),
              high: round(since.rate - trend.rate + 0.05, 3),
              reason: null,
              result:
                since.rate - trend.rate > 0.05
                  ? "higher"
                  : since.rate - trend.rate < -0.05
                    ? "lower"
                    : "unclear",
            },
          }),
        },
      };
    }),
  };
}
