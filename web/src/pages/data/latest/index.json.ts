// The index the local MCP server finds the current data version and its files by
// (docs/design/mcp.md, "The index"). No rule of deploy/_headers covers it, so Pages sends
// it with an ETag and `max-age=0, must-revalidate`.
import type { APIRoute } from "astro";
import { dataSet } from "../../../lib/data/load";
import { setIndex } from "../../../lib/set-files";

export const GET: APIRoute = () =>
  new Response(JSON.stringify(setIndex(dataSet())), {
    headers: { "Content-Type": "application/json" },
  });
