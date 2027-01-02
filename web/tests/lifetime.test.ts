// Weather in your lifetime (docs/design/lifetime.md): the address, the words of every kind
// of result, the chart and a set without the files.
import { readFileSync, rmSync } from "node:fs";
import { parseHTML } from "linkedom";
import { afterEach, describe, expect, it } from "vitest";
import { openDataSet } from "../src/lib/data/load";
import { birthYear, lifetimePath, readChoice, writeChoice } from "../src/lib/lifetime/address";
import { cardWords, comparableBirths, resultHtml, townResultHtml } from "../src/lib/lifetime/card";
import { chartSvg, ticks, yearTicks } from "../src/lib/lifetime/chart";
import {
  birthYears,
  hasComparison,
  hasLifetime,
  lifetimeCountries,
  lifetimeData,
  type Birth,
  type LifetimeMeasurement,
  type MissingMeasurement,
  townSettings,
  type ShownMeasurement,
} from "../src/lib/lifetime/page";
import {
  foldTown,
  readTowns,
  searchTowns,
  townById,
  townEntry,
  townsNamed,
  type Match,
} from "../src/lib/lifetime/towns";
import type { TownStations, Towns } from "../src/lib/data/schema";
import { LIFETIME_PATH, NAVIGATION, navigation } from "../src/lib/paths";
import { pagePaths } from "../src/lib/seo";
import { sampleFiles, writeOutputSet } from "./helpers/output-set";
import { createLang, type LangParts } from "../src/lib/i18n/lang";
import { langOf, scriptWords } from "../src/lib/i18n/server";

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

const HOT = "days.max_at_least_32.2c";
const FROST = "days.min_at_most_0c";
const RAIN = "precipitation.total";

const row = (birth_year: number, more: Partial<Birth> = {}): Birth => ({
  birth_year,
  years: 10,
  first_shown: birth_year,
  last_shown: birth_year + 9,
  value: 23.3,
  change: 20.4,
  change_low: 10.9,
  change_high: 29.9,
  result: "more",
  ...more,
});
const none = { value: null, change: null, change_low: null, change_high: null };

function shown(
  births: Birth[],
  latest: Partial<ShownMeasurement["comparison"]["latest"]> = {},
  id: LifetimeMeasurement = HOT,
): ShownMeasurement {
  return {
    id,
    status: "shown",
    source: "NOAA GSOY",
    restricted: false,
    unit: id === RAIN ? "mm" : "days",
    decimals: 1,
    firstYear: 1960,
    values: Array.from({ length: 66 }, (_, i) => i),
    comparison: {
      source: "gsoy",
      unit: id === RAIN ? "mm" : "days",
      latest: {
        first_year: 2016,
        last_year: 2025,
        years: 10,
        first_shown: 2016,
        last_shown: 2025,
        value: 43.7,
        ...latest,
      },
      births,
    },
  };
}
/** Names for the sources of the made-up entries. */
const labels = { gsoy: "NOAA GSOY" };
const said = (entry: Parameters<typeof cardWords>[1], born = 1980) => {
  const { heading, sentences } = cardWords(en, entry, born);
  return [heading, ...sentences];
};
const text = (html: string) =>
  parseHTML(`<main>${html}</main>`).document.querySelector("main")!.textContent!;

describe("the address", () => {
  it("keeps the country and the birth year after the #", () => {
    expect(writeChoice("GRC", 1980)).toBe("#country=grc&born=1980");
    expect(readChoice("#country=grc&born=1980")).toEqual({ code: "GRC", town: null, born: "1980" });
    expect(lifetimePath("GRC")).toBe("/lifetime/#country=grc");
    expect(readChoice("#country=grc")).toEqual({ code: "GRC", town: null, born: "" });
  });

  it("gives what it can of an odd address, and nothing of another", () => {
    expect(readChoice("#country=GRC&born=80")).toEqual({ code: "GRC", town: null, born: "80" });
    expect(readChoice("#country=../x&born=1980")).toEqual({ code: null, town: null, born: "1980" });
    expect(readChoice("#main")).toBeNull();
    expect(readChoice("")).toBeNull();
  });

  it("keeps a town by its number, and no other text", () => {
    expect(writeChoice("GRC", 1980, 264371)).toBe("#country=grc&town=264371&born=1980");
    expect(readChoice("#country=grc&town=264371&born=1980")?.town).toBe(264371);
    for (const wrong of ["", "0", "-1", "1.5", "athens", "12345678901"])
      expect(readChoice(`#country=grc&town=${wrong}`)?.town, wrong).toBeNull();
  });

  it("takes four digits between the first and last birth year", () => {
    const allowed = { first: 1900, last: 2025 };
    expect(birthYear(" 1900 ", allowed)).toBe(1900);
    expect(birthYear("2025", allowed)).toBe(2025);
    for (const wrong of ["1899", "2026", "80", "19800", "abcd", ""])
      expect(birthYear(wrong, allowed), wrong).toBeNull();
  });
});

