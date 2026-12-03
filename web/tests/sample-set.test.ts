import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { openDataSet } from "../src/lib/data/load";
import { SAMPLE_DIR, sampleFiles, setBytes } from "../scripts/sample-set.mjs";

describe("web/sample-data/", () => {
  it("is what scripts/sample-set.mjs writes (run `npm run sample` after changing it)", () => {
    const expected = setBytes(sampleFiles());
    for (const [path, bytes] of Object.entries(expected)) {
      expect(readFileSync(join(SAMPLE_DIR, ...path.split("/"))).equals(bytes), path).toBe(true);
    }
    const present = readdirSync(SAMPLE_DIR, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) =>
        relative(SAMPLE_DIR, join(entry.parentPath, entry.name)).replaceAll("\\", "/"),
      );
    expect(present.sort()).toEqual(Object.keys(expected).sort());
  });

  it("passes every check the build makes", () => {
    const data = openDataSet(SAMPLE_DIR);
    for (const code of Object.keys(data.countries())) data.series(code);
    for (const id of Object.keys(data.measurements())) data.map(id);
    expect(data.manifest.files.length).toBeGreaterThan(0);
  });
});
