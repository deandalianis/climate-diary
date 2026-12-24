import { afterAll, describe, expect, it } from "vitest";
import { rmSync } from "node:fs";
import type { StationCounts, Stations, StationValues } from "../src/lib/data/schema";
import { openDataSet } from "../src/lib/data/load";
import { groupWords, stationPoints } from "../src/lib/map/stations";
import { listStations } from "../src/lib/station-table";
import {
  isRestricted,
  measuring,
  runOf,
  stationValue,
  stationWords,
  valueWords,
} from "../src/lib/stations";
import { sampleFiles, writeOutputSet } from "./helpers/output-set";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const rain = { id: "precipitation.total", name: "Total precipitation", unit: "mm", decimals: 1 };

const stations: Stations = {
  schema_version: 1,
  code: "GRC",
  measurements: [
    {
      id: "precipitation.total",
      source: "gsoy",
      files: [
        [1985, 1990],
        [1991, 2000],
      ],
    },
    { id: "temperature.mean", source: "ghcnm", files: [[1951, 2000]] },
  ],
  stations: {
    id: ["G1", "G2", "G3", "G4"],
    name: ["CORFU, GR", "LARISSA_TOWN", null, "Áthens"],
    latitude: [39.6, 39.65, 38, null],
    longitude: [19.9, 22.45, 23, 23],
    elevation: [11, 73.4, null, -2],
    first_year: [1951, 1985, null, 1999],
    last_year: [2000, 1999, null, 1999],
    years: [50, 12, 0, 1],
    measured: [3, 1, 0, 1],
  },
};

const values: StationValues = {
  schema_version: 1,
  code: "GRC",
  measurement: "precipitation.total",
  unit: "mm",
  source: "gsoy",
  first_year: 1991,
  last_year: 2000,
  stations: [0, 1, 3],
  first_years: [1991, 1995, 1999],
  values: [[1100.5, null, 900], [420], [0]],
  restricted: [1],
};

describe("a country's stations", () => {
  it("finds the file that holds a year", () => {
    expect(runOf(stations, "precipitation.total", 1990)).toBe(1985);
    expect(runOf(stations, "precipitation.total", 1991)).toBe(1991);
    expect(runOf(stations, "precipitation.total", 2001)).toBeNull();
    expect(runOf(stations, "snowfall.total", 1991)).toBeNull();
  });

  it("knows which stations measure what", () => {
    expect(measuring(stations, "precipitation.total")).toEqual([0, 1, 3]);
    expect(measuring(stations, "temperature.mean")).toEqual([0]);
    expect(measuring(stations, "snowfall.total")).toEqual([]);
  });

  it("reads a value, a gap and the years outside a station's own", () => {
    expect(stationValue(values, 0, 1991)).toBe(1100.5);
    expect(stationValue(values, 0, 1992)).toBeNull();
    expect(stationValue(values, 0, 1994)).toBeNull();
    expect(stationValue(values, 1, 1994)).toBeNull();
    expect(stationValue(values, 1, 1995)).toBe(420);
    expect(stationValue(values, 2, 1995)).toBeNull();
    expect(stationValue(null, 0, 1991)).toBeNull();
    expect(stationValue(values, 3, 1999)).toBe(0);
  });

  it("says a station in words", () => {
    expect(stationWords(en, stations, 0)).toEqual({
      id: "G1",
      name: "CORFU, GR",
      elevation: "11 m",
      years: "1951–2000 (50 years)",
    });
    expect(stationWords(en, stations, 1).name).toBe("LARISSA TOWN");
    expect(stationWords(en, stations, 2)).toEqual({
      id: "G3",
      name: "G3",
      elevation: "Not known",
      years: "None",
    });
    expect(stationWords(en, stations, 3).years).toBe("1999 (1 year)");
    expect(valueWords(en, 420, rain)).toBe("420.0 mm");
    expect(valueWords(en, null, rain)).toBe("No value");
    expect(isRestricted(values, 1)).toBe(true);
    expect(isRestricted(values, 0)).toBe(false);
  });
});

