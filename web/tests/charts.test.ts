// The country charts (docs/design/country-charts.md, "Tests").
import { readFileSync, rmSync } from "node:fs";
import { parseHTML } from "linkedom";
import { afterAll, describe, expect, it } from "vitest";
import type { SeriesEntry } from "../src/lib/country";
import { CHART_GROUPS, compareMeasurements, groupOf } from "../src/lib/charts/groups";
import { chartInner } from "../src/lib/charts/figure";
import { chartModel, trendLine, type ChartPoint } from "../src/lib/charts/model";
import { countryCharts } from "../src/lib/charts/page";
import { drawChart, roundAttributes, tickLabel } from "../src/lib/charts/render";
import { relativePath } from "../src/lib/charts/draw";
import { DEFAULT_PERIOD, rebaseEntry } from "../src/lib/reference";
import { openDataSet } from "../src/lib/data/load";
import type { Measurements } from "../src/lib/data/schema";
import { readoutOf, xOfYear, yearAtX } from "../src/islands/chart-readout";
import { PALETTES, seriesColour, type PaletteName } from "../src/lib/map/colour";
import { dotPoints } from "./helpers/dot-points";
import { pathPoints } from "./helpers/path-points";
import { sampleFiles, writeOutputSet } from "./helpers/output-set";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const sample = sampleFiles();
const set = writeOutputSet({ files: sample });
afterAll(() => rmSync(set.dir, { recursive: true, force: true }));
const data = openDataSet(set.dir);
const measurements = data.measurements();
const sources = data.manifest.sources;
const greece = sample["series/GRC.json"].measurements as Record<string, SeriesEntry>;
const temperature = greece["temperature.mean"]!;
const precipitation = greece["precipitation.total"]!;

function model(id: string, entry: SeriesEntry, measurement = measurements[id]!) {
  const result = chartModel(en, id, entry, measurement, sources);
  if (!result) throw new Error("no chart");
  return result;
}

/** The entry without the smoothed line's two fields, as in a set that carries neither. */
function withoutSmooth(entry: SeriesEntry): SeriesEntry {
  const bare = structuredClone(entry);
  delete bare.anomaly_smooth;
  delete bare.smooth_line;
  return bare;
}

describe("chart groups", () => {
  it("puts every measurement in its group", () => {
    const cases: Record<string, string> = {
      "temperature.mean": "temperature",
      "temperature.highest": "temperature",
      "days.max_at_least_32.2c": "temperature",
      "days.min_at_most_0c": "temperature",
      "days.frost_free_season": "temperature",
      "degree_days.heating": "temperature",
      "precipitation.total": "precipitation",
      "precipitation.wettest_day": "precipitation",
      "days.precipitation_at_least_2.5mm": "precipitation",
      "snowfall.total": "snow",
      "snow_depth.max": "snow",
      "days.snowfall_at_least_25.4mm": "snow",
      "days.snow_depth_at_least_25.4mm": "snow",
      "days.fog": "other",
      "days.thunder": "other",
      "evaporation.total": "other",
      "co2.concentration.mauna_loa": "other",
      "co2.emissions.fossil": "emissions",
      "co2.emissions.fossil_per_person": "emissions",
    };
    for (const [id, group] of Object.entries(cases)) expect([id, groupOf(id)]).toEqual([id, group]);
    expect(CHART_GROUPS.map((g) => en.t(g.name))).toEqual([
      "Temperature",
      "Precipitation",
      "Snow",
      "Other",
      "Fires",
      "CO2 emissions",
    ]);
  });

  it("orders mean, maximum and minimum temperature first, then by rule and name", () => {
    const ids = [
      "degree_days.heating",
      "temperature.lowest",
      "temperature.min",
      "days.max_at_most_0c",
      "temperature.highest",
      "temperature.mean",
      "temperature.max",
    ];
    const sorted = ids
      .map((id) => ({ id, name: id }))
      .sort((a, b) => compareMeasurements(en, a, b))
      .map((m) => m.id);
    expect(sorted).toEqual([
      "temperature.mean",
      "temperature.max",
      "temperature.min",
      "temperature.highest",
      "temperature.lowest",
      "days.max_at_most_0c",
      "degree_days.heating",
    ]);
  });

  it("leaves out groups without a shown series", () => {
    expect(countryCharts(en, data, "GRC").map((g) => g.id)).toEqual([
      "temperature",
      "precipitation",
      "emissions",
    ]);
    expect(countryCharts(en, data, "NIU").map((g) => g.id)).toEqual(["emissions"]);
    expect(countryCharts(en, data, "KEN").map((g) => [g.id, g.charts.length])).toEqual([
      ["temperature", 2],
    ]);
    expect(countryCharts(en, data, "WLD").map((g) => g.id)).toEqual(["other"]);
  });
});

