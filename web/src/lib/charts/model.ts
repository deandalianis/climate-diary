// What one chart of a country page draws and says (docs/design/country-charts.md). Every
// number is the pipeline's, picked from a series entry and formatted.
import { isEmissions } from "../emissions";
import { ERA5 } from "../era5";
import {
  bothTrends,
  era5Line,
  gaugeNotes,
  landShareNote,
  seriesSourceLabel,
  sourceLabel,
  stationRecords,
  trendText,
  type LandOf,
  type SeriesEntry,
} from "../country";
import type { Manifest, Measurements } from "../data/schema";
import { formatAnomaly, formatNumber, formatSigned, formatValue, unitOf } from "../format";
import type { Lang } from "../i18n/lang";
import { yearAt } from "../years";
import { paletteFor, valuePaletteFor, type PaletteName } from "../map/colour";
import { groupOf, type ChartGroupId } from "./groups";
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
  const { mean_year: year, mean_anomaly: anomaly } = trend;
  if (typeof year !== "number" || typeof anomaly !== "number") return null;
  const from = trend.first_year;
  const to = trend.last_year;
  const shown = points.filter(
    (p): p is ChartPoint & { y: number } => p.y !== null && p.year >= from && p.year <= to,
  );
  const first = shown[0];
  const last = shown.at(-1);
  if (!first || !last) return null;
  const point = (at: number): TrendPoint => {
    const d = (at - year) / 10;
    return {
      year: at,
      y: anomaly + rate * d,
      low: anomaly + rateLow * d,
      high: anomaly + rateHigh * d,
    };
  };
  return { label, points: [point(first.year), point(year), point(last.year)] };
}

/** The trend the chart draws: since 1971 where given, else the whole record. */
function drawnTrend(l: Lang, entry: SeriesEntry): { trend: Trend; label: string } | null {
  const given = (t: Trend | undefined): t is Trend =>
    t !== undefined && t.rate !== null && t.rate_low !== null && t.rate_high !== null;
  const since = entry.trends.find((t) => t.period === "since_1971");
  if (given(since))
    return { trend: since, label: l.t("charts.trendSince", { first: since.first_year! }) };
  const record = entry.trends.find((t) => t.period === "record");
  if (given(record)) {
    return {
      trend: record,
      label: l.t("charts.trendYears", { first: record.first_year!, last: record.last_year! }),
    };
  }
  return null;
}

/**
 * The smoothed line the series file carries (CLIMATEDIARY-81): the years of one of its
 * line numbers, which the chart joins; a year of no line is left out.
 */
function smoothLine(l: Lang, entry: SeriesEntry): SmoothLine | null {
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
  return points.length === 0 ? null : { label: l.t("charts.smooth"), points };
}

/**
 * The chart of measurement `id` of a country, from its series entry: as published, or
 * re-based on `period` (lib/reference.ts), which the chart's words then name. `land` says
 * whose land a mean of countries is over, `null` that it is the series of one country.
 */
