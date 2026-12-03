// What the projections section of a country page shows (docs/design/country-projections.md),
// picked from the country's projections file and formatted. No projected value is computed
// here: they are the pipeline's.
import { chartModel, BASE_PERIOD, type ChartPoint, type TrendLine } from "./charts/model";
import { sourceLabel } from "./country";
import type { DataSet } from "./data/load";
import type { Licence } from "./data/licences";
import type { Projections } from "./data/schema";
import { ERA5 } from "./era5";
import { formatSigned } from "./format";
import { restrictionsOf } from "./stripes/model";

/**
 * The three scenarios the site shows, from left to right (CLIMATEDIARY-43). The other two
 * of the file are in the downloads only.
 */
const SCENARIOS = [
  { id: "ssp126", level: "Low", name: "Low emissions (SSP1-2.6)" },
  { id: "ssp245", level: "Intermediate", name: "Intermediate emissions (SSP2-4.5)" },
  { id: "ssp370", level: "High", name: "High emissions (SSP3-7.0)" },
] as const;
export type ScenarioId = (typeof SCENARIOS)[number]["id"];

/**
 * Where current policies lead, quoted from UNEP: not a value of this site's data, and the
 * one projected number written in its code (docs/research/projections.md, "Scenarios and
 * words").
 */
export const CURRENT_POLICIES = {
  text:
    "Current policies lead to about 2.8 °C of global warming above pre-industrial levels " +
    "this century, between the intermediate and high paths",
  source: "UNEP, Emissions Gap Report 2025",
  href: "https://www.unep.org/en/publications/report/emissions-gap-report-2025",
} as const;

export interface Bar {
  firstYear: number;
  lastYear: number;
  median: number;
  /** The 10th and 90th percentile across models. */
  low: number;
  high: number;
  /** The bar in words, for its tooltip. */
  label: string;
}

export interface Scenario {
  id: ScenarioId;
  level: string;
  name: string;
  bars: Bar[];
}

export interface Observed {
  source: string;
  reanalysis: boolean;
  /** First and last shown year. */
  first: number;
  last: number;
  /** Yearly anomalies from `first` to `last`; `null` for a year not shown. */
  points: ChartPoint[];
  trend: TrendLine | null;
}

export interface Cell {
  median: string;
  range: string;
}

export interface ProjectionsModel {
  country: string;
  axis: string;
  scenarios: Scenario[];
  /** The country's shown mean temperature series, or `null` when the set shows none. */
  observed: Observed | null;
  periods: string[];
  /** A row per period, a cell per scenario, in the order of `scenarios`. */
  rows: { period: string; cells: Cell[] }[];
  /** What moved the values to the baseline, in words. */
  offset: string;
  /** The offset comes from another series than the one drawn. */
  otherOffsetSeries: boolean;
  /** The series drawn is made of stations, which cover only parts of some countries. */
  stationArea: boolean;
  /** False where the licences of the projections file forbid commercial use. */
  commercialUse: boolean;
  /** The terms of the restricted values behind the offset; empty where there are none. */
  restrictions: Licence[];
}

const MEASUREMENT = "temperature.mean";
/** The years CCKP's anomalies are measured from (docs/design/projections.md). */
const CCKP_BASELINE = "1995–2014";

function observedSeries(data: DataSet, code: string): Observed | null {
  const index = data.countries()[code]?.measurements[MEASUREMENT];
  if (index?.status !== "shown") return null;
  const entry = data.series(code)?.measurements[MEASUREMENT];
  const measurement = data.measurements()[MEASUREMENT];
  if (!entry || !measurement) return null;
  const chart = chartModel(MEASUREMENT, entry, measurement, data.manifest.sources);
  if (!chart) return null;
  const shown = chart.points.filter((p) => p.y !== null);
  const first = shown[0]?.year;
  const last = shown.at(-1)?.year;
  if (first === undefined || last === undefined) return null;
  return {
    source: chart.source,
    reanalysis: entry.source === ERA5,
    first,
    last,
    points: chart.points.filter((p) => p.year >= first && p.year <= last),
    trend: chart.trend,
  };
}

function bars(
  document: Projections,
  id: ScenarioId,
  name: string,
  value: (v: number) => string,
): Bar[] {
  const spread = document.scenarios[id];
  return document.periods.map(({ first_year: firstYear, last_year: lastYear }, i) => {
    const median = spread.median[i]!;
    const low = spread.p10[i]!;
    const high = spread.p90[i]!;
    return {
      firstYear,
      lastYear,
      median,
      low,
      high,
      label:
        `${name}, ${firstYear}–${lastYear}: median ${value(median)} ${document.unit}, ` +
        `range across models ${value(low)} to ${value(high)} ${document.unit}`,
    };
  });
}

/** The projections of a country, or `null` when the set has none for it. */
export function projectionsModel(data: DataSet, code: string): ProjectionsModel | null {
  const document = data.projections(code);
  if (!document) return null;
  if (document.code !== code) {
    throw new Error(`projections/${code}.json is of ${document.code}, not ${code}`);
  }
  const measurement = data.measurements()[MEASUREMENT];
  if (!measurement) throw new Error(`projections/${code}.json, but the set has no ${MEASUREMENT}`);
  const digits = measurement.anomaly_decimals ?? measurement.decimals;
  const value = (v: number) => formatSigned(v, digits);
  const { unit } = document;

  const scenarios: Scenario[] = SCENARIOS.map((s) => ({
    ...s,
    bars: bars(document, s.id, s.name, value),
  }));
  const periods = document.periods.map((p) => `${p.first_year}–${p.last_year}`);
  const rows = periods.map((period, i) => ({
    period,
    cells: scenarios.map(({ bars: all }) => {
      const bar = all[i]!;
      return {
        median: `${value(bar.median)} ${unit}`,
        range: `${value(bar.low)} to ${value(bar.high)} ${unit}`,
      };
    }),
  }));

  const observed = observedSeries(data, code);
  const { source, value: shift, years } = document.offset;
  const entry = data.series(code)?.measurements[MEASUREMENT];
  const path = `projections/${code}.json`;
  const listed = data.manifest.files.find((f) => f.path === path);
  if (!listed) throw new Error(`The manifest lacks ${path}`);
  return {
    country: document.name,
    axis: `${unit} compared with ${document.baseline.join("–")}`,
    scenarios,
    observed,
    periods,
    rows,
    offset:
      `The models give changes against ${CCKP_BASELINE}. To compare them with ${BASE_PERIOD}, ` +
      `Climate Diary adds the mean anomaly of ${CCKP_BASELINE} of one series, ` +
      `${sourceLabel(source, data.manifest.sources)}. Here that is ${value(shift)} ${unit}, ` +
      `from ${years} ${years === 1 ? "year" : "years"}.`,
    otherOffsetSeries: observed !== null && entry?.source !== source,
    stationArea: observed !== null && !observed.reanalysis,
    commercialUse: listed.commercial_use,
    restrictions: restrictionsOf(data.manifest, path, source),
  };
}
