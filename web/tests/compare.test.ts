// Comparing places (docs/design/compare.md): the address, the words of every result, the
// chart, the sections of country and region pages, the ranking and a set without the files.
import { rmSync } from "node:fs";
import { parseHTML } from "linkedom";
import { afterEach, describe, expect, it } from "vitest";
import { droppedWords, freeSlot } from "../src/islands/compare";
import { comparePath, readChoice, writeChoice, type Options } from "../src/lib/compare/address";
import { drawChart, runs, smoothRuns, spread, type Line } from "../src/lib/compare/chart";
import { percent } from "../src/lib/compare/numbers";
import {
  comparedMeasurements,
  compareOptions,
  hasCompare,
  hasRanking,
  placeData,
  placeGroups,
} from "../src/lib/compare/page";
import { hasStationTrend, rankedCountries, rankingRegions } from "../src/lib/compare/ranking";
import { resultHtml } from "../src/lib/compare/result";
import { comparedSection, regionLine, regionSection } from "../src/lib/compare/section";
import { verdict } from "../src/lib/compare/verdict";
import { sourceLabels } from "../src/lib/country";
import { openDataSet } from "../src/lib/data/load";
import { COMPARE_PATH, NAVIGATION, navigation, RANKING_PATH } from "../src/lib/paths";
import { pagePaths } from "../src/lib/seo";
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

const TEMPERATURE = "temperature.mean";
const RAIN = "precipitation.total";
const FROST = "days.min_at_most_0c";

describe("the address", () => {
  const options: Options = {
    measurements: [TEMPERATURE, RAIN],
    places: ["GRC", "ISL", "KEN", "TCD", "XUE", "WLD"],
    defaultMeasurement: TEMPERATURE,
    defaultPlaces: ["XUE", "WLD"],
  };
  const nothing = { measurement: false, unknown: [], repeated: false, extra: false };

  it("keeps the measurement and the places in the order chosen", () => {
    const choice = { measurement: RAIN, places: ["WLD", "GRC"] };
    expect(writeChoice(choice)).toBe("?m=precipitation.total&places=wld,grc");
    expect(readChoice(writeChoice(choice), options)).toEqual({ ...choice, dropped: nothing });
    expect(comparePath(TEMPERATURE, ["GRC"])).toBe("/compare/?m=temperature.mean&places=grc");
  });

  it("opens on the default, but keeps a list that was emptied", () => {
    expect(readChoice("", options)).toEqual({
      measurement: TEMPERATURE,
      places: ["XUE", "WLD"],
      dropped: nothing,
    });
    expect(readChoice("?places=", options).places).toEqual([]);
  });

  it("says what it leaves out", () => {
    const read = readChoice("?m=nope&places=GRC,zzz,grc,isl,ken,tcd,<b>,xue,wld", options);
    expect(read.measurement).toBe(TEMPERATURE);
    expect(read.places).toEqual(["GRC", "ISL", "KEN", "TCD", "XUE"]);
    expect(read.dropped).toEqual({
      measurement: true,
      unknown: ["zzz", "<b>"],
      repeated: true,
      extra: true,
    });
    const words = droppedWords(en, read.dropped);
    expect(words).toContain("no such place: zzz, <b>.");
    expect(words).toContain("no such measurement");
    expect(words).toContain("named twice");
    expect(words).toContain("first 5 places");
    expect(droppedWords(en, nothing)).toBe("");
  });

  it("gives a new place the first colour that is free", () => {
    expect(freeSlot([])).toBe(0);
    expect(freeSlot([0, 1, 3])).toBe(2);
    expect(freeSlot([2, 1, 0])).toBe(3);
  });
});

