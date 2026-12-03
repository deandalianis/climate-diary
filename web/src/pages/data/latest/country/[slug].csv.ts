// The CSV of the series each country or region page shows: /data/latest/country/<code>.csv
// (docs/design/data-downloads.md, "Country CSV"). Its numbers are the series file's.
import type { APIRoute, GetStaticPaths } from "astro";
import { dataSet } from "../../../../lib/data/load";
import { countryCsv } from "../../../../lib/downloads";
import { countrySlug } from "../../../../lib/paths";

export const getStaticPaths = (() => {
  const data = dataSet();
  return Object.keys(data.countries()).flatMap((code) => {
    const series = data.series(code);
    const csv = series && countryCsv(series);
    return csv ? [{ params: { slug: countrySlug(code) }, props: { csv } }] : [];
  });
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(String(props["csv"]), { headers: { "Content-Type": "text/csv; charset=utf-8" } });
