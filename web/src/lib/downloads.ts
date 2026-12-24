// What the Data page offers for download, the stable URLs that redirect to the release and
// the CSV of each country page (docs/design/data-downloads.md). Every number in a CSV
// written here is a number of the published series file, reshaped, never computed.
import tablesDoc from "../../../pipeline/schema/tables.json";
import type { DataSet } from "./data/load";
import type { Manifest, Series } from "./data/schema";
import { countryCsvPath, latestAssetPath } from "./paths";
import { releaseAssets, type ReleaseAsset } from "./release";

/** The CSV of a country page: where it is served, its text, and the series file it is made from. */
export interface CountryDownload {
  path: string;
  csv: string;
  bytes: number;
  /** The manifest entry of the series file, whose terms the CSV carries. */
  file: Manifest["files"][number];
}

/** The CSV of a country or region, or `null` when its page shows no series. */
export function countryDownload(data: DataSet, code: string): CountryDownload | null {
  const file = data.manifest.files.find((f) => f.path === `series/${code}.json`);
  const series = file ? data.series(code) : null;
  const csv = series ? countryCsv(series) : null;
  if (!file || !csv) return null;
  return {
    path: countryCsvPath(code, file.restricted.length > 0),
    csv,
    bytes: new TextEncoder().encode(csv).length,
    file,
  };
}

export interface ColumnDoc {
  name: string;
  type: string;
  /** A unit, a column holding the unit (`unit`, `anomaly_unit`), or null. */
  unit: string | null;
  description: string;
}

export interface TableDoc {
  name: string;
  title: string;
  /** A file of the table is named `<source>-<stem>`, `-restricted` for the restricted rows. */
  stem: string;
  formats: string[];
  rows: string;
  key: string[];
  columns: ColumnDoc[];
}

/** The download tables and their columns, as `pipeline/schema/tables.json` describes them. */
export const TABLES: readonly TableDoc[] = tablesDoc.tables;

const RESTRICTED = "-restricted";
const SITE_ZIP = "site-data.zip";
const RESTRICTED_ZIP = "site-data-restricted.zip";
const MANIFEST = "manifest.json";

export interface TableFile {
  table: TableDoc;
  /** Null for a table of several sources, as releases before CLIMATEDIARY-74 have. */
  source: string | null;
  restricted: boolean;
}

/** What a release asset holds, read from its name, or undefined for an asset of no table. */
export function tableFile(name: string): TableFile | undefined {
  const bare = name.replace(/\.[a-z]+$/, "");
  const restricted = bare.endsWith(RESTRICTED);
  const base = restricted ? bare.slice(0, -RESTRICTED.length) : bare;
  // A source ID has no hyphen, so the first one ends it
  const [source = "", ...rest] = base.split("-");
  const own = TABLES.find((table) => table.stem === rest.join("-"));
  if (own) return { table: own, source, restricted };
  const shared = TABLES.find((table) => table.stem === base);
  return shared && { table: shared, source: null, restricted };
}

/** The description of the table a release asset holds, or undefined for another asset. */
export const tableOf = (name: string): TableDoc | undefined => tableFile(name)?.table;

const FORMATS: Record<string, string> = {
  json: "JSON",
  zip: "ZIP of JSON files",
  parquet: "Parquet",
  csv: "CSV",
};

/** The format of a release asset, as the Data page names it. */
export function formatOf(name: string): string {
  const extension = /\.([a-z]+)$/.exec(name)?.[1] ?? "";
  return FORMATS[extension] ?? extension.toUpperCase();
}

/** What a release asset holds, in a few words. */
export function contentsOf(asset: ReleaseAsset): string {
  if (asset.name === MANIFEST) {
    return "The version, sources and licences, and every file with its size and SHA-256";
  }
  if (asset.name === SITE_ZIP || asset.name === RESTRICTED_ZIP) {
    const count = asset.files.length;
    const which = asset.name === SITE_ZIP ? "without" : "with";
    return `${count} JSON ${count === 1 ? "file" : "files"} the site reads, ${which} restricted values`;
  }
  const file = tableFile(asset.name);
  if (!file) return "";
  const parts = [file.table.title];
  if (file.source) parts.push(`of ${file.source}`);
  if (file.restricted) parts.push("(restricted rows)");
  return parts.join(" ");
}

/**
 * The size of an asset in bytes: a file's from the manifest, and for a zip the JSON files it
 * holds (the manifest gives no size for a zip). `manifestBytes` is the manifest's own.
 */
export function bytesOf(asset: ReleaseAsset, manifestBytes: number): number {
  if (asset.name === MANIFEST) return manifestBytes;
  return asset.files.reduce((sum, file) => sum + file.bytes, 0);
}

