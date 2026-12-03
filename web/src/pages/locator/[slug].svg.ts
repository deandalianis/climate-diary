// /locator/<code>.svg: the locator globe of a country page (docs/design/country-pages.md).
// Only countries get one, and only those the map's boundary file draws.
import type { APIRoute, GetStaticPaths } from "astro";
import { dataSet } from "../../lib/data/load";
import { hasLocator, locatorSvg } from "../../lib/locator";
import { countrySlug } from "../../lib/paths";

export const getStaticPaths = (() =>
  Object.entries(dataSet().countries())
    .filter(([code, country]) => country.kind === "country" && hasLocator(code))
    .map(([code]) => ({
      params: { slug: countrySlug(code) },
      props: { code },
    }))) satisfies GetStaticPaths;

export const GET: APIRoute<{ code: string }> = ({ props }) =>
  new Response(locatorSvg(props.code), { headers: { "Content-Type": "image/svg+xml" } });
