// The structured data of the pages (docs/design/structured-data.md).
import { describe, expect, it } from "vitest";
import { SAMPLE_DIR } from "../scripts/sample-set.mjs";
import { countryPage } from "../src/lib/country";
import { openDataSet, type DataSet } from "../src/lib/data/load";
import type { Manifest } from "../src/lib/data/schema";
import {
  breadcrumbLd,
  countryDatasetLd,
  countryLd,
  dataVersionLd,
  jsonLdText,
  websiteLd,
} from "../src/lib/jsonld";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const sample = openDataSet(SAMPLE_DIR);
const site = new URL("https://climatediary.org");
const release = "https://github.com/deandalianis/climate-diary/releases/download/data-2000.01.01/";

/** The sample set under a manifest as a real one would be: other sources, and tables. */
const SHARED = ["country-series", "country-series-restricted", "stations"];

/** `names` are the tables: by default those of releases with one table for every source. */
function released(restricted: boolean, names = SHARED): DataSet {
  const manifest = structuredClone(sample.manifest) as Manifest;
  for (const source of manifest.sources) {
    source.id = source.id.replace("sample", "station");
    source.citation = `Cite ${source.id}`;
  }
  manifest.licences.push({
    id: "nc",
    name: "Non-commercial",
    url: "https://example.org/nc",
    conditions: "Not for commercial use.",
    commercial_use: false,
  });
  for (const file of manifest.files) {
    const [head, ...rest] = file.sources.map((id) => id.replace("sample", "station"));
    file.sources = [head!, ...rest];
    if (restricted && file.path === "series/GRC.json") {
      file.restricted = ["station"];
      file.licences = ["mit", "nc"];
      file.commercial_use = false;
    }
  }
  const table = manifest.files[0]!;
  const tables = names.map((name) => {
    const held = name.endsWith("restricted");
    return {
      ...table,
      path: `tables/${name}.parquet`,
      licences: [held ? "nc" : "mit"] as typeof table.licences,
      restricted: held ? ["station"] : [],
      commercial_use: !held,
    };
  });
  manifest.files.push(...tables);
  return { ...sample, manifest };
}

const greece = (data: DataSet) => countryDatasetLd(en, data, site, countryPage(en, data, "GRC"))!;
const downloads = (object: Record<string, unknown>) =>
  (object["distribution"] as { contentUrl: string }[]).map((d) => d.contentUrl);

