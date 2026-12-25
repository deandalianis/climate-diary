// Writes web/sample-data/: a small output set shaped as pipeline/schema/ says, with values
// made up from a formula. The build uses it when no real set is given (DATA_DIR or .data/),
// so CI and a fresh checkout build without a data release, and every page says the data
// is a sample (docs/design/site-shell.md, "Which set"). Its values are not climate records.
// `npm run sample` rewrites it; tests/sample-set.test.ts checks it is up to date and valid.
import { createHash } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { addComparisons } from "./sample-compare.mjs";

export const SAMPLE_DIR = fileURLToPath(new URL("../sample-data/", import.meta.url));
export const SAMPLE_SOURCE = "sample";
export const SAMPLE_LICENCE = "mit";
// Terms that forbid commercial use, standing in for ECA&D's: the sample's precipitation and
// frost days in Iceland count as restricted, so its series file, the precipitation map and
// the means of countries with Iceland's in them are marked.
export const SAMPLE_RESTRICTED_LICENCE = "sample-noncommercial";
const RESTRICTED_FILES = [
  "map/precipitation.total.json",
  "compare/GRC.json", // for the world it is compared with
  "compare/ISL.json",
  "compare/WLD.json",
  "compare/XNE.json",
  "lifetime/ISL.json",
  "series/ISL.json",
  "series/XNE.json",
  "stations/ISL/precipitation.total/1950.json",
  "town-stations/GRC/1.json",
];
// A second made-up source under ERA5's ID, since the site treats that source in its own
// way: a comparison line, and the headline of a country whose stations make no series.
const SAMPLE_ERA5 = "cckp_era5";
// And one under GPCC's, for the rain gauges' precipitation of the regions and comparisons.
const SAMPLE_GPCC = "gpcc";
// And one under the projections' ID, for the files of CMIP6 projections.
const SAMPLE_CMIP6 = "cckp_cmip6";
// And one for the CO2 emissions, so no station terms seem to cover them.
const SAMPLE_EMISSIONS = "gcb_fossil_co2";
// And one for the fires (docs/design/fires.md).
const SAMPLE_FIRES = "gwis_burned_area";
// And one under the glaciers' ID, which the glacier files must name (glaciers.schema.json).
const SAMPLE_GLACIERS = "wgms_fog";
const VERSION = "2000.01.01";
const FIRST = 1950;
const LAST = 2025;

/** JSON with sorted keys, as the pipeline writes it. */
export function stableJson(value, indent) {
  const sort = (v) =>
    Array.isArray(v)
      ? v.map(sort)
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, sort(v[k])]),
          )
        : v;
  return JSON.stringify(sort(value), null, indent);
}

const round = (x, decimals) => {
  const r = Number(x.toFixed(decimals));
  return Object.is(r, -0) ? 0 : r;
};
const years = Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i);

function dayCount(name) {
  return {
    name,
    unit: "days",
    anomaly_unit: "days",
    decimals: 1,
    anomaly_decimals: 1,
    trend_decimals: 2,
    kind: "count",
    map: false,
  };
}

function fireSeries(name, unit) {
  return {
    name,
    unit,
    anomaly_unit: null,
    decimals: 0,
    anomaly_decimals: null,
    trend_decimals: 1,
    kind: "series",
    map: false,
  };
}

const MEASUREMENTS = {
  "temperature.mean": {
    name: "Mean temperature",
    unit: "°C",
    anomaly_unit: "°C",
    decimals: 2,
    anomaly_decimals: 2,
    trend_decimals: 3,
    kind: "difference",
    map: true,
  },
  "precipitation.total": {
    name: "Total precipitation",
    unit: "mm",
    anomaly_unit: "% of normal",
    decimals: 1,
    anomaly_decimals: 1,
    trend_decimals: 2,
    kind: "ratio",
    map: true,
  },
  "days.max_at_least_32.2c": dayCount("Days with a maximum of 32.2 °C or more"),
  "days.min_at_most_0c": dayCount("Days with a minimum of 0 °C or less"),
  "co2.concentration.sample": {
    name: "Atmospheric CO2 (sample)",
    unit: "ppm",
    anomaly_unit: null,
    decimals: 2,
    anomaly_decimals: null,
    trend_decimals: 3,
    kind: "series",
    map: false,
  },
  // A country series without stations, anomalies or a normal (docs/design/co2-emissions.md).
  "co2.emissions.fossil": {
    name: "Fossil CO2 emissions",
    unit: "million tonnes",
    anomaly_unit: null,
    decimals: 3,
    anomaly_decimals: null,
    trend_decimals: 4,
    kind: "series",
    map: true,
  },
  "co2.emissions.fossil_per_person": {
    name: "Fossil CO2 emissions per person",
    unit: "tonnes per person",
    anomaly_unit: null,
    decimals: 3,
    anomaly_decimals: null,
    trend_decimals: 4,
    kind: "series",
    map: true,
  },
  "fires.burned_area": fireSeries("Area burned by fires", "hectares"),
  "fires.burned_area.cropland": fireSeries("Cropland burned by fires", "hectares"),
  // The one measurement of fires with a map.
  "fires.burned_share": {
    ...fireSeries("Share of land burned by fires", "% of land"),
    decimals: 6,
    trend_decimals: 7,
    map: true,
  },
  "fires.season_length": fireSeries(
    "Length of the fire season (months with 80 % of the burned area)",
    "months",
  ),
};
const FIRE_IDS = Object.keys(MEASUREMENTS).filter((id) => id.startsWith("fires."));
const EMISSION_IDS = Object.keys(MEASUREMENTS).filter((id) => id.startsWith("co2.emissions."));

