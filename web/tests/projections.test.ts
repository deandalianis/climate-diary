// Projections on the country pages (docs/design/country-projections.md, "Tests").
import { readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseHTML } from "linkedom";
import { afterAll, describe, expect, it } from "vitest";
import { drawProjections } from "../src/lib/charts/projections";
import { openDataSet, type DataSet } from "../src/lib/data/load";
import type { Projections } from "../src/lib/data/schema";
import { projectionsModel } from "../src/lib/projections";
import { dotPoints } from "./helpers/dot-points";
import { pathPoints } from "./helpers/path-points";
import { sampleFiles, writeOutputSet } from "./helpers/output-set";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const made: string[] = [];
function open(files: Record<string, unknown> = sampleFiles()): DataSet {
  const set = writeOutputSet({ files });
  made.push(set.dir);
  return openDataSet(set.dir);
}
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

const sample = sampleFiles();
const data = open(sample);
const file = (code: string) => sample[`projections/${code}.json`] as Projections;
const model = (code: string, set = data) => {
  const result = projectionsModel(en, set, code);
  if (!result) throw new Error(`no projections for ${code}`);
  return result;
};

describe("the projections of a country", () => {
  it("shows three scenarios in order and no other", () => {
    const greece = model("GRC");
    expect(greece.scenarios.map((s) => s.name)).toEqual([
      "Low emissions (SSP1-2.6)",
      "Intermediate emissions (SSP2-4.5)",
      "High emissions (SSP3-7.0)",
    ]);
    expect(JSON.stringify(greece)).not.toMatch(/SSP5|SSP1-1\.9|ssp585|ssp119/);
    expect(greece.rows.map((r) => r.period)).toEqual([
      "2020–2039",
      "2040–2059",
      "2060–2079",
      "2080–2099",
    ]);
    expect(greece.axis).toBe("°C compared with 1991–2020");
  });

  it("takes every value from the file, each under its own scenario and period", () => {
    const changed = sampleFiles();
    const document = changed["projections/GRC.json"] as Projections;
    // A different number in every place: the scenario's digit, then the period's.
    const spread = (s: number) => {
      const at = (offset: number) =>
        [1, 2, 3, 4].map((p) => s + p / 10 + offset) as [number, number, number, number];
      return { median: at(0.02), p10: at(0.01), p90: at(0.03) };
    };
    document.scenarios = {
      ssp119: spread(1),
      ssp126: spread(2),
      ssp245: spread(3),
      ssp370: spread(4),
      ssp585: spread(5),
    };
    document.offset = { source: "sample", value: -0.57, years: 17 };
    const greece = model("GRC", open(changed));
    expect(greece.rows.map((r) => r.cells.map((c) => `${c.median} | ${c.range}`))).toEqual(
      [1, 2, 3, 4].map((p) =>
        [2, 3, 4].map((s) => `+${s}.${p}2 °C | +${s}.${p}1 to +${s}.${p}3 °C`),
      ),
    );
    for (const [i, s] of [2, 3, 4].entries()) {
      const bar = greece.scenarios[i]!.bars[0]!;
      expect([bar.low, bar.median, bar.high]).toEqual(
        [0.01, 0.02, 0.03].map((offset) => s + 0.1 + offset),
      );
    }
    expect(greece.offset).toContain("Here that is −0.57 °C, from 17 years.");
  });

  it("draws the headline series as observed, up to its last shown year", () => {
    const greece = model("GRC");
    const series = data.series("GRC")!.measurements["temperature.mean"]!;
    const shown = series.anomaly.filter((a) => a !== null);
    expect(greece.observed!.points.filter((p) => p.y !== null).map((p) => p.y)).toEqual(shown);
    expect(greece.observed).toMatchObject({ first: 1959, last: 2025, reanalysis: false });
    expect(greece.observed!.trend).not.toBeNull();
  });

  it("says where the shift comes from, and when that is not the series drawn", () => {
    expect(model("GRC").otherOffsetSeries).toBe(false);
    expect(model("GRC").stationArea).toBe(true);
    const iceland = model("ISL");
    expect(iceland.offset).toContain("ERA5 reanalysis");
    expect(iceland.otherOffsetSeries).toBe(true);
    const chad = model("TCD");
    expect(chad.observed!.reanalysis).toBe(true);
    expect(chad.otherOffsetSeries).toBe(false);
    expect(chad.stationArea).toBe(false);
  });

  it("gives the bars alone to a country without a shown series", () => {
    const files = sampleFiles();
    files["projections/ATA.json"] = { ...file("TCD"), code: "ATA", name: "Antarctica" };
    const antarctica = model("ATA", open(files));
    expect(antarctica.observed).toBeNull();
    expect(antarctica.otherOffsetSeries).toBe(false);
    expect(antarctica.rows).toHaveLength(4);
  });

  it("lists every licence of the file that forbids commercial use", () => {
    expect(model("GRC").nonCommercial).toEqual([]);
    const licence = (id: string, commercial_use: boolean) => ({
      id,
      name: `Terms ${id}`,
      url: `https://example.org/${id}`,
      commercial_use,
      conditions: "As the supplier says.",
    });
    const manifest = structuredClone(data.manifest);
    // One that is a source's ordinary licence, one of restricted values, one free.
    const added = [
      licence("unchecked", false),
      licence("restricted", false),
      licence("free", true),
    ];
    manifest.licences.push(...added);
    const listed = manifest.files.find((f) => f.path === "projections/GRC.json")!;
    listed.licences.push("unchecked", "restricted", "free");
    listed.commercial_use = false;
    expect(model("GRC", { ...data, manifest }).nonCommercial).toEqual(added.slice(0, 2));
  });

  it("gives nothing to a country without a file", () => {
    expect(projectionsModel(en, data, "KEN")).toBeNull();
    expect(projectionsModel(en, data, "WLD")).toBeNull();
  });

  it("refuses a file made for another country", () => {
    const files = sampleFiles();
    files["projections/KEN.json"] = file("GRC");
    expect(() => projectionsModel(en, open(files), "KEN")).toThrow(/KEN/);
  });
});

