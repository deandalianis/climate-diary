// The station and ERA5 comparison as the Methodology page shows it
// (docs/design/published-outputs.md, "`comparison-era5.json`"). Every figure is the
// pipeline's; this only formats them.
import { sourceLabel, trendDigits } from "./country";
import type { DataSet } from "./data/load";
import type { Comparison } from "./data/schema";
import { formatNumber, formatSigned } from "./format";
import type { Forms, Lang } from "./i18n/lang";
import { countryPath } from "./paths";

type Country = Comparison["countries"][number];
type Trend = NonNullable<Country["trend_since_1971"]["era5"]>;

export interface ComparisonRow {
  name: string;
  /** The country's page, or `null` when the set has none for it. */
  href: string | null;
  source: string;
  years: string;
  correlation: string;
  difference: string;
  /** The window of both trends: `1971–2025`. */
  window: string;
  /** A trend with its 95 % interval, or `null` where there is not enough data. */
  station: string | null;
  reanalysis: string | null;
}

export interface ComparisonTable {
  rows: ComparisonRow[];
  unit: string;
  /** The station source every row compares, or `null` when rows differ in it. */
  source: string | null;
  /** The window every row's trends cover, or `null` when rows differ in it. */
  window: string | null;
  firstYear: number;
  /** The countries whose two trends differ, and whether any country has both trends. */
  differing: Forms[];
  bothGiven: boolean;
  credits: string[];
  commercialUse: boolean;
}

const FILE = "comparison-era5.json";
const STATISTIC_DECIMALS = 2; // as the methodology note gives them; the file has 3

/** `null` when the set holds no comparison. */
export function comparisonTable(l: Lang, data: DataSet): ComparisonTable | null {
  const comparison = data.comparison();
  if (!comparison) return null;
  const { sources, files } = data.manifest;
  const measurement = data.measurements()[comparison.measurement];
  const file = files.find((f) => f.path === FILE);
  if (!measurement || !file) {
    throw new Error(`${FILE} compares ${comparison.measurement}, which the set does not list`);
  }
  const window = (end: number | null) =>
    end === null
      ? l.t("comparison.since", { first: comparison.trend_first_year })
      : `${comparison.trend_first_year}–${end}`;

  const rows = comparison.countries.map((country): ComparisonRow => {
    const { station, era5 } = country.trend_since_1971;
    const given = [station, era5].filter((trend) => trend !== null);
    // One precision for the two trends of a row, so they can be set side by side.
    const digits = Math.max(
      measurement.anomaly_decimals ?? measurement.decimals,
      ...given.map((t) =>
        trendDigits({ rate: t.per_decade, rate_low: t.low, rate_high: t.high }, measurement),
      ),
    );
    const text = (t: Trend | null) =>
      t &&
      l.t("comparison.trend", {
        rate: formatSigned(l, t.per_decade, digits),
        low: formatSigned(l, t.low, digits),
        high: formatSigned(l, t.high, digits),
      });
    const all = country.all_years;
    return {
      name: l.place(country.code, country.name).name,
      href: data.series(country.code) ? l.path(countryPath(country.code)) : null,
      source: sourceLabel(l, country.station_source, sources),
      years: l.t("comparison.years", {
        years: all.years,
        first: all.first_year,
        last: all.last_year,
      }),
      correlation:
        all.correlation === null ? "–" : formatNumber(l, all.correlation, STATISTIC_DECIMALS),
      difference: formatNumber(l, all.rms_difference, STATISTIC_DECIMALS),
      window: window(country.trend_end_year),
      station: text(station),
      reanalysis: text(era5),
    };
  });

  const windows = new Set(rows.map((row) => row.window));
  const compared = new Set(rows.map((row) => row.source));
  return {
    rows,
    unit: l.unit(comparison.unit),
    source: compared.size === 1 ? rows[0]!.source : null,
    window: windows.size === 1 ? rows[0]!.window : null,
    firstYear: comparison.trend_first_year,
    differing: comparison.countries
      .filter((c) => c.trends_differ)
      .map((c) => l.place(c.code, c.name)),
    bothGiven: comparison.countries.some((c) => c.trends_differ !== null),
    // Each a sentence of its own, since a credit may hold semicolons.
    credits: file.sources.flatMap((id) => {
      const credit = sources.find((s) => s.id === id)?.credit;
      return credit ? [credit.endsWith(".") ? credit : `${credit}.`] : [];
    }),
    commercialUse: file.commercial_use,
  };
}
