// Checks the live site (docs/design/hosting.md, "Monitoring and alerts"): the home page and
// one data file answer as the shown release says they should, the index the MCP server reads
// and one file it lists answer too, and the data version is not far behind the newest source
// files. Needs nothing installed.
// Usage: node scripts/check-live-site.mjs
// SITE_URL names another site, MAX_LAG_DAYS another freshness limit.
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SITE = "https://climatediary.org";
const RELEASE_MANIFEST =
  /^https:\/\/github\.com\/deandalianis\/climate-diary\/releases\/download\/data-(\d{4}\.\d{2}\.\d{2}(?:\.\d+)?)\/manifest\.json$/;
const DATA_FILE = "map/temperature.mean.json";
/** The format of the index the MCP server reads (docs/design/mcp.md, "The index"). */
const INDEX_FORMAT = 1;
const INDEX_FILE = "series/WLD.json";
/** The sources whose change starts a data refresh (pipeline `refresh.CHECKED_SOURCES`). */
export const CHECKED_SOURCES = ["gsoy", "ghcnm", "noaa_gml", "nsidc_sea_ice"];
/** How many days the newest source file may be ahead of the data version the site shows. */
export const MAX_LAG_DAYS = 10;
const TRIES = 3;
const TIMEOUT = 30_000;
const DAY = 86_400_000;

/** The freshness limit `MAX_LAG_DAYS` asks for, 10 days when it is unset or empty. */
export function lagLimit(value) {
  if (!value?.trim()) return MAX_LAG_DAYS;
  const days = Number(value);
  if (!Number.isInteger(days)) throw new Error(`MAX_LAG_DAYS is no number of days: "${value}"`);
  return days;
}

/**
 * Every problem with the live site. `warnings` do not fail the check; `notes` say what was
 * found.
 * @param {{
 *   site?: string,
 *   maxLagDays?: number | undefined,
 *   fetch?: (url: string, init?: RequestInit) => Promise<Response>,
 *   pause?: (milliseconds: number) => Promise<unknown>,
 * }} options
 */
