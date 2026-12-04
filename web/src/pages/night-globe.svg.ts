// /night-globe.svg: the night globe of the band at the top of the content pages
// (docs/design/visual-design.md, "One site"), drawn at build time like the locators, so
// no map library loads on those pages.
import type { APIRoute } from "astro";
import { bandGlobeSvg } from "../lib/locator";

export const GET: APIRoute = () =>
  new Response(bandGlobeSvg(), { headers: { "Content-Type": "image/svg+xml" } });
