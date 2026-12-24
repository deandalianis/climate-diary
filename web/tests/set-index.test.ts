// The index the local MCP server reads and the files it lists (docs/design/mcp.md, "The
// data").
import { readFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import schema from "../schema/set-index.schema.json";
import { openDataSet } from "../src/lib/data/load";
import { isSetFile, setIndex } from "../src/lib/set-files";
import { sampleFiles, writeOutputSet } from "./helpers/output-set";

const validate = new Ajv2020({ allErrors: true }).compile(schema);

const index = (files = sampleFiles()) => setIndex(openDataSet(writeOutputSet({ files }).dir));

describe("the files the server reads", () => {
  it("are the series, projections, comparisons and the four tables", () => {
    for (const path of [
      "series/GRC.json",
      "projections/GRC.json",
      "compare/WLD.json",
      "countries.json",
      "measurements.json",
      "regions.json",
      "ranking.json",
    ]) {
      expect(isSetFile(path), path).toBe(true);
    }
    for (const path of [
      "map/temperature.mean.json",
      "stations/GRC.json",
      "town-stations/GRC/1.json",
      "comparison-era5.json",
      "manifest.json",
      "gsoy-country-series.parquet",
    ]) {
      expect(isSetFile(path), path).toBe(false);
    }
  });
});

describe("the index", () => {
  it("meets its schema and states the set", () => {
    const written = index();
    expect(validate(written), JSON.stringify(validate.errors)).toBe(true);
    expect(written).toMatchObject({
      format: 1,
      data_version: "2000.01.01",
      schema_version: 1,
      reference_period: [1991, 2020],
      base: "/files/2000.01.01/set/",
    });
  });

  it("lists each of those files of the manifest with its size, checksum and terms", () => {
    const { manifest } = openDataSet(writeOutputSet().dir);
    const written = index();
    const listed = manifest.files.filter((file) => isSetFile(file.path));
    expect(Object.keys(written.files).sort()).toEqual(listed.map((file) => file.path).sort());
    for (const file of listed) {
      const entry = written.files[file.path]!;
      expect(entry).toMatchObject({ bytes: file.bytes, sha256: file.sha256 });
      expect(written.terms[entry.terms]).toEqual({
        sources: file.sources,
        restricted: file.restricted,
      });
    }
  });

  it("names each different pair of terms once", () => {
    const { terms } = index();
    expect(new Set(terms.map((pair) => JSON.stringify(pair))).size).toBe(terms.length);
  });

  it("copies the licences and the sources, without their files, rejections and suppliers", () => {
    const { manifest } = openDataSet(writeOutputSet().dir);
    const written = index();
    expect(written.licences).toEqual(manifest.licences);
    expect(written.sources.map((source) => source.id)).toEqual(
      manifest.sources.map((source) => source.id),
    );
    for (const [i, source] of written.sources.entries()) {
      for (const key of ["files", "rejected", "suppliers"]) expect(source).not.toHaveProperty(key);
      expect(manifest.sources[i]).toMatchObject(source);
    }
  });

  it("lists only what a set has", () => {
    const files = Object.fromEntries(
      Object.entries(sampleFiles()).filter(([path]) => !/^(projections|compare)\//.test(path)),
    );
    const written = index(files);
    expect(validate(written), JSON.stringify(validate.errors)).toBe(true);
    expect(Object.keys(written.files).filter((p) => /^(projections|compare)\//.test(p))).toEqual(
      [],
    );
    expect(Object.keys(written.files)).toContain("series/GRC.json");
  });

  it("has a schema that refuses a field it does not know and a missing one", () => {
    const written = index();
    expect(validate({ ...written, extra: 1 })).toBe(false);
    expect(validate({ ...written, base: undefined })).toBe(false);
  });

  it("has no rule that would cache it for a day", () => {
    const headers = readFileSync(new URL("../deploy/_headers", import.meta.url), "utf8");
    const rules = headers.split(/\r?\n/).filter((line) => line.startsWith("/"));
    expect(rules).toContain("/files/*");
    const covering = rules.filter(
      (rule) =>
        rule !== "/*" && new RegExp(`^${rule.replace("*", ".*")}$`).test("/data/latest/index.json"),
    );
    expect(covering).toEqual([]);
  });
});
