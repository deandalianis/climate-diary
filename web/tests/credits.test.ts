import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { SOURCE_CREDITS, SUPPLIER_CREDITS } from "../src/lib/credits";
import { shippedLibraries } from "../src/lib/software";

const pipeline = fileURLToPath(new URL("../../pipeline/src/climate_diary/", import.meta.url));

describe("source credits on the About page", () => {
  it("cover every source the pipeline reads or publishes", () => {
    const adapters = readdirSync(join(pipeline, "sources"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
      .map((entry) => entry.name);
    const published = Object.keys(
      JSON.parse(readFileSync(join(pipeline, "publish", "sources.json"), "utf8")) as object,
    );
    const credited = SOURCE_CREDITS.map((source) => source.id);
    expect(credited).toEqual(expect.arrayContaining([...new Set([...adapters, ...published])]));
    expect(new Set(credited).size).toBe(credited.length);
  });

  it("link the licence wherever the terms are CC BY 4.0", () => {
    const licensed = [...SOURCE_CREDITS, ...SUPPLIER_CREDITS].filter((credit) =>
      credit.terms.includes("CC BY 4.0"),
    );
    expect(licensed.length).toBeGreaterThan(0);
    for (const credit of licensed) {
      expect(credit.links.map((link) => link.href)).toContain(
        "https://creativecommons.org/licenses/by/4.0/",
      );
    }
  });
});

describe("libraries shipped to the browser", () => {
  let root: string | undefined;
  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  function project(dependencies: Record<string, string> | undefined): string {
    root = mkdtempSync(join(tmpdir(), "cd-software-"));
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "web", dependencies }));
    return root;
  }

  function install(dir: string, name: string, files: Record<string, string>): void {
    const folder = join(dir, "node_modules", ...name.split("/"));
    mkdirSync(folder, { recursive: true });
    for (const [file, text] of Object.entries(files)) writeFileSync(join(folder, file), text);
  }

  it("are none when the project has no runtime dependencies", () => {
    expect(shippedLibraries(project(undefined))).toEqual([]);
  });

  it("carry each one's version, licence and licence text, by name", () => {
    const dir = project({ zeta: "1.0.0", "@scope/alpha": "2.0.0" });
    install(dir, "zeta", {
      "package.json": JSON.stringify({ version: "1.0.0", license: "MIT" }),
      LICENSE: "Copyright Zeta",
    });
    install(dir, "@scope/alpha", {
      "package.json": JSON.stringify({ version: "2.0.0", license: "BSD-3-Clause" }),
      "LICENSE.txt": "Copyright Alpha",
    });
    expect(shippedLibraries(dir)).toEqual([
      { name: "@scope/alpha", version: "2.0.0", licence: "BSD-3-Clause", text: "Copyright Alpha" },
      { name: "zeta", version: "1.0.0", licence: "MIT", text: "Copyright Zeta" },
    ]);
  });

  it("stop the build when a licence text cannot be shown", () => {
    const dir = project({ bare: "1.0.0" });
    install(dir, "bare", { "package.json": JSON.stringify({ version: "1.0.0", license: "MIT" }) });
    expect(() => shippedLibraries(dir)).toThrow(/bare/);
  });
});