describe("the words of a comparison", () => {
  const say = (id: string, result: "higher" | "lower", rate: number, other_rate: number) => {
    const words = verdict(id, { result, rate, other_rate });
    const [a, b] = [en.place("GRC", "Greece"), en.place("WLD", "World")];
    return [en.t(words.short), en.t(words.sentence, { a, b })];
  };

  it("choose the verb by the direction of both trends", () => {
    expect(say(TEMPERATURE, "higher", 0.4, 0.3)).toEqual([
      "Warmed faster",
      "Greece warmed faster than the world.",
    ]);
    expect(say(TEMPERATURE, "lower", 0.2, 0.3)[0]).toBe("Warmed more slowly");
    expect(say(TEMPERATURE, "higher", -0.1, -0.3)[0]).toBe("Cooled more slowly");
    expect(say(TEMPERATURE, "lower", -0.4, -0.3)[0]).toBe("Cooled faster");
    expect(say(RAIN, "higher", 4, 3)).toEqual([
      "Rose more",
      "It rose more in Greece than in the world.",
    ]);
    expect(say(RAIN, "lower", 2, 3)[0]).toBe("Rose less");
    expect(say(RAIN, "higher", -2, -3)[0]).toBe("Fell less");
    expect(say(RAIN, "lower", -4, -3)[0]).toBe("Fell more");
  });

  it("name no direction where one rose and the other did not", () => {
    expect(say(TEMPERATURE, "higher", 0.1, -0.1)[0]).toBe("Higher trend");
    expect(say(RAIN, "lower", 0, 1)[0]).toBe("Lower trend");
  });

  it("claim nothing without a clear result", () => {
    const short = (result: "unclear" | "alone" | "no_series" | "no_trend") =>
      en.t(verdict(TEMPERATURE, { result, rate: 0.5, other_rate: 0.1 }).short);
    expect(short("unclear")).toBe("No clear difference");
    expect(short("alone")).toBe("Nothing to compare");
    expect(short("no_series")).toBe("No series to compare with");
    expect(short("no_trend")).toBe("No comparison possible");
    expect(() => verdict(RAIN, { result: "higher", rate: null })).toThrow(/without both rates/);
  });

  it("write a share of land without rounding it away", () => {
    expect([0.914, 0.0095, 0.006, 0.0005, 0.0004, 0, 1].map((share) => percent(en, share))).toEqual(
      ["91 %", "1 %", "0.6 %", "0.1 %", "under 0.1 %", "0 %", "100 %"],
    );
  });
});

describe("the chart", () => {
  const line = (more: Partial<Line> = {}): Line => ({
    slot: 0,
    name: "Greece",
    firstYear: 2000,
    anomaly: [0.5, null, 1, 1.5],
    smooth: [0.6, null, 1, 1.4],
    smoothLine: [1, null, 1, 1],
    ...more,
  });

  it("breaks the years at a gap, which the smoothed line may bridge", () => {
    expect(runs(line()).map((run) => run.map((p) => p.year))).toEqual([[2000], [2002, 2003]]);
    expect(smoothRuns(line()).map((run) => run.map((p) => p.year))).toEqual([[2000, 2002, 2003]]);
    const two = line({ smoothLine: [1, null, 2, 2] });
    expect(smoothRuns(two)).toHaveLength(2);
  });

  it("spreads names apart in their order, within the plot", () => {
    expect(spread([50, 48, 49], 10, 0, 100)).toEqual([68, 48, 58]);
    expect(spread([99, 98], 10, 0, 100)).toEqual([100, 90]);
    expect(spread([0, 0], 10, 5, 100)).toEqual([5, 15]);
  });

  it("numbers every line and names it where there is room", () => {
    const chart = drawChart(en, [line(), line({ slot: 3, name: "A & B" })], 0)!;
    expect([chart.first, chart.last]).toEqual([2000, 2003]);
    const { wide, narrow } = chart.drawings;
    expect(wide.svg).toContain(">1 Greece</text>");
    expect(wide.svg).toContain(">4 A &amp; B</text>");
    expect(narrow.svg).toContain(">4</text>");
    expect(narrow.svg).not.toContain("Greece");
    // A year between two gaps is still seen.
    expect(wide.svg).toMatch(/x-years slot-0" d="M[\d. ]+h0M/);
    for (const { svg } of [wide, narrow]) expect(svg).not.toMatch(/NaN|Infinity|style=/);
  });

  it("draws nothing without a value", () => {
    expect(
      drawChart(en, [line({ anomaly: [null], smooth: [null], smoothLine: [null] })], 0),
    ).toBeNull();
    expect(drawChart(en, [], 0)).toBeNull();
  });
});

