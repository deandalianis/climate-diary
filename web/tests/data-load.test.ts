import { rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DataError, dataDir, openDataSet } from "../src/lib/data/load";
import { mapStateOptions, sortedCountries } from "../src/lib/data/site";
import { VERSION, defaultFiles, writeOutputSet } from "./helpers/output-set";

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
    expect(data.manifest.data_version).toBe(VERSION);
    expect(data.measurements()["temperature.mean"]?.decimals).toBe(2);
    expect(data.countries()["GRC"]?.stations).toBe(32);
    const series = data.series("GRC");
    expect(series?.measurements["temperature.mean"]?.value).toEqual([17.1, null, 18.2]);
    expect(data.map("temperature.mean")?.last_year).toBe(2021);
  });

  it("gives null for a series or map the set does not have", () => {
    const data = openDataSet(write().dir);
    expect(data.series("ATA")).toBeNull();
    expect(data.map("precipitation.total")).toBeNull();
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
    const files = defaultFiles();
    const series = structuredClone(files["series/GRC.json"]) as {
      measurements: Record<string, Record<string, unknown>>;
    };
    // A station-derived series must say why each year is not shown.
    delete series.measurements["temperature.mean"]?.["reason"];
    const data = openDataSet(write({ files: { ...files, "series/GRC.json": series } }).dir);
    expect(() => data.series("GRC")).toThrow(/series\/GRC.json does not match its schema/);
  });

  it("fails when a file is from another data version", () => {
    const files = defaultFiles();
    const map = { ...(files["map/temperature.mean.json"] as object), data_version: "2026.01.01" };
    const data = openDataSet(write({ files: { ...files, "map/temperature.mean.json": map } }).dir);
    expect(() => data.map("temperature.mean")).toThrow(/from data version 2026.01.01/);
  });
});

describe("dataDir", () => {
  const web = resolve("/site/web");

  it("takes DATA_DIR, relative to web/", () => {
    expect(dataDir({ DATA_DIR: "../pipeline/data/publish/x" }, web)).toBe(
      resolve("/site/pipeline/data/publish/x"),
    );
  });

  it("is .data/<version> of web/data-version.txt without DATA_DIR", () => {
    // The real web/ folder: its data-version.txt names the version.
    expect(dataDir({}, __WEB_ROOT__)).toMatch(/[\\/]\.data[\\/]\d{4}\.\d{2}\.\d{2}(\.\d+)?$/);
  });

  it("fails without DATA_DIR or a data-version.txt", () => {
    expect(() => dataDir({}, web)).toThrow(DataError);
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
      spans: { "temperature.mean": { first: 2019, last: 2021 } },
      defaultMeasurement: "temperature.mean",
    });
  });
});