// Made-up emissions: the largest yearly total, and the people it is shared by, in millions.
// Kenya and Antarctica have none; Niue has a total only, and no climate series.
const EMISSIONS = {
  GRC: { most: 110, people: 10 },
  ISL: { most: 4, people: 0.4 },
  TCD: { most: 2, people: 15 },
  NIU: { most: 0.01, people: null },
};

// Made-up fires: the area of a middling year. Iceland is watched and has none, so its 0 is a
// value; Kenya, Niue and Antarctica have no data.
const FIRES = { GRC: 20000, ISL: 0, TCD: 900000 };
// Round figures near their land, in km²
const LAND = { GRC: 130000, ISL: 100000, TCD: 1270000 };
const FIRES_FROM = 2002;
const FIRE_SEASON_FROM = 10000; // hectares

// Made-up places: real codes so the map and pages can be tried, values from a formula.
const COUNTRIES = {
  // Greece has a gap of three years, and a comparison line for its temperature.
  GRC: {
    name: "Greece",
    stations: 32,
    temperature: 17,
    precipitation: 600,
    hot: { base: 28, slope: 0.35 },
    frost: { base: 26, slope: -0.02 },
    from: 1959,
    gap: [1983, 1985],
  },
  // No station in Iceland has a hot day, and none in Kenya a frost day.
  ISL: {
    name: "Iceland",
    stations: 20,
    temperature: 4,
    precipitation: 1100,
    hot: null,
    frost: { base: 120, slope: -0.6 },
    from: 1950,
  },
  KEN: {
    name: "Kenya",
    stations: 14,
    temperature: 24,
    precipitation: null,
    hot: { base: 60, slope: 0.3 },
    frost: null,
    from: 1975,
  },
  // Chad's stations make no series, so ERA5 is its headline.
  TCD: {
    name: "Chad",
    stations: 4,
    temperature: null,
    precipitation: null,
    from: null,
    reanalysis: 28,
  },
  ATA: { name: "Antarctica", stations: 31, temperature: null, precipitation: null, from: null },
  // Niue has emissions and nothing else.
  NIU: { name: "Niue", stations: 0, temperature: null, precipitation: null, from: null },
};

const wave = (year, phase) => Math.sin(year * 0.9 + phase) * 0.6 + Math.sin(year * 0.37) * 0.3;

function stationSeries(measurement, base, from, phase, gap = null, slope = 0.02) {
  const m = MEASUREMENTS[measurement];
  const ratio = m.kind === "ratio";
  const swing = m.kind === "count" ? 5 : 1;
  const hidden = (y) => gap !== null && y >= gap[0] && y <= gap[1];
  const values = years.map((y) =>
    y < from || hidden(y)
      ? null
      : round(
          ratio
            ? base * (1 + 0.08 * wave(y, phase))
            : base + slope * (y - 1990) + swing * wave(y, phase),
          m.decimals,
        ),
  );
  const normal = round(base, m.decimals);
  const anomaly = values.map((v) =>
    v === null ? null : round(ratio ? (v / normal) * 100 : v - normal, m.anomaly_decimals),
  );
  const band = ratio ? 4 : 0.3 * swing;
  const smooth = smoothedLine(anomaly, m);
  return {
    source: SAMPLE_SOURCE,
    status: "shown",
    unit: m.unit,
    anomaly_unit: m.anomaly_unit,
    normal,
    first_year: FIRST,
    value: values,
    anomaly,
    anomaly_low: anomaly.map((a) => (a === null ? null : round(a - band, m.anomaly_decimals))),
    anomaly_high: anomaly.map((a) => (a === null ? null : round(a + band, m.anomaly_decimals))),
    anomaly_smooth: smooth.values,
    smooth_line: smooth.lines,
    // A year in the gap has too few stations to be shown: one.
    stations: years.map((y) => (y < from ? 0 : hidden(y) ? 1 : 5 + ((y * 7) % 11))),
    boxes: years.map((y) => (y < from ? 0 : hidden(y) ? 1 : 3 + ((y * 3) % 5))),
    reason: years.map((y) =>
      y < from ? "no station takes part this year" : hidden(y) ? "too few stations" : null,
    ),
    decades: madeUpDecades(values, anomaly, m),
    normals: measurement === "temperature.mean" ? madeUpNormals(base) : [],
    trends: ["since_1971", "record"].map((period) =>
      madeUpTrend(
        period,
        from,
        measurement === "temperature.mean" ? 0.1 + (phase % 5) / 20 : null,
        anomaly,
      ),
    ),
  };
}

/**
 * A stand-in for the pipeline's smoothed (LOWESS) line: the mean of the shown years within
 * ±5 years of the same line, the line breaking at a year that is not shown.
 */
function smoothedLine(anomaly, m) {
  const lines = [];
  let number = 0;
  let open = false;
  for (const a of anomaly) {
    if (a !== null && !open) number++;
    open = a !== null;
    lines.push(open ? number : null);
  }
  const values = anomaly.map((a, i) => {
    if (a === null) return null;
    // The arrays hold one entry per year, so an index difference is a difference of years.
    const near = anomaly.filter(
      (v, j) => v !== null && lines[j] === lines[i] && Math.abs(j - i) <= 5,
    );
    return round(near.reduce((s, v) => s + v, 0) / near.length, m.anomaly_decimals);
  });
  return { values, lines };
}

/** Decades with at least 7 of their 10 years shown, from the made-up values. */
function madeUpDecades(values, anomaly, m) {
  const decades = [];
  for (let first = Math.floor((FIRST - 1) / 10) * 10 + 1; first <= LAST; first += 10) {
    const shown = years
      .map((y, i) => ({ y, v: values[i], a: anomaly[i] }))
      .filter((p) => p.y >= first && p.y <= first + 9 && p.v !== null);
    if (shown.length < 7) continue;
    const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
    const a = round(mean(shown.map((p) => p.a)), m.anomaly_decimals);
    const before = decades.at(-1);
    decades.push({
      first_year: first,
      last_year: first + 9,
      years: shown.length,
      value: round(mean(shown.map((p) => p.v)), m.decimals),
      anomaly: a,
      change:
        before && before.first_year === first - 10
          ? round(a - before.anomaly, m.anomaly_decimals)
          : null,
    });
  }
  return decades;
}

