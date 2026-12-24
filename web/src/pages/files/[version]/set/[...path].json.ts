// The files of the set the local MCP server reads, byte for byte, under the path the manifest
// gives them: /files/<version>/set/<path> (docs/design/mcp.md, "What must be served"). Its
// index is /data/latest/index.json.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { APIRoute, GetStaticPaths } from "astro";
import { dataSet } from "../../../../lib/data/load";
import { isSetFile } from "../../../../lib/set-files";

export const getStaticPaths = (() => {
  const { manifest } = dataSet();
  return manifest.files
    .filter((file) => isSetFile(file.path))
    .map((file) => ({
      params: { version: manifest.data_version, path: file.path.replace(/\.json$/, "") },
    }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const path = `${String(params["path"])}.json`;
  const body = readFileSync(join(dataSet().dir, ...path.split("/")));
  return new Response(body, { headers: { "Content-Type": "application/json" } });
};
