// What one chart of a country page draws and says (docs/design/country-charts.md). Every
// number is the pipeline's, picked from a series entry and formatted.
import { isEmissions } from "../emissions";
import { ERA5 } from "../era5";
import {
  bothTrends,
  era5Line,
  landShareNote,
  seriesSourceLabel,
  sourceLabel,
  stationRecords,
  trendText,
  type LandOf,
  type SeriesEntry,
} from "../country";
import type { Manifest, Measurements } from "../data/schema";
import { formatAnomaly, formatNumber, formatSigned, formatValue } from "../format";
import { yearAt } from "../years";
import { paletteFor, valuePaletteFor, type PaletteName } from "../map/colour";
import { groupOf, isTemperature, type ChartGroupId } from "./groups";
import { DEFAULT_PERIOD, periodLabel, type Period } from "../reference";

type Measurement = Measurements[string];
type Trend = SeriesEntry["trends"][number];

/** The mean daily maximum and minimum, which ERA5 gives less surely than the mean. */
const DAY_AND_NIGHT: ReadonlySet<string> = new Set(["temperature.max", "temperature.min"]);

export const BASE_PERIOD = "1991–2020";

/** One year of the series the chart draws: `y` is the anomaly, or the value without one. */
export interface ChartPoint {
  year: number;
  y: number | null;
  low: number | null;
  high: number | null;
}

/**
 * A comparison line: another source's anomalies, re-zeroed to 1991–2020 by the pipeline, or
 * on its own mean over another reference period (lib/reference.ts).
 */
export interface ComparisonLine {
  source: string;
  label: string;
  /** ERA5 is dashed and in its own colour (methodology, "How visitors can tell"). */
  era5: boolean;
  points: { year: number; y: number | null }[];
  /** With the station series in the years both have, where the set gives it. */
  correlation: number | null;
}

export interface DecadeMark {
  first: number;
  last: number;
  y: number;
}

/** A point of the trend line and of the edges of its interval. */
export interface TrendPoint {
  year: number;
  y: number;
  low: number;
  high: number;
}

export interface TrendLine {
  label: string;
  /** The line at its first year, its anchor and its last year. */
  points: [TrendPoint, TrendPoint, TrendPoint];
}

/** The smoothed (LOWESS) line: a guide for the eye, drawn only, never shown as a number. */
export interface SmoothLine {
  label: string;
  /** Points of one line number are joined, across years the line bridges. */
  points: { year: number; y: number; line: number }[];
}

export interface TableRow {
  year: number;
  value: string;
  anomaly: string;
  band: string;
  stations: string;
  comparisons: string[];
  /** Why the year is not shown, for a year without a value. */
  note: string | null;
}

export interface DecadeRow {
  period: string;
  years: number;
  value: string;
  anomaly: string;
  change: string;
}

export interface ChartModel {
  id: string;
  group: ChartGroupId;
  /**
   * The map palette whose "more" end colours the series, so a chart and the map agree:
   * the measurement's palette, or that of its values for a series without anomalies.
   */
  palette: PaletteName;
  /** The chart's title: the measurement, and the source where ERA5 is the headline. */
  title: string;
  source: string;
  /** What the y axis shows, in words with its unit. */
  axis: string;
  /** The line the anomalies are measured from (0, or 100 % of normal); `null` for values. */
  baseline: number | null;
  /** Whether y-axis ticks carry a sign. */
  signed: boolean;
  first: number;
  last: number;
  points: ChartPoint[];
  hasBand: boolean;
  comparisons: ComparisonLine[];
  decades: DecadeMark[];
  trend: TrendLine | null;
  /** The smoothed (LOWESS) line of the series, where it carries one. */
  smooth: SmoothLine | null;
  /** Every line of the text summary. */
  summary: string[];
  /**
   * The line of the summary the chart is about, shown under it: the trend, else the latest
   * decade, else the highest and lowest year (the highest and the latest of
   * emissions), else what is drawn. The rest of the summary goes into "How this is made".
   */
  finding: string;
  table: {
    columns: { value: string; anomaly: string | null; band: boolean; stations: boolean };
    comparisons: string[];
    rows: TableRow[];
  };
  decadeRows: DecadeRow[];
}

function at<T>(values: readonly (T | null)[] | undefined, index: number): T | null {
  return values?.[index] ?? null;
}

/** First and last year with a value in an array starting at `first`, or `null`. */
function span(values: readonly (number | null)[], first: number): [number, number] | null {
  const shown = values.flatMap((v, i) => (v === null ? [] : [yearAt(first, i)]));
  const a = shown[0];
  const b = shown.at(-1);
  return a === undefined || b === undefined ? null : [a, b];
}

