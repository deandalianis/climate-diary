// Page titles, descriptions, sitemap and robots (docs/design/seo.md).
import { describe, expect, it } from "vitest";
import { SAMPLE_DIR } from "../scripts/sample-set.mjs";
import { countryPage, trendSummary, type SeriesEntry } from "../src/lib/country";
import { openDataSet } from "../src/lib/data/load";
import {
  countriesMeta,
  countryMeta,
  dataChangedOn,
  dataMeta,
  homeMeta,
  robotsTxt,
  sitemapXml,
} from "../src/lib/seo";

const data = openDataSet(SAMPLE_DIR);
const measurement = data.measurements()["temperature.mean"]!;
const greece = data.series("GRC")!.measurements["temperature.mean"] as SeriesEntry;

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
const summary = (trends: Trend[]) => trendSummary({ ...greece, trends }, measurement);

describe("trendSummary", () => {
  it("gives the pipeline's rate with its sign and period", () => {
    expect(summary([trend("since_1971", 0.346, 0.282, 0.41)])).toBe(
      "+0.35 °C per decade since 1971",
    );
    expect(summary([trend("since_1971", -0.2, -0.3, -0.1)])).toBe("−0.20 °C per decade since 1971");
  });

  it("claims no rate when the interval includes zero", () => {
    expect(summary([trend("since_1971", 0.05, -0.02, 0.11)])).toBe("no clear trend since 1971");
  });

  it("falls back to the record's trend, with its years", () => {
    expect(summary([trend("record", 0.199, 0.136, 0.261), trend("since_1971", null)])).toBe(
      "+0.20 °C per decade from 1924 to 2025",
    );
  });

  it("keeps a small rate from rounding to zero", () => {
    expect(summary([trend("since_1971", 0.004, 0.002, 0.006)])).toBe(
      "+0.004 °C per decade since 1971",
    );
  });

  it("is null without a trend", () => {
    expect(summary([trend("record", null), trend("since_1971", null)])).toBeNull();
    expect(summary([])).toBeNull();
  });
});

describe("page metadata", () => {
  it("writes a country's title and description from its data", () => {
    const meta = countryMeta(countryPage(data, "GRC"));
    expect(meta.title).toMatch(
      /^Greece: mean temperature \d{4}–2025, \+\d\.\d\d °C per decade since 1971$/,
    );
    expect(meta.description).toMatch(/^Greece, \d{4}–2025: Mean temperature warmed by about/);
  });

  it("says ERA5 reanalysis with every number taken from it", () => {
    const page = countryPage(data, "GRC");
    const temperature = { ...page.temperature!, reanalysis: true };
    const meta = countryMeta({ ...page, temperature });
    expect(meta.title).toMatch(/^Greece: ERA5 reanalysis mean temperature \d{4}–2025, \+/);
    // Early enough that a cut-off snippet keeps it.
    expect(meta.description).toMatch(/^Greece, ERA5 reanalysis, \d{4}–2025: Mean temperature/);
    expect(countryMeta(page).title).not.toContain("ERA5");
  });

  it("does not say the same years twice", () => {
    const page = countryPage(data, "GRC");
    const temperature = {
      ...page.temperature!,
      years: { first: 1945, last: 2011 },
      summary: "no clear trend from 1945 to 2011",
    };
    expect(countryMeta({ ...page, temperature }).title).toBe(
      "Greece: mean temperature 1945–2011, no clear trend",
    );
  });

  it("says when a country has no series", () => {
    const meta = countryMeta(countryPage(data, "ATA"));
    expect(meta.title).toBe("Antarctica: no climate series yet");
    expect(meta.description).toContain("Antarctica");
  });

  it("counts what the set holds for the other pages", () => {
    expect(homeMeta(data).title).toMatch(/^World climate map \d{4}–2025$/);
    expect(homeMeta(data).description).toContain("mean temperature and 1 more measurement");
    expect(countriesMeta(data).description).toContain("Pages for 5 countries and 1 region");
    expect(dataMeta(data).title).toBe("Data version 2000.01.01: sources and downloads");
    expect(dataMeta(data).description).toContain("3 sources and their licences");
  });
});

describe("sitemap and robots", () => {
  it("date the pages by the data version", () => {
    expect(dataChangedOn("2026.12.02")).toBe("2026-12-02");
    expect(dataChangedOn("2026.12.02.3")).toBe("2026-12-02");
    expect(() => dataChangedOn("latest")).toThrow();
  });

  it("list absolute addresses on the site", () => {
    const xml = sitemapXml(["/", "/country/grc/"], new URL("https://example.test"), "2026-12-02");
    expect(xml).toContain(
      "<url><loc>https://example.test/country/grc/</loc><lastmod>2026-12-02</lastmod></url>",
    );
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });

  it("let robots in and point to the sitemap", () => {
    expect(robotsTxt(new URL("https://example.test"))).toBe(
      "User-agent: *\nAllow: /\n\nSitemap: https://example.test/sitemap.xml\n",
    );
  });
});