describe("the words of a comparison", () => {
  it("says a clear rise with both means, their years and the interval", () => {
    expect(said(shown([row(1980)]))).toEqual([
      "More hot days",
      "On average 23.3 hot days a year in your first ten years (1980–1989), and 43.7 in the " +
        "latest ten (2016–2025).",
      "That is a change of +20.4 days a year. Allowing for the ups and downs between years, it " +
        "is between +10.9 days and +29.9 days (95 % interval).",
    ]);
  });

  it("says a clear fall, and rain in millimetres", () => {
    const fall = { value: 48.9, change: -5.2, change_low: -10, change_high: -0.4 };
    const birth = row(1980, { ...fall, result: "fewer" });
    expect(said(shown([birth], {}, FROST))[0]).toBe("Fewer frost days");
    const rain = said(shown([birth], {}, RAIN));
    expect(rain[0]).toBe("Less rain");
    expect(rain[1]).toContain("48.9 mm of rain a year in your first ten years");
    expect(rain[2]).toContain("−5.2 mm a year");
    expect(rain[2]).toContain("between −10.0 mm and −0.4 mm");
  });

  it("does not call a change that may be chance, and gives its range", () => {
    const birth = row(1980, {
      change: 7.6,
      change_low: -2.5,
      change_high: 17.6,
      result: "unclear",
    });
    const [heading, , change] = said(shown([birth]));
    expect(heading).toBe("No clear change in hot days");
    expect(change).toContain("ordinary ups and downs");
    expect(change).toContain("anywhere from −2.5 days to +17.6 days");
    expect(change).toContain("does not mean that nothing changed");
  });

  it("gives no change where such days are rare", () => {
    const birth = row(1980, { ...none, value: 0.1, result: "rare" });
    const words = said(shown([birth], { value: 0.6 }));
    expect(words[0]).toBe("Hot days are rare here");
    expect(words[1]).toContain("0.1 hot days a year");
    expect(words[2]).toBe("With so few days a difference means little, so none is given.");
  });
});