const attribute = (element: Element, name: string) => Number(element.getAttribute(name));

describe("the projections chart", () => {
  for (const size of ["wide", "narrow"] as const) {
    it(`draws a bar and a median per scenario and period, apart from the observed (${size})`, () => {
      const { document } = parseHTML(`<body>${drawProjections(en, model("GRC"), size)}</body>`);
      const svg = document.querySelector("svg")!;
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      expect(svg.outerHTML).not.toMatch(/<style|\sstyle=/);
      const bars = [...svg.querySelectorAll(".c-proj rect")];
      expect(bars).toHaveLength(12);
      expect(svg.querySelectorAll(".c-median line")).toHaveLength(12);
      for (const scenario of ["ssp126", "ssp245", "ssp370"]) {
        expect(svg.querySelectorAll(`.c-${scenario} rect`)).toHaveLength(4);
      }
      const titles = [...svg.querySelectorAll(".c-proj title")].map((t) => t.textContent);
      expect(titles).toEqual(model("GRC").scenarios.flatMap((s) => s.bars.map((b) => b.label)));
      // The median ticks of a column never touch, so they cannot read as one line.
      const ticks = [...svg.querySelectorAll(".c-median line")]
        .map((l) => [attribute(l, "x1"), attribute(l, "x2")] as const)
        .sort((a, b) => a[0] - b[0]);
      for (const [i, tick] of ticks.slice(1).entries()) {
        expect(tick[0] - ticks[i]![1]).toBeGreaterThan(size === "wide" ? 4 : 2);
      }
      // Nothing observed reaches the bars: the last observed dot is left of the first bar
      // by a gap wider than a bar.
      const dots = dotPoints(svg.querySelector(".c-dot path")!.getAttribute("d")!).map(([x]) => x);
      const firstBar = Math.min(...bars.map((r) => attribute(r, "x")));
      expect(firstBar - Math.max(...dots)).toBeGreaterThan(attribute(bars[0]!, "width"));
      // One line of yearly values and the trend line, both ending with the observed years.
      const paths = [...svg.querySelectorAll(".c-line path, .c-trend path")];
      expect(paths).toHaveLength(2);
      for (const path of paths) {
        const xs = pathPoints(path.getAttribute("d")!).map(([x]) => x);
        expect(xs.length).toBeGreaterThan(1);
        expect(Math.max(...xs)).toBeLessThanOrEqual(Math.max(...dots) + 0.1);
      }
      expect(svg.textContent).toContain("Observed");
      expect(svg.querySelectorAll(".c-halo line")).toHaveLength(12);
      expect(svg.textContent).toContain("Projected");
    });
  }

  it("names a reanalysis, not an observation, over an ERA5 series", () => {
    const svg = drawProjections(en, model("TCD"), "wide");
    expect(svg).toContain("ERA5 reanalysis");
    expect(svg).not.toContain("Observed");
  });

  it("draws the bars alone without an observed series", () => {
    const files = sampleFiles();
    files["projections/ATA.json"] = { ...file("TCD"), code: "ATA", name: "Antarctica" };
    const svg = drawProjections(en, model("ATA", open(files)), "wide");
    expect(svg).not.toContain("c-dot");
    expect(svg).not.toContain("Observed");
    expect(svg).toContain("c-median");
  });
});

describe("the site code", () => {
  it("holds no projected number but UNEP's", () => {
    for (const path of [
      "../src/lib/projections.ts",
      "../src/lib/charts/projections.ts",
      "../src/components/Projections.astro",
    ]) {
      const source = readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
      const code = path.endsWith(".astro") ? source.split("<style>")[0]! : source;
      const degrees = [...code.matchAll(/(\d+(?:[.,]\d+)?) ?°C/g)].map((m) => m[1]);
      expect(degrees.filter((n) => n !== "2.8")).toEqual([]);
    }
  });
});
