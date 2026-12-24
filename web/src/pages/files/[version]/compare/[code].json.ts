// Serves what the compare page's script needs of one place:
// /files/<version>/compare/<code>.json, as compareFilePath writes it (lib/compare/page.ts).
import type { APIRoute, GetStaticPaths } from "astro";
import { compareOptions, hasCompare, placeData } from "../../../../lib/compare/page";
import { dataSet } from "../../../../lib/data/load";
import { langOf } from "../../../../lib/i18n/server";
import { countrySlug } from "../../../../lib/paths";

export const getStaticPaths = (() => {
  const data = dataSet();
  if (!hasCompare(data)) return [];
  return compareOptions(langOf("en"), data).places.map((code) => ({
    params: { version: data.manifest.data_version, code: countrySlug(code) },
    props: { place: placeData(data, code) },
  }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(props["place"]), {
    headers: { "Content-Type": "application/json" },
  });