/**
 * A trend made up by a formula; `rate` null where the sample gives none. The line sits at
 * the mean year and mean anomaly of the window's years in `anomaly`, as a fitted one does.
 */
function madeUpTrend(period, from, rate, anomaly) {
  const first = period === "since_1971" ? 1971 : from;
  const late = first < from;
  const given = rate !== null && !late;
  const fitted = years
    .map((year, i) => ({ year, a: anomaly[i] }))
    .filter((p) => p.year >= first && p.a !== null);
  const mean = (values) => values.reduce((s, v) => s + v, 0) / values.length;
  return {
    period,
    first_year: first > LAST ? null : first,
    last_year: first > LAST ? null : LAST,
    years: first > LAST ? null : LAST - Math.max(first, from) + 1,
    rate: given ? round(rate, 3) : null,
    rate_low: given ? round(rate - 0.08, 3) : null,
    rate_high: given ? round(rate + 0.08, 3) : null,
    mean_year: given ? round(mean(fitted.map((p) => p.year)), 2) : null,
    mean_anomaly: given ? round(mean(fitted.map((p) => p.a)), 3) : null,
    reason: given
      ? null
      : late
        ? "no shown year in the first decade"
        : "sample data has no trend here",
  };
}

/** The two normal periods, made up by a formula. */
function madeUpNormals(base) {
  return [
    { first_year: 1961, last_year: 1990, anomaly: -0.4, change: null },
    { first_year: 1991, last_year: 2020, anomaly: 0, change: 0.4 },
  ].map((n) => ({ ...n, years: 30, value: round(base + n.anomaly, 2) }));
}

/** ERA5 beside Greece's stations, with a faster trend than theirs, so the two differ. */
function comparisonLine(own, base) {
  const m = MEASUREMENTS["temperature.mean"];
  const anomaly = years.map((y, i) =>
    y < 1960 ? null : round((own[i] ?? 0) * 0.8 + 0.1 * Math.cos(y), 2),
  );
  const values = anomaly.map((a) => (a === null ? null : round(base - 0.8 + a, 2)));
  return {
    source: SAMPLE_ERA5,
    first_year: FIRST,
    anomaly,
    normal: round(base - 0.8, 2),
    decades: madeUpDecades(values, anomaly, m),
    normals: madeUpNormals(base - 0.8),
    trends: ["since_1971", "record"].map((period) => madeUpTrend(period, 1960, 0.42, anomaly)),
    trends_differ: true,
  };
}

/** ERA5's rain beside Greece's stations: how closely it follows them, and no trend. */
function rainLine(own) {
  const anomaly = own.map((v, i) => (v === null ? null : round(v * 0.9 + 10 + Math.cos(i), 1)));
  return { source: SAMPLE_ERA5, first_year: FIRST, anomaly, correlation: 0.87 };
}

/** ERA5 as a headline: no bands or station counts, and the station years it stands in for. */
function reanalysisSeries(base, phase) {
  const series = stationSeries("temperature.mean", base, FIRST, phase);
  for (const key of ["stations", "boxes", "reason"]) delete series[key];
  const empty = years.map(() => null);
  // Made-up station records: a few years, with a gap, none of which can be shown.
  const record = (y) => y >= 1951 && y <= 2004 && !(y >= 1979 && y <= 1989);
  const own = years.filter((y) => y >= 1951 && y <= 2004);
  const reason = (y) => (y < 1970 ? "no 1991–2020 baseline" : "too few stations");
  return {
    ...series,
    source: SAMPLE_ERA5,
    anomaly_low: empty,
    anomaly_high: empty,
    uncertainty: empty,
    station_series: {
      source: SAMPLE_SOURCE,
      status: "not_enough_data",
      shown_years: 0,
      first_year: own[0],
      stations: own.map((y) => (record(y) ? 1 + (y % 4) : null)),
      boxes: own.map((y) => (record(y) ? 1 + (y % 2) : null)),
      reason: own.map((y) => (record(y) ? reason(y) : null)),
    },
  };
}

/**
 * Projections of a country, made up by a formula: warmer with the scenario and the period,
 * the range wider upwards. `offsetSource` is the series that is said to move them to the
 * baseline.
 */
function madeUpProjections(code, name, offsetSource, seed) {
  const periods = [2020, 2040, 2060, 2080].map((first) => ({
    first_year: first,
    last_year: first + 19,
  }));
  const growth = { ssp119: 0.1, ssp126: 0.2, ssp245: 0.45, ssp370: 0.7, ssp585: 0.95 };
  const spread = (rate) => {
    const median = periods.map((_, i) => round(0.8 + rate * i + (seed % 7) / 100, 2));
    return {
      median,
      p10: median.map((m, i) => round(m - 0.35 - 0.05 * i, 2)),
      p90: median.map((m, i) => round(m + 0.55 + 0.15 * i, 2)),
    };
  };
  return {
    schema_version: 1,
    data_version: VERSION,
    code,
    name,
    source: SAMPLE_CMIP6,
    measurement: "temperature.mean",
    unit: "°C",
    baseline: [1991, 2020],
    offset: { source: offsetSource, value: round(-0.05 - (seed % 5) / 100, 2), years: 20 },
    periods,
    scenarios: Object.fromEntries(Object.entries(growth).map(([id, rate]) => [id, spread(rate)])),
  };
}

