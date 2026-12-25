// The messages and names of every language (docs/design/translations.md, "Tests").
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseMessage, type Node } from "../src/lib/i18n/format";
import { LOCALES, type Locale } from "../src/lib/i18n/names";
import { langOf, LATER_NAMESPACES } from "../src/lib/i18n/server";
import type { NameTable, TableTexts } from "../src/lib/i18n/server";
import el from "../src/messages/el";
import elColumns from "../src/messages/el/columns";
import elNames from "../src/messages/el/names";
import en from "../src/messages/en";
import enColumns from "../src/messages/en/columns";
import fr from "../src/messages/fr";
import frColumns from "../src/messages/fr/columns";
import frNames from "../src/messages/fr/names";

const web = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(join(web, path), "utf8");
const json = (path: string): unknown => JSON.parse(read(path));

type Texts = Readonly<Record<string, Readonly<Record<string, string>>>>;
const MESSAGES: Record<Locale, Texts> = { en, fr, el };
const NAMES = { fr: frNames as NameTable<"fr">, el: elNames as NameTable<"el"> };
const COLUMNS: Record<"fr" | "el", TableTexts> = { fr: frColumns, el: elColumns };
const TRANSLATED = ["fr", "el"] as const;

/** The messages that are the same as in English: names, and words French shares. */
const SAME: Record<(typeof TRANSLATED)[number], string[]> = {
  fr: [
    "charts.columnStations",
    "compare.groupContinents",
    "compared.ofEra5",
    "compared.ofGpcc",
    "contact.title",
    "contact.message",
    "country.tileEra5",
    "country.barProjections",
    "country.columnSource",
    "country.sourcesTitle",
    "data.publishedAt",
    "data.columnFormat",
    "data.columnLicences",
    "data.columnType",
    "data.unitStations",
    "data.unitFraction",
    "data.sourcesTitle",
    "data.licence",
    "data.licencesTitle",
    "fires.axis",
    "fires.yearArea",
    "glacier.front",
    "glacier.sourceHeading",
    "glacier.heading",
    "glacier.glacier",
    "map.projection",
    "map.globe",
    "map.licences",
    "map.pause",
    "map.supportStations",
    "privacy.analyticsTitle",
    "shell.menu",
    "shell.contact",
    "sources.gcb",
    "stations.station",
  ],
  el: [
    "compared.ofEra5",
    "compared.ofGpcc",
    "country.tileEra5",
    "data.publishedAt",
    "data.sizeKB",
    "data.sizeMB",
    "data.sizeGB",
    "data.jsonFile",
    "privacy.analyticsTitle",
    "sources.gcb",
  ],
};

/** Every message of a language, by `namespace.key`. */
const flat = (texts: Texts): Map<string, string> =>
  new Map(
    Object.entries(texts).flatMap(([namespace, messages]) =>
      Object.entries(messages).map(([key, text]) => [`${namespace}.${key}`, text] as const),
    ),
  );
const ENGLISH = flat(en);

interface Shape {
  params: Set<string>;
  tags: string[];
  plurals: Set<string>[];
}

/** The parameters and tags of a message, and the forms each of its plurals has. */
function shapeOf(nodes: Node[], shape: Shape = { params: new Set(), tags: [], plurals: [] }) {
  for (const node of nodes) {
    if (typeof node === "string") continue;
    if (node.kind === "tag") {
      shape.tags.push(node.name);
      shapeOf(node.children, shape);
      continue;
    }
    shape.params.add(node.name);
    if (node.kind === "plural" || node.kind === "select") {
      if (node.kind === "plural") shape.plurals.push(new Set(Object.keys(node.options)));
      for (const option of Object.values(node.options)) shapeOf(option, shape);
    }
  }
  return shape;
}

/** Every file under a folder of `web/`. */
const filesUnder = (dir: string, end: RegExp): string[] =>
  readdirSync(join(web, dir), { recursive: true, encoding: "utf8" })
    .map((path) => `${dir}/${path.replaceAll("\\", "/")}`)
    .filter((path) => end.test(path));

