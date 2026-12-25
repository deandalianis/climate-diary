import { describe, expect, it } from "vitest";
import type { Manifest, Series } from "../src/lib/data/schema";
import {
  COUNTRY_CSV_COLUMNS,
  TABLES,
  bytesOf,
  contentsOf,
  countryCsv,
  formatOf,
  redirectRules,
  tableFile,
  tableOf,
} from "../src/lib/downloads";
import { countryCsvPath, latestAssetPath } from "../src/lib/paths";
import { releaseAssets } from "../src/lib/release";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

type Entry = Series["measurements"][string];

function entry(changes: Partial<Entry>): Entry {
  return {
    source: "gsoy",
    status: "shown",
    unit: "°C",
    anomaly_unit: "°C",
    normal: 17.5,
    first_year: 2000,
    value: [17.1, null, 18.25],
    anomaly: [-0.4, null, 0.75],
    anomaly_low: [-0.6, null, 0.5],
    anomaly_high: [-0.2, null, 1],
    stations: [12, 2, 13],
    boxes: [5, 1, 6],
    reason: [null, "too few stations", null],
    decades: [],
    normals: [],
    trends: [],
    ...changes,
  } as Entry;
}

function series(measurements: Record<string, Entry>): Series {
  return {
    schema_version: 1,
    data_version: "2026.12.03",
    code: "GRC",
    name: "Greece",
    kind: "country",
    measurements,
  } as Series;
}

const HEADER = COUNTRY_CSV_COLUMNS.map((c) => c.name).join(",");

describe("the CSV of a country", () => {
  it("has a row per year of each shown series, with the file's own numbers", () => {
    const csv = countryCsv(series({ "temperature.mean": entry({}) }))!;
    expect(csv.split("\n")).toEqual([
      HEADER,
      "GRC,temperature.mean,shown,gsoy,2000,17.1,°C,-0.4,-0.6,-0.2,°C,,12,5,,,",
      "GRC,temperature.mean,shown,gsoy,2001,,°C,,,,°C,,2,1,too few stations,,",
      "GRC,temperature.mean,shown,gsoy,2002,18.25,°C,0.75,0.5,1,°C,,13,6,,,",
      "",
    ]);
  });

  it("adds the comparison lines after the series they are drawn with", () => {
    const comparison = [{ source: "cckp_era5", first_year: 2001, anomaly: [0.3, 0.000001] }];
    const csv = countryCsv(
      series({ "temperature.mean": entry({ comparison } as Partial<Entry>) }),
    )!;
    expect(csv.split("\n").slice(4, 6)).toEqual([
      "GRC,temperature.mean,comparison,cckp_era5,2001,,,0.3,,,°C,,,,,,",
      // never in exponent form
      "GRC,temperature.mean,comparison,cckp_era5,2002,,,0.000001,,,°C,,,,,,",
    ]);
  });

  it("gives the land share of the world's mean of countries with records", () => {
    const world = entry({ land_share: [0.384, 0.1, 0.4] } as Partial<Entry>);
    const rows = countryCsv(series({ "temperature.mean": world }))!.split("\n");
    expect(rows[1]).toMatch(/,0\.384,$/);
    expect(rows[2]).toMatch(/,too few stations,0\.1,$/);
  });

  it("gives the share of land near rain gauges in a column of its own", () => {
    const world = entry({ source: "gpcc", gauged_share: [0.64, 0.2, 0.7] } as Partial<Entry>);
    const rows = countryCsv(series({ "precipitation.total": world }))!.split("\n");
    expect(rows[1]).toMatch(/,gpcc,2000,.*,,0\.64$/);
  });

  it("leaves out series that are not shown, and is null when none is", () => {
    const hidden = entry({ status: "not_enough_data" });
    expect(countryCsv(series({ "precipitation.total": hidden }))).toBeNull();
    const csv = countryCsv(
      series({ "precipitation.total": hidden, "temperature.mean": entry({}) }),
    )!;
    expect(csv).not.toContain("precipitation.total");
  });

  it("orders measurements by ID and lives at a stable address", () => {
    const csv = countryCsv(
      series({ "temperature.mean": entry({}), "days.frost": entry({ unit: "days" }) }),
    )!;
    const ids = csv
      .split("\n")
      .slice(1, -1)
      .map((row) => row.split(",")[1]);
    expect(ids.indexOf("temperature.mean")).toBeGreaterThan(ids.lastIndexOf("days.frost"));
    expect(countryCsvPath("GRC")).toBe("/data/latest/country/grc.csv");
    expect(countryCsvPath("FRA", true)).toBe("/data/latest/country/fra-restricted.csv");
  });
});