describe("a thin record", () => {
  const few = row(1980, { ...none, years: 6, result: "few_first_years" });

  it("says how many first years have values, and which birth years compare", () => {
    expect(said(shown([row(1961), row(1962), few, row(1985)]))).toEqual([
      "Hot days: no comparison",
      "Only 6 of your first ten years, 1980–1989, have a value here; a comparison needs 7.",
      "Birth years that can be compared here: 1961–1962, 1985.",
    ]);
    expect(said(shown([few]))[2]).toBe("No birth year can be compared here.");
    expect(said(shown([row(1961)]), 1930)[1]).toBe(
      "None of your first ten years, 1930–1939, has a value here.",
    );
    const one = row(1980, { ...none, years: 1, result: "few_first_years" });
    expect(said(shown([one]))[1]).toContain("Only 1 of your first ten years, 1980–1989, has a");
  });

  it("says when the latest years are the ones missing", () => {
    const birth = row(1980, { ...none, value: 23.3, result: "few_latest_years" });
    expect(said(shown([birth], { value: null, years: 4 }))).toEqual([
      "Hot days: no comparison",
      "Only 4 of the latest ten years, 2016–2025, have a value here; a comparison needs 7, so no " +
        "birth year can be compared.",
    ]);
    expect(said(shown([birth], { value: null, years: 0 }))[1]).toContain(
      "None of the latest ten years",
    );
  });

  it("says why there is no series", () => {
    const missing = (status: MissingMeasurement["status"], shownYears = 0, neverReached = 0) =>
      said({ id: FROST, status, shownYears, neverReached, noBaseline: false })[1];
    expect(missing("not_enough_data", 12)).toMatch(/^Only 12 years can be shown here/);
    expect(missing("not_enough_data", 1)).toMatch(/^Only 1 year can be shown here/);
    expect(missing("not_enough_data")).toMatch(/^No year can be shown here/);
    // Such a record can be very short, so the sentence speaks of its years only.
    expect(missing("not_applicable", 0, 2)).toBe(
      "None of the 2 years with records here has such a day.",
    );
    expect(missing("not_applicable", 0, 1)).toBe("The one year with records here has no such day.");
    // Not applicable for the other reason: the threshold is reached nearly every day.
    expect(missing("not_applicable")).toMatch(/^Nearly every day of the year is such a day here/);
    expect(missing("absent")).toBe("The data has no usable values of this here.");
  });

  it("says that a record lacks the baseline, not that there are no records", () => {
    const files = sampleFiles();
    files["series/KEN.json"].measurements[RAIN].reason[60] = "no 1991–2020 baseline";
    expect(said(lifetimeData(open(files), "KEN").measurements[2]!)[1]).toMatch(
      /^The records here cover too little of 1991–2020/,
    );
  });

  it("joins neighbouring birth years into runs", () => {
    expect(comparableBirths([])).toEqual([]);
    expect(comparableBirths([row(1950), row(1951), few, row(1990)])).toEqual([
      { first: 1950, last: 1951 },
      { first: 1990, last: 1990 },
    ]);
  });
});

describe("the result", () => {
  const data = (measurements: ReturnType<typeof lifetimeData>["measurements"]) => ({
    code: "GRC",
    name: "Greece & <co>",
    measurements,
  });

  it("states the threshold, the years behind both sides, the source and the terms", () => {
    const entry = {
      ...shown([row(1980, { years: 9, last_shown: 1988 })], { years: 7, last_shown: 2022 }),
      restricted: true,
    };
    const html = resultHtml(en, data([entry]), 1980, labels);
    const words = text(html);
    expect(words).toContain("A hot day reaches 32.2 °C (90 °F) or more.");
    expect(words).toContain("1980–1989: 9 of 10 years have a value, for 1980–1988 only");
    expect(words).toContain("2016–2025: 7 of 10 years have a value, for 2016–2022 only");
    expect(words).toContain("Source: NOAA GSOY Not for commercial use");
    expect(words).toContain("your town may differ");
    expect(words).toContain("Greece & <co>");
    expect(html).toContain('href="/country/grc/"');
    // The CSP allows no inline styles (docs/design/deploy.md).
    expect(html).not.toMatch(/\sstyle=/);
  });

  it("does not limit a side that has values at both of its ends", () => {
    expect(text(resultHtml(en, data([shown([row(1980, { years: 8 })])]), 1980, labels))).toContain(
      "1980–1989: 8 of 10 years have a value2016",
    );
  });

  it("says once that a late birth year overlaps the latest ten years", () => {
    const words = text(
      resultHtml(en, data([shown([row(2006)]), shown([row(1990)], {}, RAIN)]), 2007, labels),
    );
    expect(words).toMatch(/^Your first ten years, 2007–2016, share years with the latest ten/);
    expect(words).toContain("A comparison needs a birth year of 2006 or earlier.");
    expect(words).not.toContain("no comparison");
    expect(text(resultHtml(en, data([shown([row(2006)])]), 2006, labels))).toContain(
      "More hot days",
    );
  });

  it("says that a country has none of the three", () => {
    const absent = { shownYears: 0, noBaseline: false, neverReached: 0 };
    const words = text(
      resultHtml(en, data([{ id: HOT, status: "absent", ...absent }]), 1980, labels),
    );
    expect(words).toContain("has no comparison for any birth year");
    const late = row(1980, { ...none, value: 23.3, result: "few_latest_years" });
    const ended = text(
      resultHtml(en, data([shown([late], { value: null, years: 2 })]), 1980, labels),
    );
    expect(ended).toContain("has no comparison for any birth year");
    expect(ended).not.toContain("your town may differ");
  });

  it("does not speak of averages where this birth year has none", () => {
    const words = text(resultHtml(en, data([shown([row(1980)])]), 1950, labels));
    expect(words).not.toContain("your town may differ");
    expect(words).not.toContain("any birth year");
  });
});

