// Builds the site from the sample set and looks at the pages written
// (docs/design/country-pages.md, "Tests").
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dataFiles, dataProblems } from "../scripts/check-budget.mjs";
import { releaseBuildProblems } from "../scripts/check-release-build.mjs";
import setIndexSchema from "../schema/set-index.schema.json";
import { isSetFile } from "../src/lib/set-files";
import { Ajv2020 } from "ajv/dist/2020.js";
import { mapCredits } from "../src/lib/credits";
import { BURNED_SHARE } from "../src/lib/fires";
import { SAMPLE_DIR, sampleFiles, setBytes, writeSet } from "../scripts/sample-set.mjs";
import elMessages from "../src/messages/el";
import elNames from "../src/messages/el/names";
import enMessages from "../src/messages/en";
import frMessages from "../src/messages/fr";
import frNames from "../src/messages/fr/names";
import { sampleComparison } from "./helpers/comparison";
import { pageTexts } from "./helpers/page-texts";
import { localePath } from "../src/lib/i18n/lang";
import type { Locale } from "../src/lib/i18n/names";
import { langOf, SITE_LOCALES } from "../src/lib/i18n/server";

const en = langOf("en");

const root = fileURLToPath(new URL("..", import.meta.url));
const astro = join(root, "node_modules", "astro", "bin", "astro.mjs");
// Under web/, not the temporary folder: Astro moves files there, which fails across drives.
const cache = join(root, "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const out = mkdtempSync(join(cache, "build-test-"));
const measuredOut = mkdtempSync(join(cache, "build-test-"));
const releasedOut = mkdtempSync(join(cache, "build-test-"));
const releasedSet = mkdtempSync(join(cache, "build-test-"));

function html(path: string, dir = out): string {
  return readFileSync(join(dir, ...path.split("/"), "index.html"), "utf8");
}

/** Every page of a built site. */
function pages(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".html"))
    .map((path) => readFileSync(join(dir, path), "utf8"));
}

/**
 * What may be the same on a translated page: the messages that are (listed in
 * messages.test.ts), places with one name, and the names on this list.
 */
const NAMES = new RegExp(
  `^(?:${[
    "Climate Diary",
    "Astro|Google|GeoNames|GitHub|Web3Forms|showyourstripes\\.info",
    "Global Wildfire Information System",
    "CC BY 4\\.0|\\(MIT\\)|ERA5|GPCC|\\(UTC\\)|ID|JSON|Parquet|mm|km|ppm",
    // The server's tool and version, and a button of Claude Desktop, which has no Greek.
    "uv|Install|\\(version [\\d.]+\\)\\.",
    // Codes, file names (broken where a line may end), data versions and the sample's names.
    "[A-Z]{3}|sample|gsoy|[a-z-]+\\.(?:schema\\.)?(?:json|csv)?|(?:country|site|data)-|csv|json|parquet|zip",
    "data-[\\d.]+|Sample .*|made up for development and tests:?|.*\\(sample\\)",
  ].join("|")})$`,
);
function sharedTexts(locale: "fr" | "el"): Set<string> {
  const { places } = locale === "fr" ? frNames : elNames;
  const english: Record<string, Record<string, string>> = enMessages;
  const own: Record<string, Record<string, string>> = locale === "fr" ? frMessages : elMessages;
  const l = langOf(locale);
  return new Set([
    ...Object.entries(own).flatMap(([namespace, messages]) =>
      Object.entries(messages).flatMap(([key, text]) =>
        text === english[namespace]?.[key] ? text : [],
      ),
    ),
    ...Object.keys(places).map((code) => l.place(code, undefined).name),
  ]);
}

/** The language a page says it is in. */
const localeOf = (page: string) => /<html[^>]*\slang="(\w+)"/.exec(page)?.[1] as Locale;

/** The text of a page's `<main>`, as a reader without scripts gets it. */
function text(path: string, dir = out): string {
  const main = /<main[^>]*>([\s\S]*)<\/main>/.exec(html(path, dir))?.[1] ?? "";
  return main
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ");
}

