// The reference period a reader compares against (docs/design/reference-period.md): its
// rules, its words and the re-basing of published anomalies onto it. Published anomalies
// are against 1991–2020; a series is moved to another period by its own mean over that
// period's years: subtracted from a difference, divided into a share of the normal.
import type { Series } from "./data/schema";
import { PERCENT_OF_NORMAL } from "./map/colour";
import { valueIn } from "./years";

export interface Period {
  first: number;
  last: number;
}

/** The period every published anomaly is against: the WMO standard normal. */
export const DEFAULT_PERIOD: Readonly<Period> = { first: 1991, last: 2020 };

/** The periods offered by name, the default first. */
export const PRESETS: readonly { period: Readonly<Period>; note: string | null }[] = [
  { period: DEFAULT_PERIOD, note: "WMO standard" },
  { period: { first: 1961, last: 1990 }, note: null },
  { period: { first: 1951, last: 1980 }, note: null },
];

/** The shortest period a reader may choose, in years. */
export const MIN_YEARS = 20;

/** The share of a period's years a series needs values in to be re-based on it. */
export const COVERAGE = 0.7;

/** The earliest year a period may start in. */
export const EARLIEST_YEAR = 1850;

/** The URL parameter of the period, on the map and on country pages. */
export const REFERENCE_PARAM = "ref";

export function isDefaultPeriod(period: Period | null | undefined): boolean {
  return !period || (period.first === DEFAULT_PERIOD.first && period.last === DEFAULT_PERIOD.last);
}

export function samePeriod(a: Period, b: Period): boolean {
  return a.first === b.first && a.last === b.last;
}

/** `1991–2020`, with an en dash. */
export function periodLabel(period: Period): string {
  return `${period.first}–${period.last}`;
}

/** `1961-1990`, as the URL writes it. */
export function writePeriod(period: Period): string {
  return `${period.first}-${period.last}`;
}

/** How many years of a period a series needs values in: 70 %, rounded up. */
export function requiredYears(period: Period): number {
  const years = period.last - period.first + 1;
  // A small allowance, so 70 % of 30 is 21 and not 22 through rounding.
  return Math.ceil(years * COVERAGE - 1e-9);
}

/** A period the reader asked for, or why it is refused, in words for the reader. */
export type Checked = { period: Period } | { error: string };

/**
 * Checks a period against the rules: whole years from `EARLIEST_YEAR` to `latest`, in
 * either order, and at least `MIN_YEARS` long.
 */
export function checkPeriod(first: number, last: number, latest: number): Checked {
  if (!Number.isInteger(first) || !Number.isInteger(last)) {
    return { error: "Enter a start year and an end year, such as 1971 and 2000." };
  }
  if (first > last) [first, last] = [last, first];
  if (first < EARLIEST_YEAR || last > latest) {
    return { error: `Choose years from ${EARLIEST_YEAR} to ${latest}.` };
  }
  const years = last - first + 1;
  if (years < MIN_YEARS) {
    return {
      error:
        `Choose at least ${MIN_YEARS} years: ${years} ${years === 1 ? "year is" : "years are"} ` +
        "too short for a stable reference.",
    };
  }
  return { period: { first, last } };
}

/** A period from the URL (`1961-1990`), or null where it is missing or breaks a rule. */
export function parsePeriod(text: string | null | undefined, latest: number): Period | null {
  const match = /^(\d{4})-(\d{4})$/.exec(text?.trim() ?? "");
  if (!match) return null;
  const checked = checkPeriod(Number(match[1]), Number(match[2]), latest);
  return "period" in checked ? checked.period : null;
}

/** The period in an address's query string, or the default. */
export function periodFromSearch(search: string | URLSearchParams, latest: number): Period {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  return parsePeriod(params.get(REFERENCE_PARAM), latest) ?? { ...DEFAULT_PERIOD };
}

