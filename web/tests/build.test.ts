// Builds the site from the sample set and looks at the pages written
// (docs/design/country-pages.md, "Tests").
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SAMPLE_DIR } from "../scripts/sample-set.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const astro = join(root, "node_modules", "astro", "bin", "astro.mjs");
// Under web/, not the temporary folder: Astro moves files there, which fails across drives.
const cache = join(root, "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const out = mkdtempSync(join(cache, "build-test-"));
const measuredOut = mkdtempSync(join(cache, "build-test-"));

function html(path: string, dir = out): string {
  return readFileSync(join(dir, ...path.split("/"), "index.html"), "utf8");
}

/** Every page of a built site. */
function pages(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".html"))
    .map((path) => readFileSync(join(dir, path), "utf8"));
}

/** The text of a page's `<main>`, as a reader without scripts gets it. */
function text(path: string): string {
  const main = /<main[^>]*>([\s\S]*)<\/main>/.exec(html(path))?.[1] ?? "";
  return main
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ");
}

/** Builds the site from the sample set with the given analytics settings. */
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
    ...settings,
  };
  delete env["VITEST"];
  await promisify(execFile)(
    process.execPath,
    [astro, "build", "--root", root, "--outDir", outDir],
    { cwd: root, env },
  );
}

// One after the other: both builds use the caches under web/.
beforeAll(async () => {
  await build(out, {});
  await build(measuredOut, {
    PUBLIC_GA_MEASUREMENT_ID: "G-TEST123",
    PUBLIC_GOOGLE_SITE_VERIFICATION: "test-token",
  });
}, 360_000);

afterAll(() => {
  for (const dir of [out, measuredOut]) rmSync(dir, { recursive: true, force: true });
});

describe("the built site", () => {
  it("has a page for every country and region of the set, and no other", () => {
    expect(readdirSync(join(out, "country")).sort()).toEqual(["ata", "grc", "isl", "ken", "wld"]);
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

  it("draws the charts of a country in groups, each with a summary and a table", () => {
    const page = text("country/grc");
    const markup = html("country/grc");
    expect(page).toMatch(/Charts Temperature Precipitation Temperature Mean temperature/);
    expect(markup.match(/<figure class="chart chart--/g)).toHaveLength(2);
    expect(markup.match(/<svg[^>]*class="chart-svg chart-wide"/g)).toHaveLength(2);
    expect(markup.match(/<svg[^>]*class="chart-svg chart-narrow"/g)).toHaveLength(2);
    expect(page).toContain("Yearly anomalies against the 1991–2020 mean, in °C, from 1959 to 2025");
    expect(page).toMatch(/1984 Not shown: too few stations/);
    expect(page.match(/Show as table/g)).toHaveLength(2);
    // The CSP allows no inline styles (docs/design/deploy.md).
    expect(markup).not.toMatch(/\sstyle="/);
    expect(markup).not.toMatch(/<svg[^>]*>[^]*?<style/);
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

  it("says when a country has not enough data", () => {
    expect(text("country/ata")).toContain("Not enough data");
    expect(text("country/ken")).toContain("Total precipitation Not enough data");
  });

  it("lists every country by name, with a search box", () => {
    const page = text("countries");
    const order = ["Antarctica", "Greece", "Iceland", "Kenya"].map((n) => page.indexOf(n));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBeGreaterThan(-1);
    expect(html("countries")).toContain('type="search"');
    expect(html("countries")).toContain('href="/country/grc/"');
  });

  it("offers every measurement of the manifest on the map page, grouped", () => {
    const page = html("");
    for (const group of ["Temperature", "Precipitation", "Other"])
      expect(page).toContain(`<optgroup label="${group}"`);
    expect(page).toMatch(/<option value="temperature\.mean"[^>]*>\s*Mean temperature/);
    expect(page).toMatch(/<option value="precipitation\.total"[^>]*>\s*Total precipitation/);
    expect(page).toMatch(/<option value="co2\.concentration\.sample" disabled[^>]*>/);
    expect(text("")).toContain("Atmospheric CO2 (sample): World");
  });

  it("has a legend with the unit and the no-data swatch, and a retry for a failed load", () => {
    const page = text("");
    expect(page).toContain("Difference from the 1991–2020 normal (°C)");
    expect(page).toContain("No data");
    expect(html("")).toMatch(/<button[^>]*data-map-retry[^>]*hidden/);
    expect(html("")).toMatch(/<button[^>]*data-error-retry[^>]*hidden/);
  });

  it("writes the stations behind each map file", () => {
    const [version] = readdirSync(join(out, "files"));
    const file = join(out, "files", version!, "support", "temperature.mean.json");
    const support = JSON.parse(readFileSync(file, "utf8")) as { countries: object };
    expect(Object.keys(support.countries)).toContain("GRC");
  });

  it("asks no third party for anything", () => {
    for (const path of ["countries", "country/grc"]) {
      const external = [...html(path).matchAll(/(?:src|<link[^>]+href)="(https?:[^"]*)"/g)];
      expect(external).toEqual([]);
    }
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
  it("asks on every page, with accept and reject alike, and a way back", () => {
    for (const page of pages(measuredOut)) {
      expect(page).toContain('data-measurement-id="G-TEST123"');
      expect(page).toContain("data-consent-settings");
      const buttons = [...page.matchAll(/<button[^>]*data-consent-choice[^>]*>/g)];
      expect(buttons).toHaveLength(2);
      const classes = buttons.map(([tag]) => /class="([^"]*)"/.exec(tag)?.[1]);
      expect(classes[0]).toBeTruthy();
      expect(classes[0]).toBe(classes[1]);
      // What each button says is what it answers.
      expect(page).toMatch(/<button[^>]*data-consent-choice="denied"[^>]*>\s*Reject\s*</);
      expect(page).toMatch(/<button[^>]*data-consent-choice="granted"[^>]*>\s*Accept\s*</);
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
