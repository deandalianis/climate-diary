// Reads one published output set at build time (docs/design/site-shell.md, "Data at build
// time"). Runs in Node during `astro build` and `astro dev` only; nothing here reaches the
// browser.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { ValidateFunction } from "ajv";
import compareSchema from "../../../../pipeline/schema/compare.schema.json";
import comparisonSchema from "../../../../pipeline/schema/comparison.schema.json";
import countriesSchema from "../../../../pipeline/schema/countries.schema.json";
import lifetimeSchema from "../../../../pipeline/schema/lifetime.schema.json";
import manifestSchema from "../../../../pipeline/schema/manifest.schema.json";
import mapSchema from "../../../../pipeline/schema/map.schema.json";
import measurementsSchema from "../../../../pipeline/schema/measurements.schema.json";
import projectionsSchema from "../../../../pipeline/schema/projections.schema.json";
import rankingSchema from "../../../../pipeline/schema/ranking.schema.json";
import regionsSchema from "../../../../pipeline/schema/regions.schema.json";
import seriesSchema from "../../../../pipeline/schema/series.schema.json";
import stationsSchema from "../../../../pipeline/schema/stations.schema.json";
import { isFires } from "../fires";
import type {
  Compare,
  Comparison,
  Countries,
  Lifetime,
  Manifest,
  MapFile,
  Measurements,
  Projections,
  Ranking,
  Regions,
  Series,
  Stations,
} from "./schema";

/** Schema versions this build of the site can read. */
export const SUPPORTED_SCHEMA_VERSIONS: readonly number[] = [1];

/** A published set that is missing, incomplete, changed or of a shape the site cannot read. */
export class DataError extends Error {
  override name = "DataError";
}

type Schema = Record<string, unknown>;

// Strict mode lints schema authoring (it rejects valid patterns the schemas use, such as
// `required` inside `not`); the pipeline's tests own the schemas, so only validate here.
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validators = {
  manifest: ajv.compile<Manifest>(manifestSchema as Schema),
  measurements: ajv.compile<Measurements>(measurementsSchema as Schema),
  countries: ajv.compile<Countries>(countriesSchema as Schema),
  series: ajv.compile<Series>(seriesSchema as Schema),
  map: ajv.compile<MapFile>(mapSchema as Schema),
  comparison: ajv.compile<Comparison>(comparisonSchema as Schema),
  lifetime: ajv.compile<Lifetime>(lifetimeSchema as Schema),
  projections: ajv.compile<Projections>(projectionsSchema as Schema),
  stations: ajv.compile<Stations>(stationsSchema as Schema),
  regions: ajv.compile<Regions>(regionsSchema as Schema),
  compare: ajv.compile<Compare>(compareSchema as Schema),
  ranking: ajv.compile<Ranking>(rankingSchema as Schema),
};

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function describeErrors(validate: ValidateFunction): string {
  return (validate.errors ?? [])
    .slice(0, 5)
    .map((e) => `${e.instancePath || "/"} ${e.message ?? "is not valid"}`)
    .join("; ");
}

/** One output set: the manifest and typed readers for its JSON files. */
export interface DataSet {
  readonly dir: string;
  readonly manifest: Manifest;
  measurements(): Measurements;
  /** Every country and region, without the series no page shows yet (lib/fires.ts). */
  countries(): Countries;
  /** The series file of a code (`GRC`) without those series, or `null` when none is left. */
  series(code: string): Series | null;
  /** The map file of a measurement, or `null` when the set has none for it. */
  map(measurement: string): MapFile | null;
  /** The station and ERA5 comparison, or `null` when the set has none. */
  comparison(): Comparison | null;
  /** The projections file of a code, or `null` when the set has none for it. */
  projections(code: string): Projections | null;
  /** The lifetime comparisons of a country, or `null` when the set has none for it. */
  lifetime(code: string): Lifetime | null;
  /** The regions of the world, or `null` when the set has none (docs/design/compare.md). */
  regions(): Regions["regions"] | null;
  /** The like-for-like series of a place, or `null` when the set has none for it. */
  compare(code: string): Compare | null;
  /** The ranking of countries by warming, or `null` when the set has none. */
  ranking(): Ranking | null;
  /** The stations of a country, or `null` when the set has none for it. */
  stations(code: string): Stations | null;
  /**
   * The set's station files (docs/design/stations.md) and those of the towns
   * (docs/design/lifetime.md), which the site serves as they are.
   */
  stationFiles(): string[];
}

/**
 * Opens the set in `dir`: reads and validates the manifest, refuses a schema version the
 * site does not support, and checks every JSON file the manifest lists (size and SHA-256).
 * Files are read and validated against their schema the first time they are asked for.
 */