function notEnoughData(measurement) {
  const m = MEASUREMENTS[measurement];
  const empty = years.map(() => null);
  return {
    ...stationSeries(measurement, 1, LAST + 1, 0),
    status: "not_enough_data",
    unit: m.unit,
    anomaly_unit: m.anomaly_unit,
    normal: null,
    value: empty,
    anomaly: empty,
    anomaly_low: empty,
    anomaly_high: empty,
    reason: years.map(() => "too few stations"),
  };
}

/** The emissions of a country: values that rise and then fall, and nothing beside them. */
function emissionSeries(code) {
  const given = EMISSIONS[code];
  if (!given) return {};
  const empty = years.map(() => null);
  const total = years.map((y) => given.most * (1 - ((y - 2005) / 60) ** 2));
  const series = (id, values) => ({
    source: SAMPLE_EMISSIONS,
    status: "shown",
    unit: MEASUREMENTS[id].unit,
    anomaly_unit: null,
    normal: null,
    first_year: FIRST,
    value: values.map((v) => round(v, MEASUREMENTS[id].decimals)),
    anomaly: empty,
    anomaly_low: empty,
    anomaly_high: empty,
    uncertainty: empty,
    decades: [],
    normals: [],
    trends: [],
  });
  return {
    "co2.emissions.fossil": series("co2.emissions.fossil", total),
    ...(given.people !== null && {
      "co2.emissions.fossil_per_person": series(
        "co2.emissions.fossil_per_person",
        total.map((v) => v / given.people),
      ),
    }),
  };
}

/** The fires of a country; a year with too little burned has no season length. */
function fireEntries(code) {
  const middling = FIRES[code];
  if (middling === undefined) return {};
  const own = years.filter((y) => y >= FIRES_FROM);
  const empty = own.map(() => null);
  const area = own.map((y) => round(middling * (1.2 + Math.sin(y * 2.3)), 0));
  const season = own.map((y, i) => (area[i] < FIRE_SEASON_FROM ? null : 2 + (y % 3)));
  const series = (id, value) => ({
    source: SAMPLE_FIRES,
    status: "shown",
    unit: MEASUREMENTS[id].unit,
    anomaly_unit: null,
    normal: null,
    first_year: FIRES_FROM,
    value,
    anomaly: empty,
    anomaly_low: empty,
    anomaly_high: empty,
    uncertainty: empty,
    decades: [],
    normals: [],
    trends: [],
  });
  return {
    "fires.burned_area": series("fires.burned_area", area),
    "fires.burned_area.cropland": series(
      "fires.burned_area.cropland",
      area.map((v) => round(v / 4, 0)),
    ),
    "fires.burned_share": series(
      "fires.burned_share",
      area.map((v) => round(v / LAND[code], 6)), // hectares per km² are percent
    ),
    // A country without a single season has no entry for it.
    ...(season.some((v) => v !== null) && {
      "fires.season_length": series("fires.season_length", season),
    }),
  };
}

/** A day count whose threshold no station has ever reached. */
function neverReached(measurement) {
  return {
    ...notEnoughData(measurement),
    status: "not_applicable",
    reason: years.map(() => "threshold never reached"),
  };
}

/**
 * The latest ten years of a shown series against the first ten of every birth year, shaped
 * as the pipeline's (docs/design/lifetime.md); the interval is a plain two standard errors.
 */
function madeUpLifetime(entry) {
  const { decimals } = MEASUREMENTS[entry.id];
  const side = (first) => {
    const own = years
      .map((year, i) => ({ year, value: entry.value[i] }))
      .filter((p) => p.year >= first && p.year <= first + 9 && p.value !== null);
    const mean = own.reduce((s, p) => s + p.value, 0) / own.length;
    const variance = own.reduce((s, p) => s + (p.value - mean) ** 2, 0) / (own.length - 1);
    return {
      facts: {
        years: own.length,
        first_shown: own[0]?.year ?? null,
        last_shown: own.at(-1)?.year ?? null,
        value: own.length >= 7 ? round(mean, decimals) : null,
      },
      error: variance / own.length,
    };
  };
  const latest = side(LAST - 9);
  const births = [];
  for (let born = FIRST - 9; born <= LAST - 19; born++) {
    const { facts, error } = side(born);
    if (facts.years === 0) continue;
    const row = { birth_year: born, ...facts, change: null, change_low: null, change_high: null };
    if (facts.value === null) row.result = "few_first_years";
    else {
      const change = latest.facts.value - facts.value;
      const half = 2 * Math.sqrt(error + latest.error);
      row.change = round(change, decimals);
      row.change_low = round(change - half, decimals);
      row.change_high = round(change + half, decimals);
      row.result = row.change_low > 0 ? "more" : row.change_high < 0 ? "fewer" : "unclear";
    }
    births.push(row);
  }
  return {
    source: entry.source,
    unit: entry.unit,
    latest: { first_year: LAST - 9, last_year: LAST, ...latest.facts },
    births,
  };
}

/** The measurements of the lifetime files, in the pipeline's order. */
const LIFETIME = ["days.max_at_least_32.2c", "days.min_at_most_0c", "precipitation.total"];

function shownYears(entry) {
  const shown = entry.value.flatMap((v, i) => (v === null ? [] : [entry.first_year + i]));
  return {
    source: entry.source,
    status: entry.status,
    shown_years: shown.length,
    first_year: shown[0] ?? null,
    last_year: shown.at(-1) ?? null,
  };
}

/** Where each country's made-up stations lie: a spiral around a place well inside it. */
const STATION_PLACES = {
  GRC: { lat: 39.3, lng: 22.3, spread: 1.6 },
  ISL: { lat: 64.9, lng: -18.5, spread: 1.2 },
  KEN: { lat: 0.5, lng: 37.9, spread: 2.5 },
  TCD: { lat: 15.4, lng: 18.7, spread: 3 },
  ATA: { lat: -80, lng: 20, spread: 6 },
};

