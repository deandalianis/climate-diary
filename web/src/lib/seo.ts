// Page titles and descriptions, sitemap and robots.txt (docs/design/seo.md). Words and
// counts are put together here; every climate number is the pipeline's.
import type { CountryPage } from "./country";
import type { DataSet } from "./data/load";
import { isEmissions } from "./emissions";
import { glacierEntries, type GlacierModel } from "./glaciers/model";
import { GLACIER } from "./glaciers/messages";
import { mapStateOptions, sortedCountries } from "./data/site";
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

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function homeMeta(data: DataSet): PageText {
  const { spans, defaultMeasurement } = mapStateOptions(data);
  const span = spans[defaultMeasurement]!;
  const name = data.measurements()[defaultMeasurement]!.name.toLowerCase();
  const more = Object.keys(spans).filter((id) => !isEmissions(id)).length - 1;
  const others = more > 0 ? ` and ${count(more, "more measurement", "more measurements")}` : "";
  return {
    title: `World climate map ${span.first}–${span.last}`,
    description:
      `Map of yearly climate records by country, ${span.first}–${span.last}: ${name}${others}, ` +
      "compared with each country's 1991–2020 normal.",
  };
}

export function countriesMeta(data: DataSet): PageText {
  const all = sortedCountries(data.countries());
  const countries = all.filter((c) => c.kind === "country").length;
  return {
    title: "Climate records by country and region",
    description:
      `Pages for ${count(countries, "country", "countries")} and ` +
      `${count(all.length - countries, "region", "regions")}, with yearly climate records ` +
      "where the data allows.",
  };
}

export function dataMeta(data: DataSet): PageText {
  const { data_version: version, sources } = data.manifest;
  return {
    title: "Climate data by country: CSV downloads",
    description:
      `What Climate Diary is built from: data version ${version}, ` +
      `${count(sources.length, "source and its", "sources and their")} licences, ` +
      "and the files of the set.",
  };
}

export function countryMeta(page: CountryPage): PageText {
  const { name, temperature, years } = page;
  if (temperature) {
    const span = temperature.years ? `${temperature.years.first}–${temperature.years.last}` : null;
    // The methodology has every number from the reanalysis say so ("ERA5 reanalysis").
    const model = temperature.reanalysis ? "ERA5 reanalysis" : null;
    // The words people search for; a very long name leaves no room for the years.
    const subject = `${name} temperature by year`;
    const full = span ? `${subject}, ${span}` : subject;
    return {
      title: full.length <= TITLE_LENGTH ? full : subject,
      description:
        `${[name, model, span].filter(Boolean).join(", ")}: ${temperature.sentence} ` +
        `Source: ${temperature.source}.`,
    };
  }
  if (!page.hasData && page.hasSeries) {
    return {
      title: `${name}: CO2 emissions by year`,
      description:
        `Yearly fossil CO2 emissions of ${name}. Climate Diary has no climate series for it in ` +
        "this data version.",
    };
  }
  if (!page.hasData) {
    return {
      title: `${name}: no climate series yet`,
      description: `Climate Diary has no climate series for ${name} in this data version.`,
    };
  }
  const span = years ? `${years.first}–${years.last}` : null;
  return {
    title: [`${name}: climate records`, span].filter(Boolean).join(" "),
    description:
      `Yearly climate records for ${[name, span].filter(Boolean).join(", ")}: ` +
      `${page.latest
        .filter((row) => !isEmissions(row.id))
        .map((row) => row.name)
        .join(", ")}.`,
  };
}

/** A glacier's title and description; its name is one of a kind in its country. */
export function glacierMeta({ glacier, country, measured }: GlacierModel): PageText {
  const full = GLACIER.title(glacier.name, country);
  return {
    title: full.length <= TITLE_LENGTH ? full : GLACIER.shortTitle(glacier.name, country),
    description: GLACIER.description(glacier.name, country, measured, glacier.years),
  };
}

/**
 * The address of every page of the site, as a path. The contact page is there only with its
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

/** The sitemap of paths without characters XML would need escaped. */
export function sitemapXml(paths: readonly string[], site: URL, changed: string): string {
  const urls = paths.map(
    (path) => `<url><loc>${new URL(path, site).href}</loc><lastmod>${changed}</lastmod></url>`,
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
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
