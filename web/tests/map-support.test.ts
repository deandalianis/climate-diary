import { rmSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { openDataSet } from "../src/lib/data/load";
import { supportFile } from "../src/lib/data/support";
import { sampleFiles, writeOutputSet } from "./helpers/output-set";

const dirs: string[] = [];
afterAll(() => dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function open(files = sampleFiles()) {
  const set = writeOutputSet({ files });
  dirs.push(set.dir);
  return openDataSet(set.dir);
}

describe("supportFile", () => {
  it("puts the series' station and box counts on the map file's years", () => {
    const data = open();
    const map = data.map("temperature.mean")!;
    const file = supportFile(data, "temperature.mean");
    expect(file.first_year).toBe(map.first_year);
    expect(Object.keys(file.countries)).toEqual(Object.keys(map.countries));
    const series = data.series("GRC")!.measurements["temperature.mean"]!;
    expect(file.countries["GRC"]).toEqual({ stations: series.stations, boxes: series.boxes });
  });

  it("stops when a mapped country has no series of the map's source", () => {
    const files = sampleFiles();
    files["map/temperature.mean.json"].countries.GRC.source = "other";
    expect(() => supportFile(open(files), "temperature.mean")).toThrow(/no such series/);
  });
});
