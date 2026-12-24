import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  MAX_FILE_BYTES,
  MAX_FILES,
  MAX_LINE,
  TEMPLATE,
  contentSecurityPolicy,
  cspProblems,
  inlineScripts,
  limitProblems,
  renderHeaders,
  scriptHash,
  writeHeaders,
} from "../scripts/security-headers.mjs";

const template = (await readFile(TEMPLATE, "utf8")).replaceAll("\r\n", "\n");

/** The headers of the rule for `path` in a _headers text. */
function rule(text: string, path: string): Map<string, string> {
  const blocks = text.split(/\n(?=\S)/).filter((block) => !block.startsWith("#"));
  const block = blocks.find((b) => b.split("\n")[0] === path);
  if (!block) throw new Error(`no rule for ${path}`);
  const headers = new Map<string, string>();
  for (const line of block.split("\n").slice(1)) {
    const match = /^ {2}([^:]+): (.*)$/.exec(line);
    if (match?.[1] && match[2] !== undefined) headers.set(match[1], match[2]);
  }
  return headers;
}

describe("the headers file", () => {
  const text = renderHeaders(template, [scriptHash("a"), scriptHash("b")]);
  const all = rule(text, "/*");

  it("sends the security headers on every path", () => {
    for (const name of [
      "Content-Security-Policy",
      "Strict-Transport-Security",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
    ]) {
      expect(all.get(name), name).toBeTruthy();
    }
    expect(all.get("Strict-Transport-Security")).toMatch(/max-age=31536000/);
    expect(text).toContain("  ! Access-Control-Allow-Origin\n");
  });

  it("allows only the site's own origin", () => {
    const csp = all.get("Content-Security-Policy") ?? "";
    expect(csp).toMatch(/^default-src 'none';/);
    expect(csp).not.toMatch(/https?:|\*|'unsafe-/);
    const sorted = [scriptHash("a"), scriptHash("b")].sort().join(" ");
    expect(csp).toContain(`script-src 'self' ${sorted};`);
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("caches hashed files for a year and data files for a day at most", () => {
    expect(rule(text, "/_astro/*").get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(rule(text, "/boundaries/*").get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
    const data = rule(text, "/files/*").get("Cache-Control") ?? "";
    expect(Number(/max-age=(\d+)/.exec(data)?.[1])).toBeLessThanOrEqual(86_400);
    expect(rule(text, "/stripes/*").get("Cache-Control")).toBe("public, max-age=86400");
    expect(rule(text, "/locator/*").get("Cache-Control")).toBe("public, max-age=86400");
    expect(rule(text, "/night-globe.svg").get("Cache-Control")).toBe("public, max-age=86400");
  });

  it("takes its CSP from contentSecurityPolicy() only", () => {
    expect(template).not.toMatch(/default-src|script-src/);
    expect(all.get("Content-Security-Policy")).toBe(
      contentSecurityPolicy({ scriptHashes: [scriptHash("a"), scriptHash("b")] }),
    );
    expect(contentSecurityPolicy()).toMatch(/^default-src 'none'; script-src 'self'; /);
    expect(contentSecurityPolicy()).toMatch(/; upgrade-insecure-requests$/);
    // The whole policy, so a dropped or changed directive is seen.
    expect(contentSecurityPolicy({ scriptHashes: ["'sha256-x'"] })).toBe(
      "default-src 'none'; script-src 'self' 'sha256-x'; style-src 'self'; " +
        "img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; " +
        "manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; " +
        "upgrade-insecure-requests",
    );
  });

  it("allows Google's GA4 sources only with analytics on", () => {
    const off = contentSecurityPolicy();
    expect(off).not.toMatch(/google/);
    const directives = (csp: string) => new Map(csp.split("; ").map((d) => [d.split(" ")[0], d]));
    const on = directives(contentSecurityPolicy({ analytics: true }));
    const google = "https://*.google-analytics.com https://*.analytics.google.com";
    const tag = "https://*.googletagmanager.com";
    expect(on.get("script-src")).toBe(`script-src 'self' ${tag}`);
    expect(on.get("img-src")).toBe(`img-src 'self' data: blob: ${tag} ${google}`);
    expect(on.get("connect-src")).toBe(`connect-src 'self' ${tag} ${google}`);
    // Every other directive stays as it is.
    for (const [name, directive] of directives(off)) {
      if (!["script-src", "img-src", "connect-src"].includes(name ?? ""))
        expect(on.get(name)).toBe(directive);
    }
    expect(renderHeaders(template, [], { analytics: true })).toContain(tag);
    expect(renderHeaders(template, [])).not.toContain("google");
  });

  it("lets forms go to the contact form's service only with the form on", () => {
    const off = contentSecurityPolicy();
    const on = contentSecurityPolicy({ contactForm: true });
    expect(off).not.toContain("web3forms");
    expect(on).toBe(
      off.replace("form-action 'self'", "form-action 'self' https://api.web3forms.com"),
    );
    expect(renderHeaders(template, [], { contactForm: true })).toContain("web3forms");
  });

  it("leaves no space before the semicolon when there are no inline scripts", () => {
    expect(rule(renderHeaders(template, []), "/*").get("Content-Security-Policy")).toContain(
      "script-src 'self';",
    );
  });

  it("refuses a line over the Pages limit", () => {
    const many = Array.from({ length: MAX_LINE / 50 }, (_, i) => scriptHash(String(i)));
    expect(() => renderHeaders(template, many)).toThrow(/characters/);
  });
});

describe("data blocks", () => {
  it("need no hash, being data the browser never runs", () => {
    const html =
      '<script type="application/ld+json">{"a":1}</script><script type="module">b()</script>' +
      "<script>c()</script>";
    expect(inlineScripts(html)).toEqual(["b()", "c()"]);
    const words = '<script type="application/json" id="words">{"a":1}</script><script>d()</script>';
    expect(inlineScripts(words)).toEqual(["d()"]);
  });
});

describe("inline scripts", () => {
  it("are found and hashed as the browser does", () => {
    const html = `<head><script>let a = 1;</script><script type="module" src="/_astro/x.js"></script>
      <script type="module">import "/a.js";</script></head>`;
    expect(inlineScripts(html)).toEqual(["let a = 1;", 'import "/a.js";']);
    // echo -n "alert('Hello, world.');" | openssl sha256 -binary | openssl base64
    expect(scriptHash("alert('Hello, world.');")).toBe(
      "'sha256-qznLcsROx4GACP2dm0UCKCzCG+HiZ1guq6ZZDob/Tng='",
    );
  });
});

describe("pages the CSP would break", () => {
  it("are reported", () => {
    expect(cspProblems("<style>p{}</style>")).toHaveLength(1);
    expect(cspProblems('<p style="color: red">')).toHaveLength(1);
    expect(cspProblems('<button onclick="go()">')).toHaveLength(1);
    expect(cspProblems('<a href="javascript:go()">')).toHaveLength(1);
  });

  it("are not confused by scripts or ordinary attributes", () => {
    expect(cspProblems('<script>el.style = "x"; "<style>"</script><p class="style">')).toEqual([]);
    expect(cspProblems('<svg><path stroke-width="2" d="M0"></path></svg>')).toEqual([]);
  });
});

describe("Pages limits", () => {
  it("stop too many files or a file too large", () => {
    expect(limitProblems([{ path: "a", size: MAX_FILE_BYTES }])).toEqual([]);
    expect(limitProblems([{ path: "a", size: MAX_FILE_BYTES + 1 }])).toHaveLength(1);
    const files = Array.from({ length: MAX_FILES + 1 }, (_, i) => ({ path: String(i), size: 1 }));
    expect(limitProblems(files)).toHaveLength(1);
  });
});

describe("writing dist/_headers", () => {
  let dist = "";
  afterEach(async () => {
    if (dist) await rm(dist, { recursive: true, force: true });
  });

  it("fills in the hashes of every page", async () => {
    dist = await mkdtemp(join(tmpdir(), "headers-"));
    await writeFile(join(dist, "index.html"), "<script>one</script>");
    await writeFile(join(dist, "404.html"), "<script>one</script><script>two</script>");
    expect((await writeHeaders(dist)).sort()).toEqual(
      [scriptHash("one"), scriptHash("two")].sort(),
    );
    const text = await readFile(join(dist, "_headers"), "utf8");
    expect(text).toContain(scriptHash("two"));
  });

  it("passes analytics on to the CSP", async () => {
    dist = await mkdtemp(join(tmpdir(), "headers-"));
    await writeFile(join(dist, "index.html"), "<p></p>");
    await writeHeaders(dist, { analytics: true });
    expect(await readFile(join(dist, "_headers"), "utf8")).toContain("google-analytics.com");
  });

  it("stops on a page the CSP would break", async () => {
    dist = await mkdtemp(join(tmpdir(), "headers-"));
    await writeFile(join(dist, "index.html"), "<style>p{}</style>");
    await expect(writeHeaders(dist)).rejects.toThrow(/index\.html: an inline <style>/);
  });
});
