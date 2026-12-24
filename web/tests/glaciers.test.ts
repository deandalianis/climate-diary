// The glacier files and what the pages take from them (docs/design/glaciers.md).
import { rmSync } from "node:fs";
import { parseHTML } from "linkedom";
import { afterEach, describe, expect, it } from "vitest";
import { DataError, openDataSet } from "../src/lib/data/load";
import { drawBalances, drawTotals, totalPoints } from "../src/lib/glaciers/chart";
import {
  countryGlaciers,
  glacierEntries,
  glacierModel,
  totalIsOpen,
  yearRanges,
} from "../src/lib/glaciers/model";
import { glacierMeta, pagePaths } from "../src/lib/seo";
import { sampleFiles, writeOutputSet } from "./helpers/output-set";
import { spansText } from "../src/lib/years";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const made: string[] = [];
function open(files: Record<string, unknown> = sampleFiles()) {
  const set = writeOutputSet({ files });
  made.push(set.dir);
  return openDataSet(set.dir);
}
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const doc = () =>
  parseHTML("<!doctype html><html><body></body></html>").document as unknown as Document;

describe("the glacier files", () => {
  it("are read for the countries the manifest lists, and no other", () => {
    const data = open();
    expect(data.glacierCodes()).toEqual(["ISL"]);
    expect(data.glaciers("GRC")).toBeNull();
    expect(glacierEntries(data).map((e) => e.glacier.id)).toEqual([9001, 9002]);
    expect(pagePaths(data)).toContain("/glacier/9002/");
  });

  it("may be missing from a set, which then has no glacier page", () => {
    const files = sampleFiles();
    delete files["glaciers/ISL.json"];
    const data = open(files);
    expect(data.glacierCodes()).toEqual([]);
    expect(glacierEntries(data)).toEqual([]);
    expect(pagePaths(data).join(" ")).not.toContain("/glacier/");
  });

  it("are refused when they do not match their schema", () => {
    const files = sampleFiles();
    const file = files["glaciers/ISL.json"] as { unit: string };
    file.unit = "mm";
    const data = open(files);
    expect(() => data.glaciers("ISL")).toThrow(DataError);
  });
});

describe("a glacier's model", () => {
  it("names the gaps and the marked years as ranges", () => {
    const model = glacierModel(en, open(), 9001);
    expect(model.measured).toEqual({ first: 1990, last: 2025 });
    expect(model.gaps).toEqual([{ first: 2001, last: 2002 }]);
    expect(model.preliminary).toEqual([{ first: 2024, last: 2024 }]);
    expect(model.recent).toEqual([{ first: 2025, last: 2025 }]);
    expect(model.spread).toEqual([{ first: 2006, last: 2007 }]);
    expect(model.reconstructed).toEqual([{ first: 1990, last: 1991 }]);
    expect(model.lead.first_year).toBe(2003);
    expect(totalIsOpen(model.lead)).toBe(true);
    expect(model.parent).toBeNull();
    expect(model.otherNames).toEqual(["Sample Jokull"]);
  });

  it("links a parent glacier only where it has a page", () => {
    expect(glacierModel(en, open(), 9002).parent).toEqual({
      name: "Sample Glacier North",
      id: 9001,
    });
  });

  it("has a title and description of its own", () => {
    const data = open();
    const [north, south] = [9001, 9002].map((id) => glacierMeta(en, glacierModel(en, data, id)));
    expect(north!.title).toBe("Sample Glacier North (Iceland): glacier mass balance");
    expect(north!.description).not.toBe(south!.description);
  });

  it("lists ranges of years in words", () => {
    expect(yearRanges([2003, 2001, 2002, 2010])).toEqual([
      { first: 2001, last: 2003 },
      { first: 2010, last: 2010 },
    ]);
    expect(
      spansText(en, [
        { first: 1910, last: 1913 },
        { first: 1915, last: 1915 },
        { first: 1920, last: 1925 },
      ]),
    ).toBe("1910–1913, 1915 and 1920–1925");
  });
});

