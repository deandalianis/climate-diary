import { rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  countryPage,
  latestTile,
  trendText,
  trendTile,
  type SeriesEntry,
} from "../src/lib/country";
import { matchesSearch } from "../src/lib/search";
import { countryMeta } from "../src/lib/seo";
import { openDataSet } from "../src/lib/data/load";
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

const sample = sampleFiles();
const greece = sample["series/GRC.json"].measurements["temperature.mean"] as SeriesEntry;
const measurement = open().measurements()["temperature.mean"]!;

type Trend = SeriesEntry["trends"][number];
function trend(period: Trend["period"], rate: number | null, low = 0, high = 0): Trend {
  const given = rate !== null;
  return {
    period,
    first_year: period === "since_1971" ? 1971 : 1924,
    last_year: 2025,
    years: 40,
    rate,
    rate_low: given ? low : null,
    rate_high: given ? high : null,
    reason: given ? null : "fewer than 30 shown years",
  };
}
const withTrends = (trends: Trend[]) =>
  trendText(en, "temperature.mean", { ...greece, trends }, measurement);

describe("a page's restricted values", () => {
  it("names the licences and the shown series they apply to", () => {
    const data = open();
    const { restriction } = countryPage(en, data, "ISL");
    expect(restriction?.licences.map((l) => l.id)).toEqual(["sample-noncommercial"]);
    expect(restriction?.measurements.sort()).toEqual([
      "days.min_at_most_0c",
      "precipitation.total",
      "temperature.mean",
    ]);
    expect(countryPage(en, data, "GRC").restriction).toBeNull();
  });

  it("marks the chart, not the latest value, where only a comparison line is restricted", () => {
    const data = open();
    const manifest = structuredClone(data.manifest);
    manifest.sources.find((s) => s.id === "cckp_era5")!.restricted_licences = [
      "sample-noncommercial",
    ];
    manifest.files.find((f) => f.path === "series/GRC.json")!.restricted = ["cckp_era5"];
    const { restriction } = countryPage(en, { ...data, manifest }, "GRC");
    expect(restriction?.measurements).toEqual([]);
    expect(restriction?.charts).toEqual(["precipitation.total", "temperature.mean"]);
  });
});

describe("trendText", () => {
  it("says a rise in words, with the pipeline's interval", () => {
    expect(withTrends([trend("since_1971", 0.346, 0.282, 0.41)])).toBe(
      "Mean temperature warmed by about 0.35 °C per decade since 1971 (95 % interval 0.28 to 0.41).",
    );
  });

  it("says a fall as cooling, with the signs turned", () => {
    expect(withTrends([trend("since_1971", -0.2, -0.3, -0.1)])).toBe(
      "Mean temperature cooled by about 0.20 °C per decade since 1971 (95 % interval 0.10 to 0.30).",
    );
  });

  it("says there is no clear trend when the interval includes zero", () => {
    expect(withTrends([trend("since_1971", 0.05, -0.02, 0.11)])).toBe(
      "No clear trend in mean temperature since 1971 (95 % interval −0.02 to 0.11 °C per decade).",
    );
  });

  it("lowers only the first letter of a name, so units keep their case", () => {
    const text = trendText(
      en,
      "days.max_at_most_0c",
      { ...greece, trends: [trend("since_1971", 0.05, -0.02, 0.11)] },
      { ...measurement, name: "Days with a maximum of 0 °C or less" },
    );
    expect(text).toMatch(/^No clear trend in days with a maximum of 0 °C or less since 1971/);
  });

  it("gives the record's trend, and why there is none since 1971", () => {
    expect(withTrends([trend("record", 0.199, 0.136, 0.261), trend("since_1971", null)])).toBe(
      "No trend since 1971: fewer than 30 shown years. Mean temperature warmed by about " +
        "0.20 °C per decade from 1924 to 2025 (95 % interval 0.14 to 0.26).",
    );
  });

  it("gives only the reason when no trend is given at all", () => {
    expect(withTrends([trend("record", null), trend("since_1971", null)])).toBe(
      "No trend since 1971: fewer than 30 shown years.",
    );
  });

  it("gives more decimals where fewer would round a clear trend to zero", () => {
    expect(withTrends([trend("since_1971", 0.04, 0.004, 0.076)])).toBe(
      "Mean temperature warmed by about 0.040 °C per decade since 1971 (95 % interval 0.004 to 0.076).",
    );
  });

  it("says the set gives no trend for a series without any", () => {
    expect(withTrends([])).toBe("This data version gives no trend for this series.");
  });
});

