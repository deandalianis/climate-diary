// The social preview images (docs/design/structured-data.md, "Preview images").
import { readFileSync } from "node:fs";
import { geoPath } from "d3-geo";
import { describe, expect, it } from "vitest";
import { SAMPLE_DIR } from "../scripts/sample-set.mjs";
import { countryPage } from "../src/lib/country";
import { openDataSet, type DataSet } from "../src/lib/data/load";
import { stripesPage } from "../src/lib/stripes/model";
import {
  BAND,
  cardSvg,
  colourAt,
  countryCard,
  countryImage,
  lineSvg,
  NIGHT,
  siteCard,
  siteImage,
  stripesBandSvg,
  wrap,
  type GlobeGraphic,
} from "../src/lib/og";
import { GLOBE_CENTRE, projectionOnto, turned } from "../src/lib/og-globe";
import { colourStops, MAP_COLOURS, scaleFor, stripeColour } from "../src/lib/map/colour";
import { svgToPng, textWidth } from "../src/lib/png";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const data = openDataSet(SAMPLE_DIR);
const site = new URL("https://climatediary.org");
const greece = countryCard(en, data, "GRC");

describe("a country's card", () => {
  it("holds its name, headline trend, years, source and anomalies, all the set's", () => {
    const entry = data.series("GRC")!.measurements["temperature.mean"]!;
    expect(greece.title).toBe("Greece");
    expect(greece.label).toBe("Mean temperature, 1959–2025");
    expect(greece.headline).toMatch(/^\+\d\.\d\d °C per decade since 1971$/);
    expect(greece.caption).toContain(
      `Source: ${countryPage(en, data, "GRC").temperature!.source}.`,
    );
    expect(greece.graphic).toMatchObject({ kind: "stripes", first: 1959, last: 2025 });
    expect(greece.graphic).toHaveProperty("values", entry.anomaly!.slice(1959 - entry.first_year));
  });

  it("keeps the stripes of the page where the last years are not shown", () => {
    const stopped: DataSet = {
      ...data,
      series: (code) => {
        const series = structuredClone(data.series(code));
        const entry = series?.measurements["temperature.mean"];
        if (entry) {
          entry.value.splice(-3, 3, null, null, null);
          entry.anomaly!.splice(-3, 3, null, null, null);
        }
        return series;
      },
      countries: () => {
        const countries = structuredClone(data.countries());
        countries.GRC!.measurements["temperature.mean"]!.last_year = 2022;
        return countries;
      },
    };
    const card = countryCard(en, stopped, "GRC");
    const page = stripesPage(en, stopped, "GRC");
    expect(card.graphic).toMatchObject({ kind: "stripes", last: 2025 });
    expect(card.graphic).toHaveProperty("values", page && "stripes" in page && page.stripes.values);
    expect(card.caption).toContain("1959–2025, against the 1991–2020 mean. Hatched: no value.");
    expect(cardSvg(en, card, site, "x")).toMatch(/data-year="2025"[^>]*fill="url\(#gap\)"/);
  });

  it("draws the stripes across the whole width, with the name in the hero's type below", () => {
    const svg = cardSvg(en, greece, site, "x");
    const stripes = [...svg.matchAll(/data-year="(\d+)" x="(\d+)" y="\d+" width="(\d+)"/g)];
    expect(stripes).toHaveLength(2025 - 1959 + 1);
    expect(stripes[0]![2]).toBe("0");
    expect(Number(stripes.at(-1)![2]) + Number(stripes.at(-1)![3])).toBe(1200);
    expect(svg).toMatch(
      /y="368" font-size="96" font-weight="800" fill="#eef2f6" letter-spacing="-4.32">Greece</,
    );
    // The name's capitals lie where the page colour covers the stripes.
    expect(368 - 96 * 0.73).toBeGreaterThan(BAND.covered);
    const words = [...svg.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]).join(" ");
    expect(words).toContain(
      "Stripes concept: Professor Ed Hawkins (University of Reading), showyourstripes.info, CC BY 4.0.",
    );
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
    const card = countryCard(en, bare, "GRC");
    expect(card.graphic).toMatchObject({ kind: "line", first: 1959, last: 2025 });
    expect(card.headline).toBe("This data version gives no trend for this series");
    expect(card.caption).toMatch(/^Line: Mean temperature, one value per year\. Source: /);
    expect(countryImage(en, bare, "GRC").alt).toContain(
      "A line shows mean temperature, year by year.",
    );
    expect(cardSvg(en, card, site, "x")).toMatch(/<path d="M[\d.]+ [\d.]+h0L/);
  });

  it("says on the picture where the values may not be used commercially", () => {
    expect(greece.commercialUse).toBe(true);
    expect(cardSvg(en, greece, site, "x")).not.toContain("commercial");
    expect(cardSvg(en, greece, site, "x")).toContain("Data terms: climatediary.org/data/");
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
    const card = countryCard(en, restricted, "GRC");
    expect(card.commercialUse).toBe(false);
    expect(cardSvg(en, card, site, "x")).toContain("Not for commercial use · Data terms:");
    expect(countryImage(en, restricted, "GRC").alt).toContain("Not for commercial use.");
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
    expect(countryCard(en, withheld, "GRC").headline).toBe(
      "No trend since 1971: under 70 % of the years shown",
    );
  });

  it("says so without a temperature series, or without any", () => {
    expect(countryCard(en, data, "WLD")).toMatchObject({
      title: "World",
      headline: "Climate records 1950–2025",
      graphic: { kind: "line", first: 1950, last: 2025 },
    });
    expect(countryCard(en, data, "ATA")).toMatchObject({
      headline: "No climate series yet",
      text: null,
      graphic: null,
    });
    // Emissions are no climate series.
    expect(countryCard(en, data, "NIU")).toMatchObject({
      headline: "No climate series yet",
      graphic: null,
    });
  });

  it("claims no stripes where it draws none", () => {
    expect(cardSvg(en, countryCard(en, data, "WLD"), site, "x")).not.toContain("Stripes concept");
  });

  it("marks sample data on the picture and in its text", () => {
    expect(greece.sample).toBe(true);
    expect(cardSvg(en, greece, site, "2000.01.01")).toContain("Sample data: made up");
    expect(countryImage(en, data, "GRC").alt).toMatch(/^Greece\. Mean temperature, .*Sample data/);
    expect(countryImage(en, data, "GRC").path).toBe("/og/country/grc.png?v=2000.01.01");
    expect(siteImage(en, data).path).toBe("/og/site.png?v=2000.01.01");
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
    expect(countryCard(en, era5, "GRC").label).toBe("ERA5 reanalysis mean temperature, 1959–2025");
    expect(countryCard(en, era5, "GRC").caption).toContain("ERA5 reanalysis");
    expect(countryCard(en, era5, "GRC").notice).toBe(
      "Contains modified Copernicus information. The Commission is not responsible. " +
        "doi:10.1002/qj.3803. Licence: MIT licence, as the rest of the repository.",
    );
  });
});

