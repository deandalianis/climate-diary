// The CSV of the series each country or region page shows: /data/latest/country/<code>.csv,
// or <code>-restricted.csv when its series file holds restricted values
// (docs/design/data-downloads.md, "Country CSV"). Its numbers are the series file's.
import type { APIRoute, GetStaticPaths } from "astro";
import { dataSet } from "../../../../lib/data/load";
import { countryDownload } from "../../../../lib/downloads";

export const getStaticPaths = (() => {
  const data = dataSet();
  return Object.keys(data.countries()).flatMap((code) => {
    const download = countryDownload(data, code);
    if (!download) return [];
    const slug = download.path.slice(download.path.lastIndexOf("/") + 1, -".csv".length);
    return [{ params: { slug }, props: { csv: download.csv } }];
  });
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(String(props["csv"]), { headers: { "Content-Type": "text/csv; charset=utf-8" } });
