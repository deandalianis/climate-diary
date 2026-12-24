// How the compare page, the ranking and the country section write the pipeline's numbers.
import { formatNumber, formatSigned } from "../format";

/** A rate per decade or its bounds: with its sign, to the pipeline's trend decimals. */
export const rate = (value: number, decimals: number) => formatSigned(value, decimals);

/** A share of land: whole percents, a decimal below 1 %, and "under 0.1 %" for less. */
export function percent(share: number): string {
  if (share > 0 && share < 0.0005) return "under 0.1 %";
  return `${formatNumber(share * 100, share > 0 && share < 0.0095 ? 1 : 0)} %`;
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