/** The set without the rain gauges' series, as the data versions before them were. */
function withoutGpcc(files: ReturnType<typeof sampleFiles>): ReturnType<typeof sampleFiles> {
  type Entries = Record<string, { source?: string }>;
  const drop = (entries: Entries | undefined) => {
    for (const [id, entry] of Object.entries(entries ?? {})) {
      if (entry.source === "gpcc") delete entries![id];
    }
  };
  for (const [path, file] of Object.entries(files)) {
    if (/^(series|compare)\//.test(path)) drop(file.measurements as Entries);
  }
  const countries = files["countries.json"] as Record<string, { measurements: Entries }>;
  for (const { measurements } of Object.values(countries)) drop(measurements);
  return files;
}

/** A set as releases were before the share of the land that burned had a map. */
function withoutBurnedShare(files: Record<string, unknown>): Record<string, unknown> {
  type Entries = Record<string, unknown>;
  delete files[`map/${BURNED_SHARE}.json`];
  delete (files["measurements.json"] as Entries)[BURNED_SHARE];
  const countries = Object.values(files["countries.json"] as Record<string, unknown>);
  const series = Object.keys(files).filter((path) => path.startsWith("series/"));
  for (const entry of [...countries, ...series.map((path) => files[path])]) {
    delete (entry as { measurements: Entries }).measurements[BURNED_SHARE];
  }
  return files;
}

/**
 * The sample set under another source ID, so the site takes it for a released set
 * (only the source `sample` marks the sample), and without the rain gauges' series and the
 * share of the land that burned.
 */
async function writeReleasedSet(dir: string): Promise<void> {
  const rename = (bytes: Buffer) =>
    Buffer.from(bytes.toString("utf8").replaceAll('"sample"', '"gsoy"'), "utf8");
  const set = {
    ...withoutBurnedShare(withoutGpcc(sampleFiles())),
    "comparison-era5.json": sampleComparison(),
  };
  const files = Object.fromEntries(
    Object.entries(setBytes(set)).map(([path, bytes]) => [path, rename(bytes)]),
  );
  const manifest = JSON.parse(files["manifest.json"]!.toString("utf8")) as {
    sources: { id: string; credit: string }[];
    measurements: { id: string }[];
    files: { path: string; bytes: number; sha256: string }[];
  };
  manifest.sources = manifest.sources.filter(({ id }) => id !== "gpcc");
  manifest.measurements = manifest.measurements.filter(({ id }) => id !== BURNED_SHARE);
  for (const source of manifest.sources) source.credit = "A source of the released set";
  for (const file of manifest.files) {
    const bytes = files[file.path]!;
    file.bytes = bytes.length;
    file.sha256 = createHash("sha256").update(bytes).digest("hex");
  }
  // The sample has no tables; a release lists them, and the loader reads none.
  manifest.files.push({ ...manifest.files[0]!, path: "tables/country-series.parquet" });
  manifest.files.push({ ...manifest.files[0]!, path: "tables/country-series.csv" });
  files["manifest.json"] = Buffer.from(JSON.stringify(manifest), "utf8");
  await writeSet(dir, files);
}

/** Builds the site from the sample set with the given settings. */
async function build(outDir: string, settings: Record<string, string>): Promise<void> {
  // A fresh process, so the build is not the test run's own Vite; the sample, whatever
  // set the developer's DATA_DIR or .data/ names, and no analytics unless asked for.
  const env: Record<string, string | undefined> = {
    ...process.env,
    DATA_DIR: SAMPLE_DIR,
    NODE_ENV: "production",
    PUBLIC_GA_MEASUREMENT_ID: "",
    PUBLIC_GOOGLE_SITE_VERIFICATION: "",
    PUBLIC_BING_SITE_VERIFICATION: "",
    PUBLIC_WEB3FORMS_ACCESS_KEY: "",
    SITE_URL: "",
    ...settings,
  };
  delete env["VITEST"];
  await promisify(execFile)(
    process.execPath,
    [astro, "build", "--root", root, "--outDir", outDir],
    { cwd: root, env },
  );
}

// One after the other: the builds use the caches under web/.
beforeAll(async () => {
  await build(out, {});
  await build(measuredOut, {
    PUBLIC_GA_MEASUREMENT_ID: "G-TEST123",
    PUBLIC_GOOGLE_SITE_VERIFICATION: "test-token",
    PUBLIC_WEB3FORMS_ACCESS_KEY: "test-access-key-0000",
  });
  await writeReleasedSet(releasedSet);
  await build(releasedOut, { DATA_DIR: releasedSet });
}, 540_000);

afterAll(() => {
  for (const dir of [out, measuredOut, releasedOut, releasedSet]) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("the built site", () => {
  it("has no data file without a size limit (docs/design/performance.md)", () => {
    const files = dataFiles(out);
    expect(files.map(({ path }) => path).join("\n")).toContain("/stations/KEN/");
    expect(dataProblems(files)).toEqual([]);
  });

  it("shows the station and ERA5 comparison only where the set holds one", () => {
    expect(html("methodology")).not.toContain('id="comparison"');
    const page = html("methodology", releasedOut);
    expect(page).toContain('id="comparison"');
    expect(page).toContain("+0.21 (+0.14 to +0.28)");
    expect(page).toContain("76 (1950–2025)");
    expect(page).toContain("not enough data");
    expect(page).toContain("In Greece the gap between the two is larger");
    expect(page).toContain('href="/country/grc/"');
    // The sample holds projections and the smoothed line, so nothing is still to come.
    expect(text("methodology")).not.toContain("Not on the site yet");
    expect(text("methodology")).not.toContain("temperature projections");
  });

  it("names the rain gauges and what they stand on, only where the set has them", () => {
    // docs/design/gpcc-precipitation.md
    const region = text("country/xne");
    expect(region).toContain("GPCC rain gauges");
    expect(region).toContain("In 2019, 95 % of the land was in grid cells with a gauge");
    expect(region).toContain("The 95 % interval of a trend leaves out changes of the gauges");
    const method = text("methodology");
    expect(method).toContain("GPCC's series end in 2019, since this edition is wrong in China");
    expect(method).toContain("is GPCC's, 1951–2019");
    expect(text("compare")).toContain("2019");

    for (const path of ["methodology", "compare", "country/xne", "country/grc"]) {
      expect(text(path, releasedOut), path).not.toContain("GPCC");
    }
  });

  it("has a page for every country and region of the set, and no other", () => {
    expect(readdirSync(join(out, "country")).sort()).toEqual([
      "ata",
      "grc",
      "isl",
      "ken",
      "niu",
      "tcd",
      "wld",
      "xaf",
      "xef",
      "xeu",
      "xmf",
      "xne",
      "xue",
    ]);
    expect(existsSync(join(out, "country", "zzz", "index.html"))).toBe(false);
  });

  it("writes a country's facts, trend and latest values as text", () => {
    const page = text("country/grc");
    expect(page).toContain("Greece");
    expect(page).toContain("Years covered 1959–2025");
    expect(page).toContain("Weather stations 32");
    expect(page).toMatch(/Mean temperature warmed by about \d\.\d\d °C per decade since 1971/);
    expect(page).toMatch(/Mean temperature 2025 \d+\.\d\d °C [+−]\d\.\d\d °C/);
    expect(page).toMatch(/Total precipitation 2025 \d+\.\d mm \d+\.\d % of normal/);
    expect(html("country/grc")).toContain('href="/?country=grc"');
    expect(html("country/grc")).toContain('id="charts"');
  });

  it("sets a country's emissions apart from its climate", () => {
    const greece = text("country/grc");
    expect(greece).toContain("Fossil CO2 emissions per person");
    expect(greece).toMatch(
      /Data: Global Carbon Project ?, CC BY 4\.0 licence ?\. Emissions per person are calculated by Climate Diary\./,
    );
    expect(greece).toContain("do not set its own temperature");
    expect(greece).toContain("Years covered 1959–2025");
    const niue = text("country/niu");
    expect(niue).toContain("No climate series yet");
    expect(niue).toContain("This data version has no climate series for Niue.");
    expect(niue).toContain("Data: Global Carbon Project");
    expect(niue).not.toContain("calculated by Climate Diary"); // it has totals only
    expect(niue).toMatch(/Fossil CO2 emissions 2025 \d\.\d{3} million tonnes – –/);
    expect(niue).not.toContain("Climate records");
    expect(niue).not.toContain("Compared with");
    expect(text("countries")).toMatch(/Niue CO2 emissions only/);
    expect(text("countries")).toMatch(/Antarctica no data yet/);
  });

  it("shows a country's fires in a section of their own", () => {
    const page = text("country/grc");
    const markup = html("country/grc");
    expect(markup).toContain('href="#fires"');
    expect(page).toContain("The area burned in each year from 2002 to 2025");
    expect(page).toMatch(/The most area burned in \d{4} \([\d,]+ hectares\)/);
    expect(page).toContain("The satellite record starts in 2002. It is too short");
    expect(page).toContain("small fires above all");
    expect(page).toContain("The record ends in 2025.");
    expect(page).toContain("Data: Global Wildfire Information System");
    expect(markup).toMatch(/<section id="fires"[\s\S]*c-burned[\s\S]*<table/);
    expect(text("data")).toMatch(/burned/i);
  });

  it("marks a country with no fires recorded, and one without data", () => {
    const iceland = text("country/isl");
    expect(iceland).toContain("no burned area in Iceland in any year from 2002 to 2025");
    expect(iceland).toContain("None recorded");
    expect(html("country/isl")).toContain("c-none");
    const kenya = text("country/ken");
    expect(kenya).toContain("gives no fire values for Kenya");
    expect(kenya).not.toContain("None recorded");
    expect(html("country/wld")).not.toContain('id="fires"');
  });

  it("draws the charts of a country in groups, each with a summary and a table", () => {
    const page = text("country/grc");
    const markup = html("country/grc");
    expect(page).toMatch(/Charts Temperature Mean temperature/);
    const charts = /<section id="charts"[\s\S]*?(?=<section id="fires")/.exec(markup)![0];
    expect(charts.match(/<figure class="chart chart--/g)).toHaveLength(6);
    expect(charts.match(/<svg[^>]*class="chart-svg chart-wide"/g)).toHaveLength(6);
    expect(charts.match(/<svg[^>]*class="chart-svg chart-narrow"/g)).toHaveLength(6);
    expect(page).toContain("Yearly anomalies against the 1991–2020 mean, in °C, from 1959 to 2025");
    expect(page).toMatch(/1984 Not shown: too few stations/);
    // Six charts and the fires
    expect(page.match(/Show as table/g)).toHaveLength(7);
    // Each chart, and the projections, keep their longer text in a disclosure.
    expect(markup.match(/<summary[^>]*>How this is made<\/summary>/g)).toHaveLength(7);
    expect(charts.match(/<p class="chart-finding">Mean temperature warmed by about/g)).toHaveLength(
      1,
    );
    expect(charts.match(/<div class="chart-grid"/g)).toHaveLength(3);
    // The CSP allows no inline styles (docs/design/deploy.md).
    expect(markup).not.toMatch(/\sstyle="/);
    expect(markup).not.toMatch(/<svg[^>]*>[^]*?<style/);
  });

  it("opens a country page on its stripes, name, locator, tiles and section bar", () => {
    const markup = html("country/grc");
    const top = /<div class="hero[^"]*has-stripes[\s\S]*?(?=<section class="glance")/.exec(
      markup,
    )![0];
    expect(top).toMatch(/<img[^>]*class="stripes"[^>]*src="\/stripes\/grc\.svg"[^>]*alt=""/);
    expect(top).toMatch(/<nav class="crumbs"[^>]*aria-label="Breadcrumb"/);
    expect(top).toMatch(/aria-current="page"[^>]*>Greece</);
    expect(top).toMatch(/<h1[^>]*>Greece<\/h1>/);
    expect(top).toContain("Mean temperature, one stripe per year, 1959–2025 · 32 weather stations");
    expect(top).toMatch(/<a class="locator"[^>]*href="\/\?country=grc"/);
    expect(top).toMatch(/src="\/locator\/grc\.svg"/);
    // The page's top sits above its column, inside the page's main landmark.
    expect(markup).toMatch(/<main id="main" class="has-top"[^>]*>\s*<div class="hero/);

    const page = text("country/grc");
    expect(page).toMatch(/Warming since 1971 \+\d\.\d\d °C per decade 95 % interval/);
    expect(page).toMatch(/2025 [+−]\d\.\d\d °C (above|below) the 1991–2020 normal/);
    const bar = /<nav class="section-bar[^>]*aria-label="On this page"[\s\S]*?<\/nav>/.exec(
      markup,
    )![0];
    expect([...bar.matchAll(/href="#([^"]+)"/g)].map((m) => m[1])).toEqual([
      "stripes",
      "latest",
      "charts-temperature",
      "charts-precipitation",
      "charts-emissions",
      "fires",
      "compared",
      "projections",
      "stations",
      "sources",
      "nearby",
    ]);
    const nearby = /<section id="nearby"[\s\S]*?<\/section>/.exec(markup)![0];
    // Every other country of the sample, nearest first.
    expect([...nearby.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1])).toEqual([
      "/country/tcd/",
      "/country/isl/",
      "/country/ken/",
      "/country/ata/",
      "/country/niu/",
    ]);
    for (const id of ["stripes", "latest", "charts-temperature", "projections", "sources"]) {
      expect(markup).toContain(`id="${id}"`);
    }

    // A region has a plain top: no stripes in the sample, no locator, no map link.
    const world = html("country/wld");
    expect(world).not.toContain("has-stripes");
    expect(world).not.toContain('class="locator"');
    expect(world).not.toContain('id="nearby"');
    expect(readdirSync(join(out, "locator")).sort()).toEqual([
      "ata.svg",
      "grc.svg",
      "isl.svg",
      "ken.svg",
      "niu.svg",
      "tcd.svg",
    ]);
    expect(readFileSync(join(out, "locator", "grc.svg"), "utf8")).toMatch(/^<svg xmlns=/);
  });

  it("says what a region's measurement needs to be shown, not what a country's does", () => {
    const page = text("country/xmf");
    expect(page).toContain("Not shown");
    expect(page).toContain("the countries with records cover half of the region's land");
    expect(page).not.toContain("A country series needs");
    expect(text("country/ken")).toContain("A country series needs");
  });

  it("shows a country's projections, every projected number from its file", () => {
    const page = text("country/grc");
    const markup = html("country/grc");
    expect(page).toContain("Projections: what models show under different emission paths");
    expect(page).toContain("These are not forecasts.");
    expect(page).toContain("about 2.8 °C of global warming above pre-industrial levels");
    expect(page).toContain("UNEP, Emissions Gap Report 2025");
    expect(page).toContain("range across models (10th to 90th percentile)");
    expect(page).toContain("so it is less likely than the lower end (IPCC, 2021)");
    expect(page).toContain("Median of the models, °C compared with 1991–2020,");
    expect(page).toContain("CC BY 4.0");
    expect(page).not.toMatch(/SSP5|SSP1-1\.9/);
    const section = /<section id="projections"[\s\S]*?<\/section>/.exec(markup)![0];
    expect(section.match(/<svg[^>]*class="chart-svg chart-(wide|narrow)"/g)).toHaveLength(2);
    expect(markup).not.toMatch(/\sstyle="/);
    const table = /<table class="projection-table[\s\S]*?<\/table>/.exec(section)![0];
    const file = sampleFiles()["projections/GRC.json"];
    const signed = (v: number) => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(2)}`;
    // Row by row and cell by cell: a period's three scenarios, median then range.
    const expected = file.periods.map((_: unknown, i: number) =>
      ["ssp126", "ssp245", "ssp370"].map((id) => {
        const { median, p10, p90 } = file.scenarios[id];
        return `${signed(median[i])} °C ${signed(p10[i])} to ${signed(p90[i])} °C`;
      }),
    );
    const rows = [...table.split("<tbody")[1]!.matchAll(/<tr[\s\S]*?<\/tr>/g)].map((row) =>
      [...row[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((cell) =>
        cell[1]!
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim(),
      ),
    );
    expect(rows).toEqual(expected);
  });

  it("gives a country without projections no section", () => {
    for (const code of ["ken", "ata", "wld"]) {
      expect(html(`country/${code}`)).not.toContain('id="projections"');
      expect(text(`country/${code}`)).not.toContain("Projections:");
    }
    // Iceland's shift comes from another series than the one drawn.
    expect(text("country/isl")).toContain("That is not the series drawn here");
  });

  it("shows a country's warming stripes with their years, gaps, files and credit", () => {
    const page = text("country/grc");
    const markup = html("country/grc");
    expect(page).toContain("Warming stripes");
    expect(page).toContain("from 1959 to 2025");
    expect(page).toContain("difference from the 1991–2020 mean");
    expect(page).toContain("Hatched, 1983–1985: no value");
    expect(page).toContain("Professor Ed Hawkins (University of Reading)");
    expect(markup).toContain('href="https://showyourstripes.info/"');
    expect(markup).toMatch(/<img[^>]*src="\/stripes\/grc\.svg"/);
    expect(markup).toMatch(/href="\/stripes\/grc\.png"[^>]*download=/);
    expect(markup).toMatch(/href="\/stripes\/grc\.svg"[^>]*download=/);
    // The snippet is text to copy, pointing at the site's own address.
    expect(markup).toContain("&lt;img src=");
    expect(markup).toContain("https://climatediary.org/stripes/grc.png");
    expect(readdirSync(join(out, "stripes")).sort()).toEqual([
      "grc.png",
      "grc.svg",
      "isl.png",
      "isl.svg",
      "ken.png",
      "ken.svg",
      "tcd.png",
      "tcd.svg",
    ]);
    expect(readFileSync(join(out, "stripes", "grc.svg"), "utf8")).toMatch(/^<svg xmlns=/);
    expect(readFileSync(join(out, "stripes", "grc.png")).toString("latin1", 1, 4)).toBe("PNG");
    expect(text("methodology")).toContain("Warming stripes");
  });

  it("adds less than 80 KB of compressed script to a country page", () => {
    const markup = html("country/grc");
    const inline = [...markup.matchAll(/<script[^>]*>([^]*?)<\/script>/g)].map((m) => m[1] ?? "");
    const files = [...markup.matchAll(/<script[^>]*src="(\/_astro\/[^"]+)"/g)].map((m) =>
      readFileSync(join(out, ...m[1]!.split("/").filter(Boolean)), "utf8"),
    );
    const bytes = gzipSync([...inline, ...files].join("\n")).length;
    expect(bytes).toBeLessThan(80 * 1024);
  });

  it("says where the station and ERA5 trends differ, and gives both", () => {
    const page = text("country/grc");
    expect(page).toContain("differ on the trend since 1971: the gap is larger");
    expect(page).toMatch(/ERA5 reanalysis \(Copernicus, via the World Bank\): \+0\.42 °C/);
    expect(text("country/isl")).not.toContain("differ on the trend");
  });

  it("says which station years an ERA5 headline stands in for", () => {
    const page = text("country/tcd");
    expect(page).toContain("ERA5 reanalysis");
    expect(page).toContain("have values in 43 years: 1951–1978, 1990–2004");
    expect(page).toContain("Why station years are left out:");
    expect(page).toMatch(/too few stations: 24 years/);
  });

  it("explains the ERA5 dots in the map's legend", () => {
    expect(html("")).toContain("ERA5 reanalysis, a model, not stations");
    expect(text("methodology")).not.toContain("no ERA5 line");
    expect(text("about")).toContain("as a comparison line with its own trends");
  });

  it("says where a shown series is restricted, with the manifest's licences", () => {
    const words = text("country/isl");
    expect(words).toContain("Not for commercial use.");
    expect(words).toContain("may not be used commercially");
    expect(words).toContain("Sample non-commercial terms");
    expect(words).toContain("cite Sample et al., 2000.");
    const page = html("country/isl");
    expect(page).toContain('href="https://example.org/sample-terms"');
    expect(page).toContain('href="/data/#licences"');
    expect(page).toContain('class="restricted-line"');
    expect(text("country/grc")).not.toContain("include restricted values, which may not");
    expect(html("country/grc")).not.toContain('class="restricted-line"');
  });

  it("says on the map where a measurement's map file is restricted", () => {
    const page = html("");
    // Only precipitation's map is restricted in the sample, so the default map has no line.
    expect(page).toMatch(/<p[^>]*data-restricted="precipitation\.total"[^>]*hidden/);
    expect(page).not.toContain('data-restricted="temperature.mean"');
    const terms = /id="terms-precipitation\.total"[\s\S]*?<\/div>/.exec(page)?.[0] ?? "";
    expect(terms).toContain("may not be used commercially");
    expect(terms).toContain("Sample non-commercial terms");
    expect(terms).toContain("cite Sample et al., 2000.");
    expect(terms).toContain('href="/data/#licences"');
  });

  it("says when a country has not enough data", () => {
    expect(text("country/ata")).toContain("Not enough data");
    expect(text("country/ken")).toContain("Total precipitation Not enough data");
  });

  it("opens every content page on the night band, under a header at night", () => {
    for (const path of ["about", "methodology", "countries", "data", "use-with-ai", "privacy"]) {
      const markup = html(path);
      const band =
        /<main id="main" class="has-top"[^>]*>\s*(<div class="band night[\s\S]*?<\/div>\s*<\/div>)/.exec(
          markup,
        )?.[1];
      expect(band, path).toBeDefined();
      expect(band).toMatch(/<img[^>]*src="\/night-globe\.svg"/);
      expect(band).toMatch(/<img[^>]*alt=""/);
      expect(band).toMatch(/<h1[^>]*>[^<]+<\/h1>/);
      expect(band).toContain('class="lead"');
    }
    const notFound = readFileSync(join(out, "404.html"), "utf8");
    expect(notFound).toMatch(
      /<div class="band night[^"]*"[^>]*>[\s\S]*?<h1[^>]*>Page not found<\/h1>/,
    );
    // The country hero is night too, in both themes.
    expect(html("country/grc")).toMatch(/<div class="hero night[^"]*has-stripes/);
    expect(html("country/wld")).toMatch(/<div class="hero night/);
    for (const page of pages(out)) expect(page).toMatch(/<header class="site-header night[ "]/);
    // The band's globe is one small static image, and no map library comes with it.
    const globe = readFileSync(join(out, "night-globe.svg"));
    expect(globe.toString("utf8")).toMatch(/^<svg xmlns=/);
    expect(gzipSync(globe).length).toBeLessThan(40 * 1024);
    const scripts = [...html("about").matchAll(/<script[^>]*src="(\/_astro\/[^"]+)"/g)].map((m) =>
      readFileSync(join(out, ...m[1]!.split("/").filter(Boolean)), "utf8"),
    );
    expect(scripts.join("\n")).not.toMatch(/maplibre/i);
  });

  it("lists every country by name, with a search box", () => {
    const page = text("countries");
    const order = ["Antarctica", "Greece", "Iceland", "Kenya"].map((n) => page.indexOf(n));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBeGreaterThan(-1);
    expect(html("countries")).toContain('type="search"');
    expect(html("countries")).toContain('href="/country/grc/"');
  });

  it("shows the stripes beside the countries that have them, as decoration", () => {
    const rows = [...html("countries").matchAll(/<li data-name[\s\S]*?<\/li>/g)].map(([row]) => ({
      code: /data-code="([A-Z]+)"/.exec(row)![1]!,
      images: row.match(/<img[^>]*>/g) ?? [],
    }));
    const striped = (code: string) => existsSync(join(out, "stripes", `${code.toLowerCase()}.svg`));
    expect(rows.some((r) => striped(r.code))).toBe(true);
    expect(rows.some((r) => !striped(r.code))).toBe(true);
    for (const { code, images } of rows) {
      expect(images, code).toHaveLength(striped(code) ? 1 : 0);
      for (const image of images) {
        expect(image).toContain(`src="/stripes/${code.toLowerCase()}.svg"`);
        expect(image).toContain('loading="lazy"');
        expect(image).toMatch(/\salt(=""|\s|>)/);
      }
    }
  });

  it("offers every measurement of the manifest on the map page, grouped", () => {
    const page = html("");
    for (const group of ["Temperature", "Precipitation", "Other"])
      expect(page).toContain(`<optgroup label="${group}"`);
    expect(page).toMatch(/<option value="temperature\.mean"[^>]*>\s*Mean temperature/);
    expect(page).toMatch(/<option value="precipitation\.total"[^>]*>\s*Total precipitation/);
    expect(page).toMatch(/<option value="co2\.concentration\.sample" disabled[^>]*>/);
    expect(page).toContain("(no map)");
    expect(text("")).not.toContain("Measurements without a map");
  });

  it("has a legend with the unit and the no records swatch, and a retry for a failed load", () => {
    const page = text("");
    expect(page).toContain("Difference from the 1991–2020 normal (°C)");
    expect(page).toContain("No records for this year");
    expect(html("")).toMatch(/<button[^>]*data-map-retry[^>]*hidden/);
    expect(html("")).toMatch(/<button[^>]*data-error-retry[^>]*hidden/);
  });

  it("writes the stations behind each map file", () => {
    const [version] = readdirSync(join(out, "files"));
    const file = join(out, "files", version!, "support", "temperature.mean.json");
    const support = JSON.parse(readFileSync(file, "utf8")) as { countries: object };
    expect(Object.keys(support.countries)).toContain("GRC");
  });

  it("links each country's CSV, which holds the numbers of its series file", () => {
    expect(html("country/grc")).toContain('href="/data/latest/country/grc.csv"');
    const csv = readFileSync(join(out, "data", "latest", "country", "grc.csv"), "utf8");
    const [header, ...rows] = csv.trimEnd().split(/\n/);
    expect(header).toBe(
      "country,measurement,line,source,year,value,unit,anomaly,anomaly_low,anomaly_high,anomaly_unit,uncertainty,stations,boxes,reason,land_share,gauged_share",
    );
    const series = JSON.parse(readFileSync(join(SAMPLE_DIR, "series", "GRC.json"), "utf8")) as {
      measurements: Record<
        string,
        { status: string; first_year: number; value: (number | null)[] }
      >;
    };
    const [id, entry] = Object.entries(series.measurements).find(([, e]) => e.status === "shown")!;
    const shown = rows.filter((row) => row.startsWith(`GRC,${id},shown,`));
    expect(shown).toHaveLength(entry.value.length);
    expect(shown.map((row) => row.split(",")[5])).toEqual(
      entry.value.map((v) => (v === null ? "" : String(v))),
    );
    expect(shown[0]!.split(",")[4]).toBe(String(entry.first_year));
  });

  it("describes every column of every download table on the Data page", () => {
    const tables = JSON.parse(
      readFileSync(join(root, "..", "pipeline", "schema", "tables.json"), "utf8"),
    ) as { tables: { name: string; columns: { name: string }[] }[] };
    const page = html("data");
    for (const table of tables.tables) {
      const start = page.indexOf(`id="table-${table.name}"`);
      expect(start).toBeGreaterThan(-1);
      const section = page.slice(start, page.indexOf("</section>", start));
      for (const column of table.columns) {
        expect(section).toMatch(
          new RegExp(`<th scope="row"[^>]*><code[^>]*>${column.name}</code>`),
        );
      }
    }
    expect(page).toContain('href="/methodology/"');
    expect(page).toContain('href="/data/latest/country/grc.csv"');
  });

  it("asks no third party for anything", () => {
    for (const path of ["countries", "country/grc"]) {
      // The browser fetches nothing for the links that name the page and its translations.
      const requests = html(path).replace(/<link rel="(?:canonical|alternate)"[^>]*>/g, "");
      const external = [...requests.matchAll(/(?:src|<link[^>]+href)="(https?:[^"]*)"/g)];
      expect(external).toEqual([]);
    }
  });
});

describe("the files the local MCP server reads (docs/design/mcp.md)", () => {
  interface Index {
    base: string;
    data_version: string;
    terms: { sources: string[]; restricted: string[] }[];
    files: Record<string, { bytes: number; sha256: string; terms: number }>;
  }
  const read = (...path: string[]) => readFileSync(join(out, ...path));
  const index = () => JSON.parse(read("data", "latest", "index.json").toString("utf8")) as Index;
  const manifest = JSON.parse(readFileSync(join(SAMPLE_DIR, "manifest.json"), "utf8")) as {
    files: { path: string; sources: string[]; restricted: string[] }[];
  };

  it("serves an index that meets its schema", () => {
    const validate = new Ajv2020({ allErrors: true }).compile(setIndexSchema);
    expect(validate(index()), JSON.stringify(validate.errors)).toBe(true);
  });

  it("holds every file of the index with the size, checksum and terms it states", () => {
    const { base, data_version, files, terms } = index();
    expect(base).toBe(`/files/${data_version}/set/`);
    const expected = manifest.files.filter((file) => isSetFile(file.path));
    expect(Object.keys(files).sort()).toEqual(expected.map((file) => file.path).sort());
    for (const file of expected) {
      const entry = files[file.path]!;
      const body = read(...`${base}${file.path}`.split("/").filter(Boolean));
      expect(body.length, file.path).toBe(entry.bytes);
      expect(createHash("sha256").update(body).digest("hex"), file.path).toBe(entry.sha256);
      expect(body, file.path).toEqual(readFileSync(join(SAMPLE_DIR, ...file.path.split("/"))));
      expect(terms[entry.terms], file.path).toEqual({
        sources: file.sources,
        restricted: file.restricted,
      });
    }
  });

  it("holds no other file under set/", () => {
    const { data_version, files } = index();
    const served = readdirSync(join(out, "files", data_version, "set"), {
      recursive: true,
      encoding: "utf8",
    })
      .map((path) => path.replaceAll("\\", "/"))
      .filter((path) => path.endsWith(".json"));
    expect(served.sort()).toEqual(Object.keys(files).sort());
  });
});

describe("the site shell", () => {
  /** The stylesheets of the build, read from the files the pages link. */
  function styles(): string {
    const links = new Set(
      pages(out).flatMap((page) =>
        [...page.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((match) => match[1]!),
      ),
    );
    return [...links].map((href) => readFileSync(join(out, href), "utf8")).join("\n");
  }

  it("serves Inter from the site, 400, 600 and 800, preloading only 400 Latin", () => {
    const faces = [...styles().matchAll(/@font-face\s*\{([^}]*)\}/g)].map((match) => match[1]!);
    const inter = [...new Set(faces.filter((face) => /font-family:\s*"?Inter"?;/.test(face)))];
    const weights = inter.map((face) => /font-weight:\s*(\d+)/.exec(face)?.[1]).sort();
    expect(weights).toEqual(["400", "400", "400", "600", "600", "600", "800", "800", "800"]);
    for (const face of inter) {
      const url = /url\(([^)]+)\)/.exec(face)![1]!.replace(/"/g, "");
      expect(url).toMatch(/^\/_astro\/inter-(latin|latin-ext|greek)-\d00-normal\.[\w-]+\.woff2$/);
      expect(existsSync(join(out, url))).toBe(true);
    }
    const fallback = faces.find((face) => face.includes("Inter Fallback"));
    expect(fallback).toContain("size-adjust");
    for (const page of pages(out)) {
      const preloads = [...page.matchAll(/<link rel="preload"[^>]*>/g)].map(([tag]) => tag);
      // Greek pages need the regular Greek letters as well.
      const subsets = /<html[^>]* lang="el"/.test(page) ? ["greek", "latin"] : ["latin"];
      expect(
        preloads.map((tag) => /inter-([\w-]+)-400-normal\.[\w-]+\.woff2"/.exec(tag)?.[1]).sort(),
      ).toEqual(subsets);
      for (const tag of preloads) expect(tag).toContain("crossorigin");
    }
  });

  it("uses no monospace figures", () => {
    expect(styles()).not.toMatch(/monospace/);
  });

  it("puts the pages and the theme button in a menu that works without scripts", () => {
    for (const page of pages(out)) {
      const l = langOf(localeOf(page));
      expect(page).toMatch(
        new RegExp(`<button[^>]*popovertarget="site-menu"[^>]*aria-label="${l.t("shell.menu")}"`),
      );
      const menu = /<div id="site-menu"[^>]*popover[^>]*>([\s\S]*?)<\/header>/.exec(page)?.[1];
      for (const href of [
        "/",
        "/countries/",
        "/methodology/",
        "/data/",
        "/use-with-ai/",
        "/about/",
      ]) {
        expect(menu).toContain(`href="${l.path(href)}"`);
      }
      expect(menu).toContain("data-theme-toggle");
      expect(page).toMatch(new RegExp(`<a class="find"[^>]*href="${l.path("/countries/")}"`));
    }
  });

  it("shows the data version and its refresh date in the footer", () => {
    const manifest = JSON.parse(readFileSync(join(SAMPLE_DIR, "manifest.json"), "utf8")) as {
      data_version: string;
      generated_at: string;
    };
    const footer = /<footer[\s\S]*<\/footer>/.exec(html("about"))![0];
    expect(footer).toContain(manifest.data_version);
    expect(footer).toMatch(
      new RegExp(`last refreshed <time[^>]*>${manifest.generated_at.slice(0, 10)}</time>`),
    );
  });

  it("credits every source in short in the footer, and in the manifest's words on Data", () => {
    const manifest = JSON.parse(readFileSync(join(SAMPLE_DIR, "manifest.json"), "utf8")) as {
      sources: { id: string; credit: string }[];
    };
    const footer = /<footer[\s\S]*<\/footer>/.exec(html("about"))![0];
    expect(footer).toContain(`Credits: ${mapCredits(en, manifest.sources, true)}.`);
    expect(footer).toContain('href="/data/#sources"');
    expect(html("data")).toContain('id="sources"');
    for (const credit of new Set(manifest.sources.map((source) => source.credit))) {
      expect(html("data")).toContain(`>${credit}</dd>`);
    }
  });
});

describe("a build from a released set", () => {
  const version = () =>
    (
      JSON.parse(readFileSync(join(releasedSet, "manifest.json"), "utf8")) as {
        data_version: string;
      }
    ).data_version;

  it("is indexable, links its release and may be deployed", () => {
    expect(releaseBuildProblems(releasedOut, version())).toEqual([]);
    expect(html("data", releasedOut)).toContain(
      `releases/download/data-${version()}/country-series.parquet`,
    );
  });

  it("sends the stable URL of every download to its release", () => {
    const rules = readFileSync(join(releasedOut, "_redirects"), "utf8").split(/\n/);
    const release = `https://github.com/deandalianis/climate-diary/releases/download/data-${version()}`;
    for (const name of [
      "manifest.json",
      "site-data.zip",
      "country-series.parquet",
      "country-series.csv",
    ]) {
      expect(rules).toContain(`/data/latest/${name} ${release}/${name} 302`);
    }
    expect(html("data", releasedOut)).toContain('href="/data/latest/country-series.csv"');
    expect(existsSync(join(out, "_redirects"))).toBe(false);
  });

  it("has a map without the share of the land that burned, when the set has none", () => {
    for (const lang of ["", "fr", "el"]) {
      const home = html(lang, releasedOut);
      expect(home).not.toContain(BURNED_SHARE);
      expect(home).not.toContain("data-about=");
      expect(html(lang)).toContain(`data-about="${BURNED_SHARE}"`);
    }
  });

  it("is told apart from the sample, which may not be deployed", () => {
    const problems = releaseBuildProblems(out, version());
    expect(problems).toContain("index.html is noindex");
    expect(problems).toContain("index.html says it shows sample data");
    expect(html("data")).not.toContain("/releases/");
  });
});

describe("a build without a measurement ID", () => {
  it("has no banner, no Google source and no verification tag", () => {
    for (const page of pages(out)) {
      expect(page).not.toMatch(/data-analytics-consent|data-consent-settings|googletagmanager/);
      expect(page).not.toContain("google-site-verification");
    }
    expect(readFileSync(join(out, "_headers"), "utf8")).not.toContain("google");
  });

  it("links a privacy page that says nothing is measured from the footer and About", () => {
    expect(text("about")).toContain("Privacy and cookies");
    expect(html("about").match(/href="\/privacy\/"/g)?.length).toBeGreaterThanOrEqual(2);
    expect(text("privacy")).toContain("This site does not measure visits");
    expect(text("privacy")).not.toContain("_ga");
  });
});

describe("a build with a measurement ID", () => {
  it("asks on every page but the lifetime page, with accept and reject alike, and a way back", () => {
    // That page's address holds a birth year (docs/design/lifetime.md).
    const lifetimes = SITE_LOCALES.map((locale) =>
      html(localePath(locale, "/lifetime/").slice(1, -1), measuredOut),
    );
    for (const page of lifetimes) {
      expect(page).not.toMatch(/data-analytics-consent|data-consent-settings/);
    }
    const others = pages(measuredOut).filter((page) => !lifetimes.includes(page));
    expect(others).toHaveLength(pages(measuredOut).length - SITE_LOCALES.length);
    for (const page of others) {
      expect(page).toContain('data-measurement-id="G-TEST123"');
      expect(page).toContain("data-consent-settings");
      const buttons = [...page.matchAll(/<button[^>]*data-consent-choice[^>]*>/g)];
      expect(buttons).toHaveLength(2);
      const classes = buttons.map(([tag]) => /class="([^"]*)"/.exec(tag)?.[1]);
      expect(classes[0]).toBeTruthy();
      expect(classes[0]).toBe(classes[1]);
      // What each button says is what it answers.
      const words = {
        en: ["Reject", "Accept"],
        fr: ["Refuser", "Accepter"],
        el: ["Απόρριψη", "Αποδοχή"],
      }[localeOf(page)];
      expect(
        ["denied", "granted"].map(
          (choice) =>
            new RegExp(`data-consent-choice="${choice}"[^>]*>\\s*([^<]*?)\\s*<`).exec(page)?.[1],
        ),
      ).toEqual(words);
    }
  });

  it("puts no Google script in a page, and allows Google in the CSP", () => {
    for (const page of pages(measuredOut)) {
      expect(page).not.toMatch(/<(script|img|link|iframe)[^>]+googletagmanager/);
    }
    const headers = readFileSync(join(measuredOut, "_headers"), "utf8");
    expect(headers).toContain("https://*.googletagmanager.com");
    expect(html("", measuredOut)).toContain(
      '<meta name="google-site-verification" content="test-token">',
    );
  });

  it("says on the privacy page what is set and sent", () => {
    const page = html("privacy", measuredOut);
    expect(page).toContain("_ga_TEST123");
    expect(page).toContain("climate-diary.analytics-consent");
    expect(page).toContain("14 months");
  });
});

describe("a build without the contact form", () => {
  it("has no contact page, no link to one and no other site to send forms to", () => {
    expect(existsSync(join(out, "contact"))).toBe(false);
    for (const page of pages(out)) expect(page).not.toMatch(/href="\/contact\/|web3forms/);
    expect(readFileSync(join(out, "_headers"), "utf8")).toContain("form-action 'self';");
    expect(text("privacy")).toContain("open an issue on GitHub");
  });
});

describe("a build with the contact form", () => {
  it("links the page from the footer, the map and the privacy page", () => {
    for (const path of ["about", "", "privacy"]) {
      expect(html(path, measuredOut), path).toContain('href="/contact/"');
    }
    const privacy = html("privacy", measuredOut);
    expect(privacy).toContain("Web3Forms");
    expect(privacy).toContain("1,095 days");
    expect(privacy).not.toContain("open an issue on GitHub");
  });

  it("asks for an address and a message, with a hidden trap for spam", () => {
    const page = html("contact", measuredOut);
    const form = /<form[^>]*action="https:[^>]*>[\s\S]*?<\/form>/.exec(page)![0];
    expect(form).toContain('action="https://api.web3forms.com/submit"');
    expect(form).toContain('method="post"');
    const names = [...form.matchAll(/<(?:input|textarea)[^>]*\sname="([^"]+)"/g)].map((m) => m[1]);
    expect(names).toEqual([
      "access_key",
      "subject",
      "from_name",
      "redirect",
      "botcheck",
      "email",
      "message",
    ]);
    expect(form).toContain('value="test-access-key-0000"');
    expect(form).toContain('value="https://climatediary.org/contact/sent/"');
    expect(existsSync(join(measuredOut, "contact", "sent", "index.html"))).toBe(true);
  });

  it("allows the form service in the CSP and lists the page in the sitemap", () => {
    const headers = readFileSync(join(measuredOut, "_headers"), "utf8");
    expect(headers).toContain("form-action 'self' https://api.web3forms.com;");
    const sitemap = readFileSync(join(measuredOut, "sitemap.xml"), "utf8");
    expect(sitemap).toContain("/contact/</loc>");
    expect(sitemap).not.toContain("/contact/sent/");
  });
});

const SITE = "https://climatediary.org";

/** Every page written, as its address: `/`, `/country/grc/`. The 404 page has none. */
function addresses(dir = out): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((file) => `/${file.replaceAll("\\", "/")}`)
    .filter((file) => file.endsWith("/index.html"))
    .map((file) => file.slice(0, -"index.html".length))
    .sort();
}

const source = (path: string, dir = out) =>
  readFileSync(join(dir, ...path.split("/"), path.endsWith("/") ? "index.html" : ""), "utf8");

/** The values of an attribute on every `<meta>` or `<link>` whose `key` is `name`. */
function head(page: string, tag: "meta" | "link", key: string, name: string): string[] {
  const value = tag === "meta" ? "content" : "href";
  return [...page.matchAll(new RegExp(`<${tag}\\b[^>]*>`, "g"))]
    .map(([element]) => element)
    .filter((element) => element.includes(` ${key}="${name}"`))
    .map((element) => new RegExp(` ${value}="([^"]*)"`).exec(element)?.[1] ?? "");
}

const titlesOf = (page: string) =>
  [...page.matchAll(/<head>[\s\S]*?<\/head>/g)].flatMap(([h]) =>
    [...h.matchAll(/<title>([\s\S]*?)<\/title>/g)].map((m) => m[1]!.trim()),
  );

function only(values: string[], what: string): string {
  expect(values, what).toHaveLength(1);
  expect(values[0]?.trim(), what).not.toBe("");
  return values[0]!;
}

describe("page metadata", () => {
  it("gives every page one title, description and canonical URL, with card tags", () => {
    expect(addresses()).toContain("/country/grc/");
    for (const path of addresses()) {
      const page = source(path);
      expect(localeOf(page), path).toBe(/^\/(fr|el)\//.exec(path)?.[1] ?? "en");
      only(titlesOf(page), `${path} title`);
      const description = only(head(page, "meta", "name", "description"), `${path} description`);
      expect(only(head(page, "link", "rel", "canonical"), `${path} canonical`)).toBe(SITE + path);
      expect(only(head(page, "meta", "property", "og:url"), path)).toBe(SITE + path);
      expect(only(head(page, "meta", "property", "og:description"), path)).toBe(description);
      expect(only(head(page, "meta", "name", "twitter:description"), path)).toBe(description);
      only(head(page, "meta", "property", "og:title"), path);
      only(head(page, "meta", "property", "og:type"), path);
      expect(only(head(page, "meta", "name", "twitter:card"), path)).toBe("summary_large_image");
      only(head(page, "meta", "name", "twitter:title"), path);
    }
  });

  it("shares no title or description between pages", () => {
    for (const values of [
      addresses().map((path) => titlesOf(source(path))[0]),
      addresses().map((path) => head(source(path), "meta", "name", "description")[0]),
    ]) {
      expect(values.filter((v, i) => values.indexOf(v) !== i)).toEqual([]);
    }
  });

  it("keeps the sample build and the 404 page out of search engines", () => {
    for (const path of [...addresses(), "/404.html"]) {
      expect(head(source(path), "meta", "name", "robots"), path).toEqual(["noindex"]);
    }
    expect(head(source("/404.html"), "link", "rel", "canonical")).toEqual([]);
  });

  it("has one h1 per page and skips no heading level", () => {
    // With analytics too: its banner has a heading of its own.
    const built = [out, measuredOut].flatMap((dir) =>
      [...addresses(dir), "/404.html"].map((path) => [path, source(path, dir)] as const),
    );
    for (const [path, page] of built) {
      const body = page.replace(/<(script|style)[\s\S]*?<\/\1>/g, "");
      const levels = [...body.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
      expect(
        levels.filter((l) => l === 1),
        path,
      ).toHaveLength(1);
      expect(levels[0], path).toBe(1);
      levels.forEach((level, i) => {
        if (i > 0)
          expect(level, `${path} heading ${i + 1}`).toBeLessThanOrEqual(levels[i - 1]! + 1);
      });
    }
  });

  it("lists every page in the sitemap, dated by the data, and robots.txt points to it", () => {
    const entries = [
      ...source("/sitemap.xml").matchAll(/<loc>([^<]*)<\/loc><lastmod>([^<]*)<\/lastmod>/g),
    ];
    expect(entries.map((m) => m[1]).sort()).toEqual(addresses().map((path) => SITE + path));
    expect(new Set(entries.map((m) => m[2]))).toEqual(new Set(["2000-01-01"]));
    expect(source("/robots.txt")).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });

  /** An icon's address names a built file and carries that file's version. */
  function expectCurrentVersion(address: string) {
    const [path, query] = address.split("?");
    const bytes = readFileSync(join(out, path!.slice(1)));
    expect(query, address).toBe(
      `v=${createHash("sha256").update(bytes).digest("hex").slice(0, 8)}`,
    );
  }

  it("serves its icons and web manifest from absolute paths, versioned by content", () => {
    for (const path of [...addresses(), "/404.html"]) {
      const page = source(path);
      const links = [
        ...head(page, "link", "rel", "icon"),
        ...head(page, "link", "rel", "apple-touch-icon"),
        ...head(page, "link", "rel", "manifest"),
      ];
      expect(links.map((link) => link.split("?")[0]).sort(), path).toEqual([
        "/apple-touch-icon.png",
        "/favicon.ico",
        "/favicon.svg",
        "/site.webmanifest",
      ]);
      links.forEach(expectCurrentVersion);
    }
    const manifest = JSON.parse(source("/site.webmanifest")) as {
      name: string;
      icons: { src: string; sizes: string }[];
    };
    expect(manifest.name).toBe("Climate Diary");
    expect(manifest.icons.map((i) => i.sizes)).toEqual(["192x192", "512x512"]);
    for (const { src } of manifest.icons) {
      expect(src.startsWith("/")).toBe(true);
      expectCurrentVersion(src);
    }
  });
});

/** The path in `dist/` of the preview image a page names, which must be the same for both. */
function previewImage(page: string, path: string): string {
  const image = new URL(only(head(page, "meta", "property", "og:image"), `${path} og:image`));
  expect(image.origin, path).toBe(SITE);
  expect(only(head(page, "meta", "name", "twitter:image"), path)).toBe(image.href);
  only(head(page, "meta", "property", "og:image:alt"), path);
  expect(image.searchParams.get("v"), path).toBe("2000.01.01");
  return image.pathname;
}

describe("preview images", () => {
  it("names an existing 1200×630 PNG on every page, one of its own on every country page", () => {
    for (const path of addresses()) {
      const name = previewImage(source(path), path);
      const [, language = "", country] = /^(\/(?:fr|el))?\/(?:country\/([a-z]{3})\/$)?/.exec(path)!;
      expect(name, path).toBe(
        country ? `/og${language}/country/${country}.png` : `/og${language}/site.png`,
      );
      const png = readFileSync(join(out, ...name.split("/")));
      expect(png.subarray(1, 4).toString(), name).toBe("PNG");
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], name).toEqual([1200, 630]);
    }
    expect(previewImage(source("/404.html"), "/404.html")).toBe("/og/site.png");
  });
});

describe("glacier pages (docs/design/glaciers.md)", () => {
  it("are listed in a section of their country's page, and of no other", () => {
    const page = text("country/isl");
    const markup = html("country/isl");
    expect(markup).toContain('href="#glaciers"');
    expect(markup).toMatch(/<section id="fires"[\s\S]*<section id="glaciers"/);
    expect(markup).toContain('href="/glacier/9001/"');
    expect(markup).toContain('href="/glacier/9002/"');
    expect(page).toContain("Iceland has 3 glaciers with a yearly mass balance");
    expect(page).toContain("They are a sample, not all of the country's ice.");
    expect(page).toContain("1990–2025 (34 years)");
    expect(page).toContain("None for 2005–2025");
    expect(page).toContain("World Glacier Monitoring Service (WGMS)");
    for (const other of ["country/grc", "country/ken", "country/wld"]) {
      // The words the page's scripts carry are no text of it.
      const shown = html(other).replace(/<script[^>]*id="words"[\s\S]*?<\/script>/, "");
      expect(shown, other).not.toMatch(/glacier/i);
    }
  });

  it("are there for each glacier of the set, and for no other", () => {
    expect(readdirSync(join(out, "glacier")).sort()).toEqual(["9001", "9002"]);
    expect(source("/sitemap.xml")).toContain("/glacier/9001/</loc>");
    expect(html("glacier/9001")).toContain("<title>Sample Glacier North (Iceland)");
  });

  it("name the gaps, the marked years, the calving and the front", () => {
    const page = text("glacier/9001");
    expect(page).toContain("A glacier in Iceland · measured 1990–2025, 34 years with a value");
    expect(page).toContain("On land (last recorded 2015, give or take 2 years)");
    expect(page).toContain("No value was reported for 2001–2002.");
    expect(page).toContain("The source calls this year preliminary: 2024.");
    expect(page).toContain("newest year of the database version");
    expect(page).toContain("In 2006–2007 a measurement of several years was divided");
    expect(page).toContain("The source calls these years reconstructed: 1990–1991.");
    expect(page).toContain("Running total of the mass balance as reported, 2003–2025:");
    expect(page).toContain("so it is open to change");
    expect(page).toMatch(/m w\.e\.( from \d{4})? Open to change/);
    expect(page).toContain("does not say whether ice that breaks off (calving) is counted");
    expect(page).toContain("3 glaciers with a yearly mass balance");
    expect(page).toContain("Sample data made up by a formula");
    expect(html("glacier/9001")).toContain('class="c-gap"');
    expect(html("glacier/9001")).toContain("c-open");
  });

  it("show the yearly values and the reason where there is no running total", () => {
    const page = html("glacier/9002");
    expect(text("glacier/9002")).toContain("No running total is given for 2005–2025");
    expect(page).not.toContain('id="chart-total-title"');
    expect(page).toContain('id="chart-balance-title"');
    expect(page).toContain('href="/glacier/9001/"');
    expect(text("glacier/9002")).toContain(
      "In the sea (last recorded 2000, give or take 10 years)",
    );
  });

  it("never call a value or a total the ice gained or lost", () => {
    for (const id of ["9001", "9002"]) {
      expect(text(`glacier/${id}`)).not.toMatch(/(total|all the) ice (gained|lost|loss)|ice loss/i);
    }
  });
});

/** The structured data objects of a page. */
function structured(path: string): Record<string, unknown>[] {
  return [...source(path).matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)].map(
    (m) => JSON.parse(m[1]!) as Record<string, unknown>,
  );
}

describe("structured data", () => {
  it("describes the site, the data and each country, and nothing else", () => {
    const expected: Record<string, string[]> = {
      "/": ["WebSite"],
      "/data/": ["Dataset"],
      "/country/grc/": ["Dataset", "BreadcrumbList"],
      "/country/isl/": ["Dataset", "BreadcrumbList"],
      "/country/ken/": ["Dataset", "BreadcrumbList"],
      "/country/tcd/": ["Dataset", "BreadcrumbList"],
      "/country/wld/": ["Dataset", "BreadcrumbList"],
      "/country/xaf/": ["Dataset", "BreadcrumbList"],
      "/country/xef/": ["Dataset", "BreadcrumbList"],
      "/country/xeu/": ["Dataset", "BreadcrumbList"],
      "/country/xmf/": ["Dataset", "BreadcrumbList"],
      "/country/xne/": ["Dataset", "BreadcrumbList"],
      "/country/xue/": ["Dataset", "BreadcrumbList"],
      // No series, so no data to describe.
      "/country/ata/": ["BreadcrumbList"],
      // Its emissions are no climate records.
      "/country/niu/": ["BreadcrumbList"],
      "/glacier/9001/": ["BreadcrumbList"],
      "/glacier/9002/": ["BreadcrumbList"],
    };
    for (const path of addresses()) {
      const objects = structured(path);
      expect(
        objects.map((o) => o["@type"]),
        path,
      ).toEqual(expected[path.replace(/^\/(fr|el)\//, "/")] ?? []);
      for (const object of objects) expect(object["@context"]).toBe("https://schema.org");
    }
  });

  it("leaves the CSP without a hash for it", () => {
    const hashes = readFileSync(join(out, "_headers"), "utf8").match(/'sha256-/g);
    expect(hashes).toHaveLength(1);
  });
});

describe.each(["fr", "el"] as const)("the site in %s (docs/design/translations.md)", (locale) => {
  /** The addresses of the pages of a build in this language, without its prefix. */
  const own = (dir: string): string[] =>
    readdirSync(join(dir, locale), { recursive: true, encoding: "utf8" })
      .filter((path) => path.endsWith("index.html"))
      .map((path) => `/${path.replaceAll("\\", "/").replace(/index\.html$/, "")}`)
      .sort();

  it("has every page there is in English", () => {
    const english = readdirSync(measuredOut, { recursive: true, encoding: "utf8" })
      .map((path) => path.replaceAll("\\", "/"))
      .filter((path) => /(^|\/)index\.html$/.test(path) && !/^(fr|el)\//.test(path))
      .map((path) => `/${path.replace(/index\.html$/, "")}`);
    expect(own(measuredOut)).toEqual(english.sort());
    expect(existsSync(join(measuredOut, locale, "404.html"))).toBe(true);
  });

  it("leaves no text of the English page in English", () => {
    const left = new Map<string, string>();
    const shared = sharedTexts(locale);
    for (const dir of [measuredOut, releasedOut]) {
      for (const path of own(dir)) {
        const english = pageTexts(html(path.slice(1), dir));
        for (const text of pageTexts(html(`${locale}${path}`, dir))) {
          // Two letters in a row: more than a number, a unit or a sign.
          if (
            english.has(text) &&
            !text
              .split(/, | · /)
              .every((part) => !/[A-Za-z]{2}/.test(part) || shared.has(part) || NAMES.test(part))
          ) {
            left.set(text, path);
          }
        }
      }
    }
    expect([...left]).toEqual([]);
  });

  it("links only to pages in its language, the language switch aside", () => {
    const leaving = new Set<string>();
    for (const path of own(measuredOut)) {
      const page = html(`${locale}${path}`, measuredOut);
      for (const [link, attributes] of page.matchAll(/<a\s((?:[^>"]|"[^"]*")*)>/g)) {
        const href = /href="(\/[^"#?]*)/.exec(attributes!)?.[1];
        if (!href || /hreflang=/.test(attributes!)) continue;
        // One set of files for all languages.
        if (/\.\w+$/.test(href) || /^\/(files|data\/latest)\//.test(href)) continue;
        if (!href.startsWith(`/${locale}/`)) leaving.add(`${path}: ${link}`);
        else if (!existsSync(join(measuredOut, href, "index.html"))) {
          leaving.add(`${path}: ${href} does not exist`);
        }
      }
    }
    expect([...leaving]).toEqual([]);
  });

  it("names the page in every language, on every page", () => {
    for (const path of own(measuredOut)) {
      const page = html(`${locale}${path}`, measuredOut);
      expect(page).toMatch(new RegExp(`<html[^>]* lang="${locale}"`));
      const named = [...page.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)];
      expect(
        named.map(([, lang, href]) => [lang, new URL(href!).pathname]),
        path,
      ).toEqual([
        ["en", path],
        ["fr", `/fr${path}`],
        ["el", `/el${path}`],
        ["x-default", path],
      ]);
    }
  });
});
