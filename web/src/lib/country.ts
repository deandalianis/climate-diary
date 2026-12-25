// What a country page shows (docs/design/country-pages.md), picked from an output set and
// formatted. No climate number is computed here: values, rates and bounds are the
// pipeline's.
import { formatAnomaly, formatNumber, formatSigned, formatValue } from "./format";
import type { Forms, Lang, MessageKey } from "./i18n/lang";
import { writeMapState } from "./map-state";
import { DEFAULT_MEASUREMENT, mapStateOptions } from "./data/site";
import { restrictedLicences, type Licence } from "./data/licences";
import type { DataSet } from "./data/load";
import type { Countries, Manifest, Measurements, Series } from "./data/schema";
import { isEmissions } from "./emissions";
import { ERA5 } from "./era5";
import { isFires } from "./fires";
import { GPCC } from "./gpcc";
import { isTemperature } from "./charts/groups";
import { DEFAULT_PERIOD, periodLabel, type Period } from "./reference";
import { countrySlug } from "./paths";
import { lastShare, valueIn, yearAt, type Share } from "./years";

export type SeriesEntry = Series["measurements"][string];
type Measurement = Measurements[string];
type Status = Countries[string]["measurements"][string]["status"];

export const SOURCE_LABELS: Readonly<Record<string, MessageKey>> = {
  gsoy: "sources.gsoy",
  ghcnm: "sources.ghcnm",
  [ERA5]: "sources.era5",
  [GPCC]: "sources.gpcc",
  gcb_fossil_co2: "sources.gcb",
  gwis_burned_area: "sources.gwis",
  wgms_fog: "sources.wgms",
};

/** How a page names a source: the station sources and ERA5 as the methodology does. */
export function sourceLabel(l: Lang, id: string, sources: Manifest["sources"]): string {
  const key = Object.hasOwn(SOURCE_LABELS, id) ? SOURCE_LABELS[id] : undefined;
  return key ? l.t(key) : (sources.find((s) => s.id === id)?.name ?? id);
}

/** How a page names every source of the set, by ID: for its scripts. */
export type SourceLabels = Readonly<Record<string, string>>;
export function sourceLabels(l: Lang, sources: Manifest["sources"]): SourceLabels {
  return Object.fromEntries(sources.map(({ id }) => [id, sourceLabel(l, id, sources)]));
}

/**
 * How a page names the source of a series: the world's station series is a mean of the
 * countries with records, not of the whole world (docs/design/world-series.md).
 */
