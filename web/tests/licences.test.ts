import { describe, expect, it } from "vitest";
import { anyRestricted, fileTerms, restrictedLicences } from "../src/lib/data/licences";
import type { Manifest } from "../src/lib/data/schema";

const licence = (id: string, commercial_use: boolean) => ({
  id,
  name: `Licence ${id}`,
  url: `https://example.org/${id}`,
  commercial_use,
  conditions: "Credit the source.",
});

const file = (
  path: string,
  licences: [string, ...string[]],
  commercial_use: boolean,
  restricted: string[] = [],
) => ({
  path,
  bytes: 1,
  sha256: "0".repeat(64),
  sources: ["gsoy"] as [string],
  restricted,
  licences,
  commercial_use,
});

function manifest(files: Manifest["files"]): Manifest {
  return {
    schema_version: 1,
    data_version: "2026.11.28",
    generated_at: "2026-12-03T10:15:00Z",
    pipeline: { version: "0.1.0", commit: null, dirty: null },
    licences: [licence("ncei", true), licence("ecad", false)],
    sources: [
      {
        id: "gsoy",
        name: "GSOY",
        licence: "No licence stated",
        licences: ["ncei"],
        restricted_licences: ["ecad"],
        suppliers: [],
        credit: "NOAA NCEI",
        citation: null,
        date: null,
        files: [],
      },
    ],
    measurements: [
      {
        id: "temperature.mean",
        name: "Mean temperature",
        unit: "°C",
        anomaly_unit: "°C",
        decimals: 2,
        anomaly_decimals: 2,
        trend_decimals: 3,
      },
    ],
    files,
  };
}

describe("file licences", () => {
  it("are looked up by ID and keep the file's commercial-use mark", () => {
    const series = file("tables/country-series-restricted.parquet", ["ecad", "ncei"], false, [
      "gsoy",
    ]);
    const stations = file("tables/stations.parquet", ["ncei"], true);
    const set = manifest([series, stations]);
    const restricted = fileTerms(set)(series);
    expect(restricted.licences.map((l) => l.name)).toEqual(["Licence ecad", "Licence ncei"]);
    expect(restricted.commercialUse).toBe(false);
    expect(fileTerms(set)(stations).commercialUse).toBe(true);
    expect(anyRestricted(set)).toBe(true);
  });

  it("refuse a licence the manifest does not define", () => {
    const countries = file("countries.json", ["odbl"], true);
    const set = manifest([countries]);
    expect(() => fileTerms(set)(countries)).toThrow(/odbl/);
    expect(anyRestricted(set)).toBe(false);
  });
});

describe("the licences of a file's restricted values", () => {
  it("are those of the sources the file lists as restricted", () => {
    const series = file("series/GRC.json", ["ecad", "ncei"], false, ["gsoy"]);
    const map = file("map/temperature.mean.json", ["ncei"], true);
    const set = manifest([series, map]);
    expect(restrictedLicences(set, "series/GRC.json").map((l) => l.id)).toEqual(["ecad"]);
    expect(restrictedLicences(set, "map/temperature.mean.json")).toEqual([]);
    expect(restrictedLicences(set, "series/XXX.json")).toEqual([]);
  });
});