describe("the compare page's result", () => {
  const show = (id: string, codes: string[]) => {
    const data = open();
    const m = comparedMeasurements(en, data).find((found) => found.id === id)!;
    const places = codes.map((code, slot) => ({ slot, data: placeData(data, code) }));
    return parseHTML(
      `<body>${resultHtml(en, places, m, sourceLabels(en, data.manifest.sources))}</body>`,
    ).document;
  };
  const words = (node: { textContent: string | null }) =>
    node.textContent!.replace(/\s+/g, " ").trim();

  it("shows the published values and trends as they are", () => {
    const files = sampleFiles();
    const document = show(TEMPERATURE, ["GRC", "WLD"]);
    expect(words(document.querySelector("h2")!)).toBe("Mean temperature: Greece, the world");
    const greece = files["compare/GRC.json"].measurements[TEMPERATURE];
    const row = document.querySelector('[data-year="2000"]')!;
    const value = greece.anomaly[2000 - greece.first_year] as number;
    expect(words(row.querySelectorAll("td")[0]!)).toBe(
      `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(2)}`,
    );
    const trend = words(document.querySelector("table.trends tbody tr")!);
    expect(trend).toContain("1 Greece");
    expect(trend).toContain(`+${greece.trend.rate.toFixed(3)} °C`);
    expect(trend).toContain(
      `+${greece.trend.rate_low.toFixed(3)} to +${greece.trend.rate_high.toFixed(3)}`,
    );
  });

  it("names the land behind a mean of countries, and a place without a series", () => {
    const document = show(FROST, ["XNE", "KEN", "ISL"]);
    const rows = [...document.querySelectorAll("table.trends tbody tr")].map(words);
    expect(rows[0]).toMatch(
      /A mean of the countries with records, which had 62 % of its land in \d+/,
    );
    expect(rows[0]).toContain("Not for commercial use");
    expect(rows[1]).toBe("2 KenyaNot enough data for a series here.");
    expect(document.querySelector(".slot-1.x-years")).toBeNull();
    expect(document.querySelector(".slot-2.x-years")).not.toBeNull();
  });

  it("says how much of the land has rain gauges, and which region has too few", () => {
    const document = show(RAIN, ["XNE", "XMF", "ISL"]);
    const rows = [...document.querySelectorAll("table.trends tbody tr")].map(words);
    expect(rows[0]).toContain("In 2019, 95 % of its land was in grid cells with a rain gauge.");
    expect(rows[0]).toContain("1971–2019");
    expect(rows[0]).not.toContain("Not for commercial use");
    expect(rows[1]).toBe(
      "2 Middle AfricaNo series: in too many years too little of the land has rain gauges.",
    );
    expect(rows[2]).toContain("In 2019, 91 %");
  });

  it("says so when no chosen place has a series", () => {
    const document = show(RAIN, ["KEN"]);
    expect(document.querySelector("figure")).toBeNull();
    expect(words(document.querySelector("p")!)).toContain("None of the chosen places");
  });

  it("escapes what comes from the files", () => {
    const files = sampleFiles();
    files["compare/GRC.json"].name = "<i>G</i>";
    const data = open(files);
    const [m] = comparedMeasurements(en, data);
    const html = resultHtml(en, [{ slot: 0, data: placeData(data, "GRC") }], m!, {});
    expect(html).not.toContain("<i>");
  });
});

describe("what the page offers", () => {
  it("lists the world, continents, regions and the countries with a file", () => {
    const names = Object.fromEntries(
      Object.entries(placeGroups(en, open())).map(([group, places]) => [
        group,
        (places as { code: string }[]).map(({ code }) => code),
      ]),
    );
    expect(names).toEqual({
      world: ["WLD"],
      continents: ["XAF", "XEU"],
      regions: ["XEF", "XMF", "XNE", "XUE"],
      countries: ["TCD", "GRC", "ISL", "KEN"],
    });
  });

  it("opens on the continents' mean temperature", () => {
    const { defaultMeasurement, defaultPlaces, measurements } = compareOptions(en, open());
    expect(defaultMeasurement).toBe(TEMPERATURE);
    expect(defaultPlaces).toEqual(["XAF", "XEU"]);
    expect(measurements).toEqual([TEMPERATURE, FROST, RAIN]);
  });

  it("sends a place's series without its comparisons, with its source", () => {
    const { measurements } = placeData(open(), "ISL");
    expect(measurements[TEMPERATURE]).not.toHaveProperty("comparisons");
    expect(measurements[TEMPERATURE]!.source).toBe("cckp_era5");
    expect(measurements[FROST]!.restricted).toBe(true);
    expect(measurements[RAIN]!.restricted).toBe(false); // GPCC's
    // Its file is marked for the world's series beside it, which is not sent.
    expect(placeData(open(), "GRC").measurements[FROST]!.restricted).toBe(false);
    expect(placeData(open(), "XMF").most).toEqual({ code: "TCD", name: "Chad", share: 0.6 });
  });
});

