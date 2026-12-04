// Downloads the data release the site is built from (docs/design/site-shell.md, "The
// release"): manifest.json and the site zips of the GitHub release data-<version>, the
// newest data release or the one DATA_VERSION names, unpacked into web/.data/release/.
// Run it with `npm run data`, then build with DATA_DIR=.data/release.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";

const WEB = fileURLToPath(new URL("..", import.meta.url));
const RELEASES = "https://github.com/deandalianis/climate-diary/releases/download";
const API = "https://api.github.com/repos/deandalianis/climate-diary/releases";
const VERSION = /^\d{4}\.\d{2}\.\d{2}(\.\d+)?$/;

export const SITE_ZIP = "site-data.zip";
/** The JSON files that hold restricted values (docs/design/published-outputs.md). */
export const RESTRICTED_ZIP = "site-data-restricted.zip";
/** The terms of the restricted zip's own files, which the site does not read. */
export const TERMS_FILE = "LICENCES.md";
export const MANIFEST = "manifest.json";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const isJson = (file) => file.path.endsWith(".json");

/** Whether a manifest path stays inside the folder the set is written to. */
const isInside = (path) =>
  path.split("/").every((part) => /^[A-Za-z0-9_.-]+$/.test(part) && !/^\.\.?$/.test(part));

/** Orders data versions: by date, then a rerun's number (2026.12.03 < 2026.12.03.1). */
export function compareVersions(a, b) {
  const [x, y] = [a, b].map((version) => version.split(".").map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const difference = (x[i] ?? -1) - (y[i] ?? -1);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * The newest data version among GitHub releases: tags `data-<version>`, leaving out drafts
 * and pre-releases (marking a release as either takes it off the site).
 */
export function newestVersion(releases) {
  const versions = releases
    .filter((release) => !release.draft && !release.prerelease)
    .map((release) => /^data-(.+)$/.exec(release.tag_name ?? "")?.[1])
    .filter((version) => version !== undefined && VERSION.test(version))
    .sort(compareVersions);
  if (versions.length === 0) throw new Error("the repository has no data release");
  return versions.at(-1);
}

/** Every release of the repository, through the GitHub API (a token raises the rate limit). */
async function listReleases(env) {
  const token = env.GITHUB_TOKEN || env.GH_TOKEN;
  const headers = {
    Accept: "application/vnd.github+json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const releases = [];
  for (let url = `${API}?per_page=100`; url;) {
    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    releases.push(...(await response.json()));
    url = /<([^>]+)>;\s*rel="next"/.exec(response.headers.get("link") ?? "")?.[1];
  }
  return releases;
}

/**
 * The data version the site is built from (docs/design/deploy.md, "Data"): `DATA_VERSION`
 * when set, else the newest data release.
 */
export async function releaseVersion(env = process.env, list = () => listReleases(env)) {
  const given = env.DATA_VERSION?.trim();
  if (given) {
    if (!VERSION.test(given)) throw new Error(`DATA_VERSION is no data version: "${given}"`);
    return given;
  }
  return newestVersion(await list());
}

/** Whether `dir` holds the set of `version` with every JSON file its manifest lists. */
export async function isComplete(dir, version) {
  const manifestPath = join(dir, MANIFEST);
  if (!existsSync(manifestPath)) return false;
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (manifest.data_version !== version) return false;
  for (const file of manifest.files.filter(isJson)) {
    const path = join(dir, ...file.path.split("/"));
    if (!existsSync(path) || sha256(await readFile(path)) !== file.sha256) return false;
  }
  return true;
}

/**
 * The set of a release, keyed by path: the manifest and the JSON files of the two zips.
 * `download` returns the bytes of a release asset by name. Each zip must hold exactly the
 * JSON files the manifest puts in it (restricted ones apart from the others), with their
 * size and SHA-256. The restricted zip also holds `LICENCES.md`, its own terms: it is
 * accepted but stays out of the set, and an older release without it is read as well.
 */
export async function readRelease(version, download) {
  const manifestBytes = await download(MANIFEST);
  const manifest = JSON.parse(new TextDecoder().decode(manifestBytes));
  if (manifest.data_version !== version) {
    throw new Error(`The release data-${version} holds data version ${manifest.data_version}`);
  }
  const json = manifest.files.filter(isJson);
  const outside = json.find((file) => !isInside(file.path));
  if (outside) throw new Error(`The manifest lists a path outside the set: ${outside.path}`);
  const zips = [
    [SITE_ZIP, json.filter((file) => file.restricted.length === 0), [MANIFEST], []],
    [RESTRICTED_ZIP, json.filter((file) => file.restricted.length > 0), [], [TERMS_FILE]],
  ];
  const set = new Map([[MANIFEST, manifestBytes]]);
  for (const [name, files, others, allowed] of zips) {
    // The release has no restricted zip when no file is restricted.
    if (files.length === 0 && others.length === 0) continue;
    const entries = unzipSync(await download(name));
    // Only the files the manifest puts in this zip, and the terms file it may carry, so
    // nothing else is ever written.
    const expected = new Set([...others, ...allowed, ...files.map((file) => file.path)]);
    const unexpected = Object.keys(entries).find((path) => !expected.has(path));
    if (unexpected !== undefined)
      throw new Error(`${name} holds an unexpected file: ${unexpected}`);
    if (others.includes(MANIFEST)) {
      const zipped = entries[MANIFEST];
      if (!zipped || sha256(zipped) !== sha256(manifestBytes)) {
        throw new Error(`The manifest in ${name} differs from the release's ${MANIFEST}`);
      }
    }
    for (const file of files) {
      const bytes = entries[file.path];
      if (!bytes) throw new Error(`${name} lacks ${file.path}`);
      if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) {
        throw new Error(`${file.path} in ${name} does not match the manifest`);
      }
      set.set(file.path, bytes);
    }
  }
  return set;
}

/** Writes a set beside `target` and moves it into place last, so the folder is complete. */
export async function writeSet(target, set) {
  const temporary = `${target}.partial`;
  await rm(temporary, { recursive: true, force: true });
  for (const [path, bytes] of set) {
    const file = join(temporary, ...path.split("/"));
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }
  await rm(target, { recursive: true, force: true });
  await rename(temporary, target);
}

async function fetchAsset(url, attempts = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      if (attempt >= attempts) throw new Error(`${url}: ${error.message}`, { cause: error });
      await new Promise((done) => setTimeout(done, attempt * 2000));
    }
  }
}

async function main() {
  const version = await releaseVersion();
  const target = join(WEB, ".data", "release");
  if (await isComplete(target, version)) {
    console.log(`Data: ${version} is in web/.data/release`);
    return;
  }
  console.log(`Data: downloading release data-${version}`);
  const set = await readRelease(version, (name) =>
    fetchAsset(`${RELEASES}/data-${version}/${name}`),
  );
  await writeSet(target, set);
  console.log(`Data: ${version} unpacked into web/.data/release`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Data: ${error.message}`);
    process.exit(1);
  });
}