describe("a country's glaciers", () => {
  it("are listed with their years, total and calving", () => {
    const section = countryGlaciers(en, open(), "ISL")!;
    expect(section.name.name).toBe("Iceland");
    expect(section.measured).toBe(3);
    expect(section.glaciers.map((g) => [g.id, g.measured, g.open])).toEqual([
      [9001, { first: 1990, last: 2025 }, true],
      [9002, { first: 2005, last: 2025 }, false],
    ]);
    expect(section.glaciers[1]!.lead.no_total).toBe("ends_in_water");
  });

  it("say which stretch a total is of, when a later one is too short", () => {
    const files = sampleFiles();
    const file = files["glaciers/ISL.json"] as {
      glaciers: { lead: number; stretches: unknown[] }[];
    };
    file.glaciers[0]!.lead = 0;
    const north = countryGlaciers(en, open(files), "ISL")!.glaciers[0]!;
    expect([north.lead.first_year, north.lead.last_year]).toEqual([1990, 2000]);
    expect(en.t("glacier.sectionNote", { minYears: 10 })).toContain(
      "latest stretch of years without a gap that holds at least 10",
    );
  });

  it("take the years a glacier needs from the file", () => {
    const files = sampleFiles();
    (files["glaciers/ISL.json"] as { min_years: number }).min_years = 12;
    expect(countryGlaciers(en, open(files), "ISL")!.minYears).toBe(12);
  });

  it("are worded for one missing or divided year as for one", () => {
    const one = { spans: "1996", count: 1 };
    expect(en.t("glacier.gaps", one)).not.toMatch(/These years/);
    expect(en.t("glacier.spread", one)).not.toMatch(/years were not/);
  });

  it("are worded for one glacier as for one", () => {
    const sample = { place: en.place("KEN", "Kenya"), measured: 1, published: 1 };
    expect(en.t("glacier.sectionLeadOne", { ...sample, minYears: 10 })).not.toMatch(/of them|They/);
    expect(en.t("glacier.sample", sample)).not.toMatch(/of them|They/);
  });

  it("are none for a country without a glacier file", () => {
    expect(countryGlaciers(en, open(), "GRC")).toBeNull();
  });
});

describe("the glacier charts", () => {
  it("mark a balance of zero, whose bar has no height, with a dot", () => {
    const model = glacierModel(en, open(), 9002);
    const dots = (years: typeof model.years) =>
      (drawBalances(en, years, model.gaps, "wide", doc()).svg.match(/c-mark/g) ?? []).length;
    const zeroed = model.years.map((y, i) => (i === 3 ? { ...y, balance: 0 } : y));
    expect(dots(zeroed)).toBeGreaterThan(dots(model.years));
  });

  it("start each stretch's total at zero and never join two stretches", () => {
    const model = glacierModel(en, open(), 9001);
    const points = totalPoints(model.glacier, model.years);
    expect(points.filter((p) => p.of === null).map((p) => [p.year, p.y, p.line])).toEqual([
      [1989, 0, 0],
      [2002, 0, 1],
    ]);
    const { drawing, first, last } = drawTotals(en, points, model.gaps, "wide", doc());
    expect([first, last]).toEqual([1990, 2025]);
    expect(drawing.svg).toContain('class="c-gap"');
    expect(drawing.svg).toContain('class="c-open"');
    // Its filled dots are shapes of their own, so they are never joined into the stroked path
    // of a country chart's dots, which would leave them hollow.
    expect(drawing.svg).toContain('class="c-dot"');
    expect(drawing.svg).not.toContain("c-joined");
    expect(drawing.x[0]).toBeLessThan(drawing.x[1]);
  });

  it("draws every year's balance, open ones hollow", () => {
    const model = glacierModel(en, open(), 9002);
    expect(totalPoints(model.glacier, model.years)).toEqual([]);
    const { svg } = drawBalances(en, model.years, model.gaps, "narrow", doc());
    expect(svg).toContain("c-loss");
    expect(svg).toContain("c-hollow");
  });
});
