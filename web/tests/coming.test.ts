import { rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { countryCharts } from "../src/lib/charts/page";
import { comingText, notYetPublished } from "../src/lib/coming";
import { countryPage } from "../src/lib/country";
import { openDataSet } from "../src/lib/data/load";
import { isEmissions } from "../src/lib/emissions";
import { sampleFiles, writeOutputSet } from "./helpers/output-set";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const made: string[] = [];
/** The sample without projection files, whatever the sample holds. */
function sampleWithoutProjections(): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(sampleFiles()).filter(([path]) => !path.startsWith("projections/")),
  );
}

function open(files: Record<string, unknown> = sampleWithoutProjections()) {
  const set = writeOutputSet({ files });
  made.push(set.dir);
  return openDataSet(set.dir);
}
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

type SeriesFile = {
  measurements: Record<
    string,
    {
      source: string;
      comparison?: object[];
      trends: object[];
      anomaly_smooth?: (number | null)[];
      smooth_line?: (number | null)[];
    }
  >;
};

/** The sample without a smoothed line, as in a set from before it was published. */
function withoutSmooth(files: Record<string, unknown>): Record<string, unknown> {
  for (const [path, file] of Object.entries(files)) {
    if (!path.startsWith("series/")) continue;
    const series = structuredClone(file) as SeriesFile;
    for (const entry of Object.values(series.measurements)) {
      delete entry.anomaly_smooth;
      delete entry.smooth_line;
    }
    files[path] = series;
  }
  return files;
}

/** The sample without any ERA5 trend, as in a set from before ERA5 trends were published. */
function withoutEra5Trends(): Record<string, unknown> {
  const files = sampleWithoutProjections();
  for (const [path, file] of Object.entries(files)) {
    if (!path.startsWith("series/")) continue;
    const series = structuredClone(file) as SeriesFile;
    for (const [id, entry] of Object.entries(series.measurements)) {
      // An ERA5 headline of an older release has no trends.
      if (entry.source === "cckp_era5") series.measurements[id] = { ...entry, trends: [] };
      else if (entry.comparison) {
        entry.comparison = entry.comparison.filter(
          (line) => (line as { source: string }).source !== "cckp_era5",
        );
        if (entry.comparison.length === 0) delete entry.comparison;
      }
    }
    files[path] = series;
  }
  return files;
}

/** The sample as a set from before CO2 emissions were published. */
function withoutEmissions(): Record<string, unknown> {
  const files = structuredClone(sampleFiles()) as Record<string, unknown>;
  for (const [path, file] of Object.entries(files)) {
    if (path.startsWith("map/co2.emissions.")) delete files[path];
    const lists: Record<string, unknown>[] =
      path === "measurements.json"
        ? [file as Record<string, unknown>]
        : path === "countries.json"
          ? Object.values(file as Record<string, SeriesFile>).map((c) => c.measurements)
          : path.startsWith("series/")
            ? [(file as SeriesFile).measurements]
            : [];
    for (const list of lists)
      for (const id of Object.keys(list)) if (isEmissions(id)) delete list[id];
  }
  // Its emissions are all this country has, and a set has no series file without a series.
  delete files["series/NIU.json"];
  return files;
}

describe("a set from before the CO2 emissions", () => {
  it("has its pages without them, and says they are to come", () => {
    const set = open(withoutEmissions());
    // The sample's manifest names every measurement of the script, whatever files are given.
    const measurements = set.manifest.measurements.filter((m) => !isEmissions(m.id));
    const manifest = { ...set.manifest, measurements } as typeof set.manifest;
    const data = { ...set, manifest };
    expect(notYetPublished(data).emissions).toBe(true);
    expect(notYetPublished(open(sampleFiles())).emissions).toBe(false);
    expect(Object.keys(data.measurements()).some(isEmissions)).toBe(false);
    expect(countryCharts(en, data, "GRC").map((g) => g.id)).not.toContain("emissions");
    const greece = countryPage(en, data, "GRC");
    expect(greece.hasData).toBe(true);
    expect(greece.latest.some((row) => isEmissions(row.id))).toBe(false);
    expect(countryPage(en, data, "NIU").hasSeries).toBe(false);
  });
});