describe("the fact tiles", () => {
  const tileOf = (trends: Trend[]) =>
    trendTile(en, { ...greece, trends, normals: [] }, measurement);

  it("gives a clear rise since 1971 as warming, with its interval", () => {
    expect(tileOf([trend("since_1971", 0.346, 0.282, 0.41)])).toEqual({
      id: "trend",
      label: "Warming since 1971",
      figure: "+0.35 °C",
      unit: "per decade",
      note: "95 % interval 0.28 to 0.41 °C.",
      tone: "rise",
    });
  });

  it("gives a clear fall as cooling, and an interval with zero as no clear trend", () => {
    expect(tileOf([trend("since_1971", -0.2, -0.3, -0.1)])).toMatchObject({
      label: "Cooling since 1971",
      figure: "−0.20 °C",
      tone: "fall",
    });
    expect(tileOf([trend("since_1971", 0.05, -0.02, 0.11)])).toMatchObject({
      label: "Trend since 1971",
      note: "No clear trend: 95 % interval −0.02 to 0.11 °C.",
      tone: null,
    });
  });

  it("has no trend tile without a rate since 1971, even with the record's", () => {
    expect(tileOf([trend("record", 0.2, 0.1, 0.3), trend("since_1971", null)])).toBeNull();
    expect(tileOf([])).toBeNull();
  });

  it("adds the change between the normals to the trend tile", () => {
    const tile = trendTile(en, greece, measurement);
    expect(tile?.note).toMatch(
      / The 1991–2020 mean is \d\.\d\d °C (higher|lower) than the 1961–1990 mean\.$/,
    );
  });

  it("gives the latest year's anomaly as above, below or at the normal", () => {
    const at = (value: number) => {
      const anomaly = greece.anomaly.map(() => null as number | null);
      anomaly[anomaly.length - 1] = value;
      return latestTile(en, { ...greece, anomaly }, measurement, 2025);
    };
    expect(at(1.2)).toEqual({
      id: "latest",
      label: "2025",
      figure: "+1.20 °C",
      unit: null,
      note: "above the 1991–2020 normal",
      tone: "rise",
    });
    expect(at(-0.3)).toMatchObject({ figure: "−0.30 °C", note: "below the 1991–2020 normal" });
    expect(at(0.001)).toMatchObject({
      figure: "0.00 °C",
      note: "at the 1991–2020 normal",
      tone: null,
    });
  });

  it("has no latest tile for a share of the normal or a year without an anomaly", () => {
    const rain = sample["series/GRC.json"].measurements["precipitation.total"] as SeriesEntry;
    expect(latestTile(en, rain, measurement, 2025)).toBeNull();
    expect(latestTile(en, greece, measurement, 1900)).toBeNull();
  });

  it("puts a country's tiles in order, each only where the set has its value", () => {
    const page = countryPage(en, open(), "GRC");
    expect(page.facts.map((f) => f.id)).toEqual(["trend", "latest", "years", "stations"]);
    expect(page.facts.slice(2)).toEqual([
      {
        id: "years",
        label: "Years covered",
        figure: "1959–2025",
        unit: null,
        note: null,
        tone: null,
      },
      {
        id: "stations",
        label: "Weather stations",
        figure: "32",
        unit: null,
        note: page.temperature!.source,
        tone: null,
      },
    ]);
    expect(countryPage(en, open(), "ATA").facts.map((f) => f.id)).toEqual(["stations"]);
    expect(countryPage(en, open(), "WLD").facts.map((f) => f.id)).toEqual(["years"]);
  });

  it("names ERA5 on the tiles of an ERA5 headline, and no source under the stations", () => {
    const files = sampleFiles();
    files["series/GRC.json"].measurements["temperature.mean"].source = "cckp_era5";
    files["countries.json"]["GRC"].measurements["temperature.mean"].source = "cckp_era5";
    const page = countryPage(en, open(files), "GRC");
    expect(page.facts.map((f) => f.label)).toEqual([
      "Warming since 1971, ERA5",
      "2025, ERA5",
      "Years covered",
      "Weather stations",
    ]);
    expect(page.facts.at(-1)?.note).toBeNull();
  });
});

