// The address of a comparison (docs/design/lifetime.md, "Where it sits"):
// `/lifetime/#country=grc&born=1980`. It follows the #, so a birth year stays in the
// browser: it reaches neither the host nor analytics. So does a town: `&town=264371`.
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
  /** The GeoNames ID of a town, or null where the address names none (or no number). */
  town: number | null;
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
  const town = params.get("town")?.trim() ?? "";
  return {
    code: codeFromSlug(country?.toLowerCase() ?? ""),
    town: /^[1-9]\d{0,9}$/.test(town) ? Number(town) : null,
    born: born?.trim() ?? "",
  };
}

/** `#country=grc&town=264371&born=1980`, with a town and a birth year where they are given. */
export function writeChoice(code: string, born?: number, town?: number): string {
  const country = `#country=${countrySlug(code)}`;
  const place = town === undefined ? country : `${country}&town=${town}`;
  return born === undefined ? place : `${place}&born=${born}`;
}

/** The page with a country filled in. */
export function lifetimePath(code: string): string {
  return LIFETIME_PATH + writeChoice(code);
}
