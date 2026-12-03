// Every page with the day of the data it was built from (docs/design/seo.md, "Sitemap").
import type { APIRoute } from "astro";
import { dataSet } from "../lib/data/load";
import { dataChangedOn, pagePaths, sitemapXml, siteUrl } from "../lib/seo";

export const GET: APIRoute = ({ site }) => {
  const data = dataSet();
  return new Response(
    sitemapXml(pagePaths(data), siteUrl(site), dataChangedOn(data.manifest.data_version)),
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
};
