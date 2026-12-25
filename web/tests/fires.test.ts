// The Fires section of a country page (docs/design/fires.md, "The section").
import { rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { openDataSet } from "../src/lib/data/load";
import { countryCharts } from "../src/lib/charts/page";
import { drawFires } from "../src/lib/charts/fires";
import { countryPage } from "../src/lib/country";
import { firesSection, shareNotes, worstSentence, type FireYear } from "../src/lib/fires/section";
import { sampleFiles, writeOutputSet } from "./helpers/output-set";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function open(files = sampleFiles()) {
  const set = writeOutputSet({ files });
  made.push(set.dir);
  return openDataSet(set.dir);
}

const years = (...areas: (number | null)[]): FireYear[] =>
  areas.map((area, i) => ({ year: 2002 + i, area, cropland: null, season: null }));

describe("the worst years", () => {
  it("are the three with the most area burned, the most first", () => {
    expect(worstSentence(en, en.place("GRC", "Greece"), years(10, 40, 1234567, 0, 30, 20))).toBe(
      "The most area burned in 2004 (1,234,567 hectares), 2003 (40 hectares) " +
        "and 2006 (30 hectares).",
    );
  });

  it("take in the years tied with the third, up to five", () => {
    expect(worstSentence(en, en.place("GRC", "Greece"), years(5, 9, 8, 5, 1))).toBe(
      "The most area burned in 2003 (9 hectares), 2004 (8 hectares), 2002 (5 hectares) " +
        "and 2005 (5 hectares).",
    );
    // Six years at or above the third value: only those above it are named
    expect(worstSentence(en, en.place("GRC", "Greece"), years(9, 8, 5, 5, 5, 5))).toBe(
      "The most area burned in 2002 (9 hectares) and 2003 (8 hectares).",
    );
    expect(worstSentence(en, en.place("GRC", "Greece"), years(5, 5, 5, 5, 5, 5, 1))).toBe(
      "The most area burned in one year was 5 hectares, reached in 6 years.",
    );
  });

  it("say so where fires were recorded in few years, or none", () => {
    expect(worstSentence(en, en.place("MLT", "Malta"), years(0, 21, 0, 43))).toBe(
      "Burned area was recorded in only two years: 2005 (43 hectares) and 2003 (21 hectares).",
    );
    expect(worstSentence(en, en.place("ISL", "Iceland"), years(0, 0, null))).toBe(
      "The satellites recorded no burned area in Iceland in any year from 2002 to 2003. " +
        "Small fires can still have burned.",
    );
  });
});

describe("the Fires section", () => {
  it("gives a country's published values as they are", () => {
    const files = sampleFiles();
    const data = open(files);
    const published = data.series("GRC")!.measurements["fires.burned_area"]!;
    const { values } = firesSection(en, data, "GRC")!;
    expect(values!.first).toBe(2002);
    expect(values!.years.map((y) => y.area)).toEqual(published.value);
    expect(values!.hasSeason).toBe(true);
    const little = values!.rows.find((r) => values!.years[r.year - 2002]!.season === null)!;
    expect(little.cells!.season).toBe(en.t("fires.seasonTooLittle"));
  });

  it("tells a year with none recorded from one without data", () => {
    const files = sampleFiles();
    const value = files["series/ISL.json"].measurements["fires.burned_area"]!.value;
    value[1] = null;
    const { values } = firesSection(en, open(files), "ISL")!;
    expect(values!.rows[0]!.cells!.area).toBe(en.t("fires.none"));
    expect(values!.rows[1]!.cells).toBeNull();
    expect(values!.season).toBeNull();
    const { svg } = drawFires(en, values!, "wide");
    expect(svg).toContain("c-none");
    expect(svg).toContain("c-nodata");
    expect(svg).not.toContain("c-burned");
  });

  it("says which parts a country's values take in", () => {
    const files = sampleFiles();
    const greece = files["series/GRC.json"];
    const countries = files["countries.json"];
    const data = open({
      ...files,
      "series/SRB.json": { ...greece, code: "SRB" },
      "countries.json": { ...countries, SRB: { ...countries["GRC"]!, name: "Serbia" } },
    });
    expect(firesSection(en, data, "SRB")!.parts).toBe("Serbia includes Kosovo here.");
    expect(firesSection(en, data, "GRC")!.parts).toBeNull();
  });

  it("says beside a share on the map which land it is of", () => {
    const notes = shareNotes(en);
    expect(Object.keys(notes).sort()).toEqual(["CYP", "GRL", "ISR", "SRB", "SYR"]);
    expect(notes["SRB"]).toBe("Serbia includes Kosovo here.");
    expect(notes["GRL"]).toBe(
      "The satellite product covers Greenland only up to 70° N, so this is the share of its " +
        "land south of there.",
    );
  });

  it("says where a country has no data, and is absent for a region or the world", () => {
    const data = open();
    expect(firesSection(en, data, "ATA")).toEqual({
      code: "ATA",
      name: en.place("ATA", "Antarctica"),
      values: null,
      parts: null,
    });
    expect(firesSection(en, data, "WLD")).toBeNull();
    expect(firesSection(en, data, "XUE")).toBeNull();
  });

  it("words the latest year's season, and too little burned, as published", () => {
    const files = sampleFiles();
    const entries = files["series/GRC.json"].measurements;
    const area = entries["fires.burned_area"]!.value;
    const season = entries["fires.season_length"]!.value;
    const sentence = () => firesSection(en, open(files), "GRC")!.values!.season;
    season[season.length - 1] = 1;
    expect(sentence()).toBe("In 2025, 80 % of the area burned in one month.");
    season[season.length - 1] = 3;
    expect(sentence()).toBe(
      "In 2025, 80 % of the area burned in 3 months of the year, which need not follow each other.",
    );
    area[area.length - 1] = 500;
    season[season.length - 1] = null;
    expect(sentence()).toContain("Less than 10,000 hectares burned in 2025");
    season.fill(null);
    expect(sentence()).toContain("Less than 10,000 hectares burned in every year");
  });

  it("says nothing of the months where the set publishes no season", () => {
    const data = open();
    const manifest = {
      ...data.manifest,
      measurements: data.manifest.measurements.filter((m) => m.id !== "fires.season_length"),
    } as typeof data.manifest;
    const { values } = firesSection(en, { ...data, manifest }, "GRC")!;
    expect(values!.hasSeason).toBe(false);
    expect(values!.season).toBeNull();
  });

  it("is absent from a set without fire values", () => {
    const data = open();
    const manifest = {
      ...data.manifest,
      measurements: data.manifest.measurements.filter((m) => !m.id.startsWith("fires.")),
    } as typeof data.manifest;
    expect(firesSection(en, { ...data, manifest }, "GRC")).toBeNull();
  });

  it("stays out of the climate charts, latest values and the years covered", () => {
    const data = open();
    const page = countryPage(en, data, "TCD");
    expect(page.latest.filter((r) => r.id.startsWith("fires."))).toEqual([]);
    expect(page.notShown.filter((r) => /fire|burned/i.test(r.name))).toEqual([]);
    const charts = countryCharts(en, data, "TCD").flatMap((g) => g.charts.map((c) => c.id));
    expect(charts.filter((id) => id.startsWith("fires."))).toEqual([]);
  });
});
