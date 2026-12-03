// The libraries whose code reaches the visitor's browser: web/package.json's runtime
// dependencies, with the licence text each one ships. Read at build time, so a new library
// is credited without anyone remembering to. Runs in Node only.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export interface Library {
  name: string;
  version: string;
  licence: string;
  /** The text of the library's licence file, which holds its copyright notice. */
  text: string;
}

const LICENCE_FILE = /^(licen[cs]e|copying)(\.(md|txt))?$/i;

interface PackageJson {
  version?: string;
  license?: string;
  dependencies?: Record<string, string>;
}

function readPackage(dir: string): PackageJson {
  return JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as PackageJson;
}

/**
 * The runtime dependencies of the project in `webRoot`, by name. Throws when one has no
 * licence name or licence file, so the site is never built without a notice it owes.
 */
export function shippedLibraries(webRoot = __WEB_ROOT__): Library[] {
  const names = Object.keys(readPackage(webRoot).dependencies ?? {}).sort();
  return names.map((name) => {
    const dir = join(webRoot, "node_modules", ...name.split("/"));
    const { version, license } = readPackage(dir);
    const file = readdirSync(dir).find((entry) => LICENCE_FILE.test(entry));
    if (!version || !license || !file) {
      throw new Error(`Cannot credit ${name}: its version, licence or licence file is missing`);
    }
    return { name, version, licence: license, text: readFileSync(join(dir, file), "utf8").trim() };
  });
}