describe("the messages", () => {
  it.each(TRANSLATED)("has every key in %s, and no other", (locale) => {
    expect([...flat(MESSAGES[locale]).keys()].sort()).toEqual([...ENGLISH.keys()].sort());
  });

  it.each(LOCALES)("parses, none of them empty, in %s", (locale) => {
    for (const [key, text] of flat(MESSAGES[locale])) {
      expect(text.trim(), key).toBe(text);
      expect(text, key).not.toBe("");
      expect(() => parseMessage(text), key).not.toThrow();
    }
  });

  it.each(TRANSLATED)("asks in %s for what the English gives, with the same links", (locale) => {
    for (const [key, text] of flat(MESSAGES[locale])) {
      const english = shapeOf(parseMessage(ENGLISH.get(key)!));
      const own = shapeOf(parseMessage(text));
      // `firstNumber`: the number of a written `first`, given beside it for the plural.
      const written = [...own.params].filter((name) => !/Number$/.test(name));
      expect(written.sort(), key).toEqual([...english.params].sort());
      expect([...new Set(own.tags)].sort(), key).toEqual([...new Set(english.tags)].sort());
    }
  });

  it.each(LOCALES)("has every plural form of %s", (locale) => {
    const needed = new Intl.PluralRules(locale)
      .resolvedOptions()
      // French has `many` for whole millions, which nothing here counts.
      .pluralCategories.filter((category) => category !== "many");
    for (const [key, text] of flat(MESSAGES[locale])) {
      for (const forms of shapeOf(parseMessage(text)).plurals) {
        // `=1`, or only `=0`, beside `other`: a sentence for one case, no word to agree.
        const cases = [...forms].some((form) => form.startsWith("="));
        const missing = needed.filter(
          (form) => !forms.has(form) && !(form === "one" && cases && !forms.has("one")),
        );
        expect(missing, key).toEqual([]);
      }
    }
  });

  it.each(TRANSLATED)("says nothing in %s as the English does", (locale) => {
    const same = [...flat(MESSAGES[locale])]
      .filter(([key, text]) => text === ENGLISH.get(key))
      // Without the names of parameters and tags, is there a word left?
      .filter(([, text]) => /\p{L}{2}/u.test(text.replace(/\{\w+(:\w+)?\}|<[^>]+>/g, "")))
      .map(([key]) => key);
    expect(same.filter((key) => !SAME[locale].includes(key))).toEqual([]);
  });

  it("uses every message, and none that does not exist", () => {
    const code = [...filesUnder("src", /\.(ts|astro)$/)]
      .filter((path) => !path.startsWith("src/messages/"))
      .map(read)
      .join("\n");
    // Keys put together from an ID, by their start.
    const made = [...code.matchAll(/`(\w+)\.(\w*)\$\{/g)].map(([, ns, key]) => `${ns}.${key}`);
    const unused = [...ENGLISH.keys()].filter(
      (key) =>
        !new RegExp(`["'\`]${key.replace(".", "\\.")}["'\`]`).test(code) &&
        !made.some((start) => key.startsWith(start)),
    );
    expect(unused).toEqual([]);
  });
});

describe("the punctuation", () => {
  const NARROW = "\u202f";
  const HARD = "\u00a0";

  it("follows French usage", () => {
    for (const [key, text] of flat(fr)) {
      // Tags and what is between braces are not text.
      const words = text.replace(/<code>.*?<\/code>|<[^>]+>/g, "");
      expect(words, key).not.toMatch(/'/);
      expect(words, key).not.toMatch(new RegExp(`[^${NARROW}][;!?]|[^${NARROW}{\\d(]%`));
      expect(words, key).not.toMatch(new RegExp(`[^${HARD}\\s\\w}]: |\\w: | :`));
      expect(words, key).not.toMatch(new RegExp(`«[^${HARD}]|[^${HARD}]»`));
    }
  });

  it("follows Greek usage", () => {
    for (const [key, text] of flat(el)) {
      expect(text, key).not.toMatch(/'/);
      expect(text, key).not.toMatch(/ [%;»]| ·(?! )|« /);
      // ";" ends a question.
      expect(text, key).not.toMatch(/;\s+[α-ωά-ώ]/);
      // A Latin letter inside a Greek word looks right and is not.
      expect(text, key).not.toMatch(/[A-Za-z][Ͱ-Ͽ]|[Ͱ-Ͽ][A-Za-z]/);
    }
  });
});

describe("the names and words of the data", () => {
  interface Registry {
    name: string;
    unit: string;
    anomaly_unit?: string | null;
  }
  const pipeline = "../pipeline/src/climate_diary";
  const registry = json(`${pipeline}/measurements.json`) as Record<string, Registry>;
  const sampled = json("sample-data/measurements.json") as Record<string, Registry>;

  /** The countries of the map, the regions, and the areas the pipeline names itself. */
  const places = new Set([
    ...filesUnder("public/boundaries", /\.geojson$/).flatMap((path) =>
      (json(path) as { features: { properties: { iso3: string } }[] }).features.flatMap(
        ({ properties }) => properties.iso3,
      ),
    ),
    ...Object.values(
      json(`${pipeline}/regions.json`) as Record<"continents" | "regions", Record<string, unknown>>,
    ).flatMap((areas) => Object.keys(areas).filter((code) => /^X/.test(code))),
    "WLD",
    "XAR",
    "XAN",
  ]);

  it("finds the places of the map and the regions", () => {
    expect(places.size).toBeGreaterThan(270);
  });

  it.each(TRANSLATED)("names every place in %s, each differently", (locale) => {
    const names = NAMES[locale].places;
    expect([...places].filter((code) => !names[code])).toEqual([]);
    const all = Object.keys(names).map((code) => langOf(locale).place(code, undefined).name);
    expect(all.filter((name, i) => all.indexOf(name) !== i)).toEqual([]);
  });

  it.each(TRANSLATED)("names every measurement and unit in %s", (locale) => {
    const { measurements, units } = NAMES[locale];
    expect(Object.keys(registry).filter((id) => !measurements[id])).toEqual([]);
    const published = [...Object.values(registry), ...Object.values(sampled)].flatMap((m) =>
      [m.unit, m.anomaly_unit ?? []].flat(),
    );
    expect([...new Set(published)].filter((unit) => units[unit] === undefined)).toEqual([]);
    for (const [unit, words] of Object.entries(units)) {
      expect(() => parseMessage(words), unit).not.toThrow();
    }
  });

  it.each(TRANSLATED)("gives every reason of the pipeline in %s", (locale) => {
    const l = langOf(locale);
    const { reasons, reasonPatterns } = NAMES[locale];
    // The pipeline's constants, by the files that write them.
    const code = ["aggregate/series.py", "aggregate/world.py", "trends/series.py"]
      .concat(["sources/cckp_cmip6/run.py", "sources/cckp_cmip6/levels/run.py"])
      .map((path) => read(`${pipeline}/${path}`))
      .join("\n");
    const written = [...code.matchAll(/^([A-Z][A-Z_]+) = f?"([a-z][^"]* [^"]*)"$/gm)]
      // Why a station takes no part, which the pipeline counts and does not publish.
      .filter(([, name]) => !["FEWER_YEARS", "ALL_ZERO", "NOT_CONNECTED"].includes(name!))
      // Numbers and periods the pipeline fills in.
      .map(([, , text]) => text!.replace(/\{CCKP_BASELINE\[\d\]\}/g, "1995"))
      .map((text) => text.replace(/\{\w+\}/g, "30"));
    expect(written.length).toBeGreaterThan(12);
    for (const reason of [
      ...written,
      "under 70 % of the years shown",
      "fewer than 20 shown years",
    ]) {
      const known =
        reasons[reason] !== undefined ||
        reasonPatterns.some(([pattern]) => new RegExp(`^${pattern}$`, "u").test(reason));
      expect(known, reason).toBe(true);
      expect(l.reason(reason)).not.toBe(reason);
      expect(l.reason(reason)).not.toContain("$");
    }
  });

  it.each(TRANSLATED)("describes every table and column of the downloads in %s", (locale) => {
    const { tables } = json("../pipeline/schema/tables.json") as {
      tables: { name: string; columns: { name: string }[] }[];
    };
    const own = COLUMNS[locale];
    const wanted = [
      ...tables.map((t) => [t.name, t.columns.map((c) => c.name)] as const),
      ...Object.entries(enColumns).map(([name, t]) => [name, Object.keys(t.columns)] as const),
    ];
    expect(Object.keys(own).sort()).toEqual(wanted.map(([name]) => name).sort());
    for (const [name, columns] of wanted) {
      expect(Object.keys(own[name]!.columns).sort(), name).toEqual([...columns].sort());
    }
  });
});

describe("the words a page carries for its scripts", () => {
  const resolved = (from: string, to: string): string | null => {
    const path = join(dirname(from), to);
    return (
      [path, `${path}.ts`, `${path}.astro`, join(path, "index.ts")].find(
        (at) => /\.(ts|astro)$/.test(at) && existsSync(at),
      ) ?? null
    );
  };
  /** What a source imports for use, `import type` aside. */
  const importsOf = (path: string, source: string): string[] =>
    [
      ...source.matchAll(
        /(?:^|\n)\s*(?:import|export)\s(?!type\b)[^;]*?from\s+"(\.[^"]+)"|import\("(\.[^"]+)"\)/g,
      ),
    ]
      .map(([, still, late]) => resolved(path, (still ?? late)!))
      .filter((at) => at !== null);
  const reach = (starts: string[], of: (path: string) => string[]): Set<string> => {
    const seen = new Set<string>();
    const walk = (path: string) => {
      if (seen.has(path)) return;
      seen.add(path);
      of(path).forEach(walk);
    };
    starts.forEach(walk);
    return seen;
  };
  const SCRIPTS = /<script(?![^>]*is:inline)[^>]*>([\s\S]*?)<\/script>/g;

  // Texts a shared module has for the build, or for another page's scripts.
  const ELSEWHERE: Record<string, RegExp> = {
    "src/lib/paths.ts": /./,
    "src/lib/fires.ts": /./,
    "src/lib/charts/groups.ts": /^fires$/,
  };
  const ALLOWED: Record<string, string[]> = {
    // The years of a period, without its texts.
    "src/pages/[...lang]/[lifetime].astro": ["reference"],
  };

  const pages = filesUnder("src/pages/[...lang]", /\.astro$/);
  it.each(pages)("has every one on %s", (page) => {
    const parts = reach([join(web, page)], (path) =>
      path.endsWith(".astro")
        ? importsOf(path, readFileSync(path, "utf8").replace(SCRIPTS, "")).filter((at) =>
            at.endsWith(".astro"),
          )
        : [],
    );
    const scripts = [...parts].flatMap((part) =>
      [...readFileSync(part, "utf8").matchAll(SCRIPTS)].flatMap(([, body]) =>
        importsOf(part, body!),
      ),
    );
    const modules = reach(scripts, (path) => importsOf(path, readFileSync(path, "utf8")));
    const needed = new Set<string>();
    for (const module of modules) {
      const name = relative(web, module).replaceAll("\\", "/");
      const keys = readFileSync(module, "utf8").matchAll(/["`](\w+)\.(\w*)(["`]|\$\{)/g);
      for (const [, namespace, key, end] of keys) {
        const known =
          end === "${" ? en[namespace as keyof typeof en] : ENGLISH.has(`${namespace}.${key}`);
        if (known && !ELSEWHERE[name]?.test(namespace!)) needed.add(namespace!);
      }
    }
    const carried = /namespaces:\s*\[([^\]]*)\]/.exec(read(page))?.[1] ?? "";
    // Those a page fetches, which `moreWords()` brings before the texts are used.
    const later: string[] = /later: true/.test(read(page)) ? [...LATER_NAMESPACES] : [];
    const missing = [...needed].filter(
      (namespace) =>
        namespace !== "common" &&
        !later.includes(namespace) &&
        !carried.includes(`"${namespace}"`) &&
        !ALLOWED[page]?.includes(namespace),
    );
    expect(missing).toEqual([]);
  });
});
