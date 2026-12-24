// What a country page shows (docs/design/country-pages.md), picked from an output set and
// formatted. No climate number is computed here: values, rates and bounds are the
// pipeline's.
import { formatAnomaly, formatNumber, formatSigned, formatValue } from "./format";
import { writeMapState } from "./map-state";
import { DEFAULT_MEASUREMENT, mapStateOptions } from "./data/site";
import { restrictedLicences, type Licence } from "./data/licences";
import type { DataSet } from "./data/load";
import type { Countries, Manifest, Measurements, Series } from "./data/schema";
import { isEmissions } from "./emissions";
import { ERA5 } from "./era5";
import { isFires } from "./fires";
import { DEFAULT_PERIOD, periodLabel, type Period } from "./reference";
import { countrySlug } from "./paths";
import { valueIn, yearAt } from "./years";

export type SeriesEntry = Series["measurements"][string];
type Measurement = Measurements[string];
type Status = Countries[string]["measurements"][string]["status"];

const SOURCE_LABELS: Readonly<Record<string, string>> = {
  gsoy: "Weather stations (NOAA GSOY)",
  ghcnm: "Weather stations (NOAA GHCN-Monthly)",
  [ERA5]: "ERA5 reanalysis (Copernicus, via the World Bank)",
  gcb_fossil_co2: "Global Carbon Project",
  gwis_burned_area: "Global Wildfire Information System (European Commission JRC)",
  wgms_fog: "World Glacier Monitoring Service (WGMS)",
};

/** How a page names a source: the station sources and ERA5 as the methodology does. */
export function sourceLabel(id: string, sources: Manifest["sources"]): string {
  return SOURCE_LABELS[id] ?? sources.find((s) => s.id === id)?.name ?? id;
}

/**
 * How a page names the source of a series: the world's station series is a mean of the
 * countries with records, not of the whole world (docs/design/world-series.md).
 */
export function seriesSourceLabel(entry: SeriesEntry, sources: Manifest["sources"]): string {
  const label = sourceLabel(entry.source, sources);
  return entry.land_share ? `Countries with records, ${label}` : label;
}

/** Whose land the share of a mean of countries is of: the world's or a region's. */
export type LandOf = "world" | "region";

/** The world, whose series is a mean over all countries. */
export const WORLD = "WLD";

export const landOf = (code: string): LandOf => (code === WORLD ? "world" : "region");

/** As `landOf`, but `null` for a country, whose series is no mean of countries. */
export const areaOf = (code: string, kind: "country" | "region"): LandOf | null =>
  kind === "region" ? landOf(code) : null;

/**
 * What the station series of the world or a region stands on, in a sentence: the share of the
 * land its countries cover in its last shown year; `null` for any other series.
 */
export function landShareNote(entry: SeriesEntry, of: LandOf = "world"): string | null {
  const shares = entry.land_share;
  if (!shares) return null;
  for (let i = entry.anomaly.length - 1; i >= 0; i--) {
    const share = shares[i];
    if (entry.anomaly[i] != null && share != null) {
      return (
        "The mean of the countries whose weather station series are shown, weighted by " +
        `their land area; in ${yearAt(entry.first_year, i)} they covered ` +
        `${formatNumber(share * 100, 0)} % of the ${of}'s land.`
      );
    }
  }
  return null;
}

type Trend = SeriesEntry["trends"][number];

const given = (trend: Trend | undefined): trend is Trend =>
  trend != null && trend.rate !== null && trend.rate_low !== null && trend.rate_high !== null;

/** The decimals of a trend: the usual ones, or the trend's own where those would lose it. */
export function trendDigits(
  trend: Pick<Trend, "rate" | "rate_low" | "rate_high">,
  measurement: Measurement,
): number {
  const usual = measurement.anomaly_decimals ?? measurement.decimals;
  // A small trend takes the pipeline's trend decimals, so no number rounds away to zero.
  const lost = [trend.rate, trend.rate_low, trend.rate_high].some(
    (n) => n !== null && n !== 0 && Number(n.toFixed(usual)) === 0,
  );
  return lost ? (measurement.trend_decimals ?? usual) : usual;
}

/**
 * The headline trend in a few words, for a preview image: the one since 1971, else the whole
 * record's. A rate is named only when its 95 % interval leaves out zero. `null` when the
 * series has no trend.
 */
