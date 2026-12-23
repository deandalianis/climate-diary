// The performance budget (docs/design/performance.md): judges the Lighthouse runs that
// `lhci collect` left in .lighthouseci/ and the data files of the built site.
// Usage: node scripts/check-budget.mjs [dist [runs]]
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

// Sizes are gzipped, and a KB is 1000 bytes, as in the pipeline's limit for a map file.
export const LIMITS = {
  score: 90,
  lcpMs: 2500,
  cls: 0.1,
  jsBytes: 150_000,
};

/** The largest gzipped size of each kind of data file; a data file of no kind fails. */
export const DATA_LIMITS = [
  [/^files\/[^/]+\/map\/[^/]+\.json$/, 300_000],
  [/^files\/[^/]+\/page\/[^/]+\.json$/, 60_000],
  [/^files\/[^/]+\/support\/[^/]+\.json$/, 60_000],
  [/^boundaries\/[^/]+\.geojson$/, 100_000],
  [/^data\/latest\/.+\.csv$/, 60_000],
];

const DATA_FILE = /\.(json|geojson|csv)$/;
const gzipSize = (path) => gzipSync(readFileSync(path)).length;

/** The paths under `dist`, with forward slashes. */
const filesOf = (dist) =>
  readdirSync(dist, { recursive: true, encoding: "utf8" }).map((path) =>
    path.replaceAll("\\", "/"),
  );

/** The data files of `dist`, each with its size, its limit (if it has one) and its name. */
export function dataFiles(dist) {
  return filesOf(dist)
    .filter((path) => DATA_FILE.test(path))
    .map((path) => ({
      path,
      bytes: gzipSize(join(dist, path)),
      limit: DATA_LIMITS.find(([pattern]) => pattern.test(path))?.[1],
    }));
}

/** What is wrong with the data files. */
export function dataProblems(files) {
  if (files.length === 0) return ["there are no data files to check"];
  return files.flatMap(({ path, bytes, limit }) => {
    if (limit === undefined) return [`${path} is a data file with no limit`];
    if (bytes > limit) return [`${path} is ${kb(bytes)} gzipped, over ${kb(limit)}`];
    return [];
  });
}

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const kb = (bytes) => `${(bytes / 1000).toFixed(1)} KB`;

/** The gzipped size of the scripts of `dist` that one run requested. */
export function scriptBytes(report, dist) {
  const paths = report.audits["network-requests"].details.items.map(
    (item) => new URL(item.url).pathname,
  );
  return [...new Set(paths)]
    .filter((path) => /\.m?js$/.test(path))
    .reduce((sum, path) => sum + gzipSize(join(dist, path)), 0);
}

/** One page's numbers: the median of its runs. */
export function pageNumbers(reports, dist) {
  const of = (read) => median(reports.map(read));
  return {
    score: of((r) => Math.round(r.categories.performance.score * 100)),
    lcpMs: of((r) => r.audits["largest-contentful-paint"].numericValue),
    cls: of((r) => r.audits["cumulative-layout-shift"].numericValue),
    jsBytes: of((r) => scriptBytes(r, dist)),
  };
}

/** What a page's numbers break. */
export function pageProblems(page, { score, lcpMs, cls, jsBytes }) {
  const problems = [];
  if (!(score >= LIMITS.score)) problems.push(`score ${score}, under ${LIMITS.score}`);
  if (!(lcpMs <= LIMITS.lcpMs)) {
    problems.push(`LCP ${(lcpMs / 1000).toFixed(2)} s, over ${LIMITS.lcpMs / 1000} s`);
  }
  if (!(cls <= LIMITS.cls)) problems.push(`CLS ${cls.toFixed(3)}, over ${LIMITS.cls}`);
  if (!(jsBytes <= LIMITS.jsBytes)) {
    problems.push(`JavaScript ${kb(jsBytes)} gzipped, over ${kb(LIMITS.jsBytes)}`);
  }
  return problems.map((problem) => `${page}: ${problem}`);
}

/** The reports in `dir`, by the path of the page they measured. */
export function reportsByPage(dir) {
  const pages = new Map();
  for (const name of readdirSync(dir).filter((n) => /^lhr-.*\.json$/.test(n))) {
    const report = JSON.parse(readFileSync(join(dir, name), "utf8"));
    const page = new URL(report.requestedUrl).pathname;
    pages.set(page, [...(pages.get(page) ?? []), report]);
  }
  return pages;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const web = fileURLToPath(new URL("..", import.meta.url));
  const dist = resolve(process.argv[2] ?? join(web, "dist"));
  const pages = reportsByPage(resolve(process.argv[3] ?? join(web, ".lighthouseci")));
  const problems = pages.size === 0 ? ["there are no Lighthouse runs to judge"] : [];

  for (const [page, reports] of [...pages].sort()) {
    const numbers = pageNumbers(reports, dist);
    console.log(
      `${page}: score ${numbers.score}, LCP ${(numbers.lcpMs / 1000).toFixed(2)} s, ` +
        `CLS ${numbers.cls.toFixed(3)}, JavaScript ${kb(numbers.jsBytes)} ` +
        `(median of ${reports.length})`,
    );
    problems.push(...pageProblems(page, numbers));
  }
  const files = dataFiles(dist);
  for (const [pattern, limit] of DATA_LIMITS) {
    const largest = files.filter((f) => pattern.test(f.path)).sort((a, b) => b.bytes - a.bytes)[0];
    if (largest) console.log(`${largest.path}: ${kb(largest.bytes)} of ${kb(limit)}`);
  }
  problems.push(...dataProblems(files));

  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exit(1);
  console.log("Within the performance budget");
}
