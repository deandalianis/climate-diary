// Serves /og/country/<slug>.png and /og/fr/country/<slug>.png, the preview image of a country or region
// (docs/design/structured-data.md).
import type { APIRoute, GetStaticPaths } from "astro";
import { dataSet } from "../../../../lib/data/load";
import { DEFAULT_LOCALE, type Locale } from "../../../../lib/i18n/lang";
import { inEveryLanguage, langOf } from "../../../../lib/i18n/server";
import { cardSvg, countryCard } from "../../../../lib/og";
import { countrySlug } from "../../../../lib/paths";
import { svgToPng } from "../../../../lib/png";

export const getStaticPaths = (() =>
  inEveryLanguage(
    Object.keys(dataSet().countries()).map((code) => ({
      params: { slug: countrySlug(code) },
      props: { code },
    })),
  )) satisfies GetStaticPaths;

export const GET: APIRoute<{ code: string }> = ({ props, params, site }) => {
  const l = langOf((params["lang"] ?? DEFAULT_LOCALE) as Locale);
  const data = dataSet();
  const svg = cardSvg(l, countryCard(l, data, props.code), site, data.manifest.data_version);
  return new Response(new Uint8Array(svgToPng(svg)), { headers: { "Content-Type": "image/png" } });
};