export function trendSummary(entry: SeriesEntry, measurement: Measurement): string | null {
  const since = entry.trends.find((t) => t.period === "since_1971");
  const trend = given(since) ? since : entry.trends.find((t) => t.period === "record");
  if (!given(trend)) return null;
  const when =
    trend.period === "since_1971"
      ? `since ${trend.first_year}`
      : `from ${trend.first_year} to ${trend.last_year}`;
  if (trend.rate_low! <= 0 && trend.rate_high! >= 0) return `no clear trend ${when}`;
  const rate = formatSigned(trend.rate!, trendDigits(trend, measurement));
  return `${rate} ${entry.anomaly_unit ?? entry.unit} per decade ${when}`;
}

/**
 * The headline trend of a series in words (docs/design/country-pages.md). `verbs` say
 * how a rise and a fall read: "warmed" and "cooled" for a temperature.
 */
export function trendText(
  entry: SeriesEntry,
  measurement: Measurement,
  verbs: readonly [rise: string, fall: string] = ["warmed", "cooled"],
): string {
  const since = entry.trends.find((t) => t.period === "since_1971");
  const record = entry.trends.find((t) => t.period === "record");
  if (!since && !record) return "This data version gives no trend for this series.";

  const unit = entry.anomaly_unit ?? entry.unit;
  const name = measurement.name;
  const sentence = (trend: SeriesEntry["trends"][number], when: string): string | null => {
    const { rate, rate_low: low, rate_high: high } = trend;
    if (rate === null || low === null || high === null) return null;
    const digits = trendDigits(trend, measurement);
    if (low <= 0 && high >= 0) {
      return (
        `No clear trend in ${name.charAt(0).toLowerCase()}${name.slice(1)} ${when} (95 % interval ` +
        `${formatNumber(low, digits)} to ${formatNumber(high, digits)} ${unit} per decade).`
      );
    }
    const rose = low > 0;
    const [from, to] = rose ? [low, high] : [-high, -low];
    return (
      `${name} ${rose ? verbs[0] : verbs[1]} by about ` +
      `${formatNumber(Math.abs(rate), digits)} ${unit} per decade ${when} (95 % interval ` +
      `${formatNumber(from, digits)} to ${formatNumber(to, digits)}).`
    );
  };

  const headline = since ? sentence(since, `since ${since.first_year}`) : null;
  if (headline) return headline;
  const why = since?.reason
    ? `No trend since ${since.first_year ?? 1971}: ${since.reason}.`
    : "No trend since 1971.";
  const whole = record
    ? sentence(record, `from ${record.first_year} to ${record.last_year}`)
    : null;
  return whole ? `${why} ${whole}` : why;
}

/** The change between the two normal periods, in words, when the series has it. */
export function normalsChangeText(entry: SeriesEntry, measurement: Measurement): string | null {
  const normals = entry.normals ?? [];
  const index = normals.findIndex((n) => n.change !== null);
  const later = normals[index];
  const earlier = normals[index - 1];
  if (!later || !earlier || later.change === null) return null;
  const digits = measurement.anomaly_decimals ?? measurement.decimals;
  const period = (n: typeof later) => `${n.first_year}–${n.last_year}`;
  const amount = formatNumber(Math.abs(later.change), digits);
  if (Number(amount) === 0) {
    return `The ${period(later)} mean is the same as the ${period(earlier)} mean.`;
  }
  return (
    `The ${period(later)} mean is ${amount} ${entry.anomaly_unit ?? entry.unit} ` +
    `${later.change > 0 ? "higher" : "lower"} than the ${period(earlier)} mean.`
  );
}

/** What the ERA5 series of the world or a region is (docs/design/world-series.md). */
const AREA_ERA5_NOTES: Readonly<Record<LandOf, string>> = {
  world:
    "This is the ERA5 reanalysis, a model reconstruction of the weather from observations, " +
    "averaged over all land, Antarctica included: the world's land, not land and ocean.",
  region:
    "This is the ERA5 reanalysis, a model reconstruction of the weather from observations, " +
    "averaged over the land of the region's countries.",
};

