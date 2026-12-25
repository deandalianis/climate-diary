import type { Lang } from "./i18n/lang";

/** A number to `digits` decimals, with a true minus sign; "−0" is shown as "0". */
export function formatNumber(l: Lang, value: number, digits: number): string {
  const text = value.toFixed(digits);
  // Rounding a small negative number to zero gives "-0.0"; show it as "0.0".
  return l.decimal(Number(text) === 0 ? (0).toFixed(digits) : text.replace("-", "−"));
}

/** A difference, with its sign: "+0.52", "−0.30", "0.00". */
export function formatSigned(l: Lang, value: number, digits: number): string {
  const text = formatNumber(l, value, digits);
  return value > 0 && Number(value.toFixed(digits)) !== 0 ? `+${text}` : text;
}

/** A unit in the number that suits a value as it is shown: "0,05 jour", "2 jours". */
export function unitOf(l: Lang, value: number, unit: string, digits: number): string {
  return l.unit(unit, Number(value.toFixed(digits)));
}

/** The unit of a share of a country's land. */
export const SHARE_OF_LAND = "% of land";

/**
 * A value as a number without its unit. A share of the land is published to a millionth, so
 * that a burned pixel of a large country is not 0; it is shown to two decimals, and as
 * "< 0.01" where they would make it 0.
 */
export function formatAmount(l: Lang, value: number, unit: string, digits: number): string {
  if (unit !== SHARE_OF_LAND) return formatNumber(l, value, digits);
  if (value === 0) return formatNumber(l, 0, 0);
  return value < 0.01 ? `< ${formatNumber(l, 0.01, 2)}` : formatNumber(l, value, 2);
}

/** Formats a measurement value for display. A missing value is shown as a dash; zero is a value. */
export function formatValue(l: Lang, value: number | null, unit: string, digits = 1): string {
  if (value === null || !Number.isFinite(value)) {
    return "–";
  }
  return l.amount(formatAmount(l, value, unit, digits), unitOf(l, value, unit, digits));
}

/**
 * An anomaly with its unit, or `null` for a missing one. A difference has the
 * measurement's own unit and carries a sign ("+0.52 °C"); a share of the normal does not
 * ("104.2 % of normal").
 */
export function formatAnomaly(
  l: Lang,
  value: number | null,
  anomalyUnit: string,
  unit: string,
  digits: number,
): string | null {
  if (value === null || !Number.isFinite(value)) return null;
  return anomalyUnit === unit
    ? l.amount(formatSigned(l, value, digits), unitOf(l, value, anomalyUnit, digits))
    : formatValue(l, value, anomalyUnit, digits);
}
