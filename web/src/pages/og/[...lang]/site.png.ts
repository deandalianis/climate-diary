// Serves /og/site.png and /og/fr/site.png, the preview image of every page without one of its own
// (docs/design/structured-data.md).
import type { APIRoute } from "astro";
import { dataSet } from "../../../lib/data/load";
import { DEFAULT_LOCALE, type Locale } from "../../../lib/i18n/lang";
import { inEveryLanguage, langOf } from "../../../lib/i18n/server";
import { cardSvg, siteCard } from "../../../lib/og";
import { svgToPng } from "../../../lib/png";

export const getStaticPaths = () => inEveryLanguage([{ params: {} }]);

export const GET: APIRoute = ({ params, site }) => {
  const l = langOf((params["lang"] ?? DEFAULT_LOCALE) as Locale);
  const data = dataSet();
  const svg = cardSvg(l, siteCard(l, data), site, data.manifest.data_version);
  return new Response(new Uint8Array(svgToPng(svg)), { headers: { "Content-Type": "image/png" } });
};