/** Why the series shown is not the usual one, in a sentence, or `null`. */
function sourceNote(entry: SeriesEntry, sources: Manifest["sources"]): string | null {
  if (entry.source === ERA5) {
    return (
      "The weather station records here do not make a country series; this is the ERA5 " +
      "reanalysis, a model reconstruction of the weather from observations."
    );
  }
  const missing = entry.primary_missing;
  if (!missing) return null;
  const shown = sourceLabel(entry.source, sources);
  const primary = sourceLabel(missing.source, sources);
  return missing.reason
    ? `Shown from ${shown}: ${primary} has no series here; the reason in most of its years: ` +
        `${missing.reason}.`
    : `Shown from ${shown}: ${primary} has only ${missing.shown_years} shown ` +
        `${missing.shown_years === 1 ? "year" : "years"} here, ` +
        "too few for a series.";
}

/** One series' trend since 1971, in a note that sets two side by side. */
export interface SeriesTrend {
  source: string;
  trend: string;
}

export interface DifferingTrends {
  trends: SeriesTrend[];
  /**
   * The two rates end in different years. The pipeline compares both over the station
   * source's years, so the ERA5 rate shown is then not quite the one compared.
   */
  unequalYears: boolean;
}

/**
 * Both trends since 1971, where the set says the station series shown and ERA5 differ
 * (`trends_differ`: the gap is more than the half widths of their intervals added
 * together); else `null`.
 */
export function differingTrends(
  entry: SeriesEntry,
  measurement: Measurement,
  sources: Manifest["sources"],
): DifferingTrends | null {
  return era5Line(entry)?.trends_differ ? bothTrends(entry, measurement, sources) : null;
}

export const era5Line = (entry: SeriesEntry) =>
  entry.comparison?.find((line) => line.source === ERA5);

/** The trends since 1971 of the station series and of the ERA5 line beside it, if both have one. */
export function bothTrends(
  entry: SeriesEntry,
  measurement: Measurement,
  sources: Manifest["sources"],
): DifferingTrends | null {
  const era5 = era5Line(entry);
  if (!era5) return null;
  const since = (trends: readonly Trend[] | undefined) =>
    trends?.find((t) => t.period === "since_1971");
  const both = [
    { source: entry.source, trend: since(entry.trends) },
    { source: ERA5, trend: since(era5.trends) },
  ];
  const [station, reanalysis] = both;
  // The pipeline compares only trends it gives; without both there is nothing to set side by side.
  if (!given(station!.trend) || !given(reanalysis!.trend)) return null;
  const digits = Math.max(...both.map((s) => trendDigits(s.trend!, measurement)));
  const unit = entry.anomaly_unit ?? entry.unit;
  const trends = both.map(({ source, trend }) => {
    const { rate, rate_low: low, rate_high: high, first_year, last_year } = trend!;
    return {
      source: sourceLabel(source, sources),
      trend:
        `${formatSigned(rate!, digits)} ${unit} per decade, ${first_year}–${last_year} ` +
        `(95 % interval ${formatSigned(low!, digits)} to ${formatSigned(high!, digits)})`,
    };
  });
  return { trends, unequalYears: station!.trend.last_year !== reanalysis!.trend.last_year };
}

/** The station years behind an ERA5 headline, and why they make no series. */
export interface StationRecords {
  text: string;
  /** Why years of the station records are left out, and how many each reason takes. */
  reasons: { reason: string; years: number }[];
}

const years = (n: number) => `${n} ${n === 1 ? "year" : "years"}`;

/** `1951–1953, 1960`: the runs of consecutive years in an ascending list. */
function yearRuns(list: readonly number[]): string {
  const runs: [number, number][] = [];
  for (const year of list) {
    const run = runs.at(-1);
    if (run && run[1] === year - 1) run[1] = year;
    else runs.push([year, year]);
  }
  return runs.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(", ");
}

/** For an ERA5 headline of `name`: which years the stations have, from `station_series`. */
export function stationRecords(
  entry: SeriesEntry,
  sources: Manifest["sources"],
  name = "mean temperature",
): StationRecords | null {
  if (entry.source !== ERA5) return null;
  const facts = entry.station_series;
  // A row of the station series has a station count, 0 included; a year without one, none.
  const listed = (facts?.stations ?? []).flatMap((count, i) =>
    count === null ? [] : [{ year: yearAt(facts!.first_year, i), count, reason: facts!.reason[i] }],
  );
  if (!facts || listed.length === 0) {
    return {
      text: `This data version lists no weather station values of ${name} here.`,
      reasons: [],
    };
  }
  const most = Math.max(...listed.map((row) => row.count));
  const reasons = new Map<string, number>();
  for (const { reason } of listed) {
    if (reason) reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  }
  const passing =
    facts.shown_years === 0
      ? "none of these years meets"
      : `only ${facts.shown_years} of these years ${facts.shown_years === 1 ? "meets" : "meet"}`;
  const why =
    facts.status === "not_applicable"
      ? "The measurement does not apply to them."
      : "A station series needs a 1991–2020 baseline and at least 30 shown years; " +
        `${passing} the rules for showing a year.`;
  return {
    text:
      `${sourceLabel(facts.source, sources)} have values in ${years(listed.length)}: ` +
      `${yearRuns(listed.map((row) => row.year))}` +
      `${most > 0 ? `, with at most ${most} ${most === 1 ? "station" : "stations"} taking part in a year` : ""}. ` +
      why,
    reasons: [...reasons]
      .map(([reason, count]) => ({ reason, years: count }))
      .sort((a, b) => b.years - a.years || a.reason.localeCompare(b.reason, "en")),
  };
}

