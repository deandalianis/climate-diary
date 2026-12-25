// What the Data page offers for download, the stable URLs that redirect to the release and
// the CSV of each country page (docs/design/data-downloads.md). Every number in a CSV
// written here is a number of the published series file, reshaped, never computed.
import tablesDoc from "../../../pipeline/schema/tables.json";
import countryCsvTexts from "../messages/en/columns";
import type { DataSet } from "./data/load";
import type { Manifest, Series } from "./data/schema";
import type { Lang } from "./i18n/lang";
import { tableTexts } from "./i18n/server";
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

/** A table with its texts in a language; one that has no translation keeps the published. */
export function inLanguage(l: Lang, table: TableDoc): TableDoc {
  const texts = tableTexts(l, table.name);
  if (!texts) return table;
  return {
    ...table,
    title: texts.title,
    rows: texts.rows,
    columns: table.columns.map((column) => ({
      ...column,
      description: texts.columns[column.name] ?? column.description,
    })),
  };
}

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
  parquet: "Parquet",
  csv: "CSV",
};

/** The format of a release asset, as the Data page names it. */
export function formatOf(l: Lang, name: string): string {
  const extension = /\.([a-z]+)$/.exec(name)?.[1] ?? "";
  if (extension === "zip") return l.t("data.formatZip");
  return FORMATS[extension] ?? extension.toUpperCase();
}

/** What a release asset holds, in a few words. */
export function contentsOf(l: Lang, asset: ReleaseAsset): string {
  if (asset.name === MANIFEST) return l.t("data.holdsManifest");
  if (asset.name === SITE_ZIP || asset.name === RESTRICTED_ZIP) {
    return l.t("data.holdsFiles", {
      count: asset.files.length,
      restricted: asset.name === SITE_ZIP ? "no" : "yes",
    });
  }
  const file = tableFile(asset.name);
  if (!file) return "";
  return l.t("data.holdsTable", {
    table: inLanguage(l, file.table).title,
    source: file.source ?? "none",
    restricted: file.restricted ? "yes" : "no",
  });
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
const CSV_TEXTS = countryCsvTexts["country-csv"];
export const COUNTRY_CSV_COLUMNS: readonly ColumnDoc[] = (
  [
    ["country", "string", null],
    ["measurement", "string", null],
    ["line", "string", null],
    ["source", "string", null],
    ["year", "integer", "year"],
    ["value", "number", "unit"],
    ["unit", "string", null],
    ["anomaly", "number", "anomaly_unit"],
    ["anomaly_low", "number", "anomaly_unit"],
    ["anomaly_high", "number", "anomaly_unit"],
    ["anomaly_unit", "string", null],
    ["uncertainty", "number", "unit"],
    ["stations", "integer", "stations"],
    ["boxes", "integer", "grid boxes"],
    ["reason", "string", null],
    ["land_share", "number", "fraction"],
    ["gauged_share", "number", "fraction"],
  ] as const
).map(([name, type, unit]) => ({ name, type, unit, description: CSV_TEXTS.columns[name] }));

/** The country CSV as a table, for its description on the Data page. */
export const COUNTRY_CSV: TableDoc = {
  name: "country-csv",
  title: CSV_TEXTS.title,
  stem: "country-csv",
  formats: ["csv"],
  rows: CSV_TEXTS.rows,
  key: ["measurement", "line", "source", "year"],
  columns: [...COUNTRY_CSV_COLUMNS],
};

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
          entry.gauged_share?.[i],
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
            null,
          ]),
        );
      });
    }
  }
  if (lines.length === 0) return null;
  return row(COUNTRY_CSV_COLUMNS.map((column) => column.name)) + lines.join("");
}