describe("the list of a country page", () => {
  it("puts the stations with a value first, then goes by name", () => {
    const { rows, summary } = listStations(en, stations, values, rain, 1995);
    expect(rows.map((row) => [row.name, row.value, row.restricted])).toEqual([
      ["LARISSA TOWN", "420.0 mm", true],
      ["Áthens", "No value", false],
      ["CORFU, GR", "No value", false],
    ]);
    expect(summary).toBe(
      "1 of the 3 stations that have measured total precipitation have a value in 1995.",
    );
  });

  it("writes how many stations there are as the language does", () => {
    const columns = Object.fromEntries(
      Object.entries(stations.stations).map(([key, column]) => [
        key,
        Array.from({ length: 1200 }, () => (column as unknown[])[1]),
      ]),
    ) as unknown as Stations["stations"];
    const summary = (locale: "en" | "fr" | "el") =>
      listStations(langOf(locale), { ...stations, stations: columns }, null, rain, 1995).summary;
    expect(summary("en")).toContain("1,200 stations");
    expect(summary("fr")).toContain("1\u202f200");
    expect(summary("el")).toContain("1.200");
  });

  it("filters by name without accents, and by ID", () => {
    const names = (filter: string) =>
      listStations(en, stations, values, rain, 1995, filter).rows.map((row) => row.id);
    expect(names("athens")).toEqual(["G4"]);
    expect(names(" g1 ")).toEqual(["G1"]);
    expect(names("nowhere")).toEqual([]);
    expect(listStations(en, stations, values, rain, 1995, "athens").summary).toContain(
      " 1 matches the name.",
    );
  });
});

describe("the points of the map", () => {
  const counts: StationCounts = {
    schema_version: 1,
    measurement: "precipitation.total",
    first_year: 1985,
    last_year: 2000,
    countries: {
      GRC: { stations: 3, reported: Array.from({ length: 16 }, (_, i) => (i === 10 ? 1 : 2)) },
      XXX: { stations: 9, reported: [] },
    },
  };
  const middle = (code: string) => (code === "GRC" ? { lng: 22, lat: 39 } : null);

  it("is one point per country until its stations are loaded", () => {
    const { features } = stationPoints(counts, 1995, new Map(), middle);
    // A code without a shape has no place on the map.
    expect(features.map((f) => f.properties)).toEqual([{ n: 3, r: 1, c: "GRC" }]);
    expect(stationPoints(counts, 2020, new Map(), middle).features[0]!.properties).toMatchObject({
      r: 0,
    });
  });

  it("is one point per station that measures it, marked by its value", () => {
    const details = new Map([["GRC", { stations, values, year: 1995 }]]);
    const { features } = stationPoints(counts, 1995, details, middle);
    // The fourth has no coordinates.
    expect(features.map((f) => f.properties)).toEqual([
      { n: 1, r: 0, c: "GRC", i: 0 },
      { n: 1, r: 1, c: "GRC", i: 1 },
    ]);
  });

  it("marks the stations whose values are still those of the year before", () => {
    const details = new Map([["GRC", { stations, values, year: 1995 }]]);
    const { features } = stationPoints(counts, 1996, details, middle);
    expect(features.map((f) => f.properties)).toMatchObject([{ s: 1 }, { s: 1 }]);
  });

  it("counts a group in words", () => {
    expect(groupWords(en, 1234, 0, 1995)).toBe("1,234 stations, none with a value in 1995.");
    expect(groupWords(en, 1, 1, 1995)).toBe("1 station, 1 with a value in 1995.");
    expect(groupWords(en, 5, null, 1995)).toBe("5 stations; the values of 1995 are loading.");
  });
});

describe("the station files of a set", () => {
  const { dir } = writeOutputSet();
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("agree with the countries file and with each other", () => {
    const data = openDataSet(dir);
    const files = sampleFiles();
    for (const [code, country] of Object.entries(data.countries())) {
      const own = data.stations(code);
      expect(own?.stations.id.length ?? 0, code).toBe(country.stations);
      for (const { id, files: runs } of own?.measurements ?? []) {
        const counts = files[`station-counts/${id}.json`] as StationCounts;
        const listed = measuring(own!, id);
        expect(counts.countries[code]!.stations).toBe(listed.length);
        const run = files[`stations/${code}/${id}/${runs[0][0]}.json`] as StationValues;
        for (const year of [1950, 1990, 2005, 2025])
          expect(counts.countries[code]!.reported[year - counts.first_year]).toBe(
            listed.filter((i) => stationValue(run, i, year) !== null).length,
          );
      }
    }
    expect(data.stationFiles()).toContain("station-counts/temperature.mean.json");
  });

  it("are optional", () => {
    const without = Object.fromEntries(
      Object.entries(sampleFiles()).filter(([path]) => !/^(station|town)/.test(path)),
    );
    const { dir: bare } = writeOutputSet({ files: without });
    try {
      const data = openDataSet(bare);
      expect(data.stations("GRC")).toBeNull();
      expect(data.stationFiles()).toEqual([]);
    } finally {
      rmSync(bare, { recursive: true, force: true });
    }
  });
});