describe("the chart", () => {
  const input = {
    firstYear: 1980,
    values: [2, null, 4],
    sides: [
      { first: 1980, last: 1989, mean: 3 },
      { first: 2016, last: 2025, mean: null },
    ] as const,
  };

  it("draws a dot for each value, both spans, and the means there are", () => {
    const { document } = parseHTML(chartSvg(en, input)!);
    expect(document.querySelectorAll("circle")).toHaveLength(2);
    expect(document.querySelectorAll("circle.in")).toHaveLength(2);
    expect(document.querySelectorAll(".l-span")).toHaveLength(2);
    expect(document.querySelectorAll(".l-mean")).toHaveLength(1);
  });

  it("puts a value of zero on the axis, also where all are zero", () => {
    const { document } = parseHTML(chartSvg(en, { ...input, values: [0, 0, 0] })!);
    const dots = [...document.querySelectorAll("circle")].map((dot) => dot.getAttribute("cy"));
    expect(dots).toEqual(["146", "146", "146"]);
  });

  it("draws nothing without a value, or with values outside its years only", () => {
    expect(chartSvg(en, { ...input, values: [null] })).toBeNull();
    expect(chartSvg(en, { ...input, firstYear: 1900 })).toBeNull();
  });

  it("has round steps", () => {
    expect(ticks(0, 43.7)).toEqual([0, 20, 40, 60]);
    expect(ticks(0, 1)).toEqual([0, 0.5, 1]);
    expect(yearTicks(1979, 2026)).toEqual([1980, 1990, 2000, 2010, 2020]);
    expect(yearTicks(1899, 2026)).toEqual([1900, 1950, 2000]);
  });
});

describe("the data of the page", () => {
  it("carries the pipeline's rows and yearly values unchanged", () => {
    const files = sampleFiles();
    const [hot, frost, rain] = lifetimeData(open(), "ISL").measurements;
    expect(hot).toEqual({
      id: HOT,
      status: "not_applicable",
      shownYears: 0,
      noBaseline: false,
      neverReached: 76,
    });
    expect(frost).toMatchObject({
      id: FROST,
      restricted: true,
      values: files["series/ISL.json"].measurements[FROST].value,
      comparison: files["lifetime/ISL.json"].measurements[FROST],
    });
    expect(rain).toMatchObject({ id: RAIN, status: "shown" });
  });

  it("has every country, with a reason where there is no series", () => {
    const data = open();
    const codes = lifetimeCountries(en, data.countries()).map((c) => c.code);
    expect(codes).toContain("ATA");
    expect(codes).not.toContain("WLD");
    expect(lifetimeData(data, "ATA").measurements.map((m) => m.status)).toEqual(
      Array(3).fill("absent"),
    );
    expect(lifetimeData(data, "KEN").measurements.map((m) => m.status)).toEqual([
      "shown",
      "not_applicable",
      "not_enough_data",
    ]);
    expect(birthYears(data)).toEqual({ first: 1900, last: 2025 });
  });

  it("knows a country none of whose birth years compare", () => {
    const files = sampleFiles();
    for (const { births } of Object.values<{ births: Birth[] }>(
      files["lifetime/KEN.json"].measurements,
    ))
      for (const birth of births) Object.assign(birth, none, { result: "few_latest_years" });
    const data = open(files);
    expect(hasComparison(data, "GRC")).toBe(true);
    expect(hasComparison(data, "KEN")).toBe(false);
    expect(hasComparison(data, "ATA")).toBe(false);
  });

  it("finds a set that lacks a comparison for a series it shows", () => {
    const files = sampleFiles();
    delete files["lifetime/GRC.json"].measurements[HOT];
    expect(() => lifetimeData(open(files), "GRC")).toThrow(/lifetime\/GRC.json lacks/);
  });
});