/**
 * The station files (docs/design/stations.md): every station measures precipitation and
 * every second one the temperature too, some from a later year or only up to an earlier
 * one. Antarctica's have no values.
 */
function stationFiles(countries) {
  /** @type {Record<string, any>} */
  const files = {};
  const counts = { "precipitation.total": {}, "temperature.mean": {} };
  for (const [code, place] of Object.entries(STATION_PLACES)) {
    const { name, stations: n, temperature, precipitation, reanalysis } = countries[code];
    const all = Array.from({ length: n }, (_, i) => i);
    const measured = code === "ATA" ? [] : Object.keys(counts);
    const from = all.map((i) => FIRST + ((i * 7) % 30));
    const to = all.map((i) => (i % 4 === 3 ? 2000 + (i % 9) : LAST));
    const measurements = measured.map((id, bit) => {
      const own = all.filter((i) => bit === 0 || i % 2 === 0);
      const m = MEASUREMENTS[id];
      const base = bit === 0 ? (precipitation ?? 300) : (temperature ?? reanalysis);
      const first = Math.min(...own.map((i) => from[i]));
      const last = Math.max(...own.map((i) => to[i]));
      const values = own.map((i) =>
        years
          .slice(from[i] - FIRST, to[i] - FIRST + 1)
          .map((y) => (i % 5 === 4 && y === 1990 ? null : madeUpValue(m, base, y, i))),
      );
      files[`stations/${code}/${id}/${first}.json`] = {
        schema_version: 1,
        code,
        measurement: id,
        unit: m.unit,
        source: SAMPLE_SOURCE,
        first_year: first,
        last_year: last,
        stations: own,
        first_years: own.map((i) => from[i]),
        values,
        // Iceland's first station, as RESTRICTED_FILES says.
        restricted: code === "ISL" && bit === 0 ? [0] : [],
      };
      counts[id][code] = {
        stations: own.length,
        reported: years.map(
          (y) => own.filter((i, row) => (values[row][y - from[i]] ?? null) !== null).length,
        ),
      };
      return { id, source: SAMPLE_SOURCE, files: [[first, last]] };
    });
    const none = code === "ATA";
    files[`stations/${code}.json`] = {
      schema_version: 1,
      code,
      measurements,
      stations: {
        id: all.map((i) => `${code}${String(i + 1).padStart(8, "0")}`),
        name: all.map((i) => `${name.toUpperCase()} SAMPLE ${i + 1}`),
        latitude: all.map((i) =>
          round(place.lat + (place.spread * Math.sqrt(i / n) * Math.sin(i * 2.4)) / 1.5, 3),
        ),
        longitude: all.map((i) =>
          round(place.lng + place.spread * Math.sqrt(i / n) * Math.cos(i * 2.4), 3),
        ),
        elevation: all.map((i) => (i % 6 === 5 ? null : (i * 137) % 1900)),
        first_year: all.map((i) => (none ? null : from[i])),
        last_year: all.map((i) => (none ? null : to[i])),
        years: all.map((i) => (none ? 0 : to[i] - from[i] + 1 - (i % 5 === 4 ? 1 : 0))),
        measured: all.map((i) => (none ? 0 : i % 2 === 0 ? 3 : 1)),
      },
    };
  }
  for (const [id, own] of Object.entries(counts))
    files[`station-counts/${id}.json`] = {
      schema_version: 1,
      measurement: id,
      first_year: FIRST,
      last_year: LAST,
      countries: own,
    };
  return files;
}

/**
 * Made-up towns and the stations near them (docs/design/lifetime.md, "Towns"). In Greece:
 * a town whose station starts late, so that a farther one over the border answers for older
 * readers; one whose station has no rain, with a second name; two of one name and region; and one
 * without a station.
 */
function townFiles() {
  const list = [
    [101, "Sampleton", ["Δειγματόπολη", "Échantillonville"], 0, 1],
    [102, "Port Example", [], 1, 1],
    [103, "Twinham", [], 1, 1],
    [104, "Twinham", [], 1, 1],
    [105, "Farbury", [], 1, 1],
  ];
  const [hot, frost, rain] = LIFETIME;
  const record = (id, from, i, restricted = false) => {
    const base = { [hot]: 20, [frost]: 30, [rain]: 500 }[id];
    const step = { [hot]: 0.4, [frost]: -0.05, [rain]: 0 }[id];
    const all = years.map((y) =>
      y < from ? null : round(base + step * (y - 1950) + wave(y, i) * (id === rain ? 40 : 4), 1),
    );
    const { latest, births } = madeUpLifetime({ id, source: SAMPLE_SOURCE, unit: "", value: all });
    const { years: reported, first_shown, last_shown, value } = latest;
    const rows = births.filter((row) => row.value !== null);
    return {
      restricted,
      first_year: from,
      values: all.slice(from - FIRST),
      latest: { years: reported, first_shown, last_shown, value },
      births: Object.fromEntries(
        Object.keys(rows[0]).map((field) => [field, rows.map((row) => row[field])]),
      ),
    };
  };
  return {
    "towns/GRC.json": {
      schema_version: 1,
      code: "GRC",
      regions: ["North Sample", "South Sample"],
      near: { 103: "Sampleton", 104: "Port Example" },
      towns: {
        id: list.map((t) => t[0]),
        name: list.map((t) => t[1]),
        other_names: list.map((t) => t[2]),
        region: list.map((t) => t[3]),
        part: list.map((t) => t[4]),
      },
    },
    "town-stations/GRC/1.json": {
      schema_version: 1,
      code: "GRC",
      part: 1,
      measurements: Object.fromEntries(
        LIFETIME.map((id) => [
          id,
          {
            source: SAMPLE_SOURCE,
            unit: MEASUREMENTS[id].unit,
            first_year: LAST - 9,
            last_year: LAST,
          },
        ]),
      ),
      towns: {
        101: {
          [hot]: [
            [0, 4, -12],
            [1, 38, 150],
          ],
          [frost]: [[0, 4, -12]],
          [rain]: [[1, 38, 150]],
        },
        102: { [hot]: [[2, 0, 0]], [frost]: [[2, 0, 0]] },
        103: { [hot]: [[0, 21, 40]] },
        104: { [hot]: [[2, 9, -3]] },
      },
      stations: [
        {
          id: "GRT00000001",
          name: "SAMPLETON AIRPORT",
          country: "GRC",
          elevation: 88,
          records: { [hot]: record(hot, 1975, 1), [frost]: record(frost, 1975, 2) },
        },
        {
          id: "XXT00000002",
          name: "BORDER SAMPLE",
          country: "TCD",
          elevation: 250,
          records: { [hot]: record(hot, 1955, 3), [rain]: record(rain, 1955, 4, true) },
        },
        {
          id: "GRT00000003",
          name: "PORT EXAMPLE",
          country: "GRC",
          elevation: 3,
          records: { [hot]: record(hot, 1960, 5), [frost]: record(frost, 1960, 6) },
        },
      ],
    },
  };
}