export interface Temperature {
  name: string;
  source: string;
  /** The series is the ERA5 reanalysis, which every number taken from it has to say. */
  reanalysis: boolean;
  note: string | null;
  sentence: string;
  /** The trend in a few words, as `trendSummary` gives it. */
  summary: string | null;
  /** First and last shown year of the series. */
  years: { first: number; last: number } | null;
  change: string | null;
  /** Set where the station and ERA5 trends differ: both of them. */
  differs: DifferingTrends | null;
  /** Set under an ERA5 headline. */
  stationRecords: StationRecords | null;
}

/**
 * A fact tile at the top of a page (docs/design/country-pages.md, "The top"): a label, a
 * figure in large type, words after the figure and a note under it. `tone` colours the
 * figure: a clear rise or fall, or neither.
 */
export interface FactTile {
  id: "trend" | "latest" | "years" | "stations";
  label: string;
  figure: string;
  unit: string | null;
  note: string | null;
  tone: "rise" | "fall" | null;
}

/** The trend since 1971 of mean temperature as a tile, when the set gives that rate. */
export function trendTile(entry: SeriesEntry, measurement: Measurement): FactTile | null {
  const since = entry.trends.find((t) => t.period === "since_1971");
  if (!given(since)) return null;
  const digits = trendDigits(since, measurement);
  const unit = entry.anomaly_unit ?? entry.unit;
  const low = since.rate_low!;
  const high = since.rate_high!;
  const clear = low > 0 || high < 0;
  const interval = `95 % interval ${formatNumber(low, digits)} to ${formatNumber(high, digits)} ${unit}`;
  const change = normalsChangeText(entry, measurement);
  return {
    id: "trend",
    label: `${clear ? (low > 0 ? "Warming" : "Cooling") : "Trend"} since ${since.first_year}`,
    figure: `${formatSigned(since.rate!, digits)} ${unit}`,
    unit: "per decade",
    note: [clear ? `${interval}.` : `No clear trend: ${interval}.`, change]
      .filter(Boolean)
      .join(" "),
    tone: clear ? (low > 0 ? "rise" : "fall") : null,
  };
}

/** The latest year's mean temperature anomaly as a tile, when the series has one. */
export function latestTile(
  entry: SeriesEntry,
  measurement: Measurement,
  year: number,
  period: Period = DEFAULT_PERIOD,
): FactTile | null {
  const value = valueIn(entry.anomaly, entry.first_year, year);
  const unit = entry.anomaly_unit;
  // Only a difference in the measurement's own unit reads as "above" or "below".
  if (value === null || unit === null || unit !== entry.unit) return null;
  const digits = measurement.anomaly_decimals ?? measurement.decimals;
  const level = Number(value.toFixed(digits)) === 0 ? "at" : value > 0 ? "above" : "below";
  return {
    id: "latest",
    label: `${year}`,
    figure: `${formatSigned(value, digits)} ${unit}`,
    unit: null,
    note: `${level} the ${periodLabel(period)} normal`,
    tone: level === "at" ? null : value > 0 ? "rise" : "fall",
  };
}

export interface LatestValue {
  id: string;
  name: string;
  year: number;
  value: string;
  /** Against 1991–2020, or `null` for a series without anomalies. */
  anomaly: string | null;
  /** Stations behind the year, for station-derived series. */
  stations: number | null;
  source: string;
}

export interface NotShown {
  name: string;
  status: Exclude<Status, "shown">;
  shownYears: number;
  /** The series has no 1991–2020 baseline, so none of its years can be shown. */
  noBaseline: boolean;
}