const file = (path: string, bytes = 100, restricted: string[] = []) =>
  ({
    path,
    bytes,
    sha256: "0".repeat(64),
    sources: ["gsoy"],
    restricted,
    licences: ["ncei"],
    commercial_use: true,
  }) as Manifest["files"][number];

const manifest = {
  data_version: "2026.12.03",
  files: [
    file("countries.json", 300),
    file("series/GRC.json", 200, ["gsoy"]),
    file("tables/country-series.csv", 5000),
    file("tables/country-series.parquet", 1000),
    file("tables/country-series-restricted.csv", 9000, ["gsoy"]),
    file("tables/cckp_era5-country-trends.csv", 40),
    file("tables/cckp_cmip6-warming-levels.parquet", 40),
  ],
} as unknown as Manifest; // only the fields release assets are made from

describe("the downloads of a release", () => {
  it("redirects each asset's latest URL to the release of the set", () => {
    const rules = redirectRules(manifest).trimEnd().split("\n");
    const release =
      "https://github.com/deandalianis/climate-diary/releases/download/data-2026.12.03";
    expect(rules[0]).toBe(`/data/latest/manifest.json ${release}/manifest.json 302`);
    expect(rules).toContain(`/data/latest/country-series.csv ${release}/country-series.csv 302`);
    expect(rules).toContain(
      `/data/latest/site-data-restricted.zip ${release}/site-data-restricted.zip 302`,
    );
    expect(rules).toHaveLength(releaseAssets(manifest).length);
    expect(latestAssetPath("stations.parquet")).toBe("/data/latest/stations.parquet");
  });

  it("names the format, the contents and the size of each asset", () => {
    const assets = new Map(releaseAssets(manifest).map((asset) => [asset.name, asset]));
    expect(assets.get("country-series.csv")!.mediaType).toBe("text/csv");
    expect(formatOf(en, "country-series.csv")).toBe("CSV");
    expect(formatOf(en, "site-data.zip")).toBe("ZIP of JSON files");
    expect(contentsOf(en, assets.get("country-series-restricted.csv")!)).toBe(
      "Country series (restricted rows)",
    );
    expect(contentsOf(en, assets.get("cckp_era5-country-trends.csv")!)).toBe("Trends of cckp_era5");
    expect(contentsOf(en, assets.get("cckp_cmip6-warming-levels.parquet")!)).toBe(
      "Projections at global warming levels of cckp_cmip6",
    );
    expect(contentsOf(en, assets.get("country-series.csv")!)).toBe("Country series");
    expect(contentsOf(en, assets.get("site-data.zip")!)).toBe(
      "1 JSON file the site reads, without restricted values",
    );
    expect(bytesOf(assets.get("site-data-restricted.zip")!, 0)).toBe(200);
    expect(bytesOf(assets.get("manifest.json")!, 1234)).toBe(1234);
  });

  it("reads the source and table of a release asset from its name", () => {
    const read = (name: string) => {
      const held = tableFile(name);
      return held && [held.table.name, held.source, held.restricted];
    };
    expect(read("gsoy-station-years-restricted.parquet")).toEqual(["station-years", "gsoy", true]);
    expect(read("ghcnm-stations.parquet")).toEqual(["stations", "ghcnm", false]);
    expect(read("gcb_fossil_co2-country-series.csv")).toEqual([
      "country-series",
      "gcb_fossil_co2",
      false,
    ]);
    expect(read("cckp_cmip6-country-projections.parquet")).toEqual([
      "projections",
      "cckp_cmip6",
      false,
    ]);
    // A release from before the tables were split by source
    expect(read("station-years-restricted.parquet")).toEqual(["station-years", null, true]);
    expect(read("stations.parquet")).toEqual(["stations", null, false]);
    expect(read("manifest.json")).toBeUndefined();
  });

  it("describes every table the pipeline publishes", () => {
    expect(tableOf("country-trends-restricted.parquet")?.name).toBe("country-trends");
    expect(tableOf("site-data.zip")).toBeUndefined();
    for (const table of TABLES) {
      expect(table.columns.length).toBeGreaterThan(0);
      for (const column of table.columns) {
        expect(["string", "integer", "number", "boolean", "list of strings"]).toContain(
          column.type,
        );
        expect(column.description).not.toBe("");
      }
    }
  });
});
