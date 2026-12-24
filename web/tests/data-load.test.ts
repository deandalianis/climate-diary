import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DataError, dataDir, isSample, openDataSet } from "../src/lib/data/load";
import { mapStateOptions, sortedCountries } from "../src/lib/data/site";
import { isFires } from "../src/lib/fires";
import { sampleFiles, writeOutputSet } from "./helpers/output-set";

const made: string[] = [];
function write(...args: Parameters<typeof writeOutputSet>) {
  const set = writeOutputSet(...args);
  made.push(set.dir);
  return set;
}
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("openDataSet", () => {
  it("reads a set's files as typed values", () => {
    const data = openDataSet(write().dir);
    expect(data.manifest.data_version).toBe("2000.01.01");
    expect(data.measurements()["temperature.mean"]?.decimals).toBe(2);
    expect(data.countries()["GRC"]?.stations).toBe(32);
    const series = data.series("GRC")?.measurements["temperature.mean"];
    expect(series?.first_year).toBe(1950);
    // Greece's sample series starts in 1959: the years before are null, not zero.
    expect(series?.value.slice(8, 10).map((v) => v === null)).toEqual([true, false]);
    expect(data.series("WLD")?.measurements["co2.concentration.sample"]?.uncertainty).toBeDefined();
    expect(data.map("temperature.mean")?.last_year).toBe(2025);
  });

  it("gives null for a series or map the set does not have", () => {
    const data = openDataSet(write().dir);
    expect(data.series("ATA")).toBeNull();
    expect(data.map("temperature.max")).toBeNull();
  });

  it("leaves out the fires, which no page shows yet", () => {
    const files = sampleFiles();
    const greece = files["series/GRC.json"] as { measurements: Record<string, unknown> };
    const only = Object.fromEntries(
      Object.entries(greece.measurements).filter(([id]) => isFires(id)),
    );
    expect(Object.keys(only)).toHaveLength(3);
    // A country with nothing but fires reads like one without data
    const antarctica = { ...greece, code: "ATA", name: "Antarctica", measurements: only };
    const data = openDataSet(write({ files: { ...files, "series/ATA.json": antarctica } }).dir);
    expect(data.manifest.measurements.some((m) => isFires(m.id))).toBe(true);
    expect(data.series("ATA")).toBeNull();
    const shown = Object.keys(data.series("GRC")?.measurements ?? {});
    expect(shown).toContain("temperature.mean");
    expect(shown.some(isFires)).toBe(false);
    for (const entry of Object.values(data.countries())) {
      expect(Object.keys(entry.measurements).some(isFires)).toBe(false);
    }
    expect(Object.keys(mapStateOptions(data).spans).some(isFires)).toBe(false);
  });

  it("fails when there is no manifest", () => {
    const { dir } = write();
    rmSync(join(dir, "manifest.json"));
    expect(() => openDataSet(dir)).toThrow(/manifest.json is missing/);
  });

  it("refuses a schema version the site does not read", () => {
    expect(() => openDataSet(write({ schemaVersion: 2 }).dir)).toThrow(
      /schema_version 2; this site reads 1/,
    );
  });

  it("fails when a file differs from its checksum in the manifest", () => {
    const { dir } = write({ tamper: { "countries.json": "{}" } });
    expect(() => openDataSet(dir)).toThrow(DataError);
    expect(() => openDataSet(dir)).toThrow(/countries.json does not match its size or SHA-256/);
  });

  it("fails when a listed file is missing", () => {
    const { dir } = write();
    rmSync(join(dir, "series", "GRC.json"));
    expect(() => openDataSet(dir)).toThrow(
      /series\/GRC.json is listed in the manifest but missing/,
    );
  });

  it("fails when a file does not match its schema", () => {
    const files = sampleFiles();
    const series = structuredClone(files["series/GRC.json"]) as {
      measurements: Record<string, Record<string, unknown>>;
    };
    // A station-derived series must say why each year is not shown.
    delete series.measurements["temperature.mean"]?.["reason"];
    const data = openDataSet(write({ files: { ...files, "series/GRC.json": series } }).dir);
    expect(() => data.series("GRC")).toThrow(/series\/GRC.json does not match its schema/);
  });

  it("fails when a file is from another data version", () => {
    const files = sampleFiles();
    const map = { ...(files["map/temperature.mean.json"] as object), data_version: "2026.01.01" };
    const data = openDataSet(write({ files: { ...files, "map/temperature.mean.json": map } }).dir);
    expect(() => data.map("temperature.mean")).toThrow(/from data version 2026.01.01/);
  });
});

describe("dataDir", () => {
  it("takes DATA_DIR, relative to web/", () => {
    expect(dataDir({ DATA_DIR: "../pipeline/data/publish/x" }, resolve("/site/web"))).toBe(
      resolve("/site/pipeline/data/publish/x"),
    );
  });

  it("takes web/.data/ when it holds a set", () => {
    const { dir } = write();
    const web = mkdtempSync(join(tmpdir(), "climate-diary-web-"));
    made.push(web);
    cpSync(dir, join(web, ".data"), { recursive: true });
    expect(dataDir({}, web)).toBe(join(web, ".data"));
  });

  it("falls back to the committed sample", () => {
    const web = resolve("/site/web");
    expect(dataDir({}, web)).toBe(join(web, "sample-data"));
  });
});

describe("site helpers", () => {
  it("lists regions first, then countries by name", () => {
    const list = sortedCountries({
      ZAF: { name: "South Africa", kind: "country", stations: 1, measurements: {} },
      ALA: { name: "Åland", kind: "country", stations: 1, measurements: {} },
      WLD: { name: "World", kind: "region", stations: 0, measurements: {} },
    });
    expect(list.map((c) => c.code)).toEqual(["WLD", "ALA", "ZAF"]);
  });

  it("takes the map years from the map files", () => {
    const options = mapStateOptions(openDataSet(write().dir));
    expect(options).toEqual({
      spans: {
        "co2.emissions.fossil": { first: 1950, last: 2025 },
        "co2.emissions.fossil_per_person": { first: 1950, last: 2025 },
        "precipitation.total": { first: 1950, last: 2025 },
        "temperature.mean": { first: 1950, last: 2025 },
      },
      defaultMeasurement: "temperature.mean",
    });
  });

  it("knows the sample set by its source", () => {
    const { manifest } = openDataSet(write().dir);
    expect(isSample(manifest)).toBe(true);
    const [first] = manifest.sources;
    expect(isSample({ ...manifest, sources: [{ ...first, id: "gsoy" }] })).toBe(false);
  });
});