describe("a set without comparisons", () => {
  it("has no page, no navigation entry and no address in the sitemap", () => {
    const files = sampleFiles();
    for (const path of Object.keys(files)) if (path.startsWith("lifetime/")) delete files[path];
    expect(hasLifetime(open(files))).toBe(false);
    expect(pagePaths(open(files))).not.toContain(LIFETIME_PATH);
    expect(navigation(false)).toBe(NAVIGATION);

    expect(hasLifetime(open())).toBe(true);
    expect(pagePaths(open())).toContain(LIFETIME_PATH);
    expect(navigation(true).map((entry) => en.t(entry.label))).toEqual([
      "Map",
      "Countries",
      "Lifetime",
      "Methodology",
      "Data",
      "Use with AI",
      "About",
    ]);
  });
});

describe("the towns of a country", () => {
  const files = sampleFiles();
  const list = readTowns(files["towns/GRC.json"] as Towns);
  const names = (matches: Match[]) =>
    matches.map(({ town, other }) => [town.id, ...(other ? [other] : [])]);

  it("are found by any name, a word in one, and without case, accents or a final sigma", () => {
    expect(names(searchTowns(list, "sampl"))).toEqual([[101]]);
    expect(names(searchTowns(list, "exam"))).toEqual([[102]]);
    expect(names(searchTowns(list, "ΔΕΙΓΜΑΤΟΠΟΛΗ"))).toEqual([[101, "Δειγματόπολη"]]);
    expect(names(searchTowns(list, "echantillon"))).toEqual([[101, "Échantillonville"]]);
    expect(names(searchTowns(list, "twin"))).toEqual([[103], [104]]);
    expect(names(searchTowns(list, "ampleton"))).toEqual([]);
    expect(names(searchTowns(list, " - "))).toEqual([]);
  });

  it("fold their names as the pipeline does (tests/test_geonames.py)", () => {
    for (const [name, typed] of [
      ["Αθήνα", "ΑΘΗΝΑ"],
      ["Βόλος", "βολοσ"],
      ["Saint-Étienne", "saint etienne"],
      ["L’Haÿ-les-Roses", "l'hay les roses"],
      ["Diyarbakır", "diyarbakir"],
      ["İzmir", "izmir"],
      ["Płock", "plock"],
      ["Gießen", "giessen"],
      ["Tromsø", "tromso"],
    ] as const)
      expect(foldTown(name), name).toBe(foldTown(typed));
    expect(foldTown("Βόλος")).toBe("βολοσ");
  });

  it("put the town of exactly that name before larger ones that start with it", () => {
    const towns = { id: [1, 2], name: ["Yorktown", "York"], other_names: [[], []] };
    const file = { schema_version: 1, code: "USA", regions: [], near: {} } as object;
    const both = readTowns({
      ...file,
      towns: { ...towns, region: [null, null], part: [1, 1] },
    } as unknown as Towns);
    expect(names(searchTowns(both, "york"))).toEqual([[2], [1]]);
  });

  it("are taken as typed only where one has that name", () => {
    expect(names(townsNamed(en, list, "port example"))).toEqual([[102]]);
    expect(names(townsNamed(en, list, "Twinham"))).toEqual([[103], [104]]);
    // Both lie in one region, so a larger town near each tells them apart.
    expect(names(townsNamed(en, list, "Twinham, South Sample"))).toEqual([[103], [104]]);
    expect(names(townsNamed(en, list, "Twinham, South Sample, near Port Example"))).toEqual([
      [104],
    ]);
    expect(names(townsNamed(en, list, "Sample"))).toEqual([]);
    expect(townById(list, 105)?.name).toBe("Farbury");
    expect(townById(list, 1)).toBeNull();
  });

  it("are offered only for a set that has them", () => {
    expect(townSettings(open())).toMatchObject({ countries: ["GRC"], decimals: { [HOT]: 1 } });
    const old = Object.fromEntries(Object.entries(files).filter(([path]) => !/^town/.test(path)));
    expect(townSettings(open(old))).toBeNull();
  });
});

