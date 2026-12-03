// The search of countries by name or code: the Countries list
// (docs/design/country-pages.md, "The list") and Find a country in the header
// (docs/design/site-shell.md, "Find a country"). Pure, so it runs in the browser and in
// tests.

/** Text as the search compares it: no accents, lower case. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Whether a query matches a country: any part of its name, or the start of its code. */
export function matchesSearch(name: string, code: string, query: string): boolean {
  const wanted = fold(query.trim());
  return fold(name).includes(wanted) || fold(code).startsWith(wanted);
}

export interface Place {
  code: string;
  name: string;
}

/** How close a match is, the closest lowest. */
function rank(place: Place, wanted: string): number {
  if (fold(place.code) === wanted) return 0;
  const name = fold(place.name);
  if (name.startsWith(wanted)) return 1;
  return name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(wanted)) ? 2 : 3;
}

/**
 * The places that match a query, the best first: a code typed in full, then names that
 * start with it, then names with a word that does, then the rest. Equals keep the order
 * of the list.
 */
export function searchCountries<T extends Place>(places: readonly T[], query: string): T[] {
  const wanted = fold(query.trim());
  const found = places.filter((place) => matchesSearch(place.name, place.code, query));
  if (wanted === "") return found;
  return found.sort((a, b) => rank(a, wanted) - rank(b, wanted));
}

/** How many a search found, as both searches say it. */
export function matchCount(found: number): string {
  return found === 0 ? "Nothing matches." : `${found} ${found === 1 ? "match" : "matches"}.`;
}

/** The names and codes as a page carries them for the header's search. */
export function encodeCountries(places: readonly Place[]): string {
  return places.map(({ code, name }) => `${code} ${name}`).join("|");
}

export function decodeCountries(text: string): Place[] {
  if (text === "") return [];
  return text.split("|").map((entry) => {
    const space = entry.indexOf(" ");
    return { code: entry.slice(0, space), name: entry.slice(space + 1) };
  });
}

/**
 * The option an arrow key moves to in a list of `count`, going round at the ends; `-1` is
 * no option, and the answer for an empty list.
 */
export function stepOption(active: number, step: 1 | -1, count: number): number {
  if (count === 0) return -1;
  if (active < 0) return step === 1 ? 0 : count - 1;
  return (active + step + count) % count;
}

/** Inputs that take no typed text, so a shortcut key is free to use while one has focus. */
const NOT_TYPED = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

/** Whether a key pressed in this element is typing, which a shortcut must leave alone. */
export function takesTyping(
  element: { tagName: string; type?: string; isContentEditable?: boolean } | null,
): boolean {
  if (!element) return false;
  if (element.isContentEditable) return true;
  if (element.tagName === "INPUT") return !NOT_TYPED.has(element.type ?? "text");
  return element.tagName === "TEXTAREA" || element.tagName === "SELECT";
}

/**
 * The event Find a country sends on `document` when a visitor chooses a result
 * (docs/design/site-shell.md, "Find a country"). A page that shows the country itself, as
 * the home page's globe can, calls `preventDefault()`; otherwise the country's page opens.
 */
export const FIND_COUNTRY_EVENT = "climate-diary:find-country";

/** The event's detail: the country or region chosen. */
export type FindCountryDetail = Place;

declare global {
  interface DocumentEventMap {
    "climate-diary:find-country": CustomEvent<FindCountryDetail>;
  }
}
