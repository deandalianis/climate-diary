// The languages with all their messages, for the build only: a browser reads the part its
// page carries (client.ts).
import { createHash } from "node:crypto";
import type { DataSet } from "../data/load";
import { laterWordsPath } from "../paths";
import el from "../../messages/el";
import elColumns from "../../messages/el/columns";
import elNames from "../../messages/el/names";
import en from "../../messages/en";
import enColumns from "../../messages/en/columns";
import enNames from "../../messages/en/names";
import fr from "../../messages/fr";
import frColumns from "../../messages/fr/columns";
import frNames from "../../messages/fr/names";
import {
  createLang,
  DEFAULT_LOCALE,
  splitPath,
  type DataWords,
  type Lang,
  type LangParts,
  type Locale,
  type Messages,
  type Namespace,
} from "./lang";
import { formsOf, headingForms, type NameTypes } from "./names";

/** The messages of a language other than English: the same keys. */
export type Translation = {
  [N in keyof Messages]: Readonly<Record<keyof Messages[N], string>>;
};

/** The names of a language, by code and by measurement ID, and the data set's other words. */
export interface NameTable<L extends Locale> extends DataWords {
  places: Readonly<Record<string, NameTypes[L]>>;
  /** As inside a sentence, without a capital. */
  measurements: Readonly<Record<string, NameTypes[L]>>;
}

function language<L extends Locale>(
  locale: L,
  messages: Translation,
  { places, measurements, units, reasons, reasonPatterns }: NameTable<L>,
): LangParts {
  const forms = (names: Readonly<Record<string, NameTypes[L]>>) =>
    Object.entries(names).map(([id, name]) => [id, formsOf(locale, name)] as const);
  return {
    locale,
    messages,
    places: Object.fromEntries(forms(places)),
    measurements: Object.fromEntries(
      forms(measurements).map(([id, form]) => [id, headingForms(form)]),
    ),
    data: { units, reasons, reasonPatterns },
  };
}

const PARTS: Record<Locale, LangParts> = {
  en: language("en", en, enNames),
  fr: language("fr", fr, frNames),
  el: language("el", el, elNames),
};

const LANGS = new Map(
  Object.values(PARTS).map((parts) => [parts.locale, createLang(parts)] as const),
);

/** What the tables of the downloads hold, by table and column; column names are not words. */
export type TableTexts = Readonly<
  Record<
    string,
    {
      readonly title: string;
      readonly rows: string;
      readonly columns: Readonly<Record<string, string>>;
    }
  >
>;
const TABLES: Record<Locale, TableTexts> = { en: enColumns, fr: frColumns, el: elColumns };

/** A table's texts in a language, by its name: English ones are the pipeline's own. */
export const tableTexts = (l: Lang, name: string): TableTexts[string] | undefined =>
  TABLES[l.locale][name];

/** The languages the site is built in. */
export const SITE_LOCALES = [...LANGS.keys()];

export function langOf(locale: Locale): Lang {
  const lang = LANGS.get(locale);
  if (!lang) throw new Error(`The site has no ${locale}`);
  return lang;
}

/** The language of the page being built, from its address. */
export function pageLang(astro: { url: URL }): Lang {
  return langOf(splitPath(astro.url.pathname).locale);
}

/** The paths of a route under `[...lang]`: each of these in every language. */
export function inEveryLanguage<P extends Record<string, string>, Q = object>(
  paths: readonly { params: P; props?: Q }[],
) {
  return SITE_LOCALES.flatMap((locale) =>
    paths.map(({ params, props }) => ({
      params: { ...params, lang: locale === DEFAULT_LOCALE ? undefined : locale },
      props: (props ?? {}) as Q,
    })),
  );
}

/** The words a page's scripts need: namespaces, and names by code and measurement ID. */
export interface ScriptWords {
  namespaces?: readonly Namespace[];
  places?: readonly string[];
  /** Forms of a place the scripts write by themselves, besides those in the messages. */
  placeForms?: readonly string[];
  measurements?: readonly string[];
  /** The rest is fetched when a script needs it (`laterWords`), so the page stays light. */
  later?: boolean;
}

/** The forms of names that messages ask for: `{place:In}` asks for `in`. */
function formsIn(messages: readonly Readonly<Record<string, string>>[]): Set<string> {
  const texts = messages.flatMap((texts) => Object.values(texts)).join("\n");
  return new Set(
    [...texts.matchAll(/\{\w+:(\w)(\w*)/g)].map(([, start, rest]) => start!.toLowerCase() + rest),
  );
}

/** What the scripts of a country page say once the reader redraws it or lists its stations. */
export const LATER_NAMESPACES = [
  "charts",
  "country",
  "reference",
  "sources",
  "stations",
] as const satisfies readonly Namespace[];

/** The words that country pages fetch, and their address, which changes with them. */
export function laterWords(l: Lang, data: DataSet): { path: string; body: string } {
  const body = scriptWords(l, data, {
    namespaces: LATER_NAMESPACES,
    measurements: Object.keys(data.measurements()),
  });
  const hash = createHash("sha256").update(body).digest("hex").slice(0, 8);
  return { path: laterWordsPath(data.manifest.data_version, l.locale, hash), body };
}

/** What a page carries for its scripts (client.ts), as JSON inside a data block. */
export function scriptWords(l: Lang, data: DataSet, words: ScriptWords): string {
  const { messages, data: dataWords } = PARTS[l.locale];
  const { namespaces = [], places = [], placeForms = [], measurements = [], later } = words;
  const names = data.countries();
  const published = data.measurements();
  const kept = new Set([...formsIn(namespaces.map((n) => messages[n]!)), ...placeForms]);
  const parts: LangParts = {
    locale: l.locale,
    messages: Object.fromEntries(namespaces.map((n) => [n, messages[n]!])),
    places: Object.fromEntries(
      places.map((code) => {
        const forms = l.place(code, names[code]?.name);
        const used = Object.entries(forms).filter(([form]) => kept.has(form));
        return [code, { ...Object.fromEntries(used), name: forms.name }];
      }),
    ),
    measurements: Object.fromEntries(
      measurements.map((id) => [id, l.measurement(id, published[id]?.name)]),
    ),
    data: later ? { units: {}, reasons: {}, reasonPatterns: [] } : dataWords,
    ...(later && { later: laterWords(l, data).path }),
  };
  // Nothing in it may close the block.
  return JSON.stringify(parts).replaceAll("<", "\\u003c");
}