export async function checkLiveSite({
  site = SITE,
  maxLagDays = MAX_LAG_DAYS,
  fetch = globalThis.fetch,
  pause = (milliseconds) => new Promise((done) => setTimeout(done, milliseconds)),
} = {}) {
  const problems = [];
  const warnings = [];
  const notes = [];

  /** What `read` makes of the answer to `url`; a failed try is made again. */
  async function request(url, read, init = {}) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await read(await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT) }));
      } catch (error) {
        if (attempt >= TRIES) throw new Error(`${url}: ${error.message}`, { cause: error });
        await pause(attempt * 5000);
      }
    }
  }

  const succeeded = (response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response;
  };
  const bytes = async (response) => Buffer.from(await succeeded(response).arrayBuffer());

  /** Whether a file has the size and checksum `entry` states. */
  const matches = (body, entry) =>
    body.length === entry.bytes && createHash("sha256").update(body).digest("hex") === entry.sha256;

  /** Runs one check, listing why it could not be made. */
  async function attempt(check) {
    try {
      return await check();
    } catch (error) {
      problems.push(error.message);
    }
  }

  await attempt(async () => {
    const url = `${site}/`;
    const page = String(await request(url, bytes));
    if (!/<title>[^<]*Climate Diary/.test(page))
      problems.push(`${url} is not titled Climate Diary`);
    else if (page.includes("made-up sample data"))
      problems.push(`${url} says it shows sample data`);
    else notes.push(`${url} answers`);
  });

  // The stable address of the manifest leads to the release the site was built from.
  const release = await attempt(async () => {
    const url = `${site}/data/latest/manifest.json`;
    const target = await request(
      url,
      (response) => {
        const location = response.headers.get("location") ?? "";
        const match = RELEASE_MANIFEST.exec(location);
        if (!match) throw new Error(`HTTP ${response.status}, no redirect to a data release`);
        return { url: location, version: match[1] };
      },
      { redirect: "manual" },
    );
    const manifest = await request(target.url, async (response) =>
      JSON.parse(await bytes(response)),
    );
    return { version: target.version, manifest };
  });
  if (!release) return { problems, warnings, notes };
  const { version, manifest } = release;
  notes.push(`the site shows data version ${version}`);

  await attempt(async () => {
    const entry = manifest.files.find((file) => file.path === DATA_FILE);
    if (!entry) throw new Error(`the manifest of data-${version} lists no ${DATA_FILE}`);
    const url = `${site}/files/${version}/${DATA_FILE}`;
    const body = await request(url, bytes);
    if (!matches(body, entry)) {
      problems.push(`${url} differs from the manifest of data-${version}`);
    } else notes.push(`${url} answers as the manifest lists it`);
  });

  // Installed copies of the MCP server find their files through the index.
  await attempt(async () => {
    const url = `${site}/data/latest/index.json`;
    const index = await request(url, async (response) => JSON.parse(await bytes(response)));
    if (index.format !== INDEX_FORMAT) {
      throw new Error(`${url} has format ${index.format}, not ${INDEX_FORMAT}`);
    }
    if (index.data_version !== version) {
      throw new Error(`${url} is of data version ${index.data_version}, the site shows ${version}`);
    }
    const listed = Object.keys(index.files ?? {});
    const path = listed.includes(INDEX_FILE) ? INDEX_FILE : listed[0];
    if (!path) throw new Error(`${url} lists no files`);
    const fileUrl = `${site}${index.base}${path}`;
    if (!matches(await request(fileUrl, bytes), index.files[path])) {
      problems.push(`${fileUrl} differs from ${url}`);
    } else notes.push(`${url} and ${fileUrl} answer as the index lists them`);
  });

  // The newest of the source files, asked now, against the date in the data version. They
  // are asked all at once, so a host that hangs costs the time of one request, not of each.
  const files = (manifest.sources ?? [])
    .filter(({ id }) => CHECKED_SOURCES.includes(id))
    .flatMap(({ id, files }) => files.map(({ url }) => ({ source: id, url })));
  const answered = await Promise.all(
    files.map(async ({ source, url }) => {
      try {
        const modified = await request(
          url,
          (response) => {
            const time = Date.parse(succeeded(response).headers.get("last-modified") ?? "");
            if (Number.isNaN(time)) throw new Error("no Last-Modified date");
            return time;
          },
          { method: "HEAD" },
        );
        return { source, modified };
      } catch (error) {
        warnings.push(error.message);
      }
    }),
  );
  const newest = answered.filter(Boolean).sort((a, b) => b.modified - a.modified)[0];
  if (!newest) {
    problems.push("no source gave a file date, so freshness is unknown");
  } else {
    const day = new Date(newest.modified).toISOString().slice(0, 10);
    const dated = version.split(".").slice(0, 3).join("-");
    const lag = Math.round((Date.parse(day) - Date.parse(dated)) / DAY);
    if (lag > maxLagDays) {
      problems.push(
        `the site shows data version ${version}, ${lag} days older than ${newest.source} ` +
          `(${day}); the limit is ${maxLagDays} days`,
      );
    } else notes.push(`the newest source file is ${newest.source}, ${day}: ${lag} days ahead`);
  }
  return { problems, warnings, notes };
}

async function main() {
  const { problems, warnings, notes } = await checkLiveSite({
    site: process.env.SITE_URL?.replace(/\/+$/, "") || SITE,
    maxLagDays: lagLimit(process.env.MAX_LAG_DAYS),
  });
  const actions = process.env.GITHUB_ACTIONS === "true";
  for (const note of notes) console.log(note);
  for (const warning of warnings) console.log(actions ? `::warning::${warning}` : warning);
  for (const problem of problems) console.error(actions ? `::error::${problem}` : problem);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) {
    const lines = [
      problems.length ? "**The live site check failed.**" : "The live site check passed.",
      ...[...problems, ...warnings, ...notes].map((line) => `- ${line}`),
    ];
    appendFileSync(summary, `${lines.join("\n")}\n`);
  }
  if (problems.length) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
