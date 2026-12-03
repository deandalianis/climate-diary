// The libraries behind the code that reaches the visitor's browser: web/package.json's
// runtime dependencies and everything they depend on, since a library can ship the code of
// its own dependencies inside its files. Read at build time, with the licence text each one
// ships, so a new library is credited without anyone remembering to. Runs in Node only.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

export interface Library {
  name: string;
  version: string;
  licence: string;
  /** The text of the library's licence, which holds its copyright notice. */
  text: string;
}

const LICENCE_FILE = /^(licen[cs]e|copying)(\.(md|txt))?$/i;
const README_FILE = /^readme(\.(md|markdown))?$/i;
/** Packages of type declarations: no code of theirs reaches a browser. */
const TYPES_ONLY = /^@types\//;

interface PackageJson {
  version?: string;
  license?: string;
  dependencies?: Record<string, string>;
}

function readPackage(dir: string): PackageJson {
  return JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as PackageJson;
}

/** The folder of `name` as Node finds it from `from`: the nearest `node_modules`. */
function installed(name: string, from: string): string {
  for (let dir = from; ; dir = dirname(dir)) {
    const found = join(dir, "node_modules", ...name.split("/"));
    if (existsSync(join(found, "package.json"))) return found;
    if (dir === dirname(dir)) throw new Error(`Cannot credit ${name}: it is not installed`);
  }
}

/** The licence file of the package in `dir`, or the licence section of its readme. */
function licenceText(dir: string): string | null {
  const entries = readdirSync(dir);
  const file = entries.find((entry) => LICENCE_FILE.test(entry));
  if (file) return readFileSync(join(dir, file), "utf8").trim();
  const readme = entries.find((entry) => README_FILE.test(entry));
  if (!readme) return null;
  const sections = readFileSync(join(dir, readme), "utf8").split(/^(?=#{1,6} )/m);
  const section = sections.find((part) => /^#{1,6} +licen[cs]e/i.test(part));
  return section?.slice(section.indexOf("\n") + 1).trim() || null;
}

/**
 * The runtime dependencies of the project in `webRoot` and theirs, by name. Throws when one
 * has no licence name or licence text, so the site is never built without a notice it owes.
 */
export function shippedLibraries(webRoot = __WEB_ROOT__): Library[] {
  const found = new Map<string, Library>();
  const seen = new Set<string>();
  const visit = (dependencies: Record<string, string> | undefined, from: string): void => {
    for (const name of Object.keys(dependencies ?? {})) {
      if (TYPES_ONLY.test(name)) continue;
      const dir = installed(name, from);
      if (seen.has(dir)) continue;
      seen.add(dir);
      const { version, license, dependencies: further } = readPackage(dir);
      const text = licenceText(dir);
      if (!version || !license || !text) {
        throw new Error(`Cannot credit ${name}: its version, licence or licence text is missing`);
      }
      found.set(`${name}@${version}`, { name, version, licence: license, text });
      visit(further, dir);
    }
  };
  visit(readPackage(webRoot).dependencies, webRoot);
  return [...found.values()].sort(
    (a, b) => a.name.localeCompare(b.name, "en") || a.version.localeCompare(b.version, "en"),
  );
}
