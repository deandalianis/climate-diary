// The address of a comparison (docs/design/lifetime.md, "Where it sits"):
// `/lifetime/#country=grc&born=1980`. It follows the #, so a birth year stays in the
// browser: it reaches neither the host nor analytics.
import { LIFETIME_PATH, codeFromSlug, countrySlug } from "../paths";
import { parseYear } from "../years";

/** The birth years the page takes. */
export interface BirthYears {
  first: number;
  last: number;
}

export interface Choice {
  /** A code (`GRC`), or null where none is chosen. */
  code: string | null;
  /** The birth year as typed. */
  born: string;
}

/** A typed birth year, or null where it is not a year the page takes. */
export function birthYear(text: string, allowed: BirthYears): number | null {
  const year = parseYear(text);
  return year !== null && year >= allowed.first && year <= allowed.last ? year : null;
}

/** The choice in the part of an address after `#`, or null where it holds none. */
export function readChoice(hash: string): Choice | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const country = params.get("country");
  const born = params.get("born");
  if (country === null && born === null) return null;
  return { code: codeFromSlug(country?.toLowerCase() ?? ""), born: born?.trim() ?? "" };
}

/** `#country=grc&born=1980`; without a birth year, the country alone. */
export function writeChoice(code: string, born?: number): string {
  const country = `#country=${countrySlug(code)}`;
  return born === undefined ? country : `${country}&born=${born}`;
}

/** The page with a country filled in. */
export function lifetimePath(code: string): string {
  return LIFETIME_PATH + writeChoice(code);
}