describe("the stripes", () => {
  const svg = stripesBandSvg({ first: 2000, last: 2003, values: [1, null, -1, 2] }, 0, 0, 400, 300);

  it("draws a stripe per year in the stripes' colours, hatched where none is shown", () => {
    const stripes = [...svg.matchAll(/data-year="(\d+)" x="(\d+)"[^>]*? fill="([^"]+)"/g)];
    expect(stripes.map((m) => [Number(m[1]), Number(m[2]), m[3]])).toEqual([
      [2000, 0, stripeColour(1)],
      [2001, 100, "url(#gap)"],
      [2002, 200, stripeColour(-1)],
      [2003, 300, stripeColour(2)],
    ]);
  });
});

describe("the home page's image", () => {
  const card = siteCard(en, data);
  const globe = card.graphic as GlobeGraphic;
  const file = data.map("temperature.mean")!;

  it("colours the globe with the night map's colours of the latest year, all the set's", () => {
    expect(globe).toMatchObject({ kind: "globe", year: file.last_year, of: "Mean temperature" });
    const stops = colourStops(scaleFor("temperature.mean", file.anomaly_unit, "anomaly"), true);
    const value = file.countries.GRC!.anomaly.at(-1)!;
    expect(globe.fills.GRC).toEqual({ colour: colourAt(stops, value), reanalysis: false });
    expect(globe.fills.TCD).toMatchObject({ reanalysis: true });
    expect(globe.legend.ticks).toEqual(["≤ −3", "0", "≥ +3"]);
    const svg = cardSvg(en, card, site, "x");
    expect(svg).toContain(`data-iso="GRC" d=`);
    expect(svg).toContain(`fill="${globe.fills.GRC!.colour}"`);
    // A country without a record is hatched, never given a colour.
    expect(svg).toMatch(/data-iso="BRA" d="[^"]+" fill="url\(#none\)"/);
  });

  it("names the year, the legend, the dots and the credits of what it draws", () => {
    const svg = cardSvg(en, card, site, "x");
    expect(svg).toContain(`>${file.last_year}</text>`);
    expect(svg).toContain("MEAN TEMPERATURE");
    expect(svg).toContain("Difference from the 1991–2020 normal (°C)");
    expect(svg).toContain("No records for this year");
    expect(svg).toContain("ERA5 reanalysis, a model, not stations");
    expect(card.notice).toContain("Country shapes: Natural Earth.");
    expect(siteImage(en, data).alt).toContain(
      `A globe coloured by each country's mean temperature in ${file.last_year}.`,
    );
  });

  it("says where the coloured values may not be used commercially", () => {
    const manifest = structuredClone(data.manifest);
    manifest.licences.push({
      id: "nc",
      name: "Non-commercial",
      url: "https://example.org/nc",
      conditions: "Not for commercial use.",
      commercial_use: false,
    });
    manifest.sources.find((s) => s.id === "sample")!.restricted_licences = ["nc"];
    manifest.files.find((f) => f.path === "map/temperature.mean.json")!.restricted = ["sample"];
    const restricted: DataSet = { ...data, manifest };
    expect(siteCard(en, restricted).commercialUse).toBe(false);
    expect(cardSvg(en, siteCard(en, restricted), site, "x")).toContain("Not for commercial use · ");
    expect(siteImage(en, restricted).alt).toContain("Not for commercial use.");
  });

  it("blends between the stops and keeps the end colours beyond them", () => {
    const stops: [number, string][] = [
      [-1, "#000000"],
      [1, "#ffffff"],
    ];
    expect([-9, -1, 0, 1, 9].map((v) => colourAt(stops, v))).toEqual([
      "#000000",
      "#000000",
      "#808080",
      "#ffffff",
      "#ffffff",
    ]);
  });

  it("turns the globe to its centre and leaves out the far side", () => {
    const projection = projectionOnto({ x: 100, y: 100, r: 50 });
    const [x, y] = projection([GLOBE_CENTRE.lon, GLOBE_CENTRE.lat])!;
    expect([x, y]).toEqual([100, 100]);
    // A square as GeoJSON has it, anticlockwise.
    const square = (lon: number) =>
      turned({
        type: "Polygon",
        coordinates: [
          [
            [lon, 0],
            [lon + 5, 0],
            [lon + 5, 5],
            [lon, 5],
            [lon, 0],
          ],
        ],
      });
    const path = geoPath(projection);
    expect(path.area(square(20))).toBeGreaterThan(0);
    // Turned the right way round, it is the small square, not the rest of the sphere.
    expect(path.area(square(20))).toBeLessThan(100);
    expect(path(square(-165))).toBeNull();
  });
});

describe("the night scene", () => {
  it("uses the night tokens of the site's styles", () => {
    const css = readFileSync(new URL("../src/styles/global.css", import.meta.url), "utf8");
    const night = (token: string) =>
      new RegExp(`--${token}: light-dark\\([^;]*?, (#\\w+)\\);`).exec(css)?.[1];
    expect(night("bg")).toBe(NIGHT.background);
    expect(night("text")).toBe(NIGHT.text);
    expect(night("muted")).toBe(NIGHT.muted);
    expect(night("accent")).toBe(NIGHT.accent);
    expect(css).toContain(`--space-centre: ${NIGHT.spaceCentre};`);
    expect(css).toContain(`--space-edge: ${NIGHT.spaceEdge};`);
    expect(css).toContain(`--sea: ${MAP_COLOURS.dark.sea};`);
    expect(css).toContain(`rgb(12 18 25 / ${NIGHT.panelOpacity})`);
    expect(css).toContain(`rgb(255 255 255 / ${NIGHT.lineOpacity})`);
    for (const image of [greece, siteCard(en, data)]) {
      expect(cardSvg(en, image, site, "x")).not.toContain("#f8f6f1");
    }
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
    const long = { ...greece, title: "South Georgia and the South Sandwich Islands" };
    const size = /font-size="([\d.]+)"[^>]*>South Georgia/.exec(cardSvg(en, long, site, "x"))![1];
    expect(Number(size)).toBeLessThan(96);
    expect(textWidth("Greece", 76, 800)).toBeGreaterThan(textWidth("Greece", 76, 400));
  });

  it("makes a 1200×630 PNG well inside the host's limit for a file", () => {
    for (const card of [greece, siteCard(en, data)]) {
      const png = svgToPng(cardSvg(en, card, site, "2000.01.01"));
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
      expect(png.length).toBeLessThan(500_000);
    }
  });
});
