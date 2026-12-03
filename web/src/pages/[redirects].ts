// dist/_redirects for Cloudflare Pages: the stable URL of each release asset,
// /data/latest/<asset>, to the same asset of the release the site is built from
// (docs/design/data-downloads.md, "URLs"). A file name with a leading underscore is not a
// route in Astro, so the name comes in as a parameter. The sample set has no release.
import type { APIRoute, GetStaticPaths } from "astro";
import { dataSet, isSample } from "../lib/data/load";
import { redirectRules } from "../lib/downloads";

export const getStaticPaths = (() =>
  isSample(dataSet().manifest)
    ? []
    : [{ params: { redirects: "_redirects" } }]) satisfies GetStaticPaths;

export const GET: APIRoute = () =>
  new Response(redirectRules(dataSet().manifest), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
