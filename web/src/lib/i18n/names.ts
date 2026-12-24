// The grammatical forms of the names of places and measurements
// (docs/design/translations.md, "Names in sentences").
import type { Forms } from "./format";

export type Locale = "en" | "fr" | "el";

/** The languages, the default first. */
export const LOCALES = ["en", "fr", "el"] as const satisfies readonly Locale[];
export const DEFAULT_LOCALE: Locale = "en";

/** The name, and the name inside a sentence where it takes an article ("the world"). */
export type EnglishName = readonly [name: string, the?: string];

/** `none`: a name without an article (*Cuba*). */
export type FrenchArticle = "la" | "le" | "les" | "none";
/** The name, its article, and the forms the rules do not give. */
export type FrenchName = readonly [
  name: string,
  article: FrenchArticle,
  irregular?: { readonly the?: string; readonly of?: string; readonly in?: string },
];

/** Gender and number; `none`: a name without an article. */
export type GreekKind = "m" | "f" | "n" | "mp" | "fp" | "np" | "none";
/** The nominative, then the genitive and the accusative where they differ from it. */
export type GreekName = readonly [
  kind: GreekKind,
  name: string,
  genitive?: string | undefined,
  accusative?: string | undefined,
  /** The forms the rules do not give. */
  irregular?: {
    readonly the?: string;
    readonly of?: string;
    readonly acc?: string;
    readonly in?: string;
  },
];

export interface NameTypes {
  en: EnglishName;
  fr: FrenchName;
  el: GreekName;
}

function english([name, the = name]: EnglishName): Forms {
  return { name, the };
}

// Only vowels: the h of the names with an article is aspirated (*la Hongrie*).
const ELIDES = /^[aeiouàâéèêëîïôöûü]/i;

function french([name, article, irregular = {}]: FrenchName): Forms {
  const elided = ELIDES.test(name);
  const the = {
    la: elided ? `l’${name}` : `la ${name}`,
    le: elided ? `l’${name}` : `le ${name}`,
    les: `les ${name}`,
    none: name,
  }[article];
  const of = {
    la: `de ${the}`,
    le: elided ? `de ${the}` : `du ${name}`,
    les: `des ${name}`,
    none: elided ? `d’${name}` : `de ${name}`,
  }[article];
  const inside = {
    la: `en ${name}`,
    le: elided ? `en ${name}` : `au ${name}`,
    les: `aux ${name}`,
    none: `à ${name}`,
  }[article];
  return { name, the, of, in: inside, ...irregular, agree: article === "les" ? "p" : "s" };
}

const GREEK_ARTICLES = {
  m: { the: "ο", of: "του", acc: "τον", in: "στον" },
  f: { the: "η", of: "της", acc: "την", in: "στην" },
  n: { the: "το", of: "του", acc: "το", in: "στο" },
  mp: { the: "οι", of: "των", acc: "τους", in: "στους" },
  fp: { the: "οι", of: "των", acc: "τις", in: "στις" },
  np: { the: "τα", of: "των", acc: "τα", in: "στα" },
} as const;

// την and στην keep their ν before a vowel and before κ, π, τ, ξ, ψ and what sounds like them.
const KEEPS_N = /^(?:[αεηιουωκπτξψ]|μπ|ντ|γκ)/;
const bare = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function greek([kind, name, genitive = name, accusative, irregular]: GreekName): Forms {
  if (kind === "none") {
    return { name, the: name, of: name, acc: name, in: `σε ${name}`, agree: "s" };
  }
  const words = GREEK_ARTICLES[kind];
  // A masculine name loses its -ς: ο Καναδάς, τον Καναδά.
  const object = accusative ?? (kind === "m" ? name.replace(/ς$/, "") : name);
  const article = (word: string) =>
    kind === "f" && !KEEPS_N.test(bare(object)) ? word.replace(/ν$/, "") : word;
  return {
    name,
    the: `${words.the} ${name}`,
    of: `${words.of} ${genitive}`,
    acc: `${article(words.acc)} ${object}`,
    in: `${article(words.in)} ${object}`,
    ...irregular,
    agree: kind.endsWith("p") ? "p" : "s",
  };
}

/** The forms of a name in a language; `agree` is the number a verb takes: "s" or "p". */
export function formsOf<L extends Locale>(locale: L, name: NameTypes[L]): Forms {
  if (locale === "fr") return french(name as FrenchName);
  if (locale === "el") return greek(name as GreekName);
  return english(name as EnglishName);
}

/** The forms of a name no table has: the published English one, without an article. */
export function untranslated(locale: Locale, name: string): Forms {
  if (locale === "fr") return french([name, "none"]);
  if (locale === "el") return greek(["none", name]);
  return english([name]);
}

/**
 * The forms of a measurement: `name` starts with a capital as in a heading, the others as
 * inside a sentence, `low` being the name alone.
 */
export function headingForms(forms: Forms, name = forms.name): Forms {
  return { ...forms, name: name.charAt(0).toUpperCase() + name.slice(1), low: forms.name };
}
