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

/** The map file of a measurement in a data version, as the map fetches it. */
export function mapFilePath(dataVersion: string, measurement: string): string {
  return `/files/${dataVersion}/map/${measurement}.json`;
}

/** The GitHub repository the code and the data releases live in. */
export const REPOSITORY = "https://github.com/deandalianis/climate-diary";

/** The release page of a data version. */
export function releaseUrl(dataVersion: string): string {
  return `${REPOSITORY}/releases/tag/data-${dataVersion}`;
}

/** A release asset of a data version. */
export function releaseAssetUrl(dataVersion: string, name: string): string {
  return `${REPOSITORY}/releases/download/data-${dataVersion}/${name}`;
}

/** The navigation of the site shell, in order. */
export const NAVIGATION: readonly { href: string; label: string }[] = [
  { href: "/", label: "Map" },
  { href: "/country/", label: "Countries" },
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
  return href !== "/" && path.startsWith(href) ? "true" : undefined;
}
