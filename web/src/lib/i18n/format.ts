// Formats a message (docs/design/translations.md, "Messages"): the part of ICU MessageFormat
// the site needs, and tags for the markup in a sentence. Pure, for the build and the browser.

/** The grammatical forms of a name; which there are depends on the language (names.ts). */
export type Forms = Readonly<Record<string, string>> & { readonly name: string };

/** HTML that is ready, for a message written as HTML only. */
export interface Raw {
  readonly html: string;
}

const isRaw = (param: Param): param is Raw => typeof param === "object" && !("name" in param);

export type Param = string | number | Forms | Raw;
export type Params = Readonly<Record<string, Param>>;

export type Node =
  | string
  /** `{name}` or `{place:of}`. */
  | { kind: "param"; name: string; form: string | null }
  /** `#` in a plural: its number. */
  | { kind: "number"; name: string }
  /** With a `form`, the choice is by that form of a name: `{name:agree, select, …}`. */
  | {
      kind: "plural" | "select";
      name: string;
      form: string | null;
      options: Record<string, Node[]>;
    }
  | { kind: "tag"; name: string; children: Node[] };

const NAME = /[A-Za-z][A-Za-z0-9]*/y;
const OPTION = /=\d+|[A-Za-z_][A-Za-z0-9_]*/y;

/** The parts of a message; throws on one that is malformed. */
export function parseMessage(text: string): Node[] {
  let at = 0;
  const fail = (why: string): never => {
    throw new Error(`${why} at ${at} of the message "${text}"`);
  };
  const take = (pattern: RegExp): string => {
    pattern.lastIndex = at;
    const match = pattern.exec(text);
    if (!match) return fail("A name is missing");
    at += match[0].length;
    return match[0];
  };
  const space = () => {
    while (text[at] === " " || text[at] === "\n") at++;
  };
  const expect = (char: string) => {
    if (text[at] !== char) fail(`"${char}" is missing`);
    at++;
  };

  const braces = (): Node => {
    at++;
    const name = take(NAME);
    let form: string | null = null;
    if (text[at] === ":") {
      at++;
      form = take(NAME);
    }
    if (text[at] === "}") {
      at++;
      return { kind: "param", name, form };
    }
    expect(",");
    space();
    const kind = take(NAME);
    if (kind !== "plural" && kind !== "select") return fail(`"${kind}" is no kind of choice`);
    expect(",");
    space();
    const options: Record<string, Node[]> = {};
    while (text[at] !== "}") {
      const option = take(OPTION);
      if (Object.hasOwn(options, option)) fail(`"${option}" is there twice`);
      space();
      expect("{");
      options[option] = nodes(kind === "plural" ? name : null, null);
      expect("}");
      space();
    }
    at++;
    if (!options["other"]) fail(`{${name}} has no "other"`);
    return { kind, name, form, options };
  };

  const nodes = (plural: string | null, tag: string | null): Node[] => {
    const found: Node[] = [];
    let plain = "";
    const flush = () => {
      if (plain) found.push(plain);
      plain = "";
    };
    while (at < text.length) {
      const char = text[at]!;
      if (char === "}") break;
      if (char === "{") {
        flush();
        found.push(braces());
      } else if (char === "#" && plural) {
        flush();
        at++;
        found.push({ kind: "number", name: plural });
      } else if (char === "<" && /^<\/?[a-z]/.test(text.slice(at, at + 3))) {
        if (text[at + 1] === "/") break;
        flush();
        at++;
        const name = take(NAME);
        expect(">");
        const children = nodes(plural, name);
        if (!text.startsWith(`</${name}>`, at)) fail(`<${name}> is not closed`);
        at += name.length + 3;
        found.push({ kind: "tag", name, children });
      } else {
        plain += char;
        at++;
      }
    }
    flush();
    if (tag === null && text[at] === "<") fail("A tag closes that was not opened");
    return found;
  };

  const all = nodes(null, null);
  if (at < text.length) fail(`"${text[at]}" closes nothing`);
  return all;
}

const parsed = new Map<string, Node[]>();
function partsOf(text: string): Node[] {
  let parts = parsed.get(text);
  if (!parts) {
    parts = parseMessage(text);
    parsed.set(text, parts);
  }
  return parts;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What a placeholder shows: a form is written `of`, or `Of` to start a sentence. */
function shown(param: Param, form: string | null): string {
  if (typeof param !== "object") {
    if (form) throw new Error(`"${param}" is no name, so it has no form "${form}"`);
    return String(param);
  }
  if (isRaw(param)) throw new Error("HTML in a message that is text: use html()");
  if (!form) return param.name;
  const lower = form.charAt(0).toLowerCase() + form.slice(1);
  const text = param[lower];
  if (text === undefined) throw new Error(`"${param.name}" has no form "${form}"`);
  return form === lower ? text : capital(text);
}

export interface Formatter {
  plural: Intl.PluralRules;
  /** Writes the number of a plural. */
  count: (n: number) => string;
}

/** Writes a tag around the text inside it, which is ready. */
export type TagWriter = (name: string, inner: string) => string;

/**
 * A message as text. A plain number is written as it is, since most are years; a counted one
 * is `#` in a plural, or formatted by the caller. `tag` writes the tags, and `escape` what
 * is around them; without a `tag`, a message with tags throws.
 */
export function formatMessage(
  message: string,
  params: Params,
  { plural, count }: Formatter,
  tag?: TagWriter,
  escape: (text: string) => string = (text) => text,
): string {
  const param = (name: string): Param => {
    const value = params[name];
    if (value === undefined) throw new Error(`{${name}} is missing for "${message}"`);
    return value;
  };
  const amount = (name: string): number => {
    const value = param(name);
    if (typeof value !== "number") throw new Error(`{${name}} is no number for "${message}"`);
    return value;
  };
  const write = (parts: readonly Node[]): string =>
    parts
      .map((part) => {
        if (typeof part === "string") return escape(part);
        switch (part.kind) {
          case "param": {
            const value = param(part.name);
            return isRaw(value) && tag ? value.html : escape(shown(value, part.form));
          }
          case "number":
            return escape(count(amount(part.name)));
          case "plural": {
            const n = amount(part.name);
            return write(
              part.options[`=${n}`] ?? part.options[plural.select(n)] ?? part.options["other"]!,
            );
          }
          case "select": {
            const chosen = shown(param(part.name), part.form);
            return write(part.options[chosen] ?? part.options["other"]!);
          }
          case "tag":
            if (!tag) throw new Error(`"${message}" has markup: use html()`);
            return tag(part.name, write(part.children));
        }
      })
      .join("");
  return write(partsOf(message));
}
