import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openDataSet } from "../src/lib/data/load";
import { SAMPLE_DIR, sampleFiles, setBytes } from "../scripts/sample-set.mjs";

describe("web/sample-data/", () => {
  it("is what scripts/sample-set.mjs writes (run `npm run sample` after changing it)", () => {
    for (const [path, bytes] of Object.entries(setBytes(sampleFiles()))) {
      expect(readFileSync(join(SAMPLE_DIR, ...path.split("/"))).equals(bytes), path).toBe(true);
    }
  });

  it("passes every check the build makes", () => {
    const data = openDataSet(SAMPLE_DIR);
    for (const code of Object.keys(data.countries())) data.series(code);
    for (const id of Object.keys(data.measurements())) data.map(id);
    expect(data.manifest.files.length).toBeGreaterThan(0);
  });
});