/**
 * The point the trend line passes through: the mean year and mean anomaly of the fit, as
 * the pipeline publishes them. A release from before it did has neither, and the point is
 * then taken from the shown years of the window, where least squares puts it
 * (Dean, 2026-12-03); that goes once the released set has the two fields.
 */
function anchorOf(trend: Trend, shown: readonly { year: number; y: number }[]) {
  const { mean_year: year, mean_anomaly: y } = trend;
  if (typeof year === "number" && typeof y === "number") return { year, y };
  return {
    year: shown.reduce((s, p) => s + p.year, 0) / shown.length,
    y: shown.reduce((s, p) => s + p.y, 0) / shown.length,
  };
}

/**
 * The trend line: the pipeline's rate through the pipeline's anchor. The edges of the
 * interval turn about the same point. Drawn only, never shown as a number.
 */
export function trendLine(
  trend: Trend,
  points: readonly ChartPoint[],
  label: string,
): TrendLine | null {
  const { rate, rate_low: rateLow, rate_high: rateHigh } = trend;
  if (rate === null || rateLow === null || rateHigh === null) return null;
  if (trend.first_year === null || trend.last_year === null) return null;
  const from = trend.first_year;
  const to = trend.last_year;
  const shown = points.filter(
    (p): p is ChartPoint & { y: number } => p.y !== null && p.year >= from && p.year <= to,
  );
  const first = shown[0];
  const last = shown.at(-1);
  if (!first || !last) return null;
  const anchor = anchorOf(trend, shown);
  const point = (year: number): TrendPoint => {
    const d = (year - anchor.year) / 10;
    return {
      year,
      y: anchor.y + rate * d,
      low: anchor.y + rateLow * d,
      high: anchor.y + rateHigh * d,
    };
  };
  return { label, points: [point(first.year), point(anchor.year), point(last.year)] };
}

/** The trend the chart draws: since 1971 where given, else the whole record. */
function drawnTrend(entry: SeriesEntry): { trend: Trend; label: string } | null {
  const given = (t: Trend | undefined): t is Trend =>
    t !== undefined && t.rate !== null && t.rate_low !== null && t.rate_high !== null;
  const since = entry.trends.find((t) => t.period === "since_1971");
  if (given(since)) return { trend: since, label: `Trend since ${since.first_year}` };
  const record = entry.trends.find((t) => t.period === "record");
  if (given(record)) {
    return { trend: record, label: `Trend ${record.first_year}–${record.last_year}` };
  }
  return null;
}

/** What the summary and the legend call the smoothed line. */
const SMOOTH_LABEL = "Smoothed line, a guide for the eye";

/**
 * The smoothed line the series file carries (CLIMATEDIARY-81): the years of one of its
 * line numbers, which the chart joins; a year of no line is left out.
 */
function smoothLine(entry: SeriesEntry): SmoothLine | null {
  if (entry.anomaly_unit === null) return null;
  const values = entry.anomaly_smooth;
  const lines = entry.smooth_line;
  if (!values || !lines) return null;
  const points = values.flatMap((y, i) => {
    const line = lines[i];
    return y === null || line === null || line === undefined
      ? []
      : [{ year: yearAt(entry.first_year, i), y, line }];
  });
  return points.length === 0 ? null : { label: SMOOTH_LABEL, points };
}

/**
 * The chart of measurement `id` of a country, from its series entry: as published, or
 * re-based on `period` (lib/reference.ts), which the chart's words then name. `land` says
 * whose land a mean of countries is over, `null` that it is the series of one country.
 */
