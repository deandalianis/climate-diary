// The language of the page a script runs on, from the words the page carries
// (layouts/Base.astro; docs/design/translations.md, "In the browser").
import { kept } from "../fetched";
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

/**
 * Fetches the rest of the words, on a page that carries only the first of them; ask for
 * `pageLang()` again afterwards. A failed fetch throws, and the next call tries again.
 */
export async function moreWords(): Promise<void> {
  const { later, ...first } = words();
  if (!later) return;
  const more = await kept<LangParts>(later);
  parts = { ...first, ...more, messages: { ...first.messages, ...more.messages } };
  lang = null;
}

/** The names of the places the page carries, by code. */
export const pagePlaces = (): LangParts["places"] => words().places;
