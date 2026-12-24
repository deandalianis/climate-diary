// The language of the page a script runs on, from the words the page carries
// (layouts/Base.astro; docs/design/translations.md, "In the browser").
import { createLang, type Lang, type LangParts } from "./lang";

let parts: LangParts | null = null;
let lang: Lang | null = null;

function words(): LangParts {
  if (!parts) {
    const block = document.getElementById("words");
    if (!block) throw new Error("The page carries no words for its scripts");
    parts = JSON.parse(block.textContent ?? "") as LangParts;
  }
  return parts;
}

export function pageLang(): Lang {
  lang ??= createLang(words());
  return lang;
}

/** The names of the places the page carries, by code. */
export const pagePlaces = (): LangParts["places"] => words().places;
