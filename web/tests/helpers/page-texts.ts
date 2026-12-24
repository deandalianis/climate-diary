// The words of a built page: its text and the attributes a reader meets, without what is
// marked as another language (docs/design/translations.md, "Tests").

const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
const SPOKEN = /\s(alt|title|aria-label|aria-description|placeholder|label)="([^"]*)"/g;

const decode = (text: string): string =>
  text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, "\u00a0")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/** What says a name of data or is hidden from everyone who reads by ear. */
const SKIPPED = /^(code|pre)$/;

/** Every text of a page in its own language, once. */
export function pageTexts(html: string): Set<string> {
  const page = /<html[^>]*\slang="(\w+)"/.exec(html)?.[1] ?? "";
  const texts = new Set<string>();
  const add = (text: string) => {
    const plain = decode(text);
    if (plain !== "") texts.add(plain);
  };
  const open: { tag: string; lang: string }[] = [];
  const clean = html.replace(
    /<!DOCTYPE[^>]*>|<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/g,
    "",
  );
  for (const [, text, close, tag, attributes] of clean.matchAll(
    /([^<]*)<(\/?)([a-zA-Z][\w-]*)((?:[^>"]|"[^"]*")*)>/g,
  )) {
    const lang = open.at(-1)?.lang ?? page;
    if (lang === page) add(text!);
    if (close) {
      const at = open.findLastIndex((element) => element.tag === tag);
      if (at >= 0) open.length = at;
      continue;
    }
    const own =
      /\slang="(\w+)"/.exec(attributes!)?.[1] ??
      (SKIPPED.test(tag!) || attributes!.includes(' aria-hidden="true"') ? "" : lang);
    if (own === page) {
      for (const [, , words] of attributes!.matchAll(SPOKEN)) add(words!);
      if (
        tag === "meta" &&
        /(?:name|property)="[\w:]*(?:description|title|alt)"/.test(attributes!)
      ) {
        add(/\scontent="([^"]*)"/.exec(attributes!)?.[1] ?? "");
      }
    }
    if (!VOID.test(tag!) && !attributes!.endsWith("/")) open.push({ tag: tag!, lang: own });
  }
  return texts;
}