describe("a chart of CO2 emissions", () => {
  it("draws the values alone, with no normal, trend, decade or station", () => {
    const [group] = countryCharts(en, data, "GRC").filter((g) => g.id === "emissions");
    expect(group!.charts.map((c) => c.id)).toEqual([
      "co2.emissions.fossil",
      "co2.emissions.fossil_per_person",
    ]);
    const m = group!.charts[0]!;
    expect(m).toMatchObject({
      palette: "emissions",
      axis: "million tonnes",
      baseline: null,
      signed: false,
      hasBand: false,
      trend: null,
      smooth: null,
      decades: [],
      decadeRows: [],
    });
    expect(m.table.columns).toEqual({
      value: "Value",
      anomaly: null,
      band: false,
      stations: false,
    });
    expect(m.finding).toMatch(
      /^Highest: 110\.000 million tonnes in 2005\. Latest: \d+\.\d{3} million tonnes in 2025\.$/,
    );
    expect(m.summary.join(" ")).not.toMatch(/1991|trend|warmed|normal/i);
  });
});

describe("chartModel", () => {
  it("draws anomalies and leaves years not shown as gaps", () => {
    const m = model("temperature.mean", temperature);
    expect(m.first).toBe(1959);
    expect(m.last).toBe(2025);
    const gap = m.points.filter((p) => p.year >= 1983 && p.year <= 1985);
    expect(gap.map((p) => [p.y, p.low, p.high])).toEqual([
      [null, null, null],
      [null, null, null],
      [null, null, null],
    ]);
    const year = 2000 - temperature.first_year;
    expect(m.points.find((p) => p.year === 2000)?.y).toBe(temperature.anomaly[year]);
    expect(m.baseline).toBe(0);
    expect(m.signed).toBe(true);
    expect(m.axis).toBe("°C against 1991–2020");
  });

  it("gives the table the same numbers, and why a year is not shown", () => {
    const m = model("temperature.mean", temperature);
    const i = 2000 - temperature.first_year;
    const row = m.table.rows.find((r) => r.year === 2000)!;
    expect(row.value).toBe(`${temperature.value[i]!.toFixed(2)} °C`);
    expect(row.stations).toBe(String(temperature.stations![i]));
    expect(row.note).toBeNull();
    expect(m.table.rows.find((r) => r.year === 1984)?.note).toBe("Not shown: too few stations");
    expect(m.table.rows).toHaveLength(2025 - 1959 + 1);
    expect(m.table.comparisons).toEqual(["ERA5 reanalysis (Copernicus, via the World Bank)"]);
  });

  it("dots a station comparison line, which only ERA5's dashes set apart", () => {
    const station: SeriesEntry = {
      ...temperature,
      comparison: [{ ...temperature.comparison![0], source: "gsoy" }],
    };
    const m = model("temperature.mean", station);
    expect(m.comparisons[0]?.era5).toBe(false);
    expect(m.summary.at(-1)).toBe(
      "The dotted line is Weather stations (NOAA GSOY), for comparison.",
    );
  });

  it("gives the trend as a chart's finding, else the latest decade, and keeps it in the summary", () => {
    const m = model("temperature.mean", temperature);
    expect(m.finding).toMatch(/^Mean temperature warmed by about .* per decade since 1971/);
    expect(m.summary).toContain(m.finding);
    const flat = model("temperature.mean", { ...temperature, trends: [] });
    expect(flat.finding).toMatch(/^Mean of the latest decade with enough years, /);
    const bare = model("temperature.mean", { ...temperature, trends: [], decades: [] });
    expect(bare.finding).toMatch(/^Highest: /);
  });

  it("marks the decades and draws the comparison line", () => {
    const m = model("temperature.mean", temperature);
    expect(m.decades).toHaveLength(temperature.decades.length);
    expect(m.decades[0]).toEqual({
      first: temperature.decades[0]!.first_year,
      last: temperature.decades[0]!.last_year,
      y: temperature.decades[0]!.anomaly,
    });
    expect(m.decadeRows.length).toBe(temperature.decades.length);
    expect(m.comparisons).toHaveLength(1);
    expect(m.comparisons[0]!.era5).toBe(true);
    expect(m.summary.at(-1)).toBe(
      "The dashed line is ERA5 reanalysis (Copernicus, via the World Bank), for comparison.",
    );
  });

  it("gives ranges their unit, and changes between shares of the normal in points", () => {
    const t = model("temperature.mean", temperature);
    expect(t.table.rows.find((r) => r.note === null)?.band).toMatch(
      /^[+−]?\d\.\d\d to [+−]?\d\.\d\d °C$/,
    );
    const p = model("precipitation.total", precipitation);
    expect(p.table.rows.find((r) => r.note === null)?.band).toMatch(/ % of normal$/);
    const changed = p.decadeRows.find((r) => r.change !== "–");
    expect(changed?.change).toMatch(/^[+−]?\d+\.\d percentage points$/);
  });

  it("reads a comparison line that starts in another year than the series", () => {
    const later = 1990 - temperature.first_year;
    const compared: SeriesEntry = {
      ...temperature,
      comparison: [
        { source: "cckp_era5", first_year: 1990, anomaly: temperature.anomaly.slice(later) },
      ],
    };
    const m = model("temperature.mean", compared);
    expect(m.comparisons[0]?.points[0]).toEqual({ year: 1990, y: temperature.anomaly[later] });
    const row = m.table.rows.find((r) => r.year === 2000)!;
    expect(row.comparisons).toEqual([row.anomaly]);
    expect(m.table.rows.find((r) => r.year === 1980)?.comparisons).toEqual(["–"]);
  });

  it("colours a series with the 'more' end of its map palette", () => {
    expect(model("temperature.mean", temperature).palette).toBe("warmer");
    expect(model("precipitation.total", precipitation).palette).toBe("wetter");
    const frost = model("days.min_at_most_0c", temperature, measurements["temperature.mean"]!);
    expect(frost.palette).toBe("colder");
    const css = readFileSync(new URL("../src/styles/chart.css", import.meta.url), "utf8");
    for (const name of Object.keys(PALETTES) as PaletteName[]) {
      expect(css).toContain(
        `--chart-${name}: light-dark(${seriesColour(name, "light")}, ${seriesColour(name, "dark")});`,
      );
    }
    // Not the very ends of an anomaly ramp, which are too dark for a line on a page.
    expect(seriesColour("warmer", "light")).toBe("#b2182b");
    expect(seriesColour("colder", "light")).toBe("#2166ac");
    expect(seriesColour("wetter", "light")).toBe("#01665e");
    expect(seriesColour("sequential", "light")).toBe("#8c2d04");
  });

  it("measures a share of the normal from 100, without a sign", () => {
    const m = model("precipitation.total", precipitation);
    expect(m.baseline).toBe(100);
    expect(m.signed).toBe(false);
    expect(m.axis).toBe("% of normal (1991–2020 = 100)");
    expect(m.table.rows.find((r) => r.note === null)?.anomaly).toMatch(/^\d+\.\d % of normal$/);
  });

  it("says the trend of a series without anomalies when it has one", () => {
    const co2 = sample["series/WLD.json"].measurements["co2.concentration.sample"] as SeriesEntry;
    const trended: SeriesEntry = {
      ...co2,
      trends: [
        {
          period: "record",
          first_year: 1950,
          last_year: 2025,
          years: 76,
          rate: 15.2,
          rate_low: 14.9,
          rate_high: 15.5,
          reason: null,
          mean_year: 1987.5,
          mean_anomaly: 360,
        },
      ],
    };
    const m = model("co2.concentration.sample", trended);
    expect(m.trend?.label).toBe("Trend 1950–2025");
    expect(m.summary.join(" ")).toContain("rose by about 15.20 ppm per decade from 1950 to 2025");
  });

  it("draws the values of a series without anomalies, with no baseline or trend", () => {
    const co2 = sample["series/WLD.json"].measurements["co2.concentration.sample"] as SeriesEntry;
    const m = model("co2.concentration.sample", co2);
    expect(m.baseline).toBeNull();
    expect(m.trend).toBeNull();
    expect(m.hasBand).toBe(false);
    expect(m.points[0]?.y).toBe(co2.value[0]);
    expect(m.table.columns.anomaly).toBeNull();
    expect(m.table.columns.stations).toBe(false);
  });

  it("names ERA5 in the title where it is the headline, and dashes it as a comparison", () => {
    const era5: SeriesEntry = { ...temperature, source: "cckp_era5" };
    delete era5.stations;
    expect(model("temperature.mean", era5).title).toBe("Mean temperature, ERA5 reanalysis");
    const compared: SeriesEntry = {
      ...temperature,
      comparison: [{ ...temperature.comparison![0], source: "cckp_era5" }],
    };
    const m = model("temperature.mean", compared);
    expect(m.comparisons[0]?.era5).toBe(true);
    expect(m.comparisons[0]?.label).toBe("ERA5 reanalysis (Copernicus, via the World Bank)");
    expect(m.summary.at(-1)).toMatch(/^The dashed line is ERA5 reanalysis/);
  });

  it("says how closely ERA5's rain follows the stations, and that it has no trend", () => {
    const m = model("precipitation.total", precipitation);
    expect(m.comparisons[0]?.era5).toBe(true);
    expect(m.summary.at(-1)).toMatch(
      /its correlation with the stations is 0\.87, .* no trend here/,
    );
    expect(model("temperature.mean", temperature).summary.join(" ")).not.toContain("correlation");
  });

  it("warns of the level of ERA5's maximum and gives both trends where they differ", () => {
    const maximum: Measurements[string] = {
      ...measurements["temperature.mean"]!,
      name: "Maximum temperature",
    };
    const line = { ...temperature.comparison![0]!, source: "cckp_era5", trends_differ: true };
    const beside = model("temperature.max", { ...temperature, comparison: [line] }, maximum);
    expect(beside.summary.at(-1)).toMatch(
      /^The trends of the two sources: .* per decade, .*; ERA5 reanalysis .* per decade.*They differ by more/,
    );
    const era5: SeriesEntry = { ...temperature, source: "cckp_era5" };
    delete era5.comparison;
    const headline = model("temperature.max", era5, maximum);
    expect(headline.title).toBe("Maximum temperature, ERA5 reanalysis");
    expect(headline.summary.join(" ")).toMatch(
      /so ERA5 is shown\. This data version lists no weather station values of maximum temperature here/,
    );
    const world = chartModel(
      en,
      "temperature.max",
      era5,
      maximum,
      sources,
      DEFAULT_PERIOD,
      "world",
    )!;
    expect(world.summary.join(" ")).not.toContain("so ERA5 is shown");
    const chad = sample["series/TCD.json"].measurements["temperature.mean"] as SeriesEntry;
    expect(model("temperature.max", chad, maximum).summary.join(" ")).toMatch(
      /do not make a country series, so ERA5 is shown\. .* have values in \d+ years/,
    );
    expect(headline.summary.at(-1)).toMatch(
      /not their level\. Do not judge from ERA5 whether days/,
    );
    expect(model("temperature.mean", era5).summary.join(" ")).not.toContain("not their level");
  });

  it("says the trend in the summary with rose and fell outside temperature", () => {
    const m = model("temperature.mean", temperature);
    expect(m.summary.join(" ")).toMatch(/Mean temperature warmed by about/);
    const days: Measurements[string] = { ...measurements["temperature.mean"]!, name: "Hot days" };
    const counted = model("days.max_at_least_32.2c", temperature, days);
    expect(counted.summary.join(" ")).toMatch(/Hot days rose by about/);
  });

  it("draws the world's mean of countries from its anomalies, and says the land it covers", () => {
    // docs/design/world-series.md: anomalies only, with the share of the land behind them
    const world: SeriesEntry = {
      ...precipitation,
      value: precipitation.value.map(() => null),
      normal: null,
      anomaly_low: precipitation.anomaly.map(() => null),
      anomaly_high: precipitation.anomaly.map(() => null),
      land_share: precipitation.anomaly.map((a) => (a === null ? 0.1 : 0.384)),
    };
    delete world.comparison;
    const m = model("precipitation.total", world);
    const drawn = m.points.filter((p) => p.y !== null);
    expect(drawn.length).toBe(precipitation.anomaly.filter((a) => a !== null).length);
    expect(m.source).toMatch(/^Countries with records, /);
    const shown = m.table.rows.find((r) => r.note === null)!;
    expect(shown.value).toBe("–");
    expect(shown.anomaly).not.toBe("–");
    expect(m.summary.join(" ")).toMatch(/covered 38 % of the world's land\./);
    expect(model("precipitation.total", precipitation).summary.join(" ")).not.toMatch(/land/);
  });

  it("says how much land has a rain gauge, and what a trend's interval leaves out", () => {
    const gauged: SeriesEntry = {
      ...precipitation,
      source: "gpcc",
      gauged_share: precipitation.anomaly.map((a) => (a === null ? 0.1 : 0.64)),
    };
    delete gauged.comparison;
    const m = model("precipitation.total", gauged);
    expect(m.source).toMatch(/^GPCC rain gauges/);
    const summary = m.summary.join(" ");
    expect(summary).toContain("all land but Antarctica");
    expect(summary).toContain("64 % of the land was in grid cells with a gauge");
    expect(summary).toContain("leaves out changes of the gauges");
  });

  it("gives no chart for a series without a shown year", () => {
    // The comparison line still has values: a chart needs a shown year of its own series.
    const empty: SeriesEntry = {
      ...temperature,
      value: temperature.value.map(() => null),
      anomaly: temperature.anomaly.map(() => null),
    };
    const result = chartModel(
      en,
      "temperature.mean",
      empty,
      measurements["temperature.mean"]!,
      sources,
    );
    expect(result).toBeNull();
  });

  it("takes the smoothed line of the series, year by year and line by line", () => {
    const m = model("temperature.mean", temperature);
    expect(m.smooth?.label).toBe("Smoothed line, a guide for the eye");
    const points = m.smooth!.points;
    expect([...new Set(points.map((p) => p.line))]).toEqual([1, 2]);
    expect(points.some((p) => p.year >= 1983 && p.year <= 1985)).toBe(false);
    const first = points.find((p) => p.line === 2)!;
    expect(first.year).toBe(1986);
    const i = 2000 - temperature.first_year;
    expect(points.find((p) => p.year === 2000)?.y).toBe(temperature.anomaly_smooth![i]);
  });

  it("moves the smoothed line with the series against another reference period", () => {
    const period = { first: 1961, last: 1990 };
    const rebased = rebaseEntry(temperature, period);
    if (!("entry" in rebased)) throw new Error("no reference");
    const before = model("temperature.mean", temperature).smooth!.points;
    const moved = chartModel(
      en,
      "temperature.mean",
      rebased.entry,
      measurements["temperature.mean"]!,
      sources,
      period,
    )!.smooth!.points;
    expect(moved.map((p) => [p.year, p.line])).toEqual(before.map((p) => [p.year, p.line]));
    const shift = before[0]!.y - moved[0]!.y;
    expect(shift).not.toBe(0);
    for (const [i, p] of moved.entries()) expect(p.y).toBeCloseTo(before[i]!.y - shift, 1);
  });

  it("keeps the chart as it was where the series carries no smoothed line", () => {
    const bare = model("temperature.mean", withoutSmooth(temperature));
    const full = model("temperature.mean", temperature);
    expect(bare.smooth).toBeNull();
    expect(bare.points).toEqual(full.points);
    expect(bare.table).toEqual(full.table);
    expect(bare.decades).toEqual(full.decades);
    expect(bare.finding).toBe(full.finding);
  });

  it("gives no smoothed line to a series without anomalies", () => {
    const co2 = sample["series/WLD.json"].measurements["co2.concentration.sample"] as SeriesEntry;
    expect(model("co2.concentration.sample", co2).smooth).toBeNull();
  });

  it("names the smoothed line in the summary, but never as the finding", () => {
    const m = model("temperature.mean", temperature);
    const line =
      "The thick pale line is a smoothed (LOWESS) line through the yearly values, " +
      "a guide for the eye only.";
    expect(m.summary).toContain(line);
    expect(m.finding).not.toBe(line);
    // Its own line comes before the comparison lines', and after the rest.
    expect(m.summary.indexOf(line)).toBe(m.summary.length - 2);
    expect(m.summary.at(-1)).toMatch(/^The dashed line is ERA5 reanalysis/);
  });
});

describe("trendLine", () => {
  const points: ChartPoint[] = [1971, 1972, 1973, 1975, 1976, 1980].map((year, i) => ({
    year,
    y: [0.1, 0.3, 0.2, 0.5, 0.4, 0.9][i]!,
    low: null,
    high: null,
  }));
  const trend = (rate: number) => ({
    period: "since_1971" as const,
    first_year: 1971,
    last_year: 1980,
    years: 6,
    rate,
    rate_low: rate - 0.2,
    rate_high: rate + 0.2,
    reason: null,
  });

  it("puts the line through the anchor the set gives", () => {
    const line = trendLine({ ...trend(0.5), mean_year: 1976, mean_anomaly: 2 }, points, "x")!;
    expect(line.points[1]).toEqual({ year: 1976, y: 2, low: 2, high: 2 });
    expect(line.points[0].year).toBe(1971);
    expect(line.points[2].year).toBe(1980);
    expect(line.points[2].y).toBeCloseTo(2 + 0.5 * 0.4, 10);
    expect(line.points[2].high).toBeGreaterThan(line.points[2].low);
  });

  it("draws nothing for a trend without an anchor", () => {
    expect(trendLine(trend(0.5), points, "x")).toBeNull();
  });

  it("draws nothing for a trend without a rate", () => {
    expect(trendLine({ ...trend(0), rate: null }, points, "x")).toBeNull();
  });
});

describe("drawChart", () => {
  const m = model("temperature.mean", temperature);
  const { document } = parseHTML(`<div>${drawChart(en, m, "wide").svg}</div>`);
  const svg = document.querySelector("svg")!;

  it("gives SVG without styles the CSP would block", () => {
    const markup = drawChart(en, m, "narrow").svg;
    expect(markup).not.toContain("<style");
    expect(markup).not.toMatch(/\sstyle=/);
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("class")).toBe("chart-svg chart-wide");
  });

  it("draws every part with a class for its colour, and breaks the line at gaps", () => {
    for (const c of [
      "c-base",
      "c-band",
      "c-trend",
      "c-trend-range",
      "c-compare",
      "c-line",
      "c-dot",
      "c-decade",
    ]) {
      expect([c, svg.querySelector(`.${c}`) !== null]).toEqual([c, true]);
    }
    const path = svg.querySelector(".c-line path")?.getAttribute("d") ?? "";
    expect(path.match(/M/g)?.length).toBeGreaterThan(1);
    expect(svg.querySelector(".c-era5")).not.toBeNull();
  });

  it("draws a dot for every year with a value, all in one path", () => {
    for (const [size, width] of [
      ["wide", "4.4"],
      ["narrow", "3.4"],
    ] as const) {
      const drawn = parseHTML(`<div>${drawChart(en, m, size).svg}</div>`).document;
      expect(drawn.querySelector("circle")).toBeNull();
      const paths = drawn.querySelectorAll(".c-dot path");
      expect(paths).toHaveLength(1);
      expect(paths[0]!.getAttribute("class")).toBe("c-joined");
      // The diameter, on the path: the style sheet gives only the colour and the round ends.
      expect(paths[0]!.getAttribute("stroke-width")).toBe(width);
      const dots = dotPoints(paths[0]!.getAttribute("d")!);
      expect(dots).toHaveLength(m.points.filter((p) => p.y !== null).length);
      const [first, last] = drawChart(en, m, size).x;
      expect(dots[0]![0]).toBeCloseTo(first, 0);
      expect(dots.at(-1)![0]).toBeCloseTo(last, 0);
    }
  });

  it("draws the smoothed line as one piece per line number", () => {
    const smooth = svg.querySelector(".c-smooth");
    expect(smooth).not.toBeNull();
    const paths = [...smooth!.querySelectorAll("path")];
    expect(paths).toHaveLength(2);
    const pieces = paths.reduce((n, p) => n + (p.getAttribute("d")?.match(/M/g)?.length ?? 0), 0);
    expect(pieces).toBe(2);
    const bare = model("temperature.mean", withoutSmooth(temperature));
    const { document: doc } = parseHTML(`<div>${drawChart(en, bare, "wide").svg}</div>`);
    expect(doc.querySelector(".c-smooth")).toBeNull();
  });

  it("stops a decade that reaches past the years drawn at the frame", () => {
    // Greece's series starts in 1959, inside the decade 1951–1960.
    const early: SeriesEntry = {
      ...temperature,
      decades: [{ ...temperature.decades[0]!, first_year: 1951, last_year: 1960 }],
    };
    const d = model("temperature.mean", early);
    const { document: doc } = parseHTML(`<div>${drawChart(en, d, "wide").svg}</div>`);
    const line = doc.querySelector(".c-decade line")!;
    const frame = drawChart(en, d, "wide").x[0];
    expect(Number(line.getAttribute("x1"))).toBeGreaterThan(frame - 10);
    expect(Number(line.getAttribute("x1"))).toBeGreaterThanOrEqual(52 - 0.1);
  });

  it("says where the first and last year fall, for the readout", () => {
    const { x, y } = drawChart(en, m, "wide");
    expect(x[0]).toBeLessThan(x[1]);
    expect(y[0]).toBeLessThan(y[1]);
  });

  it("rounds attribute numbers and leaves text alone", () => {
    expect(
      roundAttributes('<g transform="translate(69.99999,12.345)"><text>0.125</text></g>'),
    ).toBe('<g transform="translate(69.9,12.3)"><text>0.125</text></g>');
  });

  it("gives each point of a path from the last one, without drifting from the picture", () => {
    expect(relativePath("M52,198.6L54.2,198.1L56.5,198.1L58.7,200ZM60,3.5Z")).toBe(
      "M52,198.6l2.2-.5 2.3,0 2.2,1.9ZM60,3.5Z",
    );
    expect(relativePath("M0,0L-6,0")).toBe("M0,0l-6,0");
    expect(relativePath("M0,0L-6,0L-9,1")).toBe("M0,0l-6,0-3,1");
    expect(relativePath("M1,1C2,2,3,3,4,4")).toBe("M1,1C2,2,3,3,4,4");
    // A long series ends where it did.
    const points = Array.from({ length: 300 }, (_, i) => [50 + i * 2.2, (i * 7919) % 200]);
    const ends = points.map(([x, y]) => [x!.toFixed(1), y!.toFixed(1)] as const);
    const path = relativePath(`M${ends.map((end) => end.join(",")).join("L")}`);
    expect(pathPoints(path)).toEqual(ends.map((end) => end.map(Number)));
  });

  it("labels ticks with as few decimals as they need", () => {
    expect([0.5, 1, -0.25, 0, 100].map((v) => tickLabel(en, v, true))).toEqual([
      "+0.5",
      "+1",
      "−0.25",
      "0",
      "+100",
    ]);
    expect(tickLabel(en, 150, false)).toBe("150");
  });
});

