// Writes the sample set of scripts/sample-set.mjs, or a changed copy of it, to a temporary
// folder, so tests can check what the loader reads and what it refuses.
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { sampleFiles, setBytes } from "../../scripts/sample-set.mjs";

export { sampleFiles };

export interface WriteOptions {
  /** The set's files except the manifest, keyed by path; the sample's by default. */
  files?: Record<string, unknown>;
  schemaVersion?: number;
  /** Change a file's bytes after the manifest was made from them. */
  tamper?: Record<string, string>;
}

/** Writes a set and returns its folder and every file's bytes (manifest included). */
export function writeOutputSet(options: WriteOptions = {}): {
  dir: string;
  bytes: Record<string, Buffer>;
} {
  const dir = mkdtempSync(join(tmpdir(), "climate-diary-set-"));
  const bytes: Record<string, Buffer> = setBytes(
    options.files ?? sampleFiles(),
    options.schemaVersion ?? 1,
  );
  for (const [path, text] of Object.entries(options.tamper ?? {})) {
    bytes[path] = Buffer.from(text, "utf8");
  }
  for (const [path, data] of Object.entries(bytes)) {
    const file = join(dir, ...path.split("/"));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
  }
  return { dir, bytes };
}