export function chartModel(
  l: Lang,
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
  const source = seriesSourceLabel(l, entry, sources);
  const era5 = entry.source === ERA5;
  const name = l.measurement(id, measurement.name);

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
        label: sourceLabel(l, c.source, sources),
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

  const drawn = drawnTrend(l, entry);
  const trend = drawn ? trendLine(drawn.trend, points, drawn.label) : null;
  const smooth = smoothLine(l, entry);

  const value = (v: number | null) => formatValue(l, v, entry.unit, digits);
  const anomaly = (v: number | null) =>
    anomalyUnit === null ? null : formatAnomaly(l, v, anomalyUnit, entry.unit, anomalyDigits);
  // The ends of a range: signed like the anomaly; the unit follows the second.
  const end = (v: number | null) =>
    v === null
      ? "–"
      : ratio
        ? formatNumber(l, v, anomalyDigits)
        : formatSigned(l, v, anomalyDigits);
  // A change between two periods always carries its sign. Between two shares of the
  // normal it is a difference of percentages, so it is in percentage points.
  const change = (v: number | null) =>
    v === null || anomalyUnit === null
      ? "–"
      : l.amount(
          formatSigned(l, v, anomalyDigits),
          ratio ? l.t("charts.percentagePoints") : unitOf(l, v, anomalyUnit, anomalyDigits),
        );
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
    const band =
      low !== null && high !== null && anomalyUnit !== null
        ? l.t("charts.rangeOf", {
            low: end(low),
            high: end(high),
            unit: unitOf(l, high, anomalyUnit, anomalyDigits),
          })
        : "–";
    const note =
      y !== null
        ? null
        : reason
          ? l.t("charts.notShownWhy", { reason: l.reason(reason) })
          : l.t("charts.notShown");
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
  const years = main[1] - main[0] + 1;
  const made = {
    unit: l.unit(anomalyUnit ?? entry.unit),
    first: main[0],
    last: main[1],
    shown: shown.length,
    missing: years - shown.length,
    source,
  };
  const summary = [
    hasAnomaly
      ? l.t(ratio ? "charts.madeShare" : "charts.madeAnomaly", { ...made, base })
      : l.t("charts.madeValue", made),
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
      l.t("charts.highestLatest", {
        high: shownY(highest.y),
        highYear: highest.year,
        latest: shownY(latest.y),
        latestYear: latest.year,
      }),
    );
  } else if (highest && lowest && shown.length > 1) {
    summary.push(
      l.t("charts.highestLowest", {
        high: shownY(highest.y),
        highYear: highest.year,
        low: shownY(lowest.y),
        lowYear: lowest.year,
      }),
    );
  }
  const lastDecade = entry.decades
    .filter((d) => (hasAnomaly ? d.anomaly : d.value) !== null)
    .at(-1);
  if (lastDecade) {
    const decade = {
      first: lastDecade.first_year,
      last: lastDecade.last_year,
      value: shownY(hasAnomaly ? lastDecade.anomaly : lastDecade.value),
    };
    summary.push(
      lastDecade.change === null
        ? l.t("charts.latestDecade", decade)
        : l.t("charts.latestDecadeChange", { ...decade, change: change(lastDecade.change) }),
    );
  }
  let finding = summary.at(-1)!;
  if (entry.trends.length > 0) {
    finding = trendText(l, id, entry, measurement);
    summary.push(finding);
  }
  const covered = landShareNote(l, entry, land ?? "world");
  if (covered) summary.push(covered);
  summary.push(...gaugeNotes(l, entry, land ?? "world"));
  if (smooth) summary.push(l.t("charts.smoothLine"));
  for (const c of comparisons) {
    summary.push(l.t(c.era5 ? "charts.lineDashed" : "charts.lineDotted", { source: c.label }));
    if (typeof c.correlation === "number") {
      summary.push(l.t("charts.correlation", { value: formatNumber(l, c.correlation, 2) }));
    }
  }
  if (DAY_AND_NIGHT.has(id)) {
    const both = bothTrends(l, entry, measurement, sources);
    if (both) {
      const [one, other] = both.trends;
      summary.push(
        l.t(era5Line(entry)?.trends_differ ? "charts.bothTrendsDiffer" : "charts.bothTrends", {
          source: one!.source,
          trend: one!.trend,
          otherSource: other!.source,
          otherTrend: other!.trend,
        }),
      );
    }
    if (era5) {
      // Not for the world and regions, where ERA5 stands in for nothing
      const records = land ? null : stationRecords(l, entry, sources, measurement.name, id);
      if (records) summary.push(`${l.t("charts.era5Shown")} ${records.text}`);
      summary.push(l.t("charts.era5DayAndNight"));
    }
  }

  return {
    id,
    group: groupOf(id),
    palette: hasAnomaly ? paletteFor(id) : valuePaletteFor(id),
    title: era5 ? l.t("charts.titleEra5", { name }) : name.name,
    source,
    axis: hasAnomaly
      ? ratio
        ? l.t("charts.axisShare", { unit: l.unit(anomalyUnit), base })
        : l.t("charts.axisAgainst", { unit: l.unit(anomalyUnit), base })
      : l.unit(entry.unit),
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
        value: l.t("charts.columnValue"),
        anomaly: hasAnomaly ? l.t("charts.columnAgainst", { base }) : null,
        band: points.some((p) => p.low !== null),
        stations: entry.stations !== undefined,
      },
      comparisons: comparisons.map((c) => c.label),
      rows,
    },
    decadeRows,
  };
}