describe("the result of a town", () => {
  const files = sampleFiles();
  const data = open(files);
  const settings = townSettings(data)!;
  const list = readTowns(files["towns/GRC.json"] as Towns);
  const file = files["town-stations/GRC/1.json"] as TownStations;
  const country = lifetimeData(data, "GRC");
  const entries = (id: number, year: number) =>
    ([HOT, FROST, RAIN] as const).map((m) =>
      townEntry(file, townById(list, id)!, m, year, settings),
    );
  const html = (id: number, year: number, of = country) =>
    townResultHtml(
      browser,
      {
        town: townById(list, id)!,
        country: of,
        entries: entries(id, year),
        latest: String(id) in file.towns ? { first: 2016, last: 2025 } : null,
      },
      year,
      labels,
    );
  // The page carries the names of the places its scripts write.
  const words = {
    namespaces: ["common", "lifetime"],
    places: Object.keys(data.countries()),
  } as const;
  const browser = createLang(JSON.parse(scriptWords(en, data, words)) as LangParts);
  const station = (id: number, year: number) =>
    entries(id, year).map((e) => (e.status === "station" ? e.station.name : e.births.length));

  it("is of the nearest station that has the birth year, for each measurement", () => {
    expect(station(101, 1980)).toEqual(["SAMPLETON AIRPORT", "SAMPLETON AIRPORT", "BORDER SAMPLE"]);
    expect(station(101, 1960)[0]).toBe("BORDER SAMPLE");
    // The nearest has no frost days for 1960, and no other station answers.
    expect(station(101, 1960)[1]).toBeGreaterThan(0);
    expect(station(102, 1980)).toEqual(["PORT EXAMPLE", "PORT EXAMPLE", 0]);
  });

  it("gives the numbers of the file, not its own", () => {
    const [hot] = entries(101, 1980);
    const { births } = file.stations[0]!.records[HOT]!;
    const at = births.birth_year.indexOf(1980);
    expect(hot).toMatchObject({
      shown: { comparison: { births: [{ change: births.change[at], result: births.result[at] }] } },
    });
  });

  it("names the station, where it is, its years and its terms, and what it is not", () => {
    const said = text(html(101, 1980));
    for (const words of [
      "Station: SAMPLETON AIRPORT",
      "4 km from the town",
      "12 m lower than the town",
      "Record: 1975–2025, 51 years with a value",
      "Station: BORDER SAMPLE, in Chad",
      "150 m higher than the town",
      "Not for commercial use",
      "one weather station near the town",
      "not adjusted for",
      "the station's, not the town's",
      "The cards come from different stations.",
    ])
      expect(said).toContain(words);
    const port = text(html(102, 1980));
    expect(port).toContain("Less than 1 km from the town");
    expect(port).toContain("At about the height of the town");
    expect(port).not.toContain("different stations");
    expect(port).not.toContain("Not for commercial use");
  });

  it("states the limits the pipeline chooses by", () => {
    const rules = JSON.parse(
      readFileSync("../pipeline/src/climate_diary/publish/town-rules.json", "utf8"),
    ) as Record<string, number>;
    const limits = `within ${rules["max_km"]} km and ${rules["max_height_difference_m"]} m of`;
    for (const words of [
      en.t("lifetime.townNoStation", { town: "X" }),
      en.t("lifetime.townNoneForThis"),
      en.t("lifetime.howTowns"),
    ])
      expect(words).toContain(limits);
    for (const words of [en.t("lifetime.townNoStation", { town: "X" }), en.t("lifetime.howTowns")])
      expect(words).toContain(`${rules["min_values"]} years of records`);
    expect(en.t("lifetime.privateTown")).toContain(`at least ${rules["min_part_towns"]} towns`);
  });

  it("says why there is none, and links to the country only where that has a result", () => {
    const none = html(105, 1980);
    expect(text(none)).toContain("No weather station can answer for Farbury.");
    expect(none).toContain('href="#country=grc&amp;born=1980"');
    expect(none).not.toContain("<article");
    expect(text(none)).not.toContain("one weather station near");
    const bare = html(105, 1980, { ...country, measurements: country.measurements.slice(0, 0) });
    expect(bare).not.toContain("<a ");

    const early = text(html(103, 1950));
    expect(early).toContain(
      "No station near has a record to use for your first ten years, 1950–1959.",
    );
    expect(early).toContain("Birth years that can be compared here: 1972–2006.");
    expect(early).toContain("No weather station within 75 km and 200 m of the town's height");
    expect(text(html(101, 2010))).toContain("share years with the latest ten");
  });
});
