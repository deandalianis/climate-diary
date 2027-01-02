// The examples of the "Use with AI" page (docs/design/use-with-ai.md): questions an assistant
// can answer, with the answers of the data set the page is built from.
import { comparedSection } from "./compare/section";
import { sourceLabel, trendText } from "./country";
import type { DataSet } from "./data/load";
import { formatValue } from "./format";
import type { Lang } from "./i18n/lang";

const MEASUREMENT = "temperature.mean";
/** The reanalysis every place is compared in (docs/design/compare.md). */
const ERA5 = "cckp_era5";
/** The country of the examples. */
export const EXAMPLE_COUNTRY = "GRC";

export interface Example {
  question: string;
  answer: string;
}

export interface Examples {
  items: Example[];
  /** Where the numbers of the country are from, and those of the comparison. */
  source: string;
  sourceWorld: string | null;
  projections: boolean;
}

/** The examples, or `null` where the set has no mean temperature of the country. */
export function examples(l: Lang, data: DataSet): Examples | null {
  const code = EXAMPLE_COUNTRY;
  const entry = data.series(code)?.measurements[MEASUREMENT];
  const measurement = data.measurements()[MEASUREMENT];
  if (!entry || entry.status !== "shown" || !measurement) return null;
  const place = l.place(code, data.countries()[code]?.name);
  const items: Example[] = [
    {
      question: l.t("ai.askTrend", { place }),
      answer: trendText(l, MEASUREMENT, entry, measurement),
    },
  ];

  // The world comes last of what a country is compared with.
  const world = comparedSection(l, data, code)?.temperature?.sentences.at(-1);
  if (world) items.push({ question: l.t("ai.askWorld", { place }), answer: world });

  // By the difference from the normal, as the server picks it (docs/design/mcp.md).
  const years = (entry.anomaly ?? []).flatMap((anomaly, i) =>
    anomaly === null ? [] : [{ year: entry.first_year + i, anomaly, value: entry.value[i] }],
  );
  const most = Math.max(...years.map(({ anomaly }) => anomaly));
  const warmest = years.filter(({ anomaly }) => anomaly === most);
  const value = warmest[0]?.value;
  if (value != null) {
    items.push({
      question: l.t("ai.askWarmest", { place }),
      answer: l.t("ai.warmest", {
        first: years[0]!.year,
        last: years.at(-1)!.year,
        count: warmest.length,
        years: l.list(warmest.map(({ year }) => `${year}`)),
        value: formatValue(l, value, entry.unit, measurement.decimals),
      }),
    });
  }
  const { sources } = data.manifest;
  return {
    items,
    source: sourceLabel(l, entry.source, sources),
    sourceWorld: world ? sourceLabel(l, ERA5, sources) : null,
    projections: data.projections(code) !== null,
  };
}