describe("the legend", () => {
  function inner(m: ReturnType<typeof model>): string {
    return chartInner(en, m, drawChart(en, m, "wide"), drawChart(en, m, "narrow"));
  }

  it("names the smoothed line where the series carries one", () => {
    const html = inner(model("temperature.mean", temperature));
    expect(html).toContain('<span class="key key-smooth"></span>Smoothed line');
    expect(html).toContain("a guide for the eye");
  });

  it("leaves the smoothed line out where the series carries none", () => {
    const html = inner(model("temperature.mean", withoutSmooth(temperature)));
    expect(html).not.toContain("key-smooth");
    expect(html).not.toContain("a guide for the eye");
  });
});

describe("the readout", () => {
  it("finds the year under the pointer and places the cursor", () => {
    expect(yearAtX(40, [40, 740], 1950, 2020)).toBe(1950);
    expect(yearAtX(740, [40, 740], 1950, 2020)).toBe(2020);
    expect(yearAtX(395, [40, 740], 1950, 2020)).toBe(1986);
    expect(yearAtX(-50, [40, 740], 1950, 2020)).toBe(1950);
    expect(xOfYear(1985, [40, 740], 1950, 2020)).toBe(390);
  });

  it("reads a year's row of the table", () => {
    const { document } = parseHTML(`<table><thead><tr><th>Year</th><th>Value</th>
      <th>Against 1991–2020</th><th>Stations</th><th>ERA5</th></tr></thead><tbody>
      <tr><th>2000</th><td>17.20 °C</td><td>+0.20 °C</td><td>–</td><td>+0.10 °C</td></tr>
      <tr><th>2001</th><td colspan="3">Not shown: too few stations</td><td>+0.30 °C</td></tr>
      </tbody></table>`);
    const headers = [...document.querySelectorAll("thead th")].map((th) => th.textContent ?? "");
    const [a, b] = [...document.querySelectorAll("tbody tr")] as HTMLTableRowElement[];
    expect(readoutOf(en, a!, headers)).toBe(
      "2000: Value 17.20 °C, Against 1991–2020 +0.20 °C, ERA5 +0.10 °C",
    );
    expect(readoutOf(en, b!, headers)).toBe("2001: Not shown: too few stations, ERA5 +0.30 °C");
  });
});
