// The files of the set the local MCP server reads, and the index it finds them by
// (docs/design/mcp.md, "The data"). Installed copies of the server depend on both: a file
// may gain fields, but a removed or changed one needs a new `format`.
import type { DataSet } from "./data/load";
import type { Manifest } from "./data/schema";
import { setFilesBase } from "./paths";
import { DEFAULT_PERIOD } from "./reference";

/** The index format; changes only when an older server could no longer read the index. */
export const INDEX_FORMAT = 1;

const SET_FILE =
  /^(?:(?:series|projections|compare)\/[^/]+|countries|measurements|regions|ranking)\.json$/;

/** Whether the site serves a file of the manifest under `/files/<version>/set/`. */
export function isSetFile(path: string): boolean {
  return SET_FILE.test(path);
}

type ManifestSource = Manifest["sources"][number];

export interface SetIndex {
  format: number;
  data_version: string;
  schema_version: number;
  reference_period: [number, number];
  base: string;
  sources: Omit<ManifestSource, "files" | "rejected" | "suppliers">[];
  licences: Manifest["licences"];
  terms: { sources: string[]; restricted: string[] }[];
  files: Record<string, { bytes: number; sha256: string; terms: number }>;
}

const NOT_INDEXED: readonly string[] = ["files", "rejected", "suppliers"];

/** A source as the manifest has it, without the long lists no tool reads. */
function indexSource(source: ManifestSource): SetIndex["sources"][number] {
  const kept = Object.entries(source).filter(([key]) => !NOT_INDEXED.includes(key));
  return Object.fromEntries(kept) as SetIndex["sources"][number];
}

/** The index of the set the site is built from. */
export function setIndex({ manifest }: DataSet): SetIndex {
  const terms: SetIndex["terms"] = [];
  const positions = new Map<string, number>();
  const files: SetIndex["files"] = {};
  for (const file of manifest.files.filter((f) => isSetFile(f.path))) {
    const pair = { sources: file.sources, restricted: file.restricted };
    const key = JSON.stringify(pair);
    let position = positions.get(key);
    if (position === undefined) {
      position = terms.push(pair) - 1;
      positions.set(key, position);
    }
    files[file.path] = { bytes: file.bytes, sha256: file.sha256, terms: position };
  }
  return {
    format: INDEX_FORMAT,
    data_version: manifest.data_version,
    schema_version: manifest.schema_version,
    reference_period: [DEFAULT_PERIOD.first, DEFAULT_PERIOD.last],
    base: setFilesBase(manifest.data_version),
    sources: manifest.sources.map(indexSource),
    licences: manifest.licences,
    terms,
    files,
  };
}
