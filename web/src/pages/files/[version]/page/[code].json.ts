// Serves what a country page's script needs to redraw it against another reference period:
// /files/<version>/page/<code>.json, as pageFilePath writes it (lib/reference-page.ts).
import type { APIRoute, GetStaticPaths } from "astro";
import { dataSet } from "../../../../lib/data/load";
import { countrySlug } from "../../../../lib/paths";
import { pageData } from "../../../../lib/reference-page";

export const getStaticPaths = (() => {
  const data = dataSet();
  return Object.keys(data.countries()).flatMap((code) => {
    const page = pageData(data, code);
    return page
      ? [
          {
            params: { version: data.manifest.data_version, code: countrySlug(code) },
            props: { page },
          },
        ]
      : [];
  });
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(props["page"]), { headers: { "Content-Type": "application/json" } });
