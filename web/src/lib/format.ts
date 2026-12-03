/** Formats a measurement value for display. A missing value is shown as a dash; zero is a value. */
export function formatValue(value: number | null, unit: string, digits = 1): string {
  if (value === null || Number.isNaN(value)) {
    return "–";
  }
  return `${value.toFixed(digits)} ${unit}`;
}
