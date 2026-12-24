// Every page with the day of the data it was built from (docs/design/seo.md, "Sitemap").
import type { APIRoute } from "astro";
import { dataSet } from "../lib/data/load";
import { SITE_LOCALES } from "../lib/i18n/server";
import { dataChangedOn, pagePaths, sitemapXml, siteUrl } from "../lib/seo";
import { WEB3FORMS_ACCESS_KEY } from "../lib/settings";

export const GET: APIRoute = ({ site }) => {
  const data = dataSet();
  const paths = pagePaths(data, { contactForm: WEB3FORMS_ACCESS_KEY !== "" });
  return new Response(
    sitemapXml(paths, siteUrl(site), dataChangedOn(data.manifest.data_version), SITE_LOCALES),
    {
      headers: { "Content-Type": "application/xml; charset=utf-8" },
    },
  );
};
