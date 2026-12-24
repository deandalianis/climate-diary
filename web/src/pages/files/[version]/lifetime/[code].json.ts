// Serves what the lifetime page's script needs of one country:
// /files/<version>/lifetime/<code>.json, as lifetimeFilePath writes it (lib/lifetime/page.ts).
import type { APIRoute, GetStaticPaths } from "astro";
import { dataSet } from "../../../../lib/data/load";
import { langOf } from "../../../../lib/i18n/server";
import { hasLifetime, lifetimeCountries, lifetimeData } from "../../../../lib/lifetime/page";
import { countrySlug } from "../../../../lib/paths";

export const getStaticPaths = (() => {
  const data = dataSet();
  if (!hasLifetime(data)) return [];
  return lifetimeCountries(langOf("en"), data.countries()).map(({ code }) => ({
    params: { version: data.manifest.data_version, code: countrySlug(code) },
    props: { lifetime: lifetimeData(data, code) },
  }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(props["lifetime"]), {
    headers: { "Content-Type": "application/json" },
  });
