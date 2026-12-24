// /stripes/<code>.svg: a country's warming stripes (docs/design/warming-stripes.md).
import type { APIRoute } from "astro";
import { stripesPaths } from "../../lib/stripes/paths";
import { langOf } from "../../lib/i18n/server";
import { stripesSvg } from "../../lib/stripes/svg";
import type { Stripes } from "../../lib/stripes/model";

export const getStaticPaths = stripesPaths;

export const GET: APIRoute<{ stripes: Stripes }> = ({ props }) =>
  new Response(stripesSvg(langOf("en"), props.stripes), {
    headers: { "Content-Type": "image/svg+xml" },
  });
