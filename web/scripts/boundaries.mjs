// Writes the map's boundary file (docs/design/world-map.md, "Loading"): the pipeline's
// boundary file simplified to 2% with mapshaper, keeping only `iso3`, saved under
// public/boundaries/ with a content hash in its name, and src/lib/map/boundaries.ts with
// its URL. Run by hand after the pipeline's boundaries change:
//   npm run boundaries [-- <path to boundaries.geojson>]
// mapshaper runs through a pinned `npm exec`, as it pulls in native modules this site does
// not need. It needs the network, and only mapshaper itself is pinned (its dependencies
// are not locked); the output is committed and checked by tests/boundaries.test.ts, so a
// different result shows as a diff.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MAPSHAPER = "mapshaper@0.8.17";
const web = fileURLToPath(new URL("..", import.meta.url));
const input = resolve(process.argv[2] ?? join(web, "../pipeline/data/out/boundaries.geojson"));
const outDir = join(web, "public/boundaries");
const temp = mkdtempSync(join(tmpdir(), "boundaries-"));

try {
  const simplified = join(temp, "countries.geojson");
  // npm sets npm_execpath to its own script, so this runs the same npm on every system.
  const npm = process.env["npm_execpath"];
  if (!npm) throw new Error("Run this with npm run boundaries");
  execFileSync(
    process.execPath,
    [
      npm,
      "exec",
      "--yes",
      MAPSHAPER,
      "--",
      "-i",
      input,
      "-simplify",
      "2%",
      "weighted",
      "keep-shapes",
      "-filter-fields",
      "iso3",
      "-o",
      simplified,
      "format=geojson",
      "precision=0.001",
    ],
    { stdio: "inherit" },
  );
  const bytes = readFileSync(simplified);
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
  const name = `countries.${hash}.geojson`;

  mkdirSync(outDir, { recursive: true });
  for (const old of readdirSync(outDir)) rmSync(join(outDir, old));
  writeFileSync(join(outDir, name), bytes);
  writeFileSync(
    join(web, "src/lib/map/boundaries.ts"),
    `// Written by scripts/boundaries.mjs (npm run boundaries); do not edit.\n` +
      `/** The map's boundary file in public/, named by the first 12 hex digits of its SHA-256. */\n` +
      `export const BOUNDARIES_URL = "/boundaries/${name}";\n` +
      `/** The boundary source's credit; the file ships with every build, whatever the data set. */\n` +
      `export const BOUNDARIES_CREDIT = "Made with Natural Earth";\n`,
  );
  console.log(`Wrote public/boundaries/${name} (${bytes.length} bytes)`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
