// Serves the set's station files as the map and the country pages fetch them, byte for byte
// (docs/design/stations.md): /files/<version>/station-counts/<id>.json,
// /files/<version>/stations/<CODE>.json and /files/<version>/stations/<CODE>/<id>/<year>.json.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { APIRoute, GetStaticPaths } from "astro";
import { dataSet } from "../../../lib/data/load";

export const getStaticPaths = (() => {
  const data = dataSet();
  return data.stationFiles().map((path) => ({
    params: { version: data.manifest.data_version, station: path.replace(/\.json$/, "") },
  }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const path = `${String(params["station"])}.json`;
  const body = readFileSync(join(dataSet().dir, ...path.split("/")));
  return new Response(body, { headers: { "Content-Type": "application/json" } });
};