export function chartModel(
  id: string,
  entry: SeriesEntry,
  measurement: Measurement,
  sources: Manifest["sources"],
  period: Period = DEFAULT_PERIOD,
  land: LandOf | null = null,
): ChartModel | null {
  const base = periodLabel(period);
  const anomalyUnit = entry.anomaly_unit;
  const hasAnomaly = anomalyUnit !== null;
  const digits = measurement.decimals;
  const anomalyDigits = measurement.anomaly_decimals ?? digits;
  const ratio = hasAnomaly && anomalyUnit !== entry.unit;
  const source = seriesSourceLabel(entry, sources);
  const era5 = entry.source === ERA5;

  // What the chart draws of a year: its anomaly, or its value for a series without them.
  // The world's station series has anomalies only (docs/design/world-series.md).
  const ys = hasAnomaly ? entry.anomaly : entry.value;
  const points: ChartPoint[] = ys.map((y, i) => ({
    year: yearAt(entry.first_year, i),
    y,
    low: y === null || !hasAnomaly ? null : at(entry.anomaly_low, i),
    high: y === null || !hasAnomaly ? null : at(entry.anomaly_high, i),
  }));

  const comparisons: ComparisonLine[] = hasAnomaly
    ? (entry.comparison ?? []).map((c) => ({
        source: c.source,
        label: sourceLabel(c.source, sources),
        era5: c.source === ERA5,
        points: c.anomaly.map((y, i) => ({ year: yearAt(c.first_year, i), y })),
        correlation: c.correlation ?? null,
      }))
    : [];

  const spans = [
    span(ys, entry.first_year),
    ...(entry.comparison && hasAnomaly
      ? entry.comparison.map((c) => span(c.anomaly, c.first_year))
      : []),
  ].filter((s): s is [number, number] => s !== null);
  const main = span(ys, entry.first_year);
  if (!main || spans.length === 0) return null;
  const first = Math.min(...spans.map((s) => s[0]));
  const last = Math.max(...spans.map((s) => s[1]));

  const decades: DecadeMark[] = entry.decades.flatMap((d) => {
    const y = hasAnomaly ? d.anomaly : d.value;
    return y === null ? [] : [{ first: d.first_year, last: d.last_year, y }];
  });

  const drawn = drawnTrend(entry);
  const trend = drawn ? trendLine(drawn.trend, points, drawn.label) : null;
  const smooth = smoothLine(entry);

  const value = (v: number | null) => formatValue(v, entry.unit, digits);
  const anomaly = (v: number | null) =>
    anomalyUnit === null ? null : formatAnomaly(v, anomalyUnit, entry.unit, anomalyDigits);
  // The ends of a range: signed like the anomaly; the unit follows the second.
  const end = (v: number | null) =>
    v === null ? "–" : ratio ? formatNumber(v, anomalyDigits) : formatSigned(v, anomalyDigits);
  // A change between two periods always carries its sign. Between two shares of the
  // normal it is a difference of percentages, so it is in percentage points.
  const change = (v: number | null) =>
    v === null || anomalyUnit === null
      ? "–"
      : `${formatSigned(v, anomalyDigits)} ${ratio ? "percentage points" : anomalyUnit}`;
  const shownY = (v: number | null) => (hasAnomaly ? (anomaly(v) ?? "–") : value(v));

  // The table, which the readout reads too: every year from the first to the last drawn.
  const rows: TableRow[] = [];
  for (let year = first; year <= last; year++) {
    const i = year - entry.first_year;
    const y = i >= 0 ? at(ys, i) : null;
    const v = y === null ? null : at(entry.value, i);
    const a = y === null ? null : at(entry.anomaly, i);
    const low = y === null ? null : at(entry.anomaly_low, i);
    const high = y === null ? null : at(entry.anomaly_high, i);
    const stations = y === null ? null : at(entry.stations, i);
    const reason = y === null && i >= 0 ? at(entry.reason, i) : null;
    const others = comparisons.map((c) => {
      const y = c.points.find((p) => p.year === year)?.y ?? null;
      return anomaly(y) ?? "–";
    });
    const band = low !== null && high !== null ? `${end(low)} to ${end(high)} ${anomalyUnit}` : "–";
    const note = y === null ? (reason ? `Not shown: ${reason}` : "Not shown") : null;
    rows.push({
      year,
      value: value(v),
      anomaly: anomaly(a) ?? "–",
      band,
      stations: stations === null ? "–" : String(stations),
      comparisons: others,
      note,
    });
  }

  const decadeRows: DecadeRow[] = entry.decades.map((d) => ({
    period: `${d.first_year}–${d.last_year}`,
    years: d.years,
    value: value(d.value),
    anomaly: anomaly(d.anomaly) ?? "–",
    change: change(d.change),
  }));

  // The text summary: the same numbers, picked.
  const shown = points.filter((p): p is ChartPoint & { y: number } => p.y !== null);
  const what = hasAnomaly
    ? ratio
      ? `Yearly values as a share of the ${base} normal (${anomalyUnit})`
      : `Yearly anomalies against the ${base} mean, in ${anomalyUnit}`
    : `Yearly values, in ${entry.unit}`;
  const summary = [
    `${what}, from ${main[0]} to ${main[1]}: ${shown.length} ${
      shown.length === 1 ? "year" : "years"
    } shown${
      main[1] - main[0] + 1 > shown.length
        ? `, ${main[1] - main[0] + 1 - shown.length} not shown`
        : ""
    }. Source: ${source}.`,
  ];
  const highest = shown.reduce<(typeof shown)[number] | null>(
    (best, p) => (best === null || p.y > best.y ? p : best),
    null,
  );
  const lowest = shown.reduce<(typeof shown)[number] | null>(
    (best, p) => (best === null || p.y < best.y ? p : best),
    null,
  );
  const latest = shown.at(-1);
  if (isEmissions(id) && highest && latest) {
    // The lowest year is only the first one of the record; where it stands now says more.
    summary.push(
      `Highest: ${shownY(highest.y)} in ${highest.year}. Latest: ${shownY(latest.y)} in ` +
        `${latest.year}.`,
    );
  } else if (highest && lowest && shown.length > 1) {
    summary.push(
      `Highest: ${shownY(highest.y)} in ${highest.year}. Lowest: ${shownY(lowest.y)} in ` +
        `${lowest.year}.`,
    );
  }
  const lastDecade = entry.decades
    .filter((d) => (hasAnomaly ? d.anomaly : d.value) !== null)
    .at(-1);
  if (lastDecade) {
    const y = hasAnomaly ? lastDecade.anomaly : lastDecade.value;
    const since =
      lastDecade.change === null ? "" : `, ${change(lastDecade.change)} against the decade before`;
    summary.push(
      `Mean of the latest decade with enough years, ${lastDecade.first_year}–` +
        `${lastDecade.last_year}: ${shownY(y)}${since}.`,
    );
  }
  let finding = summary.at(-1)!;
  if (entry.trends.length > 0) {
    finding = trendText(
      entry,
      measurement,
      isTemperature(id) ? ["warmed", "cooled"] : ["rose", "fell"],
    );
    summary.push(finding);
  }
  const covered = landShareNote(entry, land ?? "world");
  if (covered) summary.push(covered);
  if (smooth) {
    summary.push(
      "The thick pale line is a smoothed (LOWESS) line through the yearly values, " +
        "a guide for the eye only.",
    );
  }
  for (const c of comparisons) {
    summary.push(`The ${c.era5 ? "dashed" : "dotted"} line is ${c.label}, for comparison.`);
    if (typeof c.correlation === "number") {
      summary.push(
        `From year to year its correlation with the stations is ${formatNumber(c.correlation, 2)}, ` +
          "where 1 is a perfect match. Its long-term change is not reliable for this " +
          "measurement, so it has no trend here.",
      );
    }
  }
  if (DAY_AND_NIGHT.has(id)) {
    const both = bothTrends(entry, measurement, sources);
    if (both) {
      const rates = both.trends.map((t) => `${t.source}, ${t.trend}`).join("; ");
      const differ = era5Line(entry)?.trends_differ
        ? " They differ by more than their margins of error added together."
        : "";
      summary.push(`The trends of the two sources: ${rates}.${differ}`);
    }
    if (era5) {
      // Not for the world and regions, where ERA5 stands in for nothing
      const records = land ? null : stationRecords(entry, sources, measurement.name.toLowerCase());
      if (records) {
        summary.push(
          "The weather station records here do not make a country series, so ERA5 is shown. " +
            records.text,
        );
      }
      summary.push(
        "ERA5 is a model reconstruction of the weather, averaged over the whole area. Its daily " +
          "highs and lows can be clearly milder than those a station measures, so read their " +
          "change, not their level. Do not judge from ERA5 whether days or nights warmed " +
          "faster: it is not sure enough for that.",
      );
    }
  }

  return {
    id,
    group: groupOf(id),
    palette: hasAnomaly ? paletteFor(id) : valuePaletteFor(id),
    title: era5 ? `${measurement.name}, ERA5 reanalysis` : measurement.name,
    source,
    axis: hasAnomaly
      ? ratio
        ? `${anomalyUnit} (${base} = 100)`
        : `${anomalyUnit} against ${base}`
      : entry.unit,
    baseline: hasAnomaly ? (ratio ? 100 : 0) : null,
    signed: hasAnomaly && !ratio,
    first,
    last,
    points,
    hasBand: points.some((p) => p.low !== null && p.high !== null),
    comparisons,
    decades,
    trend,
    smooth,
    summary,
    finding,
    table: {
      columns: {
        value: "Value",
        anomaly: hasAnomaly ? `Against ${base}` : null,
        band: points.some((p) => p.low !== null),
        stations: entry.stations !== undefined,
      },
      comparisons: comparisons.map((c) => c.label),
      rows,
    },
    decadeRows,
  };
}