const madeUpValue = (m, base, year, i) =>
  round(
    m.kind === "ratio"
      ? base * (1 + 0.1 * wave(year, i)) + i
      : base + 0.02 * (year - 1990) + wave(year, i) - i / 10,
    m.decimals,
  );

const sampleSourceOf = (id) =>
  EMISSION_IDS.includes(id)
    ? SAMPLE_EMISSIONS
    : FIRE_IDS.includes(id)
      ? SAMPLE_FIRES
      : SAMPLE_SOURCE;

/**
 * A made-up glacier with a value in each year of the runs `runs` (`[first, last]`), one
 * number of the formula for each, its running total per run and the marks in `marked`.
 */
function sampleGlacier({ id, name, fields, runs, marked = {}, noTotal = null, calving }) {
  const first = runs[0][0];
  const length = runs.at(-1)[1] - first + 1;
  const empty = () => Array.from({ length }, () => null);
  const [balance, total, status, method, byYear] = [empty(), empty(), empty(), empty(), empty()];
  const stretches = runs.map(([from, to]) => {
    let sum = 0;
    for (let year = from; year <= to; year++) {
      const i = year - first;
      balance[i] = round(Math.sin(year * 1.7 + id) * 0.8 - 0.35, 3);
      sum = round(sum + balance[i], 3);
      total[i] = noTotal ? null : sum;
      status[i] = marked.preliminary?.includes(year)
        ? "preliminary"
        : year === LAST
          ? "recent"
          : "reported";
      method[i] = marked.spread?.includes(year)
        ? "spread"
        : marked.reconstructed?.includes(year)
          ? "reconstructed"
          : null;
      byYear[i] = calving;
    }
    const within = (list = []) => list.filter((y) => y >= from && y <= to);
    return {
      first_year: from,
      last_year: to,
      total_from: noTotal ? null : from,
      total: noTotal ? null : sum,
      no_total: noTotal,
      calving,
      preliminary: within(marked.preliminary),
      recent: to === LAST ? [LAST] : [],
      spread: within(marked.spread),
      reconstructed: within(marked.reconstructed),
    };
  });
  return {
    id,
    name,
    short_name: name.toUpperCase(),
    full_names: [name],
    parent: null,
    parent_name: null,
    front: null,
    front_year: null,
    front_year_uncertainty: null,
    ...fields,
    calving,
    years: balance.filter((v) => v !== null).length,
    first_year: first,
    balance,
    total,
    status,
    method,
    calving_by_year: byYear,
    stretches,
    lead: stretches.length - 1,
  };
}

/**
 * Glaciers in Iceland, made up: one with a gap and every mark, one that ends in the sea
 * and has no running total. No other country of the sample has any.
 */
function glacierFiles() {
  const glaciers = [
    sampleGlacier({
      id: 9001,
      name: "Sample Glacier North",
      fields: {
        latitude: 65.25,
        longitude: -18.5,
        full_names: ["Sample Glacier North", "Sample Jokull"],
        front: "land",
        front_year: 2015,
        front_year_uncertainty: 2,
      },
      runs: [
        [1990, 2000],
        [2003, LAST],
      ],
      marked: {
        preliminary: [LAST - 1],
        spread: [2006, 2007],
        reconstructed: [1990, 1991],
      },
      calving: "not_stated",
    }),
    sampleGlacier({
      id: 9002,
      name: "Sample Glacier South",
      fields: {
        latitude: 64.1,
        longitude: -16.75,
        front: "marine",
        front_year: 2000,
        front_year_uncertainty: 10,
        parent: 9001,
        parent_name: "Sample Glacier North",
      },
      runs: [[2005, LAST]],
      noTotal: "ends_in_water",
      calving: "not_stated",
    }),
  ];
  return {
    "glaciers/ISL.json": {
      schema_version: 1,
      data_version: VERSION,
      code: "ISL",
      name: COUNTRIES.ISL.name,
      source: SAMPLE_GLACIERS,
      unit: "m w.e.",
      min_years: 10,
      measured: 3,
      glaciers,
    },
  };
}

/**
 * Every file of the sample set except the manifest, keyed by path.
 * @returns {Record<string, any>}
 */
