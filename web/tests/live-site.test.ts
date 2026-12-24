import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CHECKED_SOURCES,
  MAX_LAG_DAYS,
  checkLiveSite,
  lagLimit,
} from "../scripts/check-live-site.mjs";

const SITE = "https://site.example";
const RELEASE = "https://github.com/deandalianis/climate-diary/releases/download";
const VERSION = "2026.12.03";
const HOME = "<!doctype html><title>Climate Diary: world climate map</title>";
const MAP = JSON.stringify({ values: [1, 2, 3] });

const source = (id: string, name: string) => ({
  id,
  files: [{ url: `https://${id}.example/${name}` }],
});

const manifest = {
  data_version: VERSION,
  files: [
    {
      path: "map/temperature.mean.json",
      bytes: Buffer.byteLength(MAP),
      sha256: createHash("sha256").update(MAP).digest("hex"),
    },
  ],
  sources: [
    source("gsoy", "gsoy.tar.gz"),
    source("ghcnm", "ghcnm.tar.gz"),
    source("naturalearth", "countries.zip"),
  ],
};

const SERIES = JSON.stringify({ code: "WLD" });
const index = {
  format: 1,
  data_version: VERSION,
  base: `/files/${VERSION}/set/`,
  files: {
    "series/GRC.json": { bytes: 1, sha256: "0".repeat(64), terms: 0 },
    "series/WLD.json": {
      bytes: Buffer.byteLength(SERIES),
      sha256: createHash("sha256").update(SERIES).digest("hex"),
      terms: 0,
    },
  },
};
const INDEX_URL = `${SITE}/data/latest/index.json`;
const SERIES_URL = `${SITE}/files/${VERSION}/set/series/WLD.json`;

type Answer = () => Response;

const ok =
  (body: string, headers: Record<string, string> = {}): Answer =>
  () =>
    new Response(body, { status: 200, headers });
const status =
  (code: number): Answer =>
  () =>
    new Response("", { status: code });
const modified = (day: string) => ok("", { "last-modified": new Date(day).toUTCString() });

/** A healthy site and sources, with some answers replaced. */
function answers(changes: Record<string, Answer> = {}): Record<string, Answer> {
  return {
    [`${SITE}/`]: ok(HOME),
    [`${SITE}/data/latest/manifest.json`]: () =>
      new Response(null, {
        status: 302,
        headers: { location: `${RELEASE}/data-${VERSION}/manifest.json` },
      }),
    [`${RELEASE}/data-${VERSION}/manifest.json`]: ok(JSON.stringify(manifest)),
    [`${SITE}/files/${VERSION}/map/temperature.mean.json`]: ok(MAP),
    [INDEX_URL]: ok(JSON.stringify(index)),
    [SERIES_URL]: ok(SERIES),
    "https://gsoy.example/gsoy.tar.gz": modified("2026-11-28T05:00:00Z"),
    "https://ghcnm.example/ghcnm.tar.gz": modified("2026-12-05T01:00:00Z"),
    ...changes,
  };
}

async function check(changes: Record<string, Answer> = {}, maxLagDays?: number) {
  const known = answers(changes);
  const asked: string[] = [];
  const fetch = async (url: string) => {
    asked.push(url);
    const answer = known[url];
    if (!answer) throw new Error(`unexpected request: ${url}`);
    return answer();
  };
  const result = await checkLiveSite({ site: SITE, fetch, maxLagDays, pause: async () => {} });
  return { ...result, asked };
}

