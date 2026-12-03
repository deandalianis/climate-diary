// Downloads the output set the site builds from (docs/design/site-shell.md, "Data at build
// time"): manifest.json and site-data.zip of the GitHub release data-<version>, where
// <version> is in web/data-version.txt, unpacked into web/.data/<version>/.
// Does nothing when DATA_DIR is set or the folder already holds the complete set.
// `npm run data` runs it; so do `predev` and `prebuild`.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";

const WEB = fileURLToPath(new URL("..", import.meta.url));
const REPOSITORY = "https://github.com/deandalianis/climate-diary";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Whether `dir` holds every JSON file its manifest lists, with matching checksums. */
export async function isComplete(dir) {
  const manifestPath = join(dir, "manifest.json");
  if (!existsSync(manifestPath)) return false;
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  for (const file of manifest.files ?? []) {
    if (!file.path.endsWith(".json")) continue;
    const path = join(dir, ...file.path.split("/"));
    if (!existsSync(path) || sha256(await readFile(path)) !== file.sha256) return false;
  }
  return true;
}

/**
 * The entries of site-data.zip, checked: every path is a plain relative path, and every
 * JSON file the manifest lists is there with its checksum.
 */
export function unpack(zipBytes, manifestBytes) {
  const entries = unzipSync(zipBytes);
  for (const name of Object.keys(entries)) {
    if (!/^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/.test(name) || name.split("/").includes("..")) {
      throw new Error(`site-data.zip holds an unexpected path: ${name}`);
    }
  }
  const manifest = JSON.parse(new TextDecoder().decode(manifestBytes));
  const zipped = entries["manifest.json"];
  if (!zipped || sha256(zipped) !== sha256(manifestBytes)) {
    throw new Error("manifest.json of the release differs from the one in site-data.zip");
  }
  for (const file of manifest.files) {
    if (!file.path.endsWith(".json")) continue;
    const bytes = entries[file.path];
    if (!bytes) throw new Error(`site-data.zip lacks ${file.path}`);
    if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) {
      throw new Error(`${file.path} in site-data.zip does not match the manifest`);
    }
  }
  return entries;
}

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function main() {
  if (process.env.DATA_DIR) {
    console.log(`Data: DATA_DIR=${process.env.DATA_DIR}, nothing to download`);
    return;
  }
  const version = (await readFile(join(WEB, "data-version.txt"), "utf8")).trim();
  const target = join(WEB, ".data", version);
  if (await isComplete(target)) {
    console.log(`Data: ${version} is in .data/${version}`);
    return;
  }
  const base = `${REPOSITORY}/releases/download/data-${version}`;
  console.log(`Data: downloading release data-${version}`);
  const [manifest, zip] = await Promise.all([
    download(`${base}/manifest.json`),
    download(`${base}/site-data.zip`),
  ]);
  const entries = unpack(zip, manifest);

  // Write next to the target and move it into place last, so the folder is always complete.
  const temporary = `${target}.partial`;
  await rm(temporary, { recursive: true, force: true });
  for (const [name, bytes] of Object.entries(entries)) {
    const path = join(temporary, ...name.split("/"));
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
  }
  await rm(target, { recursive: true, force: true });
  await rename(temporary, target);
  console.log(`Data: ${version} unpacked into .data/${version}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Data: ${error.message}`);
    process.exit(1);
  });
}