export interface CountryPage {
  code: string;
  name: string;
  kind: "country" | "region";
  /** Weather stations in the country; `null` for a region. */
  stations: number | null;
  /** First and last year with a shown value, over every shown climate series. */
  years: { first: number; last: number } | null;
  /** Whether a climate series is shown. Emissions are none (lib/emissions.ts). */
  hasData: boolean;
  /** Whether any series is shown, CO2 emissions included: `latest` is not empty. */
  hasSeries: boolean;
  /** The mean temperature headline; `null` when the set has no shown series of it. */
  temperature: Temperature | null;
  /** Why there is no mean temperature series, when the set lists one that is not shown. */
  temperatureMissing: Exclude<Status, "shown"> | null;
  latest: LatestValue[];
  /** Whether the latest values hold degree days or day counts, which need a note. */
  notes: { degreeDays: boolean; dayCounts: boolean };
  notShown: NotShown[];
  /** The map at this country; `null` for a region, which the map does not draw. */
  mapHref: string | null;
  /** The tiles under the page's top, each only where the set has its value. */
  facts: FactTile[];
  /** Set where the series file holds restricted values; else `null`. */
  restriction: Restriction | null;
}

/** What a page says about the restricted values in its series file. */
export interface Restriction {
  /** The licences of those values, as the manifest states them. */
  licences: Licence[];
  /** The shown measurements whose series come from a restricted source. */
  measurements: string[];
  /** Those, and the ones whose chart also draws a comparison line from such a source. */
  charts: string[];
}

function restrictionOf(data: DataSet, code: string): Restriction | null {
  const path = `series/${code}.json`;
  const licences = restrictedLicences(data.manifest, path);
  if (licences.length === 0) return null;
  const sources = data.manifest.files.find((f) => f.path === path)!.restricted;
  const shown = Object.entries(data.series(code)?.measurements ?? {}).filter(
    ([, e]) => e.status === "shown",
  );
  const restricted = (line: { source: string }) => sources.includes(line.source);
  return {
    licences,
    measurements: shown.filter(([, e]) => restricted(e)).map(([id]) => id),
    charts: shown
      .filter(([, e]) => restricted(e) || (e.comparison ?? []).some(restricted))
      .map(([id]) => id),
  };
}

/**
 * The last year of a series with a value, or with an anomaly where it has no values (the
 * world's station series), and that value.
 */
function lastValue(entry: SeriesEntry): { year: number; value: number | null } | null {
  const valued = entry.value.some((v) => v != null);
  const ys = valued ? entry.value : entry.anomaly;
  for (let i = ys.length - 1; i >= 0; i--) {
    if (ys[i] != null) return { year: yearAt(entry.first_year, i), value: entry.value[i] ?? null };
  }
  return null;
}

function mapHref(data: DataSet, code: string, latest: LatestValue[]): string {
  const options = mapStateOptions(data);
  const country = countrySlug(code);
  // Mean temperature first, as `latest` is ordered; only a map that holds this country.
  const row = latest.find(
    (r) =>
      Object.hasOwn(options.spans, r.id) && Object.hasOwn(data.map(r.id)?.countries ?? {}, code),
  );
  const span = row && options.spans[row.id];
  if (!row || !span) return `/?country=${country}`;
  const year = Math.min(Math.max(row.year, span.first), span.last);
  return `/${writeMapState(
    { measurement: row.id, year, from: span.first, to: span.last, country: code },
    options,
  )}`;
}

