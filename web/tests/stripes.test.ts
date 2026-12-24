// The warming stripes (docs/design/warming-stripes.md, "Tests").
import { rmSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { parseHTML } from "linkedom";
import { afterAll, describe, expect, it } from "vitest";
import { openDataSet } from "../src/lib/data/load";
import {
  MAP_COLOURS,
  PALETTES,
  STRIPE_RAMP,
  STRIPE_SPREAD,
  stripeColour,
} from "../src/lib/map/colour";
import type { Manifest } from "../src/lib/data/schema";
import {
  commercialUseOf,
  embedSnippet,
  restrictionsOf,
  stripesPage,
} from "../src/lib/stripes/model";
import { spansText } from "../src/lib/years";
import { stripesPng } from "../src/lib/stripes/png";
import { HEIGHT, stripeEdges, stripesSvg, WIDTH } from "../src/lib/stripes/svg";
import { sampleFiles, writeOutputSet } from "./helpers/output-set";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const sample = sampleFiles();
const set = writeOutputSet({ files: sample });
afterAll(() => rmSync(set.dir, { recursive: true, force: true }));
const data = openDataSet(set.dir);

function greece() {
  const result = stripesPage(en, data, "GRC");
  if (!result || !("stripes" in result)) throw new Error("no stripes for Greece");
  return result.stripes;
}

/** The sample set with a change to Greece's mean temperature series. */
function changed(change: (entry: Record<string, unknown>) => void) {
  const files = sampleFiles();
  change((files["series/GRC.json"].measurements as Record<string, never>)["temperature.mean"]!);
  const other = writeOutputSet({ files });
  const result = openDataSet(other.dir);
  const page = stripesPage(en, result, "GRC");
  rmSync(other.dir, { recursive: true, force: true });
  return page;
}

/** The pixels and text chunks of an 8-bit RGB PNG without filtering. */
function readPng(bytes: Uint8Array) {
  const buffer = Buffer.from(bytes);
  expect([...buffer.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks: { type: string; data: Buffer }[] = [];
  for (let at = 8; at < buffer.length;) {
    const length = buffer.readUInt32BE(at);
    chunks.push({
      type: buffer.toString("latin1", at + 4, at + 8),
      data: buffer.subarray(at + 8, at + 8 + length),
    });
    at += 12 + length;
  }
  const header = chunks.find((c) => c.type === "IHDR")!.data;
  const width = header.readUInt32BE(0);
  const height = header.readUInt32BE(4);
  const raw = inflateSync(
    Buffer.concat(chunks.filter((c) => c.type === "IDAT").map((c) => c.data)),
  );
  expect(raw.length).toBe(height * (1 + width * 3));
  const pixel = (x: number, y: number) => {
    const at = y * (1 + width * 3) + 1 + x * 3;
    return `#${raw.subarray(at, at + 3).toString("hex")}`;
  };
  const texts = Object.fromEntries(
    chunks
      .filter((c) => c.type === "iTXt")
      .map((c) => {
        const end = c.data.indexOf(0);
        // keyword, 0, compression flag and method, empty language and translation
        return [c.data.toString("latin1", 0, end), c.data.toString("utf8", end + 5)];
      }),
  );
  return { width, height, pixel, texts, types: chunks.map((c) => c.type) };
}

describe("the stripe colours", () => {
  it("is the nine inner stops of the map's temperature ramp, and reaches 2 °C", () => {
    expect(STRIPE_RAMP).toEqual(PALETTES.warmer.light.slice(1, -1));
    // ColorBrewer's nine-step RdBu, which the redesign leaves as it was.
    expect([STRIPE_RAMP[0], STRIPE_RAMP[4], STRIPE_RAMP[8]]).toEqual([
      "#2166ac",
      "#f7f7f7",
      "#b2182b",
    ]);
    expect(STRIPE_RAMP).toHaveLength(9);
    expect(STRIPE_SPREAD).toBe(2);
  });

  it("is fixed: the baseline in the middle, a step every quarter of the reach", () => {
    expect(stripeColour(0)).toBe(STRIPE_RAMP[4]);
    expect(stripeColour(STRIPE_SPREAD / 4)).toBe(STRIPE_RAMP[5]);
    expect(stripeColour(-STRIPE_SPREAD / 2)).toBe(STRIPE_RAMP[2]);
    // Halfway between two steps, each channel is halfway: #f7f7f7 and #fddbc7.
    expect(stripeColour(STRIPE_SPREAD / 8)).toBe("#fae9df");
  });

  it("holds the end colour beyond the reach", () => {
    expect(stripeColour(STRIPE_SPREAD)).toBe(STRIPE_RAMP[8]);
    expect(stripeColour(40)).toBe(STRIPE_RAMP[8]);
    expect(stripeColour(-40)).toBe(STRIPE_RAMP[0]);
  });
});

describe("the stripes of a country", () => {
  it("covers the first to the last year with an anomaly, with gaps between", () => {
    const stripes = greece();
    expect(stripes.place.name).toBe("Greece");
    expect([stripes.first, stripes.last]).toEqual([1959, 2025]);
    expect(stripes.values).toHaveLength(67);
    expect(stripes.values[0]).toBe(-0.72);
    expect(stripes.gaps).toEqual([{ first: 1983, last: 1985 }]);
    expect(stripes.gapYears).toBe(3);
    expect(stripes.gapReasons).toEqual(["too few stations"]);
    expect(stripes.commercialUse).toBe(true);
  });

  it("keeps the years at the end that fail the rule, as gaps", () => {
    const page = changed((entry) => {
      const last = (entry["value"] as unknown[]).length - 1;
      (entry["value"] as unknown[])[last] = null;
      (entry["anomaly"] as unknown[])[last] = null;
      (entry["reason"] as unknown[])[last] = "too few stations";
    });
    if (!page || !("stripes" in page)) throw new Error("no stripes");
    expect(page.stripes.last).toBe(2025);
    expect(page.stripes.gaps.at(-1)).toEqual({ first: 2025, last: 2025 });
  });

  it("draws a source's own series, such as ERA5, which gives no stations or reasons", () => {
    const page = changed((entry) => {
      entry["source"] = "cckp_era5";
      for (const key of ["reason", "stations", "boxes", "comparison"]) delete entry[key];
      entry["uncertainty"] = (entry["value"] as unknown[]).map(() => null);
    });
    if (!page || !("stripes" in page)) throw new Error("no stripes");
    expect(page.stripes.source).toContain("ERA5 reanalysis");
    expect(page.stripes.gapReasons).toEqual([]);
    expect(page.stripes.values[0]).toBe(-0.72);
  });

  it("is missing, with the reason, for a series without anomalies", () => {
    const page = changed((entry) => {
      entry["anomaly_unit"] = null;
    });
    expect(page).toEqual({ missing: expect.stringContaining("no anomalies") });
  });

  it("is left out where the set shows no mean temperature series", () => {
    expect(stripesPage(en, data, "ATA")).toBeNull();
    expect(stripesPage(en, data, "WLD")).toBeNull();
  });

  it("writes years as ranges", () => {
    expect(
      spansText(en, [
        { first: 1983, last: 1985 },
        { first: 1990, last: 1990 },
      ]),
    ).toBe("1983–1985 and 1990");
    expect(
      spansText(en, [
        { first: 1901, last: 1901 },
        { first: 1903, last: 1903 },
        { first: 1905, last: 1906 },
      ]),
    ).toBe("1901, 1903 and 1905–1906");
  });
});

describe("the SVG", () => {
  it("fills the width with equal stripes, without seams", () => {
    const edges = stripeEdges(67);
    expect(edges).toHaveLength(68);
    expect([edges[0], edges.at(-1)]).toEqual([0, WIDTH]);
    for (let i = 1; i < edges.length; i++) {
      expect(edges[i]! - edges[i - 1]!).toBeGreaterThanOrEqual(Math.floor(WIDTH / 67));
      expect(edges[i]! - edges[i - 1]!).toBeLessThanOrEqual(Math.ceil(WIDTH / 67));
    }
  });

  it("draws a rectangle per year, hatching the years without a value", () => {
    const svg = stripesSvg(en, greece());
    const { document } = parseHTML(`<!doctype html><body>${svg}</body>`);
    const stripes = [...document.querySelectorAll("rect[data-year]")];
    expect(stripes).toHaveLength(67);
    expect(stripes[0]!.getAttribute("fill")).toBe(stripeColour(-0.72));
    const gaps = stripes.filter((r) => r.getAttribute("fill") === "url(#gap)");
    expect(gaps.map((r) => r.getAttribute("data-year"))).toEqual(["1983", "1984", "1985"]);
    expect(svg).toContain(MAP_COLOURS.light.hatchLine);
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).not.toMatch(/\sstyle=|<style/);
  });

  it("carries the years, baseline, source and credit with it", () => {
    const svg = stripesSvg(en, greece());
    expect(svg).toContain("<title>Warming stripes of Greece, 1959–2025</title>");
    expect(svg).toMatch(/<desc>[^<]*1991–2020/);
    expect(svg).toMatch(/<desc>[^<]*Sample data/);
    expect(svg).toMatch(/<desc>[^<]*Ed Hawkins \(University of Reading\)/);
    expect(svg).toMatch(/<desc>[^<]*showyourstripes\.info/);
  });

  it("escapes names", () => {
    const name = 'A & <B> "C"';
    const svg = stripesSvg(en, { ...greece(), place: { name, the: name } });
    expect(svg).toContain("A &amp; &lt;B&gt; &quot;C&quot;");
    expect(svg).not.toContain("<B>");
  });
});

describe("the PNG", () => {
  const stripes = greece();
  const png = readPng(stripesPng(en, stripes));

  it("is the size of the SVG, with each year's colour", () => {
    expect([png.width, png.height]).toEqual([WIDTH, HEIGHT]);
    const edges = stripeEdges(stripes.values.length);
    stripes.values.forEach((value, i) => {
      if (value === null) return;
      for (const x of [edges[i]!, edges[i + 1]! - 1]) {
        expect(png.pixel(x, 0)).toBe(stripeColour(value));
        expect(png.pixel(x, HEIGHT - 1)).toBe(stripeColour(value));
      }
    });
  });

  it("hatches a gap with the map's two tones", () => {
    const edges = stripeEdges(stripes.values.length);
    const i = 1984 - stripes.first;
    const seen = new Set<string>();
    for (let x = edges[i]!; x < edges[i + 1]!; x++)
      for (let y = 0; y < 40; y++) seen.add(png.pixel(x, y));
    expect([...seen].sort()).toEqual(
      [MAP_COLOURS.light.hatchBase, MAP_COLOURS.light.hatchLine].sort(),
    );
  });

  it("carries the same words as the SVG", () => {
    expect(png.texts["Title"]).toBe("Warming stripes of Greece, 1959–2025");
    expect(png.texts["Description"]).toContain("1991–2020");
    expect(png.texts["Description"]).toContain("Ed Hawkins (University of Reading)");
    expect(png.types.at(-1)).toBe("IEND");
  });

  it("gives the same bytes every time", () => {
    expect(Buffer.from(stripesPng(en, stripes))).toEqual(Buffer.from(stripesPng(en, stripes)));
  });
});

describe("the embed snippet", () => {
  const snippet = embedSnippet(en, greece(), new URL("https://example.test/"));

  it("shows the PNG, linking back to the page", () => {
    const { document } = parseHTML(`<!doctype html><body>${snippet}</body>`);
    const image = document.querySelector("img")!;
    expect(image.getAttribute("src")).toBe("https://example.test/stripes/grc.png");
    expect(image.getAttribute("alt")).toBe("Warming stripes of Greece");
    expect(image.closest("a")!.getAttribute("href")).toBe("https://example.test/country/grc/");
  });

  it("credits the data source, Climate Diary and Ed Hawkins", () => {
    expect(snippet).toContain("Data: Sample data, made up for development and tests");
    expect(snippet).toContain('href="https://showyourstripes.info/"');
    expect(snippet).toContain("Professor Ed Hawkins (University of Reading)");
    expect(snippet).toContain("Climate Diary");
    expect(snippet).not.toMatch(/\sstyle=|<script/);
  });

  it("names no year, which the picture it points at would outgrow", () => {
    expect(snippet).not.toContain("2025");
    expect(snippet).not.toContain("1959");
  });
});

describe("commercial use", () => {
  const licence = (id: string, commercial: boolean) => ({ id, commercial_use: commercial });
  const manifest = (restricted: string[]) =>
    ({
      licences: [licence("open", true), licence("closed", false)],
      sources: [{ id: "a", licences: ["open"], restricted_licences: ["closed"] }],
      files: [{ path: "series/GRC.json", restricted }],
    }) as unknown as Manifest;

  it("follows the licences of the series' own source", () => {
    expect(commercialUseOf(manifest([]), "series/GRC.json", "a")).toBe(true);
    expect(commercialUseOf(manifest(["a"]), "series/GRC.json", "a")).toBe(false);
    // Another source's restricted values in the same file do not restrict this one.
    expect(commercialUseOf(manifest(["b"]), "series/GRC.json", "a")).toBe(true);
  });

  it("is said in the files and the snippet where it is forbidden", () => {
    const stripes = { ...greece(), commercialUse: false };
    expect(stripesSvg(en, stripes)).toContain("Not for commercial use");
    expect(embedSnippet(en, stripes, new URL("https://example.test/"))).toContain(
      '<a href="https://example.test/data/">Not for commercial use</a>',
    );
    expect(stripesSvg(en, greece())).not.toContain("commercial");
  });
});

describe("restricted series", () => {
  const ecad = {
    id: "ecad",
    name: "ECA&D data policy",
    url: "https://www.ecad.eu/policy.pdf",
    commercial_use: false,
    conditions: "For non-commercial research and education only. Acknowledge ECA&D.",
  };
  const manifest = (restricted: string[]) =>
    ({
      licences: [ecad],
      sources: [{ id: "a", licences: [], restricted_licences: ["ecad"] }],
      files: [{ path: "series/GRC.json", restricted }],
    }) as unknown as Manifest;

  it("takes the supplier terms only where the file holds restricted values of the source", () => {
    expect(restrictionsOf(manifest(["a"]), "series/GRC.json", "a")).toEqual([ecad]);
    expect(restrictionsOf(manifest([]), "series/GRC.json", "a")).toEqual([]);
    expect(restrictionsOf(manifest(["b"]), "series/GRC.json", "a")).toEqual([]);
  });

  const stripes = { ...greece(), commercialUse: false, restrictions: [ecad] };

  it("states the supplier terms inside both files", () => {
    const words = "ECA&D data policy: For non-commercial research and education only.";
    expect(stripesSvg(en, stripes)).toContain(words.replaceAll("&", "&amp;"));
    expect(readPng(stripesPng(en, stripes)).texts["Description"]).toContain(words);
  });

  it("states them in the snippet, with a link to the terms", () => {
    const snippet = embedSnippet(en, stripes, new URL("https://example.test/"));
    const { document } = parseHTML(`<!doctype html><body>${snippet}</body>`);
    const caption = document.querySelector("figcaption")!;
    expect(caption.textContent).toContain("Acknowledge ECA&D.");
    expect(caption.querySelector(`a[href="${ecad.url}"]`)!.textContent).toBe(ecad.name);
  });
});

describe("the credits that travel with a picture", () => {
  const eccc = {
    id: "eccc",
    name: "ECCC end-use licence",
    url: "https://example.test/eccc",
    commercial_use: true,
    conditions: "Allowed with the credit: Data Source: Environment and Climate Change Canada.",
  };
  const stripes = {
    ...greece(),
    credit: "NOAA National Centers for Environmental Information (NCEI)",
    licences: [eccc],
  };
  const site = new URL("https://example.test/");
  const caption = (s: typeof stripes) =>
    parseHTML(`<!doctype html><body>${embedSnippet(en, s, site)}</body>`).document.querySelector(
      "figcaption",
    )!;

  it("takes the source's own credit and licences from the manifest", () => {
    expect(greece().credit).toContain("Sample data made up by a formula");
    expect(greece().licences.map((l) => l.id)).toEqual(["mit"]);
  });

  it("puts the source's credit and every licence's conditions in both files", () => {
    for (const words of [
      stripesSvg(en, stripes),
      readPng(stripesPng(en, stripes)).texts["Description"]!,
    ]) {
      expect(words).toContain("NOAA National Centers for Environmental Information (NCEI)");
      expect(words).toContain("Data Source: Environment and Climate Change Canada");
    }
  });

  it("puts the credit in the snippet, with links to the licences and supplier credits", () => {
    const found = caption(stripes);
    expect(found.textContent).toContain("NOAA National Centers for Environmental Information");
    expect(found.querySelector(`a[href="${eccc.url}"]`)!.textContent).toBe(eccc.name);
    expect(found.querySelector('a[href="https://example.test/about/#suppliers"]')).toBeTruthy();
  });

  it("words Canada's credit out in its snippet", () => {
    expect(caption({ ...stripes, code: "CAN" }).textContent).toContain(
      "Data Source: Environment and Climate Change Canada",
    );
    expect(caption(stripes).textContent).not.toContain("Data Source:");
  });
});
