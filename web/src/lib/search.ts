// The search of the country list (docs/design/country-pages.md, "The list"). Pure, so it
// runs in the browser and in tests.

/** Text as the search compares it: no accents, lower case. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Whether a query matches a country: any part of its name, or the start of its code. */
export function matchesSearch(name: string, code: string, query: string): boolean {
  const wanted = fold(query.trim());
  return fold(name).includes(wanted) || fold(code).startsWith(wanted);
}