/** Whether an asset is a zip, whose size is that of the files it holds unzipped. */
export const isZip = (asset: ReleaseAsset) => asset.name.endsWith(".zip");

/**
 * The rules of `dist/_redirects` (Cloudflare Pages): each asset's stable URL to its URL in
 * the release of the set. A 302, since the target moves with every release.
 */
export function redirectRules(manifest: Manifest): string {
  return releaseAssets(manifest)
    .map((asset) => `${latestAssetPath(asset.name)} ${asset.url} 302\n`)
    .join("");
}

/** The columns of a country CSV (docs/design/data-downloads.md, "Country CSV"). */
export const COUNTRY_CSV_COLUMNS: readonly ColumnDoc[] = [
  {
    name: "country",
    type: "string",
    unit: null,
    description: "ISO 3166-1 alpha-3 code, a region's code (regions.json), or WLD, XAR, XAN.",
  },
  { name: "measurement", type: "string", unit: null, description: "Measurement ID." },
  {
    name: "line",
    type: "string",
    unit: null,
    description: "shown for the series the page shows; comparison for a line drawn beside it.",
  },
  { name: "source", type: "string", unit: null, description: "Source ID of the line." },
  { name: "year", type: "integer", unit: "year", description: "Year." },
  {
    name: "value",
    type: "number",
    unit: "unit",
    description: "The country value; empty on comparison lines and where the year is not shown.",
  },
  { name: "unit", type: "string", unit: null, description: "Unit of value." },
  {
    name: "anomaly",
    type: "number",
    unit: "anomaly_unit",
    description: "Against the 1991–2020 normal (each line against its own).",
  },
  {
    name: "anomaly_low",
    type: "number",
    unit: "anomaly_unit",
    description: "Lower end of the 95 % band of the anomaly.",
  },
  {
    name: "anomaly_high",
    type: "number",
    unit: "anomaly_unit",
    description: "Upper end of the 95 % band of the anomaly.",
  },
  { name: "anomaly_unit", type: "string", unit: null, description: "Unit of the anomaly." },
  {
    name: "uncertainty",
    type: "number",
    unit: "unit",
    description: "The source's own uncertainty (NOAA GML); else empty.",
  },
  {
    name: "stations",
    type: "integer",
    unit: "stations",
    description: "Stations behind the value (station series).",
  },
  {
    name: "boxes",
    type: "integer",
    unit: "grid boxes",
    description: "Grid boxes behind the value (station series).",
  },
  {
    name: "reason",
    type: "string",
    unit: null,
    description: "Why a year of a station series is not shown; empty where shown.",
  },
  {
    name: "land_share",
    type: "number",
    unit: "fraction",
    description:
      "The world's mean of the countries with records only: the share of the world's land " +
      "those countries cover (docs/design/world-series.md); empty otherwise.",
  },
];

type Cell = string | number | null | undefined;

/** A number as published: never in exponent form. */
function numberCell(value: number): string {
  const text = String(value);
  if (!/e/i.test(text)) return text;
  return value.toFixed(20).replace(/0+$/, "").replace(/\.$/, "");
}

function cell(value: Cell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return numberCell(value);
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

const row = (values: Cell[]) => `${values.map(cell).join(",")}\n`;

/**
 * The CSV of a series file: one row per measurement, line and year of every series the
 * page shows, then its comparison lines; `null` when no series of the file is shown.
 */
export function countryCsv(series: Series): string | null {
  const lines: string[] = [];
  for (const id of Object.keys(series.measurements).sort()) {
    const entry = series.measurements[id]!;
    if (entry.status !== "shown") continue;
    entry.value.forEach((value, i) => {
      lines.push(
        row([
          series.code,
          id,
          "shown",
          entry.source,
          entry.first_year + i,
          value,
          entry.unit,
          entry.anomaly[i],
          entry.anomaly_low[i],
          entry.anomaly_high[i],
          entry.anomaly_unit,
          entry.uncertainty?.[i],
          entry.stations?.[i],
          entry.boxes?.[i],
          entry.reason?.[i],
          entry.land_share?.[i],
        ]),
      );
    });
    for (const line of entry.comparison ?? []) {
      line.anomaly.forEach((anomaly, i) => {
        lines.push(
          row([
            series.code,
            id,
            "comparison",
            line.source,
            line.first_year + i,
            null,
            null,
            anomaly,
            null,
            null,
            entry.anomaly_unit,
            null,
            null,
            null,
            null,
            null,
          ]),
        );
      });
    }
  }
  if (lines.length === 0) return null;
  return row(COUNTRY_CSV_COLUMNS.map((column) => column.name)) + lines.join("");
}