describe("the live site check", () => {
  it("passes a site whose pages, data file and data version are in order", async () => {
    const { problems, warnings, notes, asked } = await check();
    expect(problems).toEqual([]);
    expect(warnings).toEqual([]);
    expect(notes.join("\n")).toContain(VERSION);
    // Natural Earth never starts a refresh, so it is not asked.
    expect(asked.join("\n")).not.toContain("naturalearth.example");
  });

  it("reports a home page that is down, after three tries", async () => {
    const { problems, asked } = await check({ [`${SITE}/`]: status(503) });
    expect(problems).toEqual([`${SITE}/: HTTP 503`]);
    expect(asked.filter((url) => url === `${SITE}/`)).toHaveLength(3);
  });

  it("lets one failed try pass", async () => {
    let tries = 0;
    const { problems } = await check({
      [`${SITE}/`]: () => {
        if (tries++ === 0) throw new Error("connection reset");
        return new Response(HOME);
      },
    });
    expect(problems).toEqual([]);
  });

  it("reports a home page that is not the site's", async () => {
    const { problems } = await check({ [`${SITE}/`]: ok("<title>Parked domain</title>") });
    expect(problems).toEqual([`${SITE}/ is not titled Climate Diary`]);
  });

  it("reports a home page that shows the sample", async () => {
    const { problems } = await check({
      [`${SITE}/`]: ok(`${HOME}<p>This build shows made-up sample data, not climate records.</p>`),
    });
    expect(problems).toEqual([`${SITE}/ says it shows sample data`]);
  });

  it("reports a latest manifest that leads to no release", async () => {
    const { problems } = await check({ [`${SITE}/data/latest/manifest.json`]: status(404) });
    expect(problems).toEqual([
      `${SITE}/data/latest/manifest.json: HTTP 404, no redirect to a data release`,
    ]);
  });

  it("reports a release whose manifest cannot be read", async () => {
    const url = `${RELEASE}/data-${VERSION}/manifest.json`;
    const { problems } = await check({ [url]: status(404) });
    expect(problems).toEqual([`${url}: HTTP 404`]);
  });

  it("reports a data file that is missing or differs from the manifest", async () => {
    const url = `${SITE}/files/${VERSION}/map/temperature.mean.json`;
    expect((await check({ [url]: status(404) })).problems).toEqual([`${url}: HTTP 404`]);
    expect((await check({ [url]: ok("<html>") })).problems).toEqual([
      `${url} differs from the manifest of data-${VERSION}`,
    ]);
  });

  it("reports an index that is missing or is not one", async () => {
    expect((await check({ [INDEX_URL]: status(404) })).problems).toEqual([
      `${INDEX_URL}: HTTP 404`,
    ]);
    const other = JSON.stringify({ ...index, format: 2 });
    expect((await check({ [INDEX_URL]: ok(other) })).problems).toEqual([
      `${INDEX_URL} has format 2, not 1`,
    ]);
    const empty = JSON.stringify({ ...index, files: {} });
    expect((await check({ [INDEX_URL]: ok(empty) })).problems).toEqual([
      `${INDEX_URL} lists no files`,
    ]);
  });

  it("reports an index of another version than the site shows", async () => {
    const old = JSON.stringify({ ...index, data_version: "2026.11.26" });
    expect((await check({ [INDEX_URL]: ok(old) })).problems).toEqual([
      `${INDEX_URL} is of data version 2026.11.26, the site shows ${VERSION}`,
    ]);
  });

  it("reports a file of the index that is missing or differs from it", async () => {
    expect((await check({ [SERIES_URL]: status(404) })).problems).toEqual([
      `${SERIES_URL}: HTTP 404`,
    ]);
    expect((await check({ [SERIES_URL]: ok("{}") })).problems).toEqual([
      `${SERIES_URL} differs from ${INDEX_URL}`,
    ]);
  });

  it("fetches the first file of an index that has no series of the world", async () => {
    const other = {
      ...index,
      files: { "countries.json": index.files["series/WLD.json"] },
    };
    const url = `${SITE}/files/${VERSION}/set/countries.json`;
    const { problems } = await check({ [INDEX_URL]: ok(JSON.stringify(other)), [url]: ok(SERIES) });
    expect(problems).toEqual([]);
  });

  it("reports data older than the limit against the newest source file", async () => {
    const newer = { "https://ghcnm.example/ghcnm.tar.gz": modified("2026-12-14T01:00:00Z") };
    expect((await check(newer)).problems).toEqual([
      `the site shows data version ${VERSION}, 11 days older than ghcnm (2026-12-14); ` +
        `the limit is ${MAX_LAG_DAYS} days`,
    ]);
    expect((await check(newer, 11)).problems).toEqual([]);
  });

  it("counts a rerun's version by its date", async () => {
    const rerun = `${RELEASE}/data-${VERSION}.1/manifest.json`;
    const { problems } = await check({
      [`${SITE}/data/latest/manifest.json`]: () =>
        new Response(null, { status: 302, headers: { location: rerun } }),
      [rerun]: ok(JSON.stringify({ ...manifest, data_version: `${VERSION}.1` })),
      [`${SITE}/files/${VERSION}.1/map/temperature.mean.json`]: ok(MAP),
      [INDEX_URL]: ok(
        JSON.stringify({
          ...index,
          data_version: `${VERSION}.1`,
          base: `/files/${VERSION}.1/set/`,
        }),
      ),
      [`${SITE}/files/${VERSION}.1/set/series/WLD.json`]: ok(SERIES),
    });
    expect(problems).toEqual([]);
  });

  it("warns about a source that does not answer", async () => {
    const { problems, warnings } = await check({
      "https://gsoy.example/gsoy.tar.gz": status(503),
    });
    expect(problems).toEqual([]);
    expect(warnings).toEqual(["https://gsoy.example/gsoy.tar.gz: HTTP 503"]);
  });

  it("asks the source files all at once, so a hanging host does not delay the others", async () => {
    const known = answers();
    const waiting: (() => void)[] = [];
    const fetch = async (url: string) => {
      // No source answers until both have been asked.
      if (url.includes(".tar.gz")) {
        await new Promise<void>((answer) => {
          waiting.push(answer);
          if (waiting.length === 2) for (const next of waiting) next();
        });
      }
      return known[url]!();
    };
    const { problems } = await checkLiveSite({ site: SITE, fetch, pause: async () => {} });
    expect(problems).toEqual([]);
  });

  it("fails when no source answers, as freshness is then unknown", async () => {
    const { problems } = await check({
      "https://gsoy.example/gsoy.tar.gz": status(503),
      "https://ghcnm.example/ghcnm.tar.gz": ok(""),
    });
    expect(problems).toEqual(["no source gave a file date, so freshness is unknown"]);
  });

  it("asks the sources whose change starts a refresh", () => {
    const python = readFileSync(
      new URL("../../pipeline/src/climate_diary/refresh.py", import.meta.url),
      "utf8",
    );
    const list = /^CHECKED_SOURCES = \(([^)]*)\)/m.exec(python)![1]!;
    expect([...CHECKED_SOURCES]).toEqual([...list.matchAll(/"([^"]+)"/g)].map((match) => match[1]));
  });
});

describe("the freshness limit", () => {
  it("is 10 days unless MAX_LAG_DAYS names another", () => {
    expect(lagLimit(undefined)).toBe(10);
    expect(lagLimit("")).toBe(10);
    expect(lagLimit("-1")).toBe(-1);
    expect(() => lagLimit("ten")).toThrow("MAX_LAG_DAYS");
  });
});
