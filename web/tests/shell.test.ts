import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  NAVIGATION,
  codeFromSlug,
  countryPath,
  countrySlug,
  currentOf,
  mapFilePath,
} from "../src/lib/paths";
import { effectiveTheme, isTheme } from "../src/lib/theme";
import { generateTypes } from "../scripts/gen-types.mjs";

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
    expect(currentOf("/", "/")).toBe("page");
    expect(currentOf("/", "/about/")).toBeUndefined();
    expect(currentOf("/countries/", "/countries/")).toBe("page");
    expect(currentOf("/countries/", "/country/grc/")).toBe("true");
    expect(currentOf("/data/", "/data")).toBe("page");
    expect(currentOf("/use-with-ai/", "/use-with-ai/")).toBe("page");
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

describe("generated types", () => {
  it("match pipeline/schema/ (run `npm run types` after a schema change)", async () => {
    const committed = await readFile(new URL("../src/lib/data/schema.ts", import.meta.url), "utf8");
    expect(await generateTypes()).toBe(committed.replaceAll("\r\n", "\n"));
  });
});
