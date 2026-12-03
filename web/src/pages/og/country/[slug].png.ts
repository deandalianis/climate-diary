// Serves /og/country/<slug>.png, the preview image of a country or region
// (docs/design/structured-data.md).
import type { APIRoute, GetStaticPaths } from "astro";
import { dataSet } from "../../../lib/data/load";
import { cardSvg, countryCard } from "../../../lib/og";
import { countrySlug } from "../../../lib/paths";
import { svgToPng } from "../../../lib/png";

export const getStaticPaths = (() =>
  Object.keys(dataSet().countries()).map((code) => ({
    params: { slug: countrySlug(code) },
    props: { code },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute<{ code: string }> = ({ props, site }) => {
  const data = dataSet();
  const svg = cardSvg(countryCard(data, props.code), site, data.manifest.data_version);
  return new Response(new Uint8Array(svgToPng(svg)), { headers: { "Content-Type": "image/png" } });
};
