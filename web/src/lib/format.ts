/** A number to `digits` decimals, with a true minus sign; "−0" is shown as "0". */
export function formatNumber(value: number, digits: number): string {
  const text = value.toFixed(digits);
  // Rounding a small negative number to zero gives "-0.0"; show it as "0.0".
  return Number(text) === 0 ? (0).toFixed(digits) : text.replace("-", "−");
}

/** A difference, with its sign: "+0.52", "−0.30", "0.00". */
export function formatSigned(value: number, digits: number): string {
  const text = formatNumber(value, digits);
  return value > 0 && Number(text) !== 0 ? `+${text}` : text;
}

/** Formats a measurement value for display. A missing value is shown as a dash; zero is a value. */
export function formatValue(value: number | null, unit: string, digits = 1): string {
  if (value === null || !Number.isFinite(value)) {
    return "–";
  }
  return `${formatNumber(value, digits)} ${unit}`;
}

/**
 * An anomaly with its unit, or `null` for a missing one. A difference has the
 * measurement's own unit and carries a sign ("+0.52 °C"); a share of the normal does not
 * ("104.2 % of normal").
 */
export function formatAnomaly(
  value: number | null,
  anomalyUnit: string,
  unit: string,
  digits: number,
): string | null {
  if (value === null || !Number.isFinite(value)) return null;
  return anomalyUnit === unit
    ? `${formatSigned(value, digits)} ${anomalyUnit}`
    : formatValue(value, anomalyUnit, digits);
}

/** A measurement's name inside a sentence: its first letter lower, units left as they are. */
export const inSentence = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);
