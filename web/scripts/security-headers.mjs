// An Astro integration that writes dist/_headers for Cloudflare Pages after every build
// (docs/design/deploy.md). It fills the hashes of the built pages' inline scripts into the
// CSP of deploy/_headers, and stops the build when a page holds something the CSP would
// block (inline styles, style attributes, inline event handlers) or when the output passes
// the Pages limits. tests/security-headers.test.ts checks the parts.
import { createHash } from "node:crypto";
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const TEMPLATE = fileURLToPath(new URL("../deploy/_headers", import.meta.url));
export const PLACEHOLDER = "{{script-hashes}}";

/** Cloudflare Pages limits: files per deploy, bytes per file, characters per header line. */
export const MAX_FILES = 20_000;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_LINE = 2_000;

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;

/** The text of every inline script (one without `src`) in a page, as the browser hashes it. */
export function inlineScripts(html) {
  const found = [];
  for (const [, attributes, body] of html.matchAll(SCRIPT)) {
    if (/\ssrc\s*=/i.test(` ${attributes}`)) continue;
    found.push(body);
  }
  return found;
}

/** A CSP source for a script text: 'sha256-<base64>'. */
export function scriptHash(text) {
  return `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
}

/** What in a page the CSP would block, one line each; empty when nothing. */
export function cspProblems(html) {
  const outsideScripts = html.replace(SCRIPT, "");
  const problems = [];
  if (/<style\b/i.test(outsideScripts)) problems.push("an inline <style> element");
  for (const [tag] of outsideScripts.matchAll(/<[a-z][^>]*>/gi)) {
    if (/\sstyle\s*=/i.test(tag)) problems.push(`a style attribute: ${tag.slice(0, 80)}`);
    if (/\son[a-z]+\s*=/i.test(tag)) problems.push(`an inline event handler: ${tag.slice(0, 80)}`);
    if (/=\s*["']?\s*javascript:/i.test(tag))
      problems.push(`a javascript: URL: ${tag.slice(0, 80)}`);
  }
  return problems;
}

/** The headers file with the script hashes filled in; throws if a line gets too long. */
export function renderHeaders(template, hashes) {
  const slot = ` ${PLACEHOLDER}`;
  if (template.split(slot).length !== 2)
    throw new Error(`deploy/_headers must hold "${slot}" once`);
  const sources = [...new Set(hashes)].sort().map((hash) => ` ${hash}`);
  const text = template.replace(slot, sources.join(""));
  for (const line of text.split("\n")) {
    if (line.length > MAX_LINE) {
      throw new Error(
        `a _headers line has ${line.length} characters, over the ${MAX_LINE} Pages allows`,
      );
    }
  }
  return text;
}

/** What passes the Pages limits, one line each; `files` holds { path, size }. */
export function limitProblems(files) {
  const problems = [];
  if (files.length > MAX_FILES)
    problems.push(`${files.length} files, over the ${MAX_FILES} Pages allows`);
  for (const { path, size } of files) {
    if (size > MAX_FILE_BYTES)
      problems.push(`${path} is ${size} bytes, over the ${MAX_FILE_BYTES} Pages allows`);
  }
  return problems;
}

async function listFiles(root) {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    files.push({ path: relative(root, path).replaceAll("\\", "/"), size: (await stat(path)).size });
  }
  return files;
}

/** Writes `<dist>/_headers`; returns the hashes used. Throws on any problem. */
export async function writeHeaders(dist) {
  const files = await listFiles(dist);
  const problems = limitProblems(files);
  const hashes = [];
  for (const { path } of files.filter((file) => file.path.endsWith(".html"))) {
    const html = await readFile(join(dist, path), "utf8");
    hashes.push(...inlineScripts(html).map(scriptHash));
    problems.push(...cspProblems(html).map((problem) => `${path}: ${problem}`));
  }
  if (problems.length > 0) {
    throw new Error(`The site cannot be deployed as built:\n- ${problems.join("\n- ")}`);
  }
  const template = (await readFile(TEMPLATE, "utf8")).replaceAll("\r\n", "\n");
  await writeFile(join(dist, "_headers"), renderHeaders(template, hashes));
  return [...new Set(hashes)];
}

/** @returns {import("astro").AstroIntegration} */
export default function securityHeaders() {
  return {
    name: "climate-diary:security-headers",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        const hashes = await writeHeaders(fileURLToPath(dir));
        logger.info(`wrote _headers with ${hashes.length} inline script hash(es)`);
      },
    },
  };
}
