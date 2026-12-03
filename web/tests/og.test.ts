// The social preview images (docs/design/structured-data.md, "Preview images").
import { describe, expect, it } from "vitest";
import { SAMPLE_DIR } from "../scripts/sample-set.mjs";
import { countryPage } from "../src/lib/country";
import { openDataSet, type DataSet } from "../src/lib/data/load";
import {
  barsSvg,
  cardSvg,
  countryCard,
  countryImage,
  lineSvg,
  siteCard,
  siteImage,
  wrap,
} from "../src/lib/og";
import { svgToPng, textWidth } from "../src/lib/png";

const data = openDataSet(SAMPLE_DIR);
const site = new URL("https://climate-diary.pages.dev");
const greece = countryCard(data, "GRC");

describe("a country's card", () => {
  it("holds its name, headline trend, years, source and anomalies, all the set's", () => {
    const entry = data.series("GRC")!.measurements["temperature.mean"]!;
    expect(greece.title).toBe("Greece");
    expect(greece.label).toBe("Mean temperature, 1959–2025");
    expect(greece.headline).toMatch(/^\+\d\.\d\d °C per decade since 1971$/);
    expect(greece.caption).toContain(`Source: ${countryPage(data, "GRC").temperature!.source}.`);
    expect(greece.graphic).toMatchObject({ kind: "bars", first: 1959, last: 2025 });
    expect(greece.graphic!.values).toEqual(entry.anomaly!.slice(1959 - entry.first_year));
  });

  it("draws a line of the values where the series has no anomalies or trend", () => {
    const bare: DataSet = {
      ...data,
      series: (code) => {
        const series = structuredClone(data.series(code));
        const entry = series?.measurements["temperature.mean"];
        if (entry) {
          entry.anomaly = entry.value.map(() => null);
          entry.anomaly_unit = null;
          entry.trends = [];
        }
        return series;
      },
    };
    const card = countryCard(bare, "GRC");
    expect(card.graphic).toMatchObject({ kind: "line", first: 1959, last: 2025 });
    expect(card.headline).toBe("This data version gives no trend for this series");
    expect(card.caption).toMatch(/^Line: Mean temperature, one value per year\. Source: /);
    expect(countryImage(bare, "GRC").alt).toContain("A line shows mean temperature, year by year.");
    expect(cardSvg(card, site, "x")).toMatch(/<path d="M[\d.]+ [\d.]+h0L/);
  });

  it("says on the picture where the values may not be used commercially", () => {
    expect(greece.commercialUse).toBe(true);
    expect(cardSvg(greece, site, "x")).not.toContain("commercial");
    expect(cardSvg(greece, site, "x")).toContain("Data terms: climate-diary.pages.dev/data/");
    const manifest = structuredClone(data.manifest);
    manifest.licences.push({
      id: "nc",
      name: "Non-commercial",
      url: "https://example.org/nc",
      conditions: "Not for commercial use.",
      commercial_use: false,
    });
    manifest.sources.find((s) => s.id === "sample")!.restricted_licences = ["nc"];
    manifest.files.find((f) => f.path === "series/GRC.json")!.restricted = ["sample"];
    const restricted: DataSet = { ...data, manifest };
    const card = countryCard(restricted, "GRC");
    expect(card.commercialUse).toBe(false);
    expect(cardSvg(card, site, "x")).toContain("Not for commercial use · Data terms:");
    expect(countryImage(restricted, "GRC").alt).toContain("Not for commercial use.");
  });

  it("gives the page's reason where the series has no rate", () => {
    const withheld: DataSet = {
      ...data,
      series: (code) => {
        const series = structuredClone(data.series(code));
        for (const trend of series?.measurements["temperature.mean"]?.trends ?? []) {
          Object.assign(trend, { rate: null, rate_low: null, rate_high: null });
          trend.reason = "under 70 % of the years shown";
        }
        return series;
      },
    };
    expect(countryCard(withheld, "GRC").headline).toBe(
      "No trend since 1971: under 70 % of the years shown",
    );
  });

  it("says so without a temperature series, or without any", () => {
    expect(countryCard(data, "WLD")).toMatchObject({
      title: "World",
      headline: "Climate records 1950–2025",
      graphic: { kind: "line", first: 1950, last: 2025 },
    });
    expect(countryCard(data, "ATA")).toMatchObject({
      headline: "No climate series yet",
      text: null,
      graphic: null,
    });
  });

  it("marks sample data on the picture and in its text", () => {
    expect(greece.sample).toBe(true);
    expect(cardSvg(greece, site, "2000.01.01")).toContain("Sample data: made up");
    expect(countryImage(data, "GRC").alt).toMatch(/^Greece\. Mean temperature, .*Sample data/);
    expect(countryImage(data, "GRC").path).toBe("/og/country/grc.png?v=2000.01.01");
    expect(siteImage(data).path).toBe("/og/site.png?v=2000.01.01");
  });

  it("says ERA5 reanalysis where the numbers are its", () => {
    const manifest = structuredClone(data.manifest);
    const reanalysis = manifest.sources.find((s) => s.id === "cckp_era5")!;
    Object.assign(reanalysis, {
      credit:
        "Contains modified Copernicus information. The Commission is not responsible. More words.",
      citation: "Hersbach, H. (2020), doi:10.1002/qj.3803.",
    });
    const era5: DataSet = {
      ...data,
      manifest,
      series: (code) => {
        const series = structuredClone(data.series(code));
        const entry = series?.measurements["temperature.mean"];
        if (entry) entry.source = "cckp_era5";
        return series;
      },
    };
    expect(countryCard(era5, "GRC").label).toBe("ERA5 reanalysis mean temperature, 1959–2025");
    expect(countryCard(era5, "GRC").caption).toContain("ERA5 reanalysis");
    expect(countryCard(era5, "GRC").notice).toBe(
      "Contains modified Copernicus information. The Commission is not responsible. " +
        "doi:10.1002/qj.3803. Licence: MIT licence, as the rest of the repository.",
    );
  });
});

describe("the bars", () => {
  const svg = barsSvg({ first: 2000, last: 2003, values: [1, null, -1, 2] }, 0, 0, 400, 300);

  it("draws a bar per shown year, warmer above the mean and colder below", () => {
    const bars = [
      ...svg.matchAll(
        /data-year="(\d+)" x="[\d.]+" y="([\d.]+)" width="80" height="([\d.]+)" fill="(#\w+)"/g,
      ),
    ].map((m) => [Number(m[1]), Number(m[2]), Number(m[3]), m[4]]);
    expect(bars).toEqual([
      [2000, 100, 100, "#b2182b"],
      [2002, 200, 100, "#2166ac"],
      [2003, 0, 200, "#b2182b"],
    ]);
  });
});

describe("the line", () => {
  it("runs low to high and breaks at a year that is not shown", () => {
    const svg = lineSvg({ first: 2000, last: 2003, values: [1, 3, null, 2] }, 0, 0, 400, 100);
    expect(svg).toContain('d="M50 100h0L150 0M350 50h0"');
  });
});

describe("drawing", () => {
  it("measures text with the bundled font, and wraps and shrinks with it", () => {
    expect(textWidth("Greece", 76, 700)).toBeGreaterThan(150);
    expect(textWidth("Greece", 76, 700)).toBeLessThan(400);
    const lines = wrap("one two three four five six seven eight", 40, 2, 200);
    expect(lines).toHaveLength(2);
    expect(lines.join(" ")).toBe("one two three four five six seven eight");
    const long = { ...siteCard(data), title: "South Georgia and the South Sandwich Islands" };
    const size = /font-size="([\d.]+)"[^>]*>South Georgia/.exec(cardSvg(long, site, "x"))![1];
    expect(Number(size)).toBeLessThan(76);
  });

  it("makes a 1200×630 PNG", () => {
    const png = svgToPng(cardSvg(greece, site, "2000.01.01"));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });
});
