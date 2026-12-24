import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { mapCredits, SOURCE_CREDITS, SUPPLIER_CREDITS } from "../src/lib/credits";
import { shippedLibraries } from "../src/lib/software";
import { langOf } from "../src/lib/i18n/server";

const en = langOf("en");

const pipeline = fileURLToPath(new URL("../../pipeline/src/climate_diary/", import.meta.url));

describe("source credits on the About page", () => {
  it("cover every source the pipeline reads or publishes", () => {
    const adapters = readdirSync(join(pipeline, "sources"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
      .map((entry) => entry.name);
    const published = Object.keys(
      JSON.parse(readFileSync(join(pipeline, "publish", "sources.json"), "utf8")) as object,
    );
    const credited = SOURCE_CREDITS.map((source) => source.id);
    expect(credited).toEqual(expect.arrayContaining([...new Set([...adapters, ...published])]));
    expect(new Set(credited).size).toBe(credited.length);
  });

  it("link every set of terms the pipeline gives its files", () => {
    const licences = JSON.parse(
      readFileSync(join(pipeline, "publish", "licences.json"), "utf8"),
    ) as Record<string, { url: string }>;
    const links = [...SOURCE_CREDITS, ...SUPPLIER_CREDITS].flatMap((credit) =>
      credit.links.map((link) => link.href),
    );
    expect(links).toEqual(
      expect.arrayContaining(Object.values(licences).map((licence) => licence.url)),
    );
  });

  it("link the licence wherever the terms are CC BY 4.0", () => {
    const licensed = [...SOURCE_CREDITS, ...SUPPLIER_CREDITS].filter(({ terms, ...credit }) =>
      (typeof terms === "string"
        ? en.t(terms, { quote: ("quote" in credit && credit.quote) || "" })
        : (terms?.quote ?? "")
      ).includes("CC BY 4.0"),
    );
    expect(licensed.length).toBeGreaterThan(0);
    for (const credit of licensed) {
      expect(credit.links.map((link) => link.href)).toContain(
        "https://creativecommons.org/licenses/by/4.0/",
      );
    }
  });
});

describe("libraries shipped to the browser", () => {
  let root: string | undefined;
  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  function project(dependencies: Record<string, string> | undefined): string {
    root = mkdtempSync(join(tmpdir(), "cd-software-"));
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "web", dependencies }));
    return root;
  }

  function install(dir: string, name: string, files: Record<string, string>): void {
    const folder = join(dir, "node_modules", ...name.split("/"));
    mkdirSync(folder, { recursive: true });
    for (const [file, text] of Object.entries(files)) writeFileSync(join(folder, file), text);
  }

  it("are none when the project has no runtime dependencies", () => {
    expect(shippedLibraries(project(undefined))).toEqual([]);
  });

  it("carry each one's version, licence and licence text, by name", () => {
    const dir = project({ zeta: "1.0.0", "@scope/alpha": "2.0.0" });
    install(dir, "zeta", {
      "package.json": JSON.stringify({ version: "1.0.0", license: "MIT" }),
      LICENSE: "Copyright Zeta",
    });
    install(dir, "@scope/alpha", {
      "package.json": JSON.stringify({ version: "2.0.0", license: "BSD-3-Clause" }),
      "LICENSE.txt": "Copyright Alpha",
    });
    expect(shippedLibraries(dir)).toEqual([
      { name: "@scope/alpha", version: "2.0.0", licence: "BSD-3-Clause", text: "Copyright Alpha" },
      { name: "zeta", version: "1.0.0", licence: "MIT", text: "Copyright Zeta" },
    ]);
  });

  it("include what those libraries depend on, once each, without type packages", () => {
    const dir = project({ map: "1.0.0" });
    const mit = (extra: object = {}) =>
      JSON.stringify({ version: "1.0.0", license: "MIT", ...extra });
    install(dir, "map", {
      "package.json": mit({ dependencies: { tiles: "1.0.0", "@types/shapes": "1.0.0" } }),
      LICENSE: "Copyright Map",
    });
    install(dir, "tiles", {
      "package.json": mit({ dependencies: { map: "1.0.0" } }),
      LICENSE: "Copyright Tiles",
    });
    expect(shippedLibraries(dir).map((library) => library.name)).toEqual(["map", "tiles"]);
  });

  it("find a dependency installed inside the library that asks for it", () => {
    const dir = project({ outer: "1.0.0" });
    install(dir, "outer", {
      "package.json": JSON.stringify({
        version: "1.0.0",
        license: "MIT",
        dependencies: { inner: "2" },
      }),
      LICENSE: "Copyright Outer",
    });
    install(join(dir, "node_modules", "outer"), "inner", {
      "package.json": JSON.stringify({ version: "2.0.0", license: "ISC" }),
      LICENSE: "Copyright Inner",
    });
    expect(shippedLibraries(dir)[0]).toMatchObject({ name: "inner", version: "2.0.0" });
  });

  it("take the licence section of the readme where there is no licence file", () => {
    const dir = project({ old: "1.0.0" });
    install(dir, "old", {
      "package.json": JSON.stringify({ version: "1.0.0", license: "MIT" }),
      "README.md": "# old\n\n## License (MIT)\n\nCopyright (c) Old\n\n## Other\n\nNot this.\n",
    });
    expect(shippedLibraries(dir)[0]?.text).toBe("Copyright (c) Old");
  });

  it("stop the build when a licence text cannot be shown", () => {
    const dir = project({ bare: "1.0.0" });
    install(dir, "bare", { "package.json": JSON.stringify({ version: "1.0.0", license: "MIT" }) });
    expect(() => shippedLibraries(dir)).toThrow(/bare/);
  });
});

describe("the home map's credits line", () => {
  const released = [
    {
      id: "cckp_era5",
      credit:
        "Contains modified Copernicus Climate Change Service information 2026. Neither the European Commission nor ECMWF is responsible for any use.",
    },
    { id: "ghcnm", credit: "NOAA National Centers for Environmental Information (NCEI)." },
    { id: "gsoy", credit: "NOAA National Centers for Environmental Information (NCEI)." },
    { id: "naturalearth", credit: "Made with Natural Earth." },
    { id: "noaa_gml", credit: "NOAA Global Monitoring Laboratory, Boulder, Colorado, USA." },
    { id: "nsidc_sea_ice", credit: "National Snow and Ice Data Center (NSIDC)." },
  ];

  it("names each source once, keeping the Copernicus notice word for word", () => {
    expect(mapCredits(en, released, false)).toBe(
      [
        "NOAA NCEI",
        "Contains modified Copernicus Climate Change Service information 2026 (ERA5 through the World Bank)",
        "NOAA GML and Scripps",
        "NSIDC",
        "Made with Natural Earth",
      ].join(" · "),
    );
  });

  it("keeps a whole credit it has no short name for, or that lacks the notice", () => {
    expect(
      mapCredits(
        en,
        [
          { id: "cckp_era5", credit: "ERA5 from ECMWF." },
          { id: "new_source", credit: "A new source." },
        ],
        false,
      ),
    ).toBe("ERA5 from ECMWF · A new source · Made with Natural Earth");
  });

  it("keeps the sample set's own words, and credits the boundaries every set draws", () => {
    const sample = "Sample data made up by a formula; these are not climate records";
    expect(
      mapCredits(
        en,
        [
          { id: "sample", credit: sample },
          { id: "cckp_era5", credit: sample },
        ],
        true,
      ),
    ).toBe(`${sample} · Made with Natural Earth`);
  });
});
