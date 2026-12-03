// The map's boundary file (docs/design/world-map.md, "Loading"), as scripts/boundaries.mjs
// writes it: one feature per ISO 3166-1 code, nothing but the code, named by its hash.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BOUNDARIES_CREDIT, BOUNDARIES_URL } from "../src/lib/map/boundaries";

const web = fileURLToPath(new URL("..", import.meta.url));
const dir = join(web, "public/boundaries");
const bytes = readFileSync(join(web, "public", BOUNDARIES_URL));
const collection = JSON.parse(bytes.toString("utf-8")) as {
  type: string;
  features: { type: string; properties: Record<string, unknown>; geometry: { type: string } }[];
};

describe("boundary file", () => {
  it("is the only file in public/boundaries/ and is named by its SHA-256", () => {
    expect(readdirSync(dir)).toEqual([BOUNDARIES_URL.split("/").at(-1)]);
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
    expect(BOUNDARIES_URL).toBe(`/boundaries/countries.${hash}.geojson`);
  });

  it("has the 249 ISO 3166-1 entries, keyed by iso3 and nothing else", () => {
    expect(collection.type).toBe("FeatureCollection");
    const codes = collection.features.map((f) => f.properties["iso3"]);
    expect(codes).toHaveLength(249);
    expect(new Set(codes).size).toBe(249);
    for (const feature of collection.features) {
      expect(Object.keys(feature.properties)).toEqual(["iso3"]);
      expect(feature.properties["iso3"]).toMatch(/^[A-Z]{3}$/);
      expect(["Polygon", "MultiPolygon"]).toContain(feature.geometry.type);
    }
  });

  it("carries Natural Earth's credit", () => {
    expect(BOUNDARIES_CREDIT).toBe("Made with Natural Earth");
  });

  it("stays small enough to load after the first paint", () => {
    expect(bytes.length).toBeLessThan(300 * 1024);
  });

  it("has every country of the sample set", () => {
    const countries = JSON.parse(
      readFileSync(join(web, "sample-data/countries.json"), "utf-8"),
    ) as Record<string, { kind: string }>;
    const codes = new Set(collection.features.map((f) => f.properties["iso3"]));
    for (const [code, entry] of Object.entries(countries))
      if (entry.kind === "country") expect(codes).toContain(code);
  });
});
