import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  dataFiles,
  dataProblems,
  foreignProblems,
  mapProblems,
  pageNumbers,
  pageProblems,
  reportsByPage,
} from "../scripts/check-budget.mjs";

const root = mkdtempSync(join(tmpdir(), "budget-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function put(name: string, content: string) {
  const path = join(root, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

put("dist/_astro/page.js", "let a = 1;");
put("dist/_astro/worker.mjs", "let b = 2;");
put("dist/files/2026.01.01/map/temperature.json", "[1]");

const item = (url: string, resourceType?: string) => ({ url, resourceType });

const report = (score: number, lcp: number) => ({
  requestedUrl: "http://localhost:1234/data/",
  categories: { performance: { score } },
  audits: {
    "largest-contentful-paint": { numericValue: lcp },
    "cumulative-layout-shift": { numericValue: 0 },
    "network-requests": {
      details: {
        items: [
          item("http://localhost:1234/data/"),
          item("http://localhost:1234/_astro/page.js"),
          item("http://localhost:1234/_astro/page.js"),
          item("http://localhost:1234/_astro/worker.mjs"),
        ],
      },
    },
  },
});

describe("performance budget", () => {
  const dist = join(root, "dist");

  it("takes the median run and counts each script once, gzipped", () => {
    const numbers = pageNumbers([report(0.5, 3000), report(0.95, 1000), report(0.92, 2000)], dist);

    expect(numbers).toMatchObject({ score: 92, lcpMs: 2000, cls: 0 });
    // Two tiny files: their gzip headers and contents, not the three requests.
    expect(numbers.jsBytes).toBeGreaterThan(40);
    expect(numbers.jsBytes).toBeLessThan(80);
  });

  it("accepts a page at the limits and names every limit broken", () => {
    const limits = { score: 90, lcpMs: 2500, cls: 0.1, jsBytes: 150_000 };
    expect(pageProblems("/", limits)).toEqual([]);

    const over = { score: 89, lcpMs: 2501, cls: 0.101, jsBytes: 150_001 };
    expect(pageProblems("/", over)).toHaveLength(4);
  });

  it("fails on a number Lighthouse could not measure", () => {
    const page = { score: NaN, lcpMs: NaN, cls: NaN, jsBytes: NaN };
    expect(pageProblems("/", page)).toHaveLength(4);
  });

  it("caps the scripts that only the drawn map loads", () => {
    const page = (jsBytes: number) => ({
      score: 100,
      lcpMs: 1,
      cls: 0,
      jsBytes,
      mapWorker: true,
    });

    expect(mapProblems(page(460_000), page(10_000))).toEqual([]);
    expect(mapProblems(page(460_001), page(10_000))).toEqual([
      "the map's JavaScript is 450.0 KB gzipped, over 450.0 KB",
    ]);
    expect(mapProblems({ ...page(300_000), mapWorker: false }, page(10_000))).toHaveLength(1);
    expect(mapProblems(undefined, page(10_000))).toHaveLength(1);
  });

  it("sees whether the map's worker ran, and refuses a script from elsewhere", () => {
    const run = report(1, 1);
    expect(pageNumbers([run], dist)).toMatchObject({ mapWorker: false, foreign: [] });

    put("dist/_astro/maplibre-gl-worker.abc.mjs", "let c = 3;");
    run.audits["network-requests"].details.items.push(
      item("http://localhost:1234/_astro/maplibre-gl-worker.abc.mjs"),
      item("https://elsewhere.example/tag.js", "Script"),
    );
    const numbers = pageNumbers([run], dist);

    expect(numbers.mapWorker).toBe(true);
    expect(foreignProblems("/?map", numbers)).toEqual([
      "/?map: script from another host: https://elsewhere.example/tag.js",
    ]);
  });

  it("groups the reports by the page asked for", () => {
    put("runs/lhr-1.json", JSON.stringify(report(1, 1)));
    put("runs/lhr-2.json", JSON.stringify(report(1, 1)));
    put("runs/assertion-results.json", "[]");

    expect([...reportsByPage(join(root, "runs"))].map(([p, r]) => [p, r.length])).toEqual([
      ["/data/", 2],
    ]);
  });

  it("holds each kind of data file to its limit", () => {
    expect(dataProblems(dataFiles(dist))).toEqual([]);
    expect(dataProblems([{ path: "a.json", bytes: 1, limit: undefined }])).toEqual([
      "a.json is a data file with no limit",
    ]);
    expect(dataProblems([{ path: "a.csv", bytes: 61_000, limit: 60_000 }])).toEqual([
      "a.csv is 61.0 KB gzipped, over 60.0 KB",
    ]);
    expect(dataProblems([])).toHaveLength(1);
  });
});