export function openDataSet(dir: string): DataSet {
  const manifestPath = join(dir, "manifest.json");
  if (!existsSync(manifestPath)) {
    throw new DataError(`No output set in ${dir}: manifest.json is missing`);
  }
  const raw = parseJson(readFileSync(manifestPath), "manifest.json");
  const version = (raw as { schema_version?: unknown } | null)?.schema_version;
  if (typeof version !== "number" || !SUPPORTED_SCHEMA_VERSIONS.includes(version)) {
    throw new DataError(
      `manifest.json has schema_version ${String(version)}; this site reads ${SUPPORTED_SCHEMA_VERSIONS.join(", ")}`,
    );
  }
  if (!validators.manifest(raw)) {
    throw new DataError(
      `manifest.json does not match its schema: ${describeErrors(validators.manifest)}`,
    );
  }

  const manifest: Manifest = raw;

  const listed = new Map<string, Manifest["files"][number]>();
  for (const file of manifest.files) {
    listed.set(file.path, file);
    if (!file.path.endsWith(".json")) continue; // Parquet tables are release assets only.
    const path = join(dir, ...file.path.split("/"));
    if (!existsSync(path)) {
      throw new DataError(`${file.path} is listed in the manifest but missing from ${dir}`);
    }
    const bytes = readFileSync(path);
    if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) {
      throw new DataError(`${file.path} does not match its size or SHA-256 in the manifest`);
    }
  }

  const cache = new Map<string, unknown>();
  function read<T>(path: string, validate: ValidateFunction<T>): T | null {
    if (cache.has(path)) return cache.get(path) as T;
    if (!listed.has(path)) return null;
    const data = parseJson(readFileSync(join(dir, ...path.split("/"))), path);
    if (!validate(data)) {
      throw new DataError(`${path} does not match its schema: ${describeErrors(validate)}`);
    }
    if (
      typeof data === "object" &&
      data !== null &&
      "data_version" in data &&
      data.data_version !== manifest.data_version
    ) {
      throw new DataError(
        `${path} is from data version ${String(data.data_version)}, not ${manifest.data_version}`,
      );
    }
    cache.set(path, data);
    return data;
  }
  function required<T>(path: string, validate: ValidateFunction<T>): T {
    const data = read(path, validate);
    if (data === null) throw new DataError(`${path} is not listed in the manifest`);
    return data;
  }

  const shown = <T>(measurements: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(measurements).filter(([id]) => !isFires(id)));
  let countries: Countries | undefined;
  const series = new Map<string, Series | null>();
  function shownSeries(code: string): Series | null {
    const file = read(`series/${code}.json`, validators.series);
    const measurements = shown(file?.measurements ?? {});
    return file && Object.keys(measurements).length > 0 ? { ...file, measurements } : null;
  }

  return {
    dir,
    manifest,
    measurements: () => required("measurements.json", validators.measurements),
    countries: () =>
      (countries ??= Object.fromEntries(
        Object.entries(required("countries.json", validators.countries)).map(([code, entry]) => [
          code,
          { ...entry, measurements: shown(entry.measurements) },
        ]),
      )),
    series: (code) => {
      let file = series.get(code);
      if (file === undefined) series.set(code, (file = shownSeries(code)));
      return file;
    },
    map: (measurement) => read(`map/${measurement}.json`, validators.map),
    comparison: () => read("comparison-era5.json", validators.comparison),
    projections: (code) => read(`projections/${code}.json`, validators.projections),
    lifetime: (code) => read(`lifetime/${code}.json`, validators.lifetime),
    regions: () => read("regions.json", validators.regions)?.regions ?? null,
    compare: (code) => read(`compare/${code}.json`, validators.compare),
    ranking: () => read("ranking.json", validators.ranking),
    stations: (code) => read(`stations/${code}.json`, validators.stations),
    stationFiles: () =>
      [...listed.keys()].filter((p) => /^(station(s|-counts)|town(s|-stations))\//.test(p)),
  };
}

function parseJson(bytes: Buffer, path: string): unknown {
  try {
    return JSON.parse(bytes.toString("utf8")) as unknown;
  } catch (error) {
    throw new DataError(`${path} is not valid JSON: ${(error as Error).message}`);
  }
}

/** The source ID of the sample set's made-up values (scripts/sample-set.mjs). */
export const SAMPLE_SOURCE = "sample";

/** Whether a set is the made-up sample, which every page then says. */
export function isSample(manifest: Manifest): boolean {
  return manifest.sources.some((source) => source.id === SAMPLE_SOURCE);
}

/**
 * The folder of the set the site builds from (docs/design/site-shell.md, "Which set"):
 * `DATA_DIR` when set (relative to `web/`); else `web/.data/` when it holds a set (a copy
 * of a local pipeline run, ignored by Git); else the committed sample in
 * `web/sample-data/`.
 */
export function dataDir(
  env: Record<string, string | undefined> = process.env,
  webRoot = __WEB_ROOT__,
): string {
  const fromEnv = env["DATA_DIR"];
  if (fromEnv) return resolve(webRoot, fromEnv);
  const local = join(webRoot, ".data");
  if (existsSync(join(local, "manifest.json"))) return local;
  return join(webRoot, "sample-data");
}

let current: DataSet | undefined;

/** The set this build reads, opened once. */
export function dataSet(): DataSet {
  if (!current) {
    const dir = dataDir();
    current = openDataSet(dir);
    const kind = isSample(current.manifest) ? "the made-up sample" : "an output set";
    console.info(
      `Climate Diary data: ${kind}, version ${current.manifest.data_version}, from ${dir}`,
    );
  }
  return current;
}
