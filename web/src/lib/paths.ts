// Site URLs (docs/design/site-shell.md, "URLs"): lower case, ending in a slash. Those of
// pages are the English ones; `l.path()` gives a language's.
import { DEFAULT_LOCALE, type Locale, type MessageKey } from "./i18n/lang";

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

/** The social preview image of a country or region (docs/design/structured-data.md). */
export function countryImagePath(locale: Locale, code: string): string {
  return `${imageFolder(locale)}/country/${countrySlug(code)}.png`;
}

/** The preview image of every other page. */
export function siteImagePath(locale: Locale): string {
  return `${imageFolder(locale)}/site.png`;
}

/** The images have words, so each language has its own; the English ones keep their place. */
const imageFolder = (locale: Locale) => (locale === DEFAULT_LOCALE ? "/og" : `/og/${locale}`);

/** The data page. */
export const DATA_PATH = "/data/";

/**
 * The stable URL of a release asset: it redirects to the asset of the version the site is
 * built from (docs/design/data-downloads.md, "URLs").
 */
export function latestAssetPath(name: string): string {
  return `${DATA_PATH}latest/${name}`;
}

/**
 * The CSV of the series a country or region page shows. One that holds restricted values
 * says so in its name, as the restricted tables do (docs/design/data-downloads.md).
 */
export function countryCsvPath(code: string, restricted = false): string {
  return `${DATA_PATH}latest/country/${countrySlug(code)}${restricted ? "-restricted" : ""}.csv`;
}

/** The page of a glacier, by its WGMS number, which no new version renames. */
export function glacierPath(id: number): string {
  return `/glacier/${id}/`;
}

/** The list of every country and region. */
export const COUNTRIES_PATH = "/countries/";

/** Weather in your lifetime, where the set has comparisons (docs/design/lifetime.md). */
export const LIFETIME_PATH = "/lifetime/";

/** What the lifetime page fetches for a country. */
export function lifetimeFilePath(dataVersion: string, code: string): string {
  return `/files/${dataVersion}/lifetime/${countrySlug(code)}.json`;
}

/** The compare page and the ranking, where the set has them (docs/design/compare.md). */
export const COMPARE_PATH = "/compare/";
export const RANKING_PATH = "/ranking/";

/** What the compare page fetches for a country, a region or the world. */
export function compareFilePath(dataVersion: string, code: string): string {
  return `/files/${dataVersion}/compare/${countrySlug(code)}.json`;
}

/** The towns of a country, which a reader of the lifetime page chooses from. */
export function townsPath(dataVersion: string, code: string): string {
  return `/files/${dataVersion}/towns/${code}.json`;
}

/** The weather stations for the towns of one part of a country. */
export function townStationsPath(dataVersion: string, code: string, part: number): string {
  return `/files/${dataVersion}/town-stations/${code}/${part}.json`;
}

/** How to ask an AI assistant about the data (docs/design/use-with-ai.md). */
export const USE_WITH_AI_PATH = "/use-with-ai/";

/** The privacy and cookies page, linked from the footer and the About page. */
export const PRIVACY_PATH = "/privacy/";

/** The contact form and the page it returns to, in builds that have it (contact.md). */
export const CONTACT_PATH = "/contact/";
export const CONTACT_SENT_PATH = `${CONTACT_PATH}sent/`;

/**
 * Where the files the local MCP server reads are served, each under its path in the set
 * (docs/design/mcp.md, "What must be served").
 */
export function setFilesBase(dataVersion: string): string {
  return `/files/${dataVersion}/set/`;
}

/** The map file of a measurement in a data version, as the map fetches it. */
export function mapFilePath(dataVersion: string, measurement: string): string {
  return `/files/${dataVersion}/map/${measurement}.json`;
}

/** The stations and grid boxes behind each value of a measurement's map file. */
export function supportFilePath(dataVersion: string, measurement: string): string {
  return `/files/${dataVersion}/support/${measurement}.json`;
}

/** The stations of a country (docs/design/stations.md). */
export function stationsPath(dataVersion: string, code: string): string {
  return `/files/${dataVersion}/stations/${code}.json`;
}

/** The values of a country's stations for the run of years starting in `firstYear`. */
export function stationValuesPath(
  dataVersion: string,
  code: string,
  measurement: string,
  firstYear: number,
): string {
  return `/files/${dataVersion}/stations/${code}/${measurement}/${firstYear}.json`;
}

/** How many stations of every country have a value of a measurement in each year. */
export function stationCountsPath(dataVersion: string, measurement: string): string {
  return `/files/${dataVersion}/station-counts/${measurement}.json`;
}

/**
 * What a country page's script fetches to redraw the page against another reference period
 * (lib/reference-page.ts).
 */
export function pageFilePath(dataVersion: string, code: string): string {
  return `/files/${dataVersion}/page/${countrySlug(code)}.json`;
}

/** The words a country page fetches for its scripts (lib/i18n/server.ts, `laterWords`). */
export function laterWordsPath(dataVersion: string, locale: string, hash: string): string {
  return `/files/${dataVersion}/words/${locale}.${hash}.json`;
}

/** The warming stripes image of a country or region; the path carries no data version. */
export function stripesPath(code: string, format: "svg" | "png"): string {
  return `/stripes/${countrySlug(code)}.${format}`;
}

/** The locator globe of a country page (docs/design/country-pages.md, "The top"). */
export function locatorPath(code: string): string {
  return `/locator/${countrySlug(code)}.svg`;
}

/** The night globe of the band at the top of the content pages (visual-design.md). */
export const BAND_GLOBE_PATH = "/night-globe.svg";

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

interface NavigationEntry {
  href: string;
  label: MessageKey;
}

/** The navigation of the site shell, in order, with the pages every set has. */
export const NAVIGATION: readonly NavigationEntry[] = [
  { href: "/", label: "shell.map" },
  { href: COUNTRIES_PATH, label: "shell.countries" },
  { href: "/methodology/", label: "shell.methodology" },
  { href: DATA_PATH, label: "shell.data" },
  { href: USE_WITH_AI_PATH, label: "shell.ai" },
  { href: "/about/", label: "shell.about" },
];

/** The navigation with the pages only some sets have after Countries, where this one does. */
export function navigation(lifetime: boolean, compare = false): readonly NavigationEntry[] {
  if (!lifetime && !compare) return NAVIGATION;
  const more: NavigationEntry[] = [
    ...(compare ? [{ href: COMPARE_PATH, label: "shell.compare" } as const] : []),
    ...(lifetime ? [{ href: LIFETIME_PATH, label: "shell.lifetime" } as const] : []),
  ];
  return NAVIGATION.flatMap((entry) =>
    entry.href === COUNTRIES_PATH ? [entry, ...more] : [entry],
  );
}

/**
 * The `aria-current` of a navigation entry: `page` on its own page, `true` on a page under
 * it (a country under Countries), else nothing. Both are English addresses.
 */
export function currentOf(href: string, pathname: string): "page" | "true" | undefined {
  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  if (path === href) return "page";
  // The ranking is reached from the compare page, and belongs to it.
  if (href === COMPARE_PATH && path === RANKING_PATH) return "true";
  // A country's page lives under /country/ and a glacier's under /glacier/: both belong to
  // the list at /countries/.
  const under = href === COUNTRIES_PATH ? ["/country/", "/glacier/"] : [href];
  return href !== "/" && under.some((u) => path.startsWith(u)) ? "true" : undefined;
}