describe("the section of a country page", () => {
  it("puts the country's trend beside its region's and the world's", () => {
    const files = sampleFiles();
    const section = comparedSection(en, open(files), "GRC")!;
    expect(section.others.map(({ name }) => name)).toEqual(["Southern Europe", "World"]);
    const { temperature } = section;
    expect(temperature!.sentences).toHaveLength(2);
    expect(temperature!.rows.map((row) => row.label)).toEqual([
      "Greece, weather stations",
      "Greece, ERA5",
      "Southern Europe, ERA5",
      "World, ERA5",
    ]);
    const region = files["compare/XUE.json"].measurements[TEMPERATURE].trend;
    expect(temperature!.rows[2]!.trend).toBe(`+${region.rate.toFixed(3)} °C`);
    expect(temperature!.rows[1]!.difference).toBeNull();
    expect(temperature!.rows[3]!.difference).toMatch(/^[+−]\d\.\d{3} \([+−]?\d\.\d{3} to /);
    expect(section.chart).toBe("/compare/?m=temperature.mean&places=grc,xue,wld");
    expect(section.notes.join(" ")).toContain("Greece has 10 % of the land of Southern Europe");
    expect(section.ranking).toMatch(/^Greece is at place \d of 4 by ERA5 warming since 1971/);
  });

  it("marks another measurement compared by ERA5 and gives the stations' trend beside it", () => {
    const files = sampleFiles();
    for (const code of ["GRC", "XUE", "WLD"]) {
      delete files[`compare/${code}.json`].measurements[RAIN];
    }
    expect(comparedSection(en, open(files), "GRC")!.othersTitle).toBe(
      "Other measurements, from weather stations",
    );
    const MAXIMUM = "temperature.max";
    files["measurements.json"][MAXIMUM] = {
      ...files["measurements.json"][TEMPERATURE],
      name: "Maximum temperature",
    };
    for (const code of ["GRC", "XUE", "WLD"]) {
      const { measurements } = files[`compare/${code}.json`];
      measurements[MAXIMUM] = measurements[TEMPERATURE];
    }
    const { measurements } = files["series/GRC.json"];
    measurements[MAXIMUM] = measurements[TEMPERATURE];
    const section = comparedSection(en, open(files), "GRC")!;
    expect(section.othersTitle).toContain("unless marked ERA5");
    const row = section.measurements.find(({ name }) => name === "Maximum temperature, ERA5")!;
    expect(row.stations).toMatch(/^Its weather stations: [+−]\d\.\d+ °C per decade, \d{4}–\d{4}$/);
    expect(section.measurements.find(({ source }) => source === "sample")!.stations).toBe(null);
  });

  it("marks precipitation compared by GPCC and says what its trends leave out", () => {
    const files = sampleFiles();
    const { trends } = files["series/ISL.json"].measurements[RAIN];
    Object.assign(trends[0], { rate: 1.5, rate_low: 0.5, rate_high: 2.5, reason: null });
    const section = comparedSection(en, open(files), "ISL")!;
    expect(section.othersTitle).toContain("unless marked otherwise");
    const row = section.measurements.find(({ name }) => name === "Total precipitation, GPCC")!;
    expect(row.stations).toMatch(/^Its weather stations: \+1\.50? .* per decade, 1971–2025$/);
    expect(row.cells[1]!.details[0]).toMatch(/1971–2019$/);
    const notes = section.notes.join(" ");
    expect(notes).toContain("GPCC is a grid made from rain gauges and ends in 2019.");
    expect(notes).not.toContain("A region has no GPCC series");

    files["compare/XNE.json"].measurements[RAIN] = { source: "gpcc", status: "not_enough_data" };
    for (const c of files["compare/ISL.json"].measurements[RAIN].comparisons) {
      if (c.with === "XNE") c.result = "no_series";
    }
    const without = comparedSection(en, open(files), "ISL")!.notes.join(" ");
    expect(without).toContain("A region has no GPCC series where too little of its land");
    expect(without).not.toContain("countries with records cover less");
  });

  it("does not compare a country with a region that is that country alone", () => {
    const { measurements } = comparedSection(en, open(), "GRC")!;
    const frost = measurements.find(({ source }) => source === "sample")!;
    expect(frost.cells[0]).toEqual({ short: "Nothing to compare", details: [] });
    expect(frost.cells[1]!.details).toHaveLength(2);
  });

  it("says which country a region's mean mostly is, to the others", () => {
    const files = sampleFiles();
    files["regions.json"].regions.XEF.countries = { KEN: 0.08, TCD: 0.9 };
    delete files["regions.json"].regions.XMF;
    const notes = comparedSection(en, open(files), "KEN")!.notes.join(" ");
    expect(notes).toContain("Chad is 90 % of the land of Eastern Africa");
    expect(comparedSection(en, open(), "TCD")!.notes.join(" ")).not.toContain("mostly");
  });

  it("compares a country without a region with the world alone", () => {
    const files = sampleFiles();
    delete files["regions.json"].regions.XUE;
    const section = comparedSection(en, open(files), "GRC")!;
    expect(section.title).toBe("Compared with the world");
    expect(section.others.map(({ name }) => name)).toEqual(["World"]);
    expect(section.notes.join(" ")).toContain("part of the world's mean");
  });

  it("is absent for a region and for a country without series", () => {
    expect(comparedSection(en, open(), "XUE")).toBeNull();
    expect(comparedSection(en, open(), "NIU")).toBeNull();
    expect(comparedSection(en, open(), "ATA")).toBeNull();
  });

  it("lists what a region is made of", () => {
    const data = open();
    expect(regionSection(en, data, "XUE")).toMatchObject({
      regions: [],
      countries: [{ code: "GRC", share: "10 %" }],
      chart: "/compare/?m=temperature.mean&places=xue,xeu,wld",
    });
    expect(regionSection(en, data, "XEU")!.regions.map(({ code }) => code)).toEqual(["XNE", "XUE"]);
    expect(regionSection(en, data, "WLD")).toBeNull();
    expect(regionLine(en, data, "XUE")).toBe("Region of Europe");
    expect(regionLine(en, data, "XEU")).toBe("Continent, with its regions");
  });
});

describe("the ranking", () => {
  it("keeps the file's order, places and ranges, with the stations beside them", () => {
    const files = sampleFiles();
    const data = open(files);
    const rows = rankedCountries(en, data, data.ranking()!);
    const published = files["ranking.json"].rows as Record<string, number>[];
    expect(rows.map(({ code, place, best, worst }) => ({ code, place, best, worst }))).toEqual(
      published.map(({ code, place, best, worst }) => ({ code, place, best, worst })),
    );
    const greece = rows.find((row) => row.code === "GRC")!;
    expect(greece.continent).toBe("XEU");
    expect(hasStationTrend(greece)).toBe(true);
    expect(greece.less!.rate).toMatch(/^[+−]?\d\.\d{3}$/);
    expect(greece.records).toMatch(/^9 stations, \d+ years, 80 % of land near one$/);
  });

  it("says why a country has no station trend, and that it has no station", () => {
    const files = sampleFiles();
    const [first, second, third] = files["ranking.json"].rows;
    const bare = { source: "sample", stations: 0, land_share: 0, years: 0 };
    first.station = { ...bare, status: "no_stations" };
    second.station = { ...bare, status: "not_enough_data", years: 1 };
    third.station = {
      ...bare,
      status: "shown",
      stations: 1,
      land_share: 0.3,
      years: 12,
      trend: {
        first_year: null,
        last_year: null,
        rate: null,
        rate_low: null,
        rate_high: null,
        reason: "no shown year in the last decade",
      },
    };
    const data = open(files);
    const rows = rankedCountries(en, data, data.ranking()!);
    expect(rows.slice(0, 3).map((row) => row.station)).toEqual([
      { why: "no station series" },
      { why: "not enough data for a series" },
      { why: "no shown year in the last decade" },
    ]);
    expect(rows.slice(0, 3).map((row) => row.records)).toEqual([
      "No station in a typical year",
      "No station in a typical year; 1 year has a value",
      "1 station, 12 years, 30 % of land near one",
    ]);
    expect(rows.slice(0, 3).map(hasStationTrend)).toEqual([false, false, false]);
  });

  it("offers each continent with its regions", () => {
    expect(
      rankingRegions(en, open()).map(({ code, regions }) => [code, regions.map((r) => r.code)]),
    ).toEqual([
      ["XAF", ["XEF", "XMF"]],
      ["XEU", ["XNE", "XUE"]],
    ]);
  });
});

describe("a set without comparisons", () => {
  it("has no page, section, navigation entry or address in the sitemap", () => {
    const files = sampleFiles();
    for (const path of Object.keys(files)) {
      if (/^(compare\/|regions\.json|ranking\.json)/.test(path)) delete files[path];
    }
    const data = open(files);
    expect(hasCompare(data)).toBe(false);
    expect(hasRanking(data)).toBe(false);
    expect(comparedSection(en, data, "GRC")).toBeNull();
    expect(regionSection(en, data, "XUE")).toBeNull();
    expect(pagePaths(data)).not.toContain(COMPARE_PATH);
    expect(pagePaths(data)).not.toContain(RANKING_PATH);
    expect(navigation(false, false)).toEqual(NAVIGATION);

    expect(pagePaths(open())).toEqual(expect.arrayContaining([COMPARE_PATH, RANKING_PATH]));
    expect(navigation(true, true).map((entry) => en.t(entry.label))).toEqual([
      "Map",
      "Countries",
      "Compare",
      "Lifetime",
      "Methodology",
      "Data",
      "Use with AI",
      "About",
    ]);
  });
});