export function sampleFiles() {
  /** @type {Record<string, any>} */
  const files = {};
  const countries = {};
  const maps = {
    "temperature.mean": {},
    "precipitation.total": {},
    "co2.emissions.fossil": {},
    "co2.emissions.fossil_per_person": {},
    "fires.burned_share": {},
  };

  for (const [code, c] of Object.entries(COUNTRIES)) {
    const measurements = {};
    if (c.temperature !== null) {
      measurements["temperature.mean"] = stationSeries(
        "temperature.mean",
        c.temperature,
        c.from,
        code.charCodeAt(0),
        c.gap,
      );
      if (c.gap) {
        measurements["temperature.mean"].comparison = [
          comparisonLine(measurements["temperature.mean"].anomaly, c.temperature),
        ];
      }
    }
    if (c.precipitation !== null) {
      measurements["precipitation.total"] = stationSeries(
        "precipitation.total",
        c.precipitation,
        c.from,
        code.charCodeAt(1),
        c.gap,
      );
      if (c.gap) {
        const rain = measurements["precipitation.total"];
        rain.comparison = [rainLine(rain.anomaly)];
      }
    } else if (c.from !== null) {
      measurements["precipitation.total"] = notEnoughData("precipitation.total");
    }
    for (const [id, days] of [
      ["days.max_at_least_32.2c", c.hot],
      ["days.min_at_most_0c", c.frost],
    ]) {
      if (days === undefined) continue;
      measurements[id] = days
        ? stationSeries(id, days.base, c.from, code.charCodeAt(2), c.gap, days.slope)
        : neverReached(id);
    }
    if (c.reanalysis) {
      measurements["temperature.mean"] = reanalysisSeries(c.reanalysis, code.charCodeAt(0));
    }
    Object.assign(measurements, emissionSeries(code), fireEntries(code));
    countries[code] = {
      name: c.name,
      kind: "country",
      stations: c.stations,
      measurements: Object.fromEntries(
        Object.entries(measurements).map(([id, e]) => [
          id,
          e.comparison?.[0].trends_differ
            ? { ...shownYears(e), trends_differ: true }
            : shownYears(e),
        ]),
      ),
    };
    if (Object.keys(measurements).length === 0) continue;
    files[`series/${code}.json`] = {
      schema_version: 1,
      data_version: VERSION,
      code,
      name: c.name,
      kind: "country",
      measurements,
    };
    const compared = LIFETIME.filter((id) => measurements[id]?.status === "shown");
    if (compared.length > 0) {
      files[`lifetime/${code}.json`] = {
        schema_version: 1,
        data_version: VERSION,
        code,
        name: c.name,
        measurements: Object.fromEntries(
          compared.map((id) => [id, madeUpLifetime({ id, ...measurements[id] })]),
        ),
      };
    }
    for (const [id, e] of Object.entries(measurements)) {
      if (e.status !== "shown" || !(id in maps)) continue;
      // An ERA5 country is on the map with its anomalies only.
      const value = e.source === SAMPLE_ERA5 ? e.value.map(() => null) : e.value;
      maps[id][code] = { source: e.source, anomaly: e.anomaly, value };
    }
  }

  const co2 = years.map((y) => round(310 + 0.012 * (y - 1950) ** 2, 2));
  const empty = years.map(() => null);
  files["series/WLD.json"] = {
    schema_version: 1,
    data_version: VERSION,
    code: "WLD",
    name: "World",
    kind: "region",
    measurements: {
      "co2.concentration.sample": {
        source: SAMPLE_SOURCE,
        status: "shown",
        unit: "ppm",
        anomaly_unit: null,
        normal: null,
        first_year: FIRST,
        value: co2,
        anomaly: empty,
        anomaly_low: empty,
        anomaly_high: empty,
        uncertainty: years.map(() => 0.12),
        decades: [],
        normals: [],
        trends: [],
      },
    },
  };
  countries["WLD"] = {
    name: "World",
    kind: "region",
    stations: 0,
    measurements: {
      "co2.concentration.sample": shownYears(
        files["series/WLD.json"].measurements["co2.concentration.sample"],
      ),
    },
  };

  addComparisons(files, countries, {
    version: VERSION,
    first: FIRST,
    years,
    measurements: MEASUREMENTS,
    source: SAMPLE_SOURCE,
    era5: SAMPLE_ERA5,
    gpcc: SAMPLE_GPCC,
    round,
    smoothed: smoothedLine,
  });

  // Greece is re-based with its stations, Iceland with ERA5 beside its station series, and
  // Chad with its ERA5 headline; Kenya and Antarctica have no projections.
  for (const [code, offsetSource] of [
    ["GRC", SAMPLE_SOURCE],
    ["ISL", SAMPLE_ERA5],
    ["TCD", SAMPLE_ERA5],
  ]) {
    files[`projections/${code}.json`] = madeUpProjections(
      code,
      COUNTRIES[code].name,
      offsetSource,
      code.charCodeAt(2),
    );
  }

  for (const [id, mapCountries] of Object.entries(maps)) {
    const m = MEASUREMENTS[id];
    files[`map/${id}.json`] = {
      schema_version: 1,
      data_version: VERSION,
      measurement: id,
      unit: m.unit,
      anomaly_unit: m.anomaly_unit,
      first_year: FIRE_IDS.includes(id) ? FIRES_FROM : FIRST,
      last_year: LAST,
      countries: mapCountries,
    };
  }
  Object.assign(files, stationFiles(COUNTRIES), townFiles(), glacierFiles());
  files["countries.json"] = countries;
  files["measurements.json"] = Object.fromEntries(
    Object.entries(MEASUREMENTS).map(([id, m]) => [id, { ...m, sources: [sampleSourceOf(id)] }]),
  );
  return files;
}

