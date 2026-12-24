// The language of a page (docs/design/translations.md): its messages, names, numbers and
// sorting in one object, which every function that writes words takes as its first argument.
// Free of the messages themselves, so a browser gets only those its page carries.
import type messages from "../../messages/en";
import { formatMessage, type Forms, type Params, type Raw, type TagWriter } from "./format";
import { DEFAULT_LOCALE, headingForms, untranslated, type Locale } from "./names";

export { DEFAULT_LOCALE, LOCALES, type Locale } from "./names";
export type { Forms, Raw } from "./format";

export type Messages = typeof messages;
export type Namespace = keyof Messages;
export type MessageKey = {
  [N in Namespace]: `${N}.${keyof Messages[N] & string}`;
}[Namespace];

/** The words a data set gives in English: by the published text. */
export interface DataWords {
  /** Messages: `{n, plural, …}` where the unit is a word. */
  units: Readonly<Record<string, string>>;
  /** Why a value is not shown. */
  reasons: Readonly<Record<string, string>>;
  /** Reasons with something in them that varies: a pattern and its replacement. */
  reasonPatterns: readonly (readonly [pattern: string, replacement: string])[];
}

/** What a language is made of: what a page carries for its scripts, too. */
export interface LangParts {
  locale: Locale;
  messages: Partial<Record<Namespace, Readonly<Record<string, string>>>>;
  /** Forms by code and by measurement ID. */
  places: Readonly<Record<string, Forms>>;
  measurements: Readonly<Record<string, Forms>>;
  data: DataWords;
  /** Where the rest of the words is, on a page that carries only the first of them. */
  later?: string;
}

/** Attributes of the element a message's tag becomes; `a2` is a second `<a>`. */
export type Tags = Readonly<Record<string, Readonly<Record<string, string>>>>;

