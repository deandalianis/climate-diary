// The words for a country's trend against its region's or the world's (docs/design/compare.md,
// "A country's trend beside its region's and the world's"): the pipeline gives the result,
// and the signs of both rates choose the verb.
import { isTemperature } from "../charts/groups";
import type { Compare } from "../data/schema";
import type { MessageKey } from "../i18n/lang";

type Comparison = NonNullable<Compare["measurements"][string]["comparisons"]>[number];
export type Result = Comparison["result"];

/** A sentence with the country as `a` and what it is compared with as `b`, and a short form. */
export interface Verdict {
  short: MessageKey;
  sentence: MessageKey;
}

const words = (short: MessageKey, sentence: MessageKey): Verdict => ({ short, sentence });

/** By direction of both rates and of their difference; `mixed` where one rose and one did not. */
const VERDICTS = {
  temperature: {
    rose: {
      higher: words("compared.warmedFaster", "compared.warmedFasterThan"),
      lower: words("compared.warmedSlower", "compared.warmedSlowerThan"),
    },
    fell: {
      higher: words("compared.cooledSlower", "compared.cooledSlowerThan"),
      lower: words("compared.cooledFaster", "compared.cooledFasterThan"),
    },
  },
  other: {
    rose: {
      higher: words("compared.roseMore", "compared.roseMoreThan"),
      lower: words("compared.roseLess", "compared.roseLessThan"),
    },
    fell: {
      higher: words("compared.fellLess", "compared.fellLessThan"),
      lower: words("compared.fellMore", "compared.fellMoreThan"),
    },
  },
  mixed: {
    higher: words("compared.higher", "compared.higherThan"),
    lower: words("compared.lower", "compared.lowerThan"),
  },
  unclear: words("compared.unclear", "compared.unclearFrom"),
  alone: words("compared.alone", "compared.aloneIn"),
  no_series: words("compared.noSeries", "compared.noSeriesOf"),
  no_trend: words("compared.noTrend", "compared.noTrendWith"),
} as const;

/** The messages of a result. */
export function verdict(
  measurement: string,
  comparison: {
    result: Result;
    rate?: number | null | undefined;
    other_rate?: number | null | undefined;
  },
): Verdict {
  const { result, rate, other_rate: other } = comparison;
  if (result !== "higher" && result !== "lower") return VERDICTS[result];
  if (rate == null || other == null) throw new Error(`A ${result} trend without both rates`);
  const verdicts = isTemperature(measurement) ? VERDICTS.temperature : VERDICTS.other;
  if (rate > 0 && other > 0) return verdicts.rose[result];
  if (rate < 0 && other < 0) return verdicts.fell[result];
  return VERDICTS.mixed[result];
}
