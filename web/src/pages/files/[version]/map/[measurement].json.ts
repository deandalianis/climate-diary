// Serves each map file of the set as the map fetches it: /files/<version>/map/<id>.json
// (docs/design/site-shell.md, "Data at build time"). The bytes are the set's own, so they
// keep the checksum the manifest gives.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { APIRoute, GetStaticPaths } from "astro";
import { dataSet } from "../../../../lib/data/load";

export const getStaticPaths = (() => {
  const data = dataSet();
  return Object.entries(data.measurements())
    .filter(([id, measurement]) => measurement.map && data.map(id) !== null)
    .map(([id]) => ({ params: { version: data.manifest.data_version, measurement: id } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const data = dataSet();
  const body = readFileSync(join(data.dir, "map", `${String(params["measurement"])}.json`));
  return new Response(body, { headers: { "Content-Type": "application/json" } });
};
