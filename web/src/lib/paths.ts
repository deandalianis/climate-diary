// Site URLs (docs/design/site-shell.md, "URLs"): lower case, ending in a slash.

/** The slug of a country or region code: `GRC` → `grc`. */
export function countrySlug(code: string): string {
  return code.toLowerCase();
}

/** The code of a country slug: `grc` → `GRC`, or `null` when it is not three letters. */
export function codeFromSlug(slug: string): string | null {
  return /^[a-z]{3}$/.test(slug) ? slug.toUpperCase() : null;
}

/** The page of a country or region. */
export function countryPath(code: string): string {
  return `/country/${countrySlug(code)}/`;
}

/** The list of every country and region. */
export const COUNTRIES_PATH = "/countries/";

/** The privacy and cookies page, linked from the footer and the About page. */
export const PRIVACY_PATH = "/privacy/";

/** The map file of a measurement in a data version, as the map fetches it. */
export function mapFilePath(dataVersion: string, measurement: string): string {
  return `/files/${dataVersion}/map/${measurement}.json`;
}

/** The stations and grid boxes behind each value of a measurement's map file. */
export function supportFilePath(dataVersion: string, measurement: string): string {
  return `/files/${dataVersion}/support/${measurement}.json`;
}

/** The GitHub repository of the code (and, later, of the data releases). */
export const REPOSITORY = "https://github.com/deandalianis/climate-diary";

/** The navigation of the site shell, in order. */
export const NAVIGATION: readonly { href: string; label: string }[] = [
  { href: "/", label: "Map" },
  { href: COUNTRIES_PATH, label: "Countries" },
  { href: "/about/", label: "About" },
  { href: "/methodology/", label: "Methodology" },
  { href: "/data/", label: "Data" },
];

/**
 * The `aria-current` of a navigation entry: `page` on its own page, `true` on a page under
 * it (a country under Countries), else nothing.
 */
export function currentOf(href: string, pathname: string): "page" | "true" | undefined {
  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  if (path === href) return "page";
  // A country's page lives under /country/, and belongs to the list at /countries/.
  const under = href === COUNTRIES_PATH ? "/country/" : href;
  return under !== "/" && path.startsWith(under) ? "true" : undefined;
}
