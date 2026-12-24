// Checks a site built from a data release, before it is deployed
// (docs/design/deploy.md, "Data"): not the made-up sample, indexable apart from the 404
// pages, every page naming and linking the release of the set it was built from (DATA_DIR,
// by default .data/release), and no title or description shared between pages of a language. It also
// checks the stable download URLs in _redirects.
// Usage: node scripts/check-release-build.mjs [dist]
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPOSITORY = "https://github.com/deandalianis/climate-diary";
const NOT_FOUND = /^(?:[a-z]{2}\/)?404\.html$/;
/** The folder of a language, before its pages: `fr/about/index.html`; English has none. */
const languageOf = (path) => /^[a-z]{2}(?=\/)/.exec(path)?.[0] ?? "en";

/** The data version of the set in `DATA_DIR` (relative to web/), the one the build read. */
export function builtVersion(
  env = process.env,
  webRoot = fileURLToPath(new URL("..", import.meta.url)),
) {
  const dir = resolve(webRoot, env.DATA_DIR || ".data/release");
  return JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")).data_version;
}

/** What is wrong with the site in `dist` as a build of the release of `version`. */
export function releaseBuildProblems(dist, version) {
  const pages = readdirSync(dist, { recursive: true, encoding: "utf8" })
    .map((path) => path.replaceAll("\\", "/"))
    .filter((path) => path.endsWith(".html"))
    .sort();
  if (!pages.includes("index.html")) return [`${dist} holds no built site`];

  const problems = [];
  const release = `href="${REPOSITORY}/releases/tag/data-${version}"`;
  const seen = { title: new Map(), description: new Map() };
  for (const path of pages) {
    const page = readFileSync(join(dist, path), "utf8");
    if (page.includes("made-up sample data")) problems.push(`${path} says it shows sample data`);
    if (!page.includes(release)) problems.push(`${path} does not link the release data-${version}`);
    if (NOT_FOUND.test(path)) continue;
    if (/<meta name="robots" content="noindex"/.test(page)) problems.push(`${path} is noindex`);
    const found = {
      title: /<title>([^<]*)<\/title>/.exec(page)?.[1],
      description: /<meta name="description" content="([^"]*)"/.exec(page)?.[1],
    };
    for (const [what, value] of Object.entries(found)) {
      // Another language may use the same words: a place can have the same name in both.
      const key = `${languageOf(path)} ${value}`;
      const first = seen[what].get(key);
      if (!value) problems.push(`${path} has no ${what}`);
      else if (first) problems.push(`${path} and ${first} share a ${what}`);
      else seen[what].set(key, path);
    }
  }
  const asset = `${REPOSITORY}/releases/download/data-${version}/manifest.json`;
  if (!pages.includes("data/index.html")) problems.push("there is no Data page");
  else if (!readFileSync(join(dist, "data/index.html"), "utf8").includes(asset)) {
    problems.push("the Data page links no download of the release");
  }
  // The stable URLs of the downloads (docs/design/data-downloads.md, "URLs").
  const redirects = join(dist, "_redirects");
  const latest = `/data/latest/manifest.json ${asset} 302`;
  const rules = existsSync(redirects) ? readFileSync(redirects, "utf8").split(/\r?\n/) : [];
  if (!rules.includes(latest)) {
    problems.push("_redirects does not send /data/latest/ to the release");
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = resolve(process.argv[2] ?? fileURLToPath(new URL("../dist", import.meta.url)));
  const version = builtVersion();
  const problems = releaseBuildProblems(dist, version);
  for (const problem of problems.slice(0, 20)) console.error(problem);
  if (problems.length > 0) {
    console.error(`${problems.length} problems: this build must not be deployed`);
    process.exit(1);
  }
  console.log(`The site in ${dist} is built from the release data-${version}`);
}