/** The manifest of a set made of `bytes` (path → file bytes). */
export function manifestOf(bytes, schemaVersion = 1) {
  return {
    schema_version: schemaVersion,
    data_version: VERSION,
    generated_at: "2000-01-01T00:00:00Z",
    pipeline: { version: "sample", commit: null, dirty: null },
    licences: [
      {
        id: SAMPLE_LICENCE,
        name: "MIT licence, as the rest of the repository",
        url: "https://opensource.org/license/mit",
        commercial_use: true,
        conditions: "Made-up sample data, not climate records: keep the copyright notice.",
      },
      {
        id: SAMPLE_RESTRICTED_LICENCE,
        name: "Sample non-commercial terms",
        url: "https://example.org/sample-terms",
        commercial_use: false,
        conditions:
          "Made-up terms standing in for a supplier's: non-commercial use only; cite " +
          "Sample et al., 2000.",
      },
    ],
    sources: [
      {
        id: SAMPLE_SOURCE,
        name: "Sample data, made up for development and tests",
        licence: "MIT, as the rest of the repository",
        licences: [SAMPLE_LICENCE],
        restricted_licences: [SAMPLE_RESTRICTED_LICENCE],
        suppliers: [],
        credit: "Sample data made up by a formula; these are not climate records",
        citation: null,
        date: null,
        files: [],
      },
      {
        id: SAMPLE_ERA5,
        name: "Sample reanalysis standing in for ERA5, made up for development and tests",
        licence: "MIT, as the rest of the repository",
        licences: [SAMPLE_LICENCE],
        restricted_licences: [],
        suppliers: [],
        credit: "Sample data made up by a formula; these are not climate records",
        citation: null,
        date: null,
        files: [],
      },
      {
        id: SAMPLE_GPCC,
        name: "Sample rain gauges standing in for GPCC, made up for development and tests",
        licence: "MIT, as the rest of the repository",
        licences: [SAMPLE_LICENCE],
        restricted_licences: [],
        suppliers: [],
        credit: "Sample data made up by a formula; these are not climate records",
        citation: null,
        date: null,
        files: [],
      },
      {
        id: SAMPLE_CMIP6,
        name: "Sample projections standing in for CMIP6, made up for development and tests",
        licence: "MIT, as the rest of the repository",
        licences: [SAMPLE_LICENCE],
        restricted_licences: [],
        suppliers: [],
        credit: "Sample data made up by a formula; these are not climate records",
        citation: null,
        date: null,
        files: [],
      },
      {
        id: SAMPLE_EMISSIONS,
        name: "Sample CO2 emissions, made up for development and tests",
        licence: "MIT, as the rest of the repository",
        licences: [SAMPLE_LICENCE],
        restricted_licences: [],
        suppliers: [],
        credit: "Sample data made up by a formula; these are not climate records",
        citation: null,
        date: null,
        files: [],
      },
      {
        id: SAMPLE_GLACIERS,
        name: "Sample glaciers standing in for WGMS, made up for development and tests",
        licence: "MIT, as the rest of the repository",
        licences: [SAMPLE_LICENCE],
        restricted_licences: [],
        suppliers: [],
        credit: "Sample data made up by a formula; these are not climate records",
        citation: null,
        date: null,
        files: [],
      },
      {
        id: SAMPLE_FIRES,
        name: "Sample fires, made up for development and tests",
        licence: "MIT, as the rest of the repository",
        licences: [SAMPLE_LICENCE],
        restricted_licences: [],
        suppliers: [],
        credit: "Sample data made up by a formula; these are not climate records",
        citation: null,
        date: null,
        files: [],
      },
    ],
    measurements: Object.entries(MEASUREMENTS).map(([id, m]) => ({
      id,
      name: m.name,
      unit: m.unit,
      anomaly_unit: m.anomaly_unit,
      decimals: m.decimals,
      anomaly_decimals: m.anomaly_decimals,
      trend_decimals: m.trend_decimals,
    })),
    files: Object.entries(bytes)
      .map(([path, b]) => ({
        path,
        bytes: b.length,
        sha256: createHash("sha256").update(b).digest("hex"),
        // A file with one of the other sources in it holds that source's values too.
        sources: [
          SAMPLE_SOURCE,
          ...[
            SAMPLE_ERA5,
            SAMPLE_GPCC,
            SAMPLE_CMIP6,
            SAMPLE_EMISSIONS,
            SAMPLE_FIRES,
            SAMPLE_GLACIERS,
          ].filter((id) => b.toString("utf8").includes(`"source":"${id}"`)),
        ],
        restricted: RESTRICTED_FILES.includes(path) ? [SAMPLE_SOURCE] : [],
        licences: RESTRICTED_FILES.includes(path)
          ? [SAMPLE_LICENCE, SAMPLE_RESTRICTED_LICENCE]
          : [SAMPLE_LICENCE],
        commercial_use: !RESTRICTED_FILES.includes(path),
      }))
      .sort((a, b) => (a.path < b.path ? -1 : 1)),
  };
}

/**
 * The bytes of every file of a set made of `files`, the manifest included.
 * @param {Record<string, unknown>} files
 * @param {number} [schemaVersion]
 * @returns {Record<string, Buffer>}
 */
export function setBytes(files, schemaVersion = 1) {
  /** @type {Record<string, Buffer>} */
  const bytes = {};
  for (const [path, data] of Object.entries(files))
    bytes[path] = Buffer.from(stableJson(data), "utf8");
  bytes["manifest.json"] = Buffer.from(
    `${stableJson(manifestOf(bytes, schemaVersion), 2)}\n`,
    "utf8",
  );
  return bytes;
}

export async function writeSet(dir, bytes) {
  for (const [path, data] of Object.entries(bytes)) {
    const file = join(dir, ...path.split("/"));
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await rm(SAMPLE_DIR, { recursive: true, force: true });
  await writeSet(SAMPLE_DIR, setBytes(sampleFiles()));
  console.log(`Wrote ${SAMPLE_DIR}`);
}