describe("a country's dataset", () => {
  it("says what the series is, where, when, under which terms and from what", () => {
    const object = greece(sample);
    expect(object).toMatchObject({
      "@type": "Dataset",
      url: "https://climatediary.org/country/grc/",
      name: "Greece: yearly climate records 1959–2025",
      temporalCoverage: "1959/2025",
      spatialCoverage: { "@type": "Place", name: "Greece" },
      license: "https://opensource.org/license/mit",
      creator: { "@type": "Organization", name: "Climate Diary" },
      version: "2000.01.01",
      dateModified: "2000-01-01",
    });
    const description = object["description"] as string;
    expect(description).toContain("0 °C or less, total precipitation");
    expect(description).toMatch(/Mean temperature warmed by about/);
    expect(description).toContain("made-up sample data");
    expect(description.length).toBeGreaterThan(50);
    expect(description.length).toBeLessThan(5000);
    const names = (object["isBasedOn"] as { name: string }[]).map((s) => s.name);
    // The series file's sources: not the projections, glaciers or the rain gauges a country is
    // compared by, which are in files of their own.
    const elsewhere = ["cckp_cmip6", "wgms_fog", "gpcc"];
    const used = sample.manifest.sources.filter((s) => !elsewhere.includes(s.id));
    expect(names).toEqual(used.map((s) => s.name));
    expect(object["variableMeasured"]).toContainEqual({
      "@type": "PropertyValue",
      name: "Mean temperature",
      unitText: "°C",
    });
  });

  it("names no download for the sample, which has no release", () => {
    expect(greece(sample)).not.toHaveProperty("distribution");
    expect(dataVersionLd(en, sample, site, "/data/")).not.toHaveProperty("distribution");
  });

  it("links the release assets that hold the country", () => {
    expect(downloads(greece(released(false)))).toEqual([
      `${release}country-series.parquet`,
      `${release}site-data.zip`,
    ]);
    const object = greece(released(true));
    expect(downloads(object)).toEqual([
      `${release}country-series-restricted.parquet`,
      `${release}country-series.parquet`,
      `${release}site-data-restricted.zip`,
    ]);
    expect(object["license"]).toEqual([
      "https://opensource.org/license/mit",
      "https://example.org/nc",
    ]);
    expect(object["description"]).toContain("may not be used commercially");
    expect(object["citation"]).toEqual([
      "Cite station",
      "Cite cckp_era5",
      "Cite gcb_fossil_co2",
      "Cite gwis_burned_area",
    ]);
  });

  it("links the country-series tables of the sources a series file holds", () => {
    const names = [
      "station-country-series",
      "station-country-series-restricted",
      "cckp_era5-country-series",
      "nsidc_sea_ice-country-series",
      "station-stations",
    ];
    expect(downloads(greece(released(false, names)))).toEqual([
      `${release}cckp_era5-country-series.parquet`,
      `${release}site-data.zip`,
      `${release}station-country-series.parquet`,
    ]);
    expect(downloads(greece(released(true, names)))).toEqual([
      `${release}cckp_era5-country-series.parquet`,
      `${release}site-data-restricted.zip`,
      `${release}station-country-series-restricted.parquet`,
      `${release}station-country-series.parquet`,
    ]);
  });

  it("says ERA5 reanalysis where the numbers are its", () => {
    const page = countryPage(en, sample, "GRC");
    const temperature = { ...page.temperature!, reanalysis: true };
    const object = countryDatasetLd(en, sample, site, { ...page, temperature })!;
    expect(object["description"]).toContain("From the ERA5 reanalysis: Mean temperature");
  });

  it("is left out where there is no series, which leaves the breadcrumb", () => {
    const page = countryPage(en, sample, "ATA");
    expect(countryDatasetLd(en, sample, site, page)).toBeNull();
    expect(countryLd(en, sample, site, page).map((o) => o["@type"])).toEqual(["BreadcrumbList"]);
  });

  it("names the emissions apart from the climate records", () => {
    const object = countryDatasetLd(en, sample, site, countryPage(en, sample, "GRC"))!;
    expect(object["description"]).toMatch(
      /: mean temperature, [^.]*days [^:]*, total precipitation\. /,
    );
    expect(object["description"]).toContain("Also its yearly fossil CO2 emissions.");
    expect(countryDatasetLd(en, sample, site, countryPage(en, sample, "NIU"))).toBeNull();
  });
});

describe("the data version's dataset", () => {
  it("covers the whole set and links every asset", () => {
    const object = dataVersionLd(en, released(true), site, "/data/");
    expect(object).toMatchObject({
      "@type": "Dataset",
      url: "https://climatediary.org/data/",
      temporalCoverage: "1950/2025",
      spatialCoverage: { name: "World" },
    });
    expect(downloads(object)).toEqual(
      [
        "manifest.json",
        "country-series-restricted.parquet",
        "country-series.parquet",
        "site-data-restricted.zip",
        "site-data.zip",
        "stations.parquet",
      ].map((name) => release + name),
    );
  });
});

describe("the other objects", () => {
  it("names the site and the way to a country", () => {
    expect(websiteLd(en, sample, site)).toMatchObject({
      "@type": "WebSite",
      name: "Climate Diary",
      url: "https://climatediary.org/",
    });
    expect(
      breadcrumbLd(en, site, { code: "GRC", name: en.place("GRC", "Greece") })["itemListElement"],
    ).toEqual([
      {
        "@type": "ListItem",
        position: 1,
        name: "Countries",
        item: "https://climatediary.org/countries/",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Greece",
        item: "https://climatediary.org/country/grc/",
      },
    ]);
  });

  it("cannot close its script element", () => {
    const text = jsonLdText({ name: "</script><script>alert(1)</script>" });
    expect(text).not.toContain("<");
    expect(JSON.parse(text)).toEqual({ name: "</script><script>alert(1)</script>" });
  });
});
