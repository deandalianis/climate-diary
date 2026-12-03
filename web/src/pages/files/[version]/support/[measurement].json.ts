// Serves /files/<version>/support/<id>.json: the stations and grid boxes behind each value
// of a map file (docs/design/map-controls.md, "Tooltip").
import type { APIRoute, GetStaticPaths } from "astro";
import { dataSet } from "../../../../lib/data/load";
import { supportFile } from "../../../../lib/data/support";

export const getStaticPaths = (() => {
  const data = dataSet();
  return Object.entries(data.measurements())
    .filter(([id, measurement]) => measurement.map && data.map(id) !== null)
    .map(([id]) => ({ params: { version: data.manifest.data_version, measurement: id } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(supportFile(dataSet(), String(params["measurement"]))), {
    headers: { "Content-Type": "application/json" },
  });