/** The page of a code of `countries.json`. */
export function countryPage(data: DataSet, code: string): CountryPage {
  const country = data.countries()[code];
  if (!country) throw new Error(`No country ${code} in the output set`);
  const measurements = data.measurements();
  const sources = data.manifest.sources;
  const series = data.series(code)?.measurements ?? {};
  const listed = Object.entries(country.measurements)
    // Fires are no climate record; they have a section of their own (lib/fires/section.ts).
    .filter(([id]) => !isFires(id))
    .map(([id, index]) => {
      const measurement = measurements[id];
      if (!measurement) throw new Error(`${code} has an unknown measurement, ${id}`);
      return { id, index, measurement };
    })
    // Mean temperature first, then by name, the emissions after every climate series.
    .sort(
      (a, b) =>
        Number(b.id === DEFAULT_MEASUREMENT) - Number(a.id === DEFAULT_MEASUREMENT) ||
        Number(isEmissions(a.id)) - Number(isEmissions(b.id)) ||
        a.measurement.name.localeCompare(b.measurement.name, "en"),
    );

  const latest: LatestValue[] = [];
  const notShown: NotShown[] = [];
  const firsts: number[] = [];
  const lasts: number[] = [];
  let temperature: Temperature | null = null;
  const temperatureTiles: FactTile[] = [];
  let temperatureMissing: CountryPage["temperatureMissing"] = null;

  for (const { id, index, measurement } of listed) {
    if (index.status !== "shown") {
      notShown.push({
        name: measurement.name,
        status: index.status,
        shownYears: index.shown_years,
        noBaseline: series[id]?.reason?.includes("no 1991–2020 baseline") ?? false,
      });
      if (id === DEFAULT_MEASUREMENT) temperatureMissing = index.status;
      continue;
    }
    const entry = series[id];
    if (!entry) throw new Error(`${code} shows ${id} but series/${code}.json lacks it`);
    const last = lastValue(entry);
    if (!last) continue;
    if (!isEmissions(id)) {
      if (index.first_year !== null) firsts.push(index.first_year);
      if (index.last_year !== null) lasts.push(index.last_year);
    }
    const source = seriesSourceLabel(entry, sources);
    if (id === DEFAULT_MEASUREMENT) {
      temperature = {
        name: measurement.name,
        source,
        reanalysis: entry.source === ERA5,
        // A region's ERA5 series is not standing in for stations (the world: world-series.md)
        note:
          country.kind === "region" && entry.source === ERA5
            ? AREA_ERA5_NOTES[landOf(code)]
            : sourceNote(entry, sources),
        sentence: trendText(entry, measurement),
        summary: trendSummary(entry, measurement),
        years:
          index.first_year !== null && index.last_year !== null
            ? { first: index.first_year, last: index.last_year }
            : null,
        change: normalsChangeText(entry, measurement),
        differs: differingTrends(entry, measurement, sources),
        stationRecords: country.kind === "region" ? null : stationRecords(entry, sources),
      };
      const tiles = [trendTile(entry, measurement), latestTile(entry, measurement, last.year)];
      for (const tile of tiles) {
        if (!tile) continue;
        // A number from the reanalysis says so wherever it stands.
        temperatureTiles.push(
          entry.source === ERA5 ? { ...tile, label: `${tile.label}, ERA5` } : tile,
        );
      }
    }
    const anomaly = valueIn(entry.anomaly, entry.first_year, last.year);
    const unit = entry.anomaly_unit;
    const digits = measurement.anomaly_decimals ?? measurement.decimals;
    latest.push({
      id,
      name: measurement.name,
      year: last.year,
      value: formatValue(last.value, entry.unit, measurement.decimals),
      // A difference has the measurement's own unit and carries a sign; a share of the
      // normal does not.
      anomaly: unit === null ? null : formatAnomaly(anomaly, unit, entry.unit, digits),
      stations: entry.stations ? valueIn(entry.stations, entry.first_year, last.year) : null,
      source,
    });
  }

  const stations = country.kind === "country" ? country.stations : null;
  const covered = firsts.length ? { first: Math.min(...firsts), last: Math.max(...lasts) } : null;
  const facts = [...temperatureTiles];
  if (covered) {
    facts.push({
      id: "years",
      label: "Years covered",
      figure: `${covered.first}–${covered.last}`,
      unit: null,
      note: null,
      tone: null,
    });
  }
  if (stations !== null) {
    facts.push({
      id: "stations",
      label: "Weather stations",
      figure: `${stations}`,
      unit: null,
      // The stations' source, where the headline series is theirs.
      note: temperature && !temperature.reanalysis ? temperature.source : null,
      tone: null,
    });
  }

  return {
    code,
    name: country.name,
    kind: country.kind,
    stations,
    years: covered,
    hasData: latest.some((r) => !isEmissions(r.id)),
    hasSeries: latest.length > 0,
    temperature,
    temperatureMissing,
    latest,
    notes: {
      degreeDays: latest.some((r) => r.id.startsWith("degree_days.")),
      dayCounts: latest.some((r) => r.id.startsWith("days.")),
    },
    notShown,
    mapHref: country.kind === "country" ? mapHref(data, code, latest) : null,
    facts,
    restriction: restrictionOf(data, code),
  };
}