export function seriesSourceLabel(
  l: Lang,
  entry: SeriesEntry,
  sources: Manifest["sources"],
): string {
  const source = sourceLabel(l, entry.source, sources);
  return entry.land_share ? l.t("country.countriesWithRecords", { source }) : source;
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
export function landShareNote(l: Lang, entry: SeriesEntry, of: LandOf = "world"): string | null {
  const covered = lastShare(entry, entry.land_share);
  return covered && l.t("country.landShare", { ...shareText(l, covered), of });
}

/**
 * What the rain gauges' series of the world or a region stands on, and what the interval of
 * its trends leaves out (docs/design/gpcc-precipitation.md); none for any other series.
 */
export function gaugeNotes(l: Lang, entry: SeriesEntry, of: LandOf = "world"): string[] {
  const gauged = lastShare(entry, entry.gauged_share);
  if (!gauged) return [];
  return [
    l.t("country.gaugedShare", { ...shareText(l, gauged), of }),
    l.t("country.gaugedTrend"),
  ];
}

const shareText = (l: Lang, { share, year }: Share) => ({
  year,
  share: formatNumber(l, share * 100, 0),
});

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

/** The years of a trend, as its messages take them. */
const span = (trend: Trend) => ({
  when: trend.period === "since_1971" ? "since" : "record",
  first: trend.first_year ?? "",
  last: trend.last_year ?? "",
});

/**
 * The headline trend in a few words, for a preview image: the one since 1971, else the whole
 * record's. A rate is named only when its 95 % interval leaves out zero. `null` when the
 * series has no trend.
 */
export function trendSummary(l: Lang, entry: SeriesEntry, measurement: Measurement): string | null {
  const since = entry.trends.find((t) => t.period === "since_1971");
  const trend = given(since) ? since : entry.trends.find((t) => t.period === "record");
  if (!given(trend)) return null;
  if (trend.rate_low! <= 0 && trend.rate_high! >= 0) {
    return l.t("country.trendUnclearShort", span(trend));
  }
  return l.t("country.trendRate", {
    rate: formatSigned(l, trend.rate!, trendDigits(trend, measurement)),
    unit: l.unit(entry.anomaly_unit ?? entry.unit),
    ...span(trend),
  });
}

/**
 * The headline trend of a series in words (docs/design/country-pages.md). A temperature
 * warms or cools; anything else rises or falls.
 */
export function trendText(
  l: Lang,
  id: string,
  entry: SeriesEntry,
  measurement: Measurement,
): string {
  const since = entry.trends.find((t) => t.period === "since_1971");
  const record = entry.trends.find((t) => t.period === "record");
  if (!since && !record) return l.t("country.trendNone");

  const unit = l.unit(entry.anomaly_unit ?? entry.unit);
  const name = l.measurement(id, measurement.name);
  const [up, down] = isTemperature(id) ? ["warmed", "cooled"] : ["rose", "fell"];
  const sentence = (trend: Trend): string | null => {
    const { rate, rate_low: low, rate_high: high } = trend;
    if (rate === null || low === null || high === null) return null;
    const digits = trendDigits(trend, measurement);
    if (low <= 0 && high >= 0) {
      return l.t("country.trendUnclear", {
        name,
        unit,
        low: formatNumber(l, low, digits),
        high: formatNumber(l, high, digits),
        ...span(trend),
      });
    }
    const rose = low > 0;
    const [from, to] = rose ? [low, high] : [-high, -low];
    return l.t("country.trendClear", {
      name,
      unit,
      way: rose ? up! : down!,
      rate: formatNumber(l, Math.abs(rate), digits),
      low: formatNumber(l, from, digits),
      high: formatNumber(l, to, digits),
      ...span(trend),
    });
  };

  const headline = since ? sentence(since) : null;
  if (headline) return headline;
  const why = since?.reason
    ? l.t("country.trendMissingWhy", {
        first: since.first_year ?? 1971,
        reason: l.reason(since.reason),
      })
    : l.t("country.trendMissing", { first: 1971 });
  const whole = record ? sentence(record) : null;
  return whole ? `${why} ${whole}` : why;
}

/** The change between the two normal periods, in words, when the series has it. */
export function normalsChangeText(
  l: Lang,
  entry: SeriesEntry,
  measurement: Measurement,
): string | null {
  const normals = entry.normals ?? [];
  const index = normals.findIndex((n) => n.change !== null);
  const later = normals[index];
  const earlier = normals[index - 1];
  if (!later || !earlier || later.change === null) return null;
  const digits = measurement.anomaly_decimals ?? measurement.decimals;
  const period = (n: typeof later) => `${n.first_year}–${n.last_year}`;
  const amount = Math.abs(later.change).toFixed(digits);
  if (Number(amount) === 0) {
    return l.t("country.normalsSame", { later: period(later), earlier: period(earlier) });
  }
  return l.t("country.normalsChange", {
    later: period(later),
    earlier: period(earlier),
    amount: l.decimal(amount),
    unit: l.unit(entry.anomaly_unit ?? entry.unit),
    way: later.change > 0 ? "up" : "down",
  });
}

/** What the ERA5 series of the world or a region is (docs/design/world-series.md). */
const AREA_ERA5_NOTES = {
  world: "country.era5World",
  region: "country.era5Region",
} as const satisfies Record<LandOf, MessageKey>;

/** Why the series shown is not the usual one, in a sentence, or `null`. */
function sourceNote(l: Lang, entry: SeriesEntry, sources: Manifest["sources"]): string | null {
  if (entry.source === ERA5) return l.t("country.era5Country");
  const missing = entry.primary_missing;
  if (!missing) return null;
  const names = {
    shown: sourceLabel(l, entry.source, sources),
    primary: sourceLabel(l, missing.source, sources),
  };
  return missing.reason
    ? l.t("country.shownInstead", { ...names, reason: l.reason(missing.reason) })
    : l.t("country.shownInsteadYears", { ...names, years: missing.shown_years });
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
  l: Lang,
  entry: SeriesEntry,
  measurement: Measurement,
  sources: Manifest["sources"],
): DifferingTrends | null {
  return era5Line(entry)?.trends_differ ? bothTrends(l, entry, measurement, sources) : null;
}

export const era5Line = (entry: SeriesEntry) =>
  entry.comparison?.find((line) => line.source === ERA5);

/** The trends since 1971 of the station series and of the ERA5 line beside it, if both have one. */
export function bothTrends(
  l: Lang,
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
  const unit = l.unit(entry.anomaly_unit ?? entry.unit);
  const trends = both.map(({ source, trend }) => {
    const { rate, rate_low: low, rate_high: high, first_year, last_year } = trend!;
    return {
      source: sourceLabel(l, source, sources),
      trend: l.t("country.trendWithInterval", {
        rate: formatSigned(l, rate!, digits),
        unit,
        first: first_year!,
        last: last_year!,
        low: formatSigned(l, low!, digits),
        high: formatSigned(l, high!, digits),
      }),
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

/** For an ERA5 headline of `id`: which years the stations have, from `station_series`. */
export function stationRecords(
  l: Lang,
  entry: SeriesEntry,
  sources: Manifest["sources"],
  /** As published, for a measurement without a name in the language. */
  published: string,
  id = DEFAULT_MEASUREMENT,
): StationRecords | null {
  if (entry.source !== ERA5) return null;
  const facts = entry.station_series;
  // A row of the station series has a station count, 0 included; a year without one, none.
  const listed = (facts?.stations ?? []).flatMap((count, i) =>
    count === null ? [] : [{ year: yearAt(facts!.first_year, i), count, reason: facts!.reason[i] }],
  );
  if (!facts || listed.length === 0) {
    return {
      text: l.t("country.recordsNone", { name: l.measurement(id, published) }),
      reasons: [],
    };
  }
  const most = Math.max(...listed.map((row) => row.count));
  const reasons = new Map<string, number>();
  for (const { reason } of listed) {
    if (reason) reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  }
  const why =
    facts.status === "not_applicable"
      ? l.t("country.recordsNotApplicable")
      : l.t("country.recordsRules", { shown: facts.shown_years });
  const values = {
    source: sourceLabel(l, facts.source, sources),
    years: listed.length,
    runs: yearRuns(listed.map((row) => row.year)),
  };
  const have =
    most > 0
      ? l.t("country.recordsYearsStations", { ...values, most })
      : l.t("country.recordsYears", values);
  return {
    text: `${have} ${why}`,
    reasons: [...reasons]
      .map(([reason, count]) => ({ reason: l.reason(reason), years: count }))
      .sort((a, b) => b.years - a.years || l.compare(a.reason, b.reason)),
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
export function trendTile(l: Lang, entry: SeriesEntry, measurement: Measurement): FactTile | null {
  const since = entry.trends.find((t) => t.period === "since_1971");
  if (!given(since)) return null;
  const digits = trendDigits(since, measurement);
  const unit = l.unit(entry.anomaly_unit ?? entry.unit);
  const low = since.rate_low!;
  const high = since.rate_high!;
  const clear = low > 0 || high < 0;
  const interval = l.t(clear ? "country.interval" : "country.intervalUnclear", {
    low: formatNumber(l, low, digits),
    high: formatNumber(l, high, digits),
    unit,
  });
  return {
    id: "trend",
    label: l.t("country.tileTrend", {
      way: clear ? (low > 0 ? "warming" : "cooling") : "unclear",
      first: since.first_year!,
    }),
    figure: l.amount(formatSigned(l, since.rate!, digits), unit),
    unit: l.t("country.perDecade"),
    note: [interval, normalsChangeText(l, entry, measurement)].filter(Boolean).join(" "),
    tone: clear ? (low > 0 ? "rise" : "fall") : null,
  };
}

/** The latest year's mean temperature anomaly as a tile, when the series has one. */
export function latestTile(
  l: Lang,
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
    figure: l.amount(formatSigned(l, value, digits), l.unit(unit)),
    unit: null,
    note: l.t("country.tileNormal", { level, period: periodLabel(period) }),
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
  name: Forms;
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
  notes: { degreeDays: boolean; dayCounts: boolean; frostFree: boolean };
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

function mapHref(l: Lang, data: DataSet, code: string, latest: LatestValue[]): string {
  const options = mapStateOptions(data);
  const country = countrySlug(code);
  // Mean temperature first, as `latest` is ordered; only a map that holds this country.
  const row = latest.find(
    (r) =>
      Object.hasOwn(options.spans, r.id) && Object.hasOwn(data.map(r.id)?.countries ?? {}, code),
  );
  const span = row && options.spans[row.id];
  if (!row || !span) return l.path(`/?country=${country}`);
  const year = Math.min(Math.max(row.year, span.first), span.last);
  const state = { measurement: row.id, year, from: span.first, to: span.last, country: code };
  return l.path(`/${writeMapState(state, options)}`);
}

/** The page of a code of `countries.json`. */
export function countryPage(l: Lang, data: DataSet, code: string): CountryPage {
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
      return { id, index, measurement, name: l.measurement(id, measurement.name).name };
    })
    // Mean temperature first, then by name, the emissions after every climate series.
    .sort(
      (a, b) =>
        Number(b.id === DEFAULT_MEASUREMENT) - Number(a.id === DEFAULT_MEASUREMENT) ||
        Number(isEmissions(a.id)) - Number(isEmissions(b.id)) ||
        l.compare(a.name, b.name),
    );

  const latest: LatestValue[] = [];
  const notShown: NotShown[] = [];
  const firsts: number[] = [];
  const lasts: number[] = [];
  let temperature: Temperature | null = null;
  const temperatureTiles: FactTile[] = [];
  let temperatureMissing: CountryPage["temperatureMissing"] = null;

  for (const { id, index, measurement, name } of listed) {
    if (index.status !== "shown") {
      notShown.push({
        name,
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
    const source = seriesSourceLabel(l, entry, sources);
    if (id === DEFAULT_MEASUREMENT) {
      temperature = {
        name,
        source,
        reanalysis: entry.source === ERA5,
        // A region's ERA5 series is not standing in for stations (the world: world-series.md)
        note:
          country.kind === "region" && entry.source === ERA5
            ? l.t(AREA_ERA5_NOTES[landOf(code)])
            : sourceNote(l, entry, sources),
        sentence: trendText(l, id, entry, measurement),
        summary: trendSummary(l, entry, measurement),
        years:
          index.first_year !== null && index.last_year !== null
            ? { first: index.first_year, last: index.last_year }
            : null,
        change: normalsChangeText(l, entry, measurement),
        differs: differingTrends(l, entry, measurement, sources),
        stationRecords:
          country.kind === "region" ? null : stationRecords(l, entry, sources, measurement.name),
      };
      const tiles = [
        trendTile(l, entry, measurement),
        latestTile(l, entry, measurement, last.year),
      ];
      for (const tile of tiles) {
        if (!tile) continue;
        // A number from the reanalysis says so wherever it stands.
        temperatureTiles.push(
          entry.source === ERA5
            ? { ...tile, label: l.t("country.tileEra5", { label: tile.label }) }
            : tile,
        );
      }
    }
    const anomaly = valueIn(entry.anomaly, entry.first_year, last.year);
    const unit = entry.anomaly_unit;
    const digits = measurement.anomaly_decimals ?? measurement.decimals;
    latest.push({
      id,
      name,
      year: last.year,
      value: formatValue(l, last.value, entry.unit, measurement.decimals),
      // A difference has the measurement's own unit and carries a sign; a share of the
      // normal does not.
      anomaly: unit === null ? null : formatAnomaly(l, anomaly, unit, entry.unit, digits),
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
      label: l.t("country.yearsCovered"),
      figure: `${covered.first}–${covered.last}`,
      unit: null,
      note: null,
      tone: null,
    });
  }
  if (stations !== null) {
    facts.push({
      id: "stations",
      label: l.t("country.stations"),
      figure: l.count(stations),
      unit: null,
      // The stations' source, where the headline series is theirs.
      note: temperature && !temperature.reanalysis ? temperature.source : null,
      tone: null,
    });
  }

  return {
    code,
    name: l.place(code, country.name),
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
      frostFree: latest.some((r) => r.id === "days.frost_free_season"),
    },
    notShown,
    mapHref: country.kind === "country" ? mapHref(l, data, code, latest) : null,
    facts,
    restriction: restrictionOf(data, code),
  };
}