/** Text and attribute values escaped for HTML. */
export function escapeHtml(text: string | number): string {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Words that are English on every page, marked so where the page is not. */
export function quoted(l: Lang, text: string): Raw {
  const html = escapeHtml(text);
  return { html: l.english ? `<span lang="${l.english}">${html}</span>` : html };
}

/** The languages by their own names, and in the code the switch shows. */
export const LANGUAGES: Record<Locale, { code: string; name: string }> = {
  en: { code: "EN", name: "English" },
  fr: { code: "FR", name: "Français" },
  el: { code: "ΕΛ", name: "Ελληνικά" },
};

interface Signs {
  decimal: string;
  thousands: string;
  /** Between a number and "%". */
  percent: string;
  colon: string;
  /** Between the parts of a list whose words may hold commas; ";" asks a question in Greek. */
  semicolon: string;
}
const SIGNS: Record<Locale, Signs> = {
  en: { decimal: ".", thousands: ",", percent: " ", colon: ": ", semicolon: "; " },
  fr: {
    decimal: ",",
    thousands: "\u202f",
    percent: "\u202f",
    colon: "\u00a0: ",
    semicolon: "\u202f; ",
  },
  el: { decimal: ",", thousands: ".", percent: "", colon: ": ", semicolon: "· " },
};

export interface Lang {
  readonly locale: Locale;
  /** The language for `Intl`: British English for its day before the month. */
  readonly tag: string;
  /** The `lang` of an element with English words in it: none on an English page. */
  readonly english: "en" | undefined;
  /** A message as text. */
  t: (key: MessageKey, params?: Params) => string;
  /** A message as HTML, its tags with their attributes and everything else escaped. */
  html: (key: MessageKey, params?: Params, tags?: Tags) => string;
  /** A number written with a decimal point, as the language writes it. */
  decimal: (text: string) => string;
  /** A whole number with its thousands apart. */
  count: (n: number) => string;
  /**
   * A place by its code; `published` is what the data set calls it, or undefined where the
   * page carries the names of all its places.
   */
  place: (code: string, published: string | undefined) => Forms;
  measurement: (id: string, published: string | undefined) => Forms;
  /** A unit, in the number that suits `amount`, which is rounded as it is shown. */
  unit: (published: string, amount?: number) => string;
  /** A written number and its unit: "0.5 °C", "104 % of normal". */
  amount: (number: string, unit: string) => string;
  reason: (published: string) => string;
  /** The order of two names. */
  compare: (a: string, b: string) => number;
  /** A day (`2026-12-24`) in words. */
  day: (iso: string) => string;
  /** Words in a row: "a, b and c". */
  list: (words: readonly string[]) => string;
  /** What stands between a name and what is said of it, and between long parts of a list. */
  readonly colon: string;
  readonly semicolon: string;
  /** The address of a page in this language, from its English one. */
  path: (path: string) => string;
}

/** Names and texts of the data set that a language has no words for, said once each. */
const missing = new Set<string>();
function warn(locale: Locale, what: string): void {
  const line = `No ${locale} translation of ${what}`;
  if (locale === DEFAULT_LOCALE || missing.has(line)) return;
  missing.add(line);
  console.warn(line);
}

export function createLang({ locale, messages, places, measurements, data }: LangParts): Lang {
  const tag = locale === "en" ? "en-GB" : locale;
  const plural = new Intl.PluralRules(tag);
  const collator = new Intl.Collator(tag, { numeric: true });
  const { decimal: point, thousands, percent, colon, semicolon } = SIGNS[locale];
  const count = (n: number) =>
    String(n)
      .replace("-", "−")
      .replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
  const formatter = { plural, count };

  // A message joins a number and a unit with a space, whatever the unit is.
  const spaced = (text: string) => text.replace(/(\d) %/g, `$1${percent}%`);

  const message = (key: MessageKey): string => {
    const dot = key.indexOf(".");
    const text = messages[key.slice(0, dot) as Namespace]?.[key.slice(dot + 1)];
    if (text === undefined) throw new Error(`The page has no message ${key} in ${locale}`);
    return text;
  };

  return {
    locale,
    tag,
    english: locale === "en" ? undefined : "en",
    t: (key, params = {}) => spaced(formatMessage(message(key), params, formatter)),
    html(key, params = {}, tags = {}) {
      const element: TagWriter = (name, inner) => {
        const kind = name.replace(/\d+$/, "");
        const attributes = Object.entries(tags[name] ?? {})
          .map(([attribute, value]) => ` ${attribute}="${escapeHtml(value)}"`)
          .join("");
        if (kind === "a" && !attributes) throw new Error(`<${name}> of ${key} links nowhere`);
        return `<${kind}${attributes}>${inner}</${kind}>`;
      };
      return spaced(formatMessage(message(key), params, formatter, element, escapeHtml));
    },
    decimal: (text) => text.replace(".", point),
    count,
    place(code, published) {
      const forms = places[code];
      if (forms) return forms;
      warn(locale, `the place ${code}`);
      return untranslated(locale, published ?? code);
    },
    measurement(id, published) {
      const forms = measurements[id];
      if (forms) return forms;
      warn(locale, `the measurement ${id}`);
      const name = published ?? id;
      const low = untranslated(locale, name.charAt(0).toLowerCase() + name.slice(1));
      return headingForms(low, name);
    },
    unit(published, amount = 2) {
      const words = data.units[published];
      if (words === undefined) {
        warn(locale, `the unit "${published}"`);
        return published;
      }
      return formatMessage(words, { n: Math.abs(amount) }, formatter);
    },
    amount: (number, unit) => spaced(`${number} ${unit}`),
    reason(published) {
      const words = data.reasons[published];
      if (words !== undefined) return words;
      for (const [pattern, replacement] of data.reasonPatterns) {
        const whole = new RegExp(`^${pattern}$`, "u");
        if (whole.test(published)) return published.replace(whole, replacement);
      }
      warn(locale, `the reason "${published}"`);
      return published;
    },
    compare: (a, b) => collator.compare(a, b),
    day(iso) {
      const text = new Intl.DateTimeFormat(tag, {
        dateStyle: "long",
        timeZone: "UTC",
      }).format(new Date(`${iso}T00:00:00Z`));
      // French says "1er janvier", which the formatter does not.
      return locale === "fr" ? text.replace(/^1 /, "1er ") : text;
    },
    list: (words) => new Intl.ListFormat(tag, { type: "conjunction" }).format(words),
    colon,
    semicolon,
    path: (path) => localePath(locale, path),
  };
}

/** The address of a page in a language: `/data/` → `/fr/data/`. */
export function localePath(locale: Locale, path: string): string {
  return locale === DEFAULT_LOCALE ? path : `/${locale}${path}`;
}

/** The language of an address and the address without it: `/fr/data/` → `fr`, `/data/`. */
export function splitPath(pathname: string): { locale: Locale; path: string } {
  const match = /^\/(fr|el)(\/.*)?$/.exec(pathname);
  return match
    ? { locale: match[1] as Locale, path: match[2] ?? "/" }
    : { locale: DEFAULT_LOCALE, path: pathname };
}