/** A query string with the period set, or taken out for the default. */
export function withPeriod(search: string, period: Period): string {
  const params = new URLSearchParams(search);
  if (isDefaultPeriod(period)) params.delete(REFERENCE_PARAM);
  else params.set(REFERENCE_PARAM, writePeriod(period));
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** How an anomaly unit is re-based: a difference shifts, a share of the normal scales. */
export type Kind = "difference" | "share";

export function kindOf(anomalyUnit: string): Kind {
  return anomalyUnit === PERCENT_OF_NORMAL ? "share" : "difference";
}

/**
 * A series' anomalies moved to another period: `anomaly` re-bases one anomaly (or the end
 * of its range, or a decade mean), `change` a difference between two of them (a trend, a
 * change between decades). `mean` is the series' mean anomaly over the period, as
 * published.
 */
export interface Rebase {
  kind: Kind;
  mean: number;
  anomaly(x: number): number;
  change(x: number): number;
}

/** The re-basing that leaves every number as published: the default period. */
export const IDENTITY: Rebase = {
  kind: "difference",
  mean: 0,
  anomaly: (x) => x,
  change: (x) => x,
};

/** The mean of a series' anomalies over a period, or null with values in too few years. */
export function periodMean(
  anomalies: readonly (number | null)[],
  firstYear: number,
  period: Period,
): number | null {
  let sum = 0;
  let count = 0;
  for (let year = period.first; year <= period.last; year++) {
    const a = valueIn(anomalies, firstYear, year);
    if (typeof a !== "number") continue;
    sum += a;
    count++;
  }
  return count < requiredYears(period) ? null : sum / count;
}

/**
 * How a series' anomalies move to `period`, or null where the series has no reference for
 * it (too few years with values, or a share of the normal whose mean is not above 0). The
 * default period is the identity, so its numbers stay exactly as published.
 */
export function rebaseFor(
  anomalies: readonly (number | null)[],
  firstYear: number,
  anomalyUnit: string,
  period: Period,
): Rebase | null {
  if (isDefaultPeriod(period)) return IDENTITY;
  const mean = periodMean(anomalies, firstYear, period);
  if (mean === null) return null;
  if (kindOf(anomalyUnit) === "difference") {
    return { kind: "difference", mean, anomaly: (x) => x - mean, change: (x) => x };
  }
  if (!(mean > 0)) return null;
  const factor = 100 / mean;
  return { kind: "share", mean, anomaly: (x) => x * factor, change: (x) => x * factor };
}

/** An array of anomalies re-based, nulls kept. */
export function rebaseValues(
  values: readonly (number | null)[],
  rebase: Rebase,
): (number | null)[] {
  return values.map((v) => (typeof v === "number" ? rebase.anomaly(v) : null));
}

/** The words of a series without a reference: "No reference for 1961–1990". */
export function noReference(period: Period): string {
  return `No reference for ${periodLabel(period)}`;
}

/** Why a series has no reference, in a sentence. */
export function noReferenceReason(period: Period): string {
  const years = period.last - period.first + 1;
  return (
    `${noReference(period)}: fewer than ${requiredYears(period)} of its ${years} years ` +
    "have values."
  );
}

type SeriesEntry = Series["measurements"][string];
type Comparison = NonNullable<SeriesEntry["comparison"]>[number];
type PeriodEntry = SeriesEntry["decades"][number];
type Trend = SeriesEntry["trends"][number];

function rebasePeriods<T extends PeriodEntry>(entries: readonly T[], rebase: Rebase): T[] {
  return entries.map((p) => ({
    ...p,
    anomaly: p.anomaly === null ? null : rebase.anomaly(p.anomaly),
    change: p.change === null ? null : rebase.change(p.change),
  }));
}

function rebaseTrends(trends: readonly Trend[], rebase: Rebase): Trend[] {
  const scale = (x: number | null) => (x === null ? null : rebase.change(x));
  return trends.map((t) => ({
    ...t,
    rate: scale(t.rate),
    rate_low: scale(t.rate_low),
    rate_high: scale(t.rate_high),
    // Where the line sits is an anomaly, so it moves as one; its mean year stays.
    ...(typeof t.mean_anomaly === "number" && { mean_anomaly: rebase.anomaly(t.mean_anomaly) }),
  }));
}

/** A series entry re-based, or why it cannot be. */
export type RebasedEntry =
  | {
      entry: SeriesEntry;
      /** The sources of comparison lines left out for want of a reference. */
      dropped: string[];
    }
  | { missing: string };

/**
 * A series entry of a series file moved to `period`: its anomalies, band, smoothed line,
 * decades, normals and (for a share of the normal) trends, and each comparison line on its
 * own mean; values are left as they are. An entry without anomalies is returned as it is.
 */
export function rebaseEntry(entry: SeriesEntry, period: Period): RebasedEntry {
  if (entry.anomaly_unit === null || isDefaultPeriod(period)) return { entry, dropped: [] };
  const unit = entry.anomaly_unit;
  const rebase = rebaseFor(entry.anomaly, entry.first_year, unit, period);
  if (!rebase) return { missing: noReferenceReason(period) };
  const dropped: string[] = [];
  const comparison = (entry.comparison ?? []).flatMap((c): Comparison[] => {
    const own = rebaseFor(c.anomaly, c.first_year, unit, period);
    if (!own) {
      dropped.push(c.source);
      return [];
    }
    return [
      {
        ...c,
        anomaly: rebaseValues(c.anomaly, own),
        ...(c.decades && { decades: rebasePeriods(c.decades, own) }),
        ...(c.normals && { normals: rebasePeriods(c.normals, own) }),
        ...(c.trends && { trends: rebaseTrends(c.trends, own) }),
      },
    ];
  });
  const rebased: SeriesEntry = {
    ...entry,
    anomaly: rebaseValues(entry.anomaly, rebase),
    anomaly_low: rebaseValues(entry.anomaly_low, rebase),
    anomaly_high: rebaseValues(entry.anomaly_high, rebase),
    ...(entry.anomaly_smooth && { anomaly_smooth: rebaseValues(entry.anomaly_smooth, rebase) }),
    decades: rebasePeriods(entry.decades, rebase),
    normals: rebasePeriods(entry.normals, rebase),
    trends: rebaseTrends(entry.trends, rebase),
  };
  delete rebased.comparison;
  if (comparison.length > 0)
    rebased.comparison = comparison as NonNullable<SeriesEntry["comparison"]>;
  return { entry: rebased, dropped };
}

/** The parts of a map entry (or the world's series) that re-basing reads and writes. */
export interface AnomalySeries {
  anomaly: readonly (number | null)[];
}

/**
 * A map file's entry moved to `period`: its anomalies re-based, or all null with
 * `noReference` set where it has none. Values are left as they are.
 */
export function rebaseMapEntry<T extends AnomalySeries>(
  entry: T,
  firstYear: number,
  anomalyUnit: string,
  period: Period,
): T & { noReference?: true } {
  if (isDefaultPeriod(period)) return entry;
  const rebase = rebaseFor(entry.anomaly, firstYear, anomalyUnit, period);
  if (!rebase) return { ...entry, anomaly: entry.anomaly.map(() => null), noReference: true };
  return { ...entry, anomaly: rebaseValues(entry.anomaly, rebase) };
}
