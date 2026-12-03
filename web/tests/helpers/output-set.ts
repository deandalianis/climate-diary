// Writes a small output set, shaped as pipeline/schema/ says, to a temporary folder, with a
// manifest whose checksums match. Tests change it to check what the loader refuses.
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const VERSION = "2026.11.28";

const series = {
  schema_version: 1,
  data_version: VERSION,
  code: "GRC",
  name: "Greece",
  kind: "country",
  measurements: {
    "temperature.mean": {
      source: "gsoy",
      status: "shown",
      unit: "°C",
      anomaly_unit: "°C",
      normal: 17.5,
      first_year: 2019,
      value: [17.1, null, 18.2],
      anomaly: [-0.4, null, 0.7],
      anomaly_low: [-0.6, null, 0.5],
      anomaly_high: [-0.2, null, 0.9],
      stations: [12, 0, 14],
      boxes: [5, 0, 6],
      reason: [null, "too few stations", null],
      decades: [],
      normals: [],
      trends: [
        {
          period: "record",
          first_year: null,
          last_year: null,
          years: null,
          rate: null,
          rate_low: null,
          rate_high: null,
          reason: "too few years",
        },
      ],
    },
  },
};

export function defaultFiles(): Record<string, unknown> {
  return {
    "measurements.json": {
      "temperature.mean": {
        name: "Mean temperature",
        unit: "°C",
        anomaly_unit: "°C",
        decimals: 2,
        anomaly_decimals: 2,
        trend_decimals: 3,
        sources: ["gsoy"],
        kind: "difference",
        map: true,
      },
    },
    "countries.json": {
      GRC: {
        name: "Greece",
        kind: "country",
        stations: 32,
        measurements: {
          "temperature.mean": {
            source: "gsoy",
            status: "shown",
            shown_years: 2,
            first_year: 2019,
            last_year: 2021,
          },
        },
      },
      ATA: { name: "Antarctica", kind: "country", stations: 31, measurements: {} },
    },
    "series/GRC.json": series,
    "map/temperature.mean.json": {
      schema_version: 1,
      data_version: VERSION,
      measurement: "temperature.mean",
      unit: "°C",
      anomaly_unit: "°C",
      first_year: 2019,
      last_year: 2021,
      countries: { GRC: { source: "gsoy", anomaly: [-0.4, null, 0.7], value: [17.1, null, 18.2] } },
    },
  };
}

export function manifestFor(files: Record<string, Buffer>, schemaVersion: number = 1): object {
  return {
    schema_version: schemaVersion,
    data_version: VERSION,
    generated_at: "2026-12-03T10:15:00Z",
    pipeline: { version: "0.1.0", commit: null, dirty: false },
    sources: [
      {
        id: "gsoy",
        name: "Global Summary of the Year",
        licence: "Free to use with credit",
        credit: "NOAA National Centers for Environmental Information (NCEI)",
        citation: null,
        date: "2026-11-28",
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
    files: Object.entries(files)
      .map(([path, bytes]) => ({
        path,
        bytes: bytes.length,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      }))
      .sort((a, b) => a.path.localeCompare(b.path)),
  };
}

export interface WriteOptions {
  files?: Record<string, unknown>;
  schemaVersion?: number;
  /** Change a file's bytes after the manifest was made from them. */
  tamper?: Record<string, string>;
}

/** Writes a set and returns its folder and every file's bytes (manifest included). */
export function writeOutputSet(options: WriteOptions = {}): {
  dir: string;
  bytes: Record<string, Buffer>;
} {
  const dir = mkdtempSync(join(tmpdir(), "climate-diary-set-"));
  const bytes: Record<string, Buffer> = {};
  for (const [path, data] of Object.entries(options.files ?? defaultFiles())) {
    bytes[path] = Buffer.from(JSON.stringify(data), "utf8");
  }
  bytes["manifest.json"] = Buffer.from(
    JSON.stringify(manifestFor(bytes, options.schemaVersion), null, 2),
    "utf8",
  );
  for (const [path, text] of Object.entries(options.tamper ?? {})) {
    bytes[path] = Buffer.from(text, "utf8");
  }
  for (const [path, data] of Object.entries(bytes)) {
    const file = join(dir, ...path.split("/"));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
  }
  return { dir, bytes };
}
