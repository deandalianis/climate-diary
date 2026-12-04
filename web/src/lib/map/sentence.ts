// The year's sentence in the map's panel (docs/design/visual-design.md, "Desktop"):
// "2025: 89 of 92 countries with data were warmer than their 1991–2020 normal." The
// numbers are counted at build time from the map file, so the sentence only rearranges
// published values; the page's script picks the year's pair and words it.
import type { MapEntry } from "./describe";
import { paletteFor, PERCENT_OF_NORMAL } from "./colour";
import { DEFAULT_PERIOD, periodLabel, type Period } from "../reference";

/** Each year's count of countries with an anomaly, and of those above the normal. */
export interface YearCounts {
  /** The year of the first pair. */
  first: number;
  /** `[with an anomaly, above the normal]` for each year from `first`. */
  counts: [number, number][];
  /** What "above the normal" means for the measurement. */
  word: "warmer" | "colder" | "wetter";
}

/** A map file's parts the counts need. */
interface CountedMap {
  anomaly_unit: string | null;
  first_year: number | null;
  last_year: number | null;
  countries: Readonly<Record<string, MapEntry>>;
}

const WORDS = { warmer: "warmer", colder: "colder", wetter: "wetter" } as const;

/**
 * The counts of a measurement's map file, or null for one without anomalies, which has no
 * sentence. Above the normal is an anomaly over 0, or over 100 for a share of the normal.
 */
export function yearCounts(measurement: string, map: CountedMap): YearCounts | null {
  const { anomaly_unit: unit, first_year: first, last_year: last } = map;
  if (unit === null || first === null || last === null) return null;
  const normal = unit === PERCENT_OF_NORMAL ? 100 : 0;
  const counts: [number, number][] = [];
  for (let year = first; year <= last; year++) {
    let shown = 0;
    let above = 0;
    for (const entry of Object.values(map.countries)) {
      const anomaly = entry.anomaly[year - first];
      if (typeof anomaly !== "number") continue;
      shown++;
      if (anomaly > normal) above++;
    }
    counts.push([shown, above]);
  }
  return { first, counts, word: WORDS[paletteFor(measurement)] };
}

/** The sentence of a year, or null where the year has no country with an anomaly. */
export function yearSentence(
  counts: YearCounts | null | undefined,
  year: number,
  period: Period = DEFAULT_PERIOD,
): string | null {
  const pair = counts?.counts[year - counts.first];
  if (!counts || !pair || pair[0] === 0) return null;
  const [shown, above] = pair;
  const countries = shown === 1 ? "country" : "countries";
  const [verb, their] = shown === 1 ? ["was", "its"] : ["were", "their"];
  return `${year}: ${above} of ${shown} ${countries} with data ${verb} ${counts.word} than ${their} ${periodLabel(period)} normal.`;
}