describe("countryPage", () => {
  it("collects a country's facts, latest values and map link", () => {
    const page = countryPage(en, open(), "GRC");
    expect(page.name.name).toBe("Greece");
    expect(page.stations).toBe(32);
    expect(page.years).toEqual({ first: 1950 + 9, last: 2025 });
    expect(page.hasData).toBe(true);
    expect(page.temperature?.sentence).toMatch(/per decade since 1971/);
    expect(page.latest.map((row) => row.id)).toEqual([
      "temperature.mean",
      "days.max_at_least_32.2c",
      "days.min_at_most_0c",
      "precipitation.total",
      "co2.emissions.fossil",
      "co2.emissions.fossil_per_person",
    ]);
    const first = page.latest[0]!;
    expect(first.year).toBe(2025);
    expect(first.value).toBe(`${greece.value.at(-1)!.toFixed(2)} °C`);
    expect(first.anomaly).toMatch(/^[+−]\d+\.\d\d °C$/);
    expect(page.latest[3]!.anomaly).toMatch(/^\d+\.\d % of normal$/);
    // The linked year is the map's last, which the address leaves out.
    expect(page.mapHref).toBe("/?country=grc");
  });

  it("links to the map at the last year the country shows", () => {
    const files = sampleFiles();
    const entry = files["series/GRC.json"].measurements["temperature.mean"];
    entry.value[entry.value.length - 1] = null;
    expect(countryPage(en, open(files), "GRC").mapHref).toBe("/?year=2024&country=grc");
  });

  it("links to a map that holds the country", () => {
    const files = sampleFiles();
    delete files["map/temperature.mean.json"].countries["GRC"];
    expect(countryPage(en, open(files), "GRC").mapHref).toBe("/?m=precipitation.total&country=grc");
  });

  it("asks for the notes on measurements only where such values are shown", () => {
    const notes = (shown: object) => ({
      degreeDays: false,
      dayCounts: false,
      frostFree: false,
      ...shown,
    });
    expect(countryPage(en, open(), "TCD").notes).toEqual(notes({}));
    expect(countryPage(en, open(), "GRC").notes).toEqual(notes({ dayCounts: true }));
    const files = sampleFiles();
    const series = files["series/GRC.json"].measurements;
    for (const id of ["degree_days.heating", "days.frost_free_season"]) {
      files["measurements.json"][id] = { ...files["measurements.json"]["temperature.mean"] };
      files["measurements.json"][id].map = false;
      series[id] = series["temperature.mean"];
      files["countries.json"]["GRC"].measurements[id] =
        files["countries.json"]["GRC"].measurements["temperature.mean"];
    }
    expect(countryPage(en, open(files), "GRC").notes).toEqual(
      notes({ degreeDays: true, dayCounts: true, frostFree: true }),
    );
  });

  it("says why a series is not shown", () => {
    const page = countryPage(en, open(), "KEN");
    expect(page.notShown).toEqual([
      {
        name: "Days with a minimum of 0 °C or less",
        status: "not_applicable",
        shownYears: 0,
        noBaseline: false,
      },
      { name: "Total precipitation", status: "not_enough_data", shownYears: 0, noBaseline: false },
    ]);
  });

  it("says a series lacks a baseline rather than counting no years", () => {
    const files = sampleFiles();
    const entry = files["series/KEN.json"].measurements["precipitation.total"];
    entry.reason[entry.reason.length - 1] = "no 1991–2020 baseline";
    const rain = countryPage(en, open(files), "KEN").notShown.find((row) =>
      /precip/.test(row.name),
    );
    expect(rain?.noBaseline).toBe(true);
  });

  it("has a page without data for a country with no series", () => {
    const page = countryPage(en, open(), "ATA");
    expect(page).toMatchObject({
      hasData: false,
      years: null,
      temperature: null,
      latest: [],
      stations: 31,
    });
    expect(page.mapHref).toBe("/?country=ata");
  });

  it("does not count CO2 emissions as a climate series", () => {
    const page = countryPage(en, open(), "NIU");
    expect(page).toMatchObject({
      hasData: false,
      hasSeries: true,
      years: null,
      temperature: null,
      stations: 0,
    });
    expect(page.facts.map((f) => f.id)).toEqual(["stations"]);
    expect(page.latest).toMatchObject([
      { id: "co2.emissions.fossil", year: 2025, anomaly: null, stations: null },
    ]);
    expect(page.mapHref).toBe("/?m=co2.emissions.fossil&country=niu");
    // Nor in the years a country's records cover, however far back they reach.
    const files = sampleFiles();
    files["countries.json"]["GRC"].measurements["co2.emissions.fossil"].first_year = 1830;
    expect(countryPage(en, open(files), "GRC").years).toEqual({ first: 1959, last: 2025 });
  });

  it("puts the emissions after every climate series, whatever their names", () => {
    const files = sampleFiles();
    files["measurements.json"]["precipitation.total"].name = "Total rain";
    expect(countryPage(en, open(files), "ISL").latest.map((row) => row.id)).toEqual([
      "temperature.mean",
      "days.min_at_most_0c",
      "precipitation.total",
      "co2.emissions.fossil",
      "co2.emissions.fossil_per_person",
    ]);
  });

  it("gives a region no map link and no station count", () => {
    const page = countryPage(en, open(), "WLD");
    expect(page.mapHref).toBeNull();
    expect(page.stations).toBeNull();
    expect(page.temperature).toBeNull();
    expect(page.latest[0]?.anomaly).toBeNull();
  });

  it("labels an ERA5 headline and says why it is shown", () => {
    const files = sampleFiles();
    const entry = files["series/KEN.json"].measurements["temperature.mean"];
    for (const key of ["stations", "boxes", "reason"]) delete entry[key];
    Object.assign(entry, {
      source: "cckp_era5",
      anomaly_unit: null,
      normal: null,
      anomaly: entry.anomaly.map(() => null),
      uncertainty: entry.anomaly.map(() => null),
      trends: [],
      normals: [],
    });
    const page = countryPage(en, open(files), "KEN");
    expect(page.temperature?.source).toBe("ERA5 reanalysis (Copernicus, via the World Bank)");
    expect(page.temperature?.note).toMatch(/station records here do not make a country series/);
    expect(page.latest[0]).toMatchObject({ stations: null, anomaly: null });
    expect(countryMeta(en, page).description).toContain("ERA5 reanalysis");
  });

  it("says what the world's ERA5 series is, not why it stands in for stations", () => {
    // docs/design/world-series.md: the world's mean temperature is ERA5 over all land
    const files = sampleFiles();
    const entry = structuredClone(files["series/KEN.json"].measurements["temperature.mean"]);
    for (const key of ["stations", "boxes", "reason", "comparison"]) delete entry[key];
    Object.assign(entry, { source: "cckp_era5", uncertainty: entry.anomaly.map(() => null) });
    files["series/WLD.json"].measurements["temperature.mean"] = entry;
    files["countries.json"]["WLD"].measurements["temperature.mean"] = structuredClone(
      files["countries.json"]["KEN"].measurements["temperature.mean"],
    );
    files["countries.json"]["WLD"].measurements["temperature.mean"].source = "cckp_era5";
    const page = countryPage(en, open(files), "WLD");
    expect(page.temperature?.note).toMatch(/averaged over all land, Antarctica included/);
    expect(page.temperature?.note).not.toMatch(/country series/);
    expect(page.temperature?.stationRecords).toBeNull();
  });

  it("gives both trends where the station and ERA5 trends differ", () => {
    const differs = countryPage(en, open(), "GRC").temperature?.differs;
    expect(differs?.trends.map((s) => s.source)).toEqual([
      expect.stringContaining("Sample data"),
      "ERA5 reanalysis (Copernicus, via the World Bank)",
    ]);
    const line = greece.comparison![0]!;
    for (const [i, trends] of [greece.trends, line.trends!].entries()) {
      const since = trends.find((t) => t.period === "since_1971")!;
      expect(differs?.trends[i]?.trend).toBe(
        `+${since.rate!.toFixed(2)} °C per decade, 1971–2025 ` +
          `(95 % interval +${since.rate_low!.toFixed(2)} to +${since.rate_high!.toFixed(2)})`,
      );
    }
  });

  it("says when the two rates shown end in different years", () => {
    expect(countryPage(en, open(), "GRC").temperature?.differs?.unequalYears).toBe(false);
    const files = sampleFiles();
    const line = files["series/GRC.json"].measurements["temperature.mean"].comparison[0];
    line.trends.find((t: Trend) => t.period === "since_1971").last_year = 2024;
    expect(countryPage(en, open(files), "GRC").temperature?.differs?.unequalYears).toBe(true);
  });

  it("says nothing of two trends the set does not call different", () => {
    for (const differ of [false, null]) {
      const files = sampleFiles();
      const entry = files["series/GRC.json"].measurements["temperature.mean"];
      entry.comparison[0].trends_differ = differ;
      expect(countryPage(en, open(files), "GRC").temperature?.differs).toBeNull();
    }
    expect(countryPage(en, open(), "ISL").temperature).toMatchObject({
      differs: null,
      stationRecords: null,
    });
  });

  it("says which station years an ERA5 headline stands in for, and why they are not shown", () => {
    const temperature = countryPage(en, open(), "TCD").temperature!;
    expect(temperature.reanalysis).toBe(true);
    expect(temperature.stationRecords?.text).toBe(
      "Sample data, made up for development and tests have values in 43 years: " +
        "1951–1978, 1990–2004, with at most 4 stations taking part in a year. A station series " +
        "needs a 1991–2020 baseline and at least 30 shown years; none of these years meets the " +
        "rules for showing a year.",
    );
    expect(temperature.stationRecords?.reasons).toEqual([
      { reason: "too few stations", years: 24 },
      { reason: "no 1991–2020 baseline", years: 19 },
    ]);
  });

  it("counts the station years that could be shown, where there are some", () => {
    const files = sampleFiles();
    const facts = files["series/TCD.json"].measurements["temperature.mean"].station_series;
    for (const [shown, words] of [
      [1, "only 1 of these years meets the rules"],
      [20, "only 20 of these years meet the rules"],
    ] as const) {
      facts.shown_years = shown;
      expect(countryPage(en, open(files), "TCD").temperature?.stationRecords?.text).toContain(
        words,
      );
    }
  });

  it("says when an ERA5 headline has no station values at all", () => {
    const files = sampleFiles();
    delete files["series/TCD.json"].measurements["temperature.mean"].station_series;
    expect(countryPage(en, open(files), "TCD").temperature?.stationRecords).toEqual({
      text: "This data version lists no weather station values of mean temperature here.",
      reasons: [],
    });
  });

  it("says why another source stands in for the primary one", () => {
    const files = sampleFiles();
    const entry = files["series/GRC.json"].measurements["temperature.mean"];
    entry.source = "gsoy";
    entry.primary_missing = { source: "ghcnm", shown_years: 12, reason: null };
    expect(countryPage(en, open(files), "GRC").temperature?.note).toBe(
      "Shown from Weather stations (NOAA GSOY): Weather stations (NOAA GHCN-Monthly) has only " +
        "12 shown years here, too few for a series.",
    );
    entry.primary_missing.shown_years = 1;
    expect(countryPage(en, open(files), "GRC").temperature?.note).toMatch(/only 1 shown year here/);
  });

  it("gives the change between the two normals", () => {
    expect(countryPage(en, open(), "GRC").temperature?.change).toMatch(
      /^The 1991–2020 mean is \d+\.\d\d °C (higher|lower) than the 1961–1990 mean\.$/,
    );
  });

  it("refuses a code the set does not have", () => {
    expect(() => countryPage(en, open(), "ZZZ")).toThrow(/ZZZ/);
  });
});

describe("matchesSearch", () => {
  it("matches names and codes, ignoring accents, case and spaces around", () => {
    expect(matchesSearch({ name: "Côte d'Ivoire", code: "CIV" }, " cote ")).toBe(true);
    expect(matchesSearch({ name: "Åland", code: "ALA" }, "aland")).toBe(true);
    expect(matchesSearch({ name: "Greece", code: "GRC" }, "grc")).toBe(true);
    expect(matchesSearch({ name: "Greece", code: "GRC" }, "kenya")).toBe(false);
    expect(matchesSearch({ name: "Greece", code: "GRC" }, "")).toBe(true);
  });

  it("matches a code only from its start", () => {
    expect(matchesSearch({ name: "Greece", code: "GRC" }, "rc")).toBe(false);
  });
});
