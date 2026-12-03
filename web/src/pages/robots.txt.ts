// docs/design/seo.md, "Robots".
import type { APIRoute } from "astro";
import { robotsTxt, siteUrl } from "../lib/seo";

export const GET: APIRoute = ({ site }) =>
  new Response(robotsTxt(siteUrl(site)), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
