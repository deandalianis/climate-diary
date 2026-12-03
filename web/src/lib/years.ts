// Years are plain integers, never Date objects: `new Date("2020")` is midnight UTC on
// 1 January, which is 31 December 2019 for a visitor west of Greenwich (review F6).

/** A year from text such as a URL parameter: four digits and nothing else, else `null`. */
export function parseYear(text: string | null | undefined): number | null {
  if (text == null) return null;
  const trimmed = text.trim();
  return /^\d{4}$/.test(trimmed) ? Number(trimmed) : null;
}

/** The year of entry `index` of a series array that starts at `firstYear`. */
export function yearAt(firstYear: number, index: number): number {
  return firstYear + index;
}

/** The years an array of `length` entries starting at `firstYear` covers. */
export function yearsFrom(firstYear: number, length: number): number[] {
  return Array.from({ length }, (_, i) => firstYear + i);
}

/** The value of `year` in a series array starting at `firstYear`; `null` outside it. */
export function valueIn<T>(
  values: readonly (T | null)[],
  firstYear: number,
  year: number,
): T | null {
  const index = year - firstYear;
  return Number.isInteger(index) && index >= 0 && index < values.length
    ? (values[index] ?? null)
    : null;
}

/** Keeps `year` within `first`..`last`. */
export function clampYear(year: number, first: number, last: number): number {
  return Math.min(Math.max(year, first), last);
}

/**
 * The day of a UTC timestamp such as the manifest's `generated_at`
 * (`2026-12-03T11:04:17Z` → `2026-12-03`), read from the text, not through local time.
 */
export function utcDay(timestamp: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})T/.exec(timestamp);
  if (!match?.[1]) throw new Error(`Not a UTC timestamp: ${timestamp}`);
  return match[1];
}
