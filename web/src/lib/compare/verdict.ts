// The words for a country's trend against its region's or the world's (docs/design/compare.md,
// "A country's trend beside its region's and the world's"): the pipeline gives the result,
// and the signs of both rates choose the verb.
import { isTemperature } from "../charts/groups";
import { VERDICTS, type Result } from "./messages";

/** The sentence and the short form of a result. */
export function verdict(
  measurement: string,
  comparison: {
    result: Result;
    rate?: number | null | undefined;
    other_rate?: number | null | undefined;
  },
): { short: string; sentence: (country: string, other: string) => string } {
  const { result, rate, other_rate: other } = comparison;
  if (result !== "higher" && result !== "lower") return VERDICTS[result];
  if (rate == null || other == null) throw new Error(`A ${result} trend without both rates`);
  const words = isTemperature(measurement) ? VERDICTS.temperature : VERDICTS.other;
  if (rate > 0 && other > 0) return words.rose[result];
  if (rate < 0 && other < 0) return words.fell[result];
  return VERDICTS.mixed[result];
}
