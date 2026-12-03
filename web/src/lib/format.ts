/** Formats a measurement value for display. A missing value is shown as a dash; zero is a value. */
export function formatValue(value: number | null, unit: string, digits = 1): string {
  if (value === null || !Number.isFinite(value)) {
    return "–";
  }
  const text = value.toFixed(digits);
  // Rounding a small negative number to zero gives "-0.0"; show it as "0.0".
  return `${Number(text) === 0 ? (0).toFixed(digits) : text} ${unit}`;
}
