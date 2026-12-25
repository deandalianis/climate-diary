// Page titles and descriptions, sitemap and robots.txt (docs/design/seo.md). Words and
// counts are put together here; every climate number is the pipeline's.
import type { CountryPage } from "./country";
import { DEFAULT_LOCALE, localePath, type Lang, type Locale } from "./i18n/lang";
import { spanText } from "./years";
import type { DataSet } from "./data/load";
import { isEmissions } from "./emissions";
import { isFires } from "./fires";
import { glacierEntries, type GlacierModel } from "./glaciers/model";
import { mapStateOptions } from "./data/site";
import { hasCompare, hasRanking } from "./compare/page";
import { hasLifetime } from "./lifetime/page";
import {
  CONTACT_PATH,
  navigation,
  PRIVACY_PATH,
  RANKING_PATH,
  countryPath,
  glacierPath,
} from "./paths";

export const SITE_NAME = "Climate Diary";

export interface PageText {
  /** The page's own title; `documentTitle` adds the site name where it fits. */
  title: string;
  description: string;
}

/** Search results cut a longer title. */
export const TITLE_LENGTH = 60;

/** A page's `<title>`: its own title, and the site name where both fit a search result. */
export function documentTitle(title: string): string {
  const full = `${title} · ${SITE_NAME}`;
  return full.length <= TITLE_LENGTH ? full : title;
}

export function homeMeta(l: Lang, data: DataSet): PageText {
  const { spans, defaultMeasurement } = mapStateOptions(data);
  const { first, last } = spans[defaultMeasurement]!;
  const published = data.measurements()[defaultMeasurement]!.name;
  return {
    title: l.t("meta.homeTitle", { first, last }),
    description: l.t("meta.homeDescription", {
      first,
      last,
      name: l.measurement(defaultMeasurement, published),
      more: Object.keys(spans).filter((id) => !isEmissions(id) && !isFires(id)).length - 1,
    }),
  };
}

export function countriesMeta(l: Lang, data: DataSet): PageText {
  const all = Object.values(data.countries());
  const countries = all.filter((c) => c.kind === "country").length;
  return {
    title: l.t("meta.countriesTitle"),
    description: l.t("meta.countriesDescription", {
      countries,
      regions: all.length - countries,
    }),
  };
}

export function dataMeta(l: Lang, data: DataSet): PageText {
  const { data_version: version, sources } = data.manifest;
  return {
    title: l.t("meta.dataTitle"),
    description: l.t("meta.dataDescription", { version, sources: sources.length }),
  };
}

export function countryMeta(l: Lang, page: CountryPage): PageText {
  const { name: place, temperature, years } = page;
  const subjectOf = (...parts: (string | null)[]) => parts.filter(Boolean).join(", ");
  if (temperature) {
    const span = temperature.years ? spanText(temperature.years) : null;
    // The methodology has every number from the reanalysis say so ("ERA5 reanalysis").
    const model = temperature.reanalysis ? l.t("meta.era5") : null;
    // The words people search for; a very long name leaves no room for the years.
    const short = l.t("meta.countryTitleShort", { place });
    const full = span ? l.t("meta.countryTitle", { place, span }) : short;
    return {
      title: full.length <= TITLE_LENGTH ? full : short,
      description: l.t("meta.countryDescription", {
        subject: subjectOf(place.name, model, span),
        sentence: temperature.sentence,
        source: temperature.source,
      }),
    };
  }
  if (!page.hasData && page.hasSeries) {
    return {
      title: l.t("meta.emissionsTitle", { place }),
      description: l.t("meta.emissionsDescription", { place }),
    };
  }
  if (!page.hasData) {
    return {
      title: l.t("meta.emptyTitle", { place }),
      description: l.t("meta.emptyDescription", { place }),
    };
  }
  const span = years ? spanText(years) : null;
  return {
    title: l.t("meta.recordsTitle", { place, span: span ?? "" }).trim(),
    description: l.t("meta.recordsDescription", {
      subject: subjectOf(place.name, span),
      names: page.latest
        .filter((row) => !isEmissions(row.id))
        .map((row) => row.name)
        .join(", "),
    }),
  };
}

/** A glacier's title and description; its name is one of a kind in its country. */
export function glacierMeta(l: Lang, { glacier, country, measured }: GlacierModel): PageText {
  const names = { name: glacier.name, place: country };
  const full = l.t("glacier.title", names);
  return {
    title: full.length <= TITLE_LENGTH ? full : l.t("glacier.shortTitle", names),
    description: l.t("glacier.description", {
      ...names,
      span: spanText(measured),
      years: glacier.years,
    }),
  };
}

/**
 * The English address of every page of the site, as a path; `localePath` gives the others. The contact page is there only with its
 * form; the page that says a message was sent is no page to find.
 */
export function pagePaths(data: DataSet, { contactForm = false } = {}): string[] {
  return [
    ...navigation(hasLifetime(data), hasCompare(data)).map((n) => n.href),
    ...(hasRanking(data) ? [RANKING_PATH] : []),
    PRIVACY_PATH,
    ...(contactForm ? [CONTACT_PATH] : []),
    ...Object.keys(data.countries()).map(countryPath),
    ...glacierEntries(data).map(({ glacier }) => glacierPath(glacier.id)),
  ];
}

/** The day a data version names, `2026.12.02.1` → `2026-12-02`: its newest source file. */
export function dataChangedOn(dataVersion: string): string {
  const match = /^(\d{4})\.(\d{2})\.(\d{2})(\.\d+)?$/.exec(dataVersion);
  if (!match) throw new Error(`Data version ${dataVersion} does not start with a date`);
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/** The address of a page in each language, and the one for a reader of none of them. */
export function alternates(
  path: string,
  site: URL,
  locales: readonly Locale[],
): { hreflang: string; href: string }[] {
  const href = (locale: Locale) => new URL(localePath(locale, path), site).href;
  return [
    ...locales.map((locale) => ({ hreflang: locale, href: href(locale) })),
    { hreflang: "x-default", href: href(DEFAULT_LOCALE) },
  ];
}

/** The sitemap of English paths in every language; no path has a character XML escapes. */
export function sitemapXml(
  paths: readonly string[],
  site: URL,
  changed: string,
  locales: readonly Locale[],
): string {
  const urls = paths.flatMap((path) => {
    const links = alternates(path, site, locales)
      .map(
        ({ hreflang, href }) =>
          `<xhtml:link rel="alternate" hreflang="${hreflang}" href="${href}"/>`,
      )
      .join("");
    return locales.map(
      (locale) =>
        `<url><loc>${new URL(localePath(locale, path), site).href}</loc>` +
        `<lastmod>${changed}</lastmod>${links}</url>`,
    );
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ' +
      'xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}

export function robotsTxt(site: URL): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${new URL("/sitemap.xml", site).href}\n`;
}

/** The site's address, from `site` in astro.config.mjs. */
export function siteUrl(site: URL | undefined): URL {
  if (!site) throw new Error("astro.config.mjs sets no site address");
  return site;
}
