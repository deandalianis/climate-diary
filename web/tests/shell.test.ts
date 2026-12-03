import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { unzipSync, zipSync } from "fflate";
import {
  NAVIGATION,
  codeFromSlug,
  countryPath,
  countrySlug,
  isCurrent,
  mapFilePath,
} from "../src/lib/paths";
import { effectiveTheme, isTheme } from "../src/lib/theme";
import { unpack } from "../scripts/fetch-data.mjs";
import { generateTypes } from "../scripts/gen-types.mjs";
import { writeOutputSet } from "./helpers/output-set";

describe("URLs", () => {
  it("are lower case and end in a slash", () => {
    expect(countrySlug("GRC")).toBe("grc");
    expect(countryPath("WLD")).toBe("/country/wld/");
    for (const { href } of NAVIGATION) {
      expect(href).toBe(href.toLowerCase());
      expect(href.endsWith("/")).toBe(true);
    }
  });

  it("turn a slug back into its code", () => {
    expect(codeFromSlug("grc")).toBe("GRC");
    expect(codeFromSlug("GRC")).toBeNull();
    expect(codeFromSlug("greece")).toBeNull();
  });

  it("put map files under their data version", () => {
    expect(mapFilePath("2026.12.02", "temperature.mean")).toBe(
      "/files/2026.12.02/map/temperature.mean.json",
    );
  });

  it("mark the current navigation entry", () => {
    expect(isCurrent("/", "/")).toBe(true);
    expect(isCurrent("/", "/about/")).toBe(false);
    expect(isCurrent("/country/", "/country/grc/")).toBe(true);
    expect(isCurrent("/data/", "/data")).toBe(true);
  });
});

describe("theme", () => {
  it("follows the system setting until the visitor chooses", () => {
    expect(effectiveTheme(null, true)).toBe("dark");
    expect(effectiveTheme(null, false)).toBe("light");
    expect(effectiveTheme("light", true)).toBe("light");
    expect(effectiveTheme("dark", false)).toBe("dark");
  });

  it("accepts only light and dark as a stored choice", () => {
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("system")).toBe(false);
    expect(isTheme(null)).toBe(false);
  });
});

describe("downloaded release", () => {
  function zipOf(bytes: Record<string, Buffer>) {
    return zipSync(
      Object.fromEntries(Object.entries(bytes).map(([k, v]) => [k, new Uint8Array(v)])),
    );
  }

  it("unpacks site-data.zip when every file matches the manifest", () => {
    const { bytes } = writeOutputSet();
    const manifest = bytes["manifest.json"];
    const entries = unpack(zipOf(bytes), manifest) as Record<string, Uint8Array>;
    expect(Object.keys(entries).sort()).toEqual(Object.keys(bytes).sort());
  });

  it("refuses a zip whose file differs from the manifest", () => {
    const { bytes } = writeOutputSet();
    const manifest = bytes["manifest.json"];
    const zip = zipOf({ ...bytes, "countries.json": Buffer.from("{}") });
    expect(() => unpack(zip, manifest)).toThrow(/countries.json in site-data.zip/);
  });

  it("refuses a zip with a path outside the set", () => {
    const { bytes } = writeOutputSet();
    const zip = zipOf({ ...bytes, "../evil.json": Buffer.from("{}") });
    expect(Object.keys(unzipSync(zip))).toContain("../evil.json");
    expect(() => unpack(zip, bytes["manifest.json"])).toThrow(/unexpected path/);
  });
});

describe("generated types", () => {
  it("match pipeline/schema/ (run `npm run types` after a schema change)", async () => {
    const committed = await readFile(new URL("../src/lib/data/schema.ts", import.meta.url), "utf8");
    expect(await generateTypes()).toBe(committed.replaceAll("\r\n", "\n"));
  });
});
