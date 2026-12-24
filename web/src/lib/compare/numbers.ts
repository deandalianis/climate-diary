// How the compare page, the ranking and the country section write the pipeline's numbers.
import { formatNumber, formatSigned, unitOf } from "../format";
import type { Lang } from "../i18n/lang";

/** A rate per decade or its bounds: with its sign, to the pipeline's trend decimals. */
export const rate = (l: Lang, value: number, decimals: number) => formatSigned(l, value, decimals);

/** The same with its unit. */
export const rateOf = (l: Lang, value: number, unit: string, decimals: number) =>
  l.amount(rate(l, value, decimals), unitOf(l, value, unit, decimals));

/** The ends of a trend's interval. */
export const interval = (l: Lang, low: number, high: number, decimals: number) =>
  l.t("common.range", { low: rate(l, low, decimals), high: rate(l, high, decimals) });

/** A share of land: whole percents, a decimal below 1 %, and "under 0.1 %" for less. */
export function percent(l: Lang, share: number): string {
  if (share > 0 && share < 0.0005) {
    return l.t("common.percentUnder", { share: formatNumber(l, 0.1, 1) });
  }
  const digits = share > 0 && share < 0.0095 ? 1 : 0;
  return l.t("common.percent", { share: formatNumber(l, share * 100, digits) });
}

/** A trend that was given, its three numbers no longer null. */
export interface Given {
  rate: number;
  low: number;
  high: number;
}

export function given(
  trend:
    { rate: number | null; rate_low: number | null; rate_high: number | null } | null | undefined,
): Given | null {
  if (!trend || trend.rate === null || trend.rate_low === null || trend.rate_high === null) {
    return null;
  }
  return { rate: trend.rate, low: trend.rate_low, high: trend.rate_high };
}