describe("notYetPublished", () => {
  it("leaves ERA5 out where the set has ERA5 trends", () => {
    expect(notYetPublished(open())).toMatchObject({
      era5Trends: false,
      era5Lines: false,
      projections: true,
    });
  });

  it("names ERA5 where no series has ERA5 trends", () => {
    expect(notYetPublished(open(withoutEra5Trends()))).toMatchObject({
      era5Trends: true,
      era5Lines: true,
    });
  });

  it("tells whether any series carries a smoothed line", () => {
    const stripped = withoutSmooth(withoutEra5Trends());
    expect(notYetPublished(open(stripped)).smooth).toBe(true);
    const files = sampleWithoutProjections();
    const greece = structuredClone(files["series/GRC.json"]) as {
      measurements: Record<string, { anomaly: (number | null)[] } & Record<string, unknown>>;
    };
    const entry = greece.measurements["temperature.mean"]!;
    entry["anomaly_smooth"] = entry.anomaly;
    entry["smooth_line"] = entry.anomaly.map((value) => (value === null ? null : 1));
    expect(notYetPublished(open({ ...files, "series/GRC.json": greece })).smooth).toBe(false);
  });

  it("leaves the projections out once the set has a projection file", () => {
    const data = open();
    const manifest = {
      ...data.manifest,
      files: [
        ...data.manifest.files,
        { ...data.manifest.files[0]!, path: "projections/GRC.json" },
      ] as typeof data.manifest.files,
    };
    expect(notYetPublished({ ...data, manifest }).projections).toBe(false);
  });
});

describe("the further ERA5 series", () => {
  it("are missing where ERA5 is in the mean temperature only", () => {
    expect(notYetPublished(open()).era5More).toBe(false);
    const files = sampleWithoutProjections();
    const greece = structuredClone(files["series/GRC.json"]) as SeriesFile;
    delete greece.measurements["precipitation.total"]!.comparison;
    expect(notYetPublished(open({ ...files, "series/GRC.json": greece })).era5More).toBe(true);
  });
});

describe("comingText", () => {
  it("names everything a set from an older release lacks", () => {
    const text = comingText(en, {
      era5Trends: true,
      era5Lines: true,
      era5More: true,
      smooth: true,
      projections: true,
      emissions: true,
    });
    expect(text).toMatch(
      /^The pipeline already works out the trends of the ERA5 series, an ERA5 comparison line beside each station series, ERA5's maximum and minimum temperature, and its precipitation beside the stations', the smoothed line, temperature projections .* and each country's fossil CO2 emissions, but/,
    );
    expect(text).toContain("carry them yet");
    expect(text).toContain("no smoothed line and no ERA5 line beside the station series.");
  });

  it("names only the smoothed line where the set has the rest", () => {
    const text = comingText(en, {
      era5Trends: false,
      era5Lines: false,
      era5More: false,
      smooth: true,
      projections: false,
      emissions: false,
    });
    expect(text).toMatch(
      /^The pipeline already works out the smoothed line, but .* does not carry it yet\./,
    );
    expect(text).toContain("draw no smoothed line.");
    expect(text).not.toContain("projections");
  });

  it("names the ERA5 line as missing data, not as waiting on another", () => {
    const text = comingText(en, {
      era5Trends: false,
      era5Lines: true,
      era5More: false,
      smooth: false,
      projections: true,
      emissions: false,
    })!;
    expect(text).not.toContain("smoothed");
    expect(text).toMatch(
      /^The pipeline already works out an ERA5 comparison line beside each station series and temperature projections .* does not carry them yet\. Until it does, the country charts draw no ERA5 line beside the station series\./,
    );
  });

  it("names only the projections where the set has the rest", () => {
    const text = comingText(en, {
      era5Trends: false,
      era5Lines: false,
      era5More: false,
      smooth: false,
      projections: true,
      emissions: false,
    })!;
    expect(text).toMatch(
      /^The pipeline already works out temperature projections .* carry it yet\. Projections are/,
    );
    expect(text).not.toContain("Until it does");
  });

  it("speaks of the emissions in the plural where the set has the rest", () => {
    const text = comingText(en, {
      era5Trends: false,
      era5Lines: false,
      era5More: false,
      smooth: false,
      projections: false,
      emissions: true,
    });
    expect(text).toBe(
      "The pipeline already works out each country's fossil CO2 emissions, but the data this " +
        "site reads does not carry them yet.",
    );
  });

  it("is null where the set lacks nothing", () => {
    expect(
      comingText(en, {
        era5Trends: false,
        era5Lines: false,
        era5More: false,
        smooth: false,
        projections: false,
        emissions: false,
      }),
    ).toBeNull();
  });
});
