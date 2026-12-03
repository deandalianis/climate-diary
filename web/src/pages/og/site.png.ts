// Serves /og/site.png, the preview image of every page without one of its own
// (docs/design/structured-data.md).
import type { APIRoute } from "astro";
import { dataSet } from "../../lib/data/load";
import { cardSvg, siteCard } from "../../lib/og";
import { svgToPng } from "../../lib/png";

export const GET: APIRoute = ({ site }) => {
  const data = dataSet();
  const svg = cardSvg(siteCard(data), site, data.manifest.data_version);
  return new Response(new Uint8Array(svgToPng(svg)), { headers: { "Content-Type": "image/png" } });
};
