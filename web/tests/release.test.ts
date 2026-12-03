import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { zipSync } from "fflate";
import { afterAll, describe, expect, it } from "vitest";
import {
  MANIFEST,
  RESTRICTED_ZIP,
  SITE_ZIP,
  isComplete,
  readRelease,
  releaseVersion,
  writeSet,
} from "../scripts/fetch-data.mjs";
import { sampleFiles, setBytes } from "../scripts/sample-set.mjs";
import { openDataSet } from "../src/lib/data/load";

const bytes = setBytes(sampleFiles());
const manifest = JSON.parse(bytes[MANIFEST]!.toString("utf8")) as {
  data_version: string;
  files: { path: string; restricted: string[] }[];
};
const version = manifest.data_version;
const HELD = "series/GRC.json";

interface Changes {
  /** Files put in the restricted zip, and marked so in the manifest. */
  restricted?: string[];
  zips?: (zips: Record<string, Record<string, Uint8Array>>) => void;
}

/** The assets of a release of the sample set, by name. */
function release({ restricted = [HELD], zips: change }: Changes = {}) {
  const marked = {
    ...manifest,
    files: manifest.files.map((file) =>
      restricted.includes(file.path) ? { ...file, restricted: ["sample"] } : file,
    ),
  };
  const manifestBytes = Buffer.from(JSON.stringify(marked), "utf8");
  const zips: Record<string, Record<string, Uint8Array>> = {
    [SITE_ZIP]: { [MANIFEST]: manifestBytes },
    [RESTRICTED_ZIP]: {},
  };
  for (const { path } of manifest.files) {
    zips[restricted.includes(path) ? RESTRICTED_ZIP : SITE_ZIP]![path] = bytes[path]!;
  }
  change?.(zips);
  const asked: string[] = [];
  const download = (name: string) => {
    asked.push(name);
    const files = zips[name];
    return Promise.resolve(name === MANIFEST ? manifestBytes : zipSync(files!));
  };
  return { download, asked };
}

const folder = mkdtempSync(join(tmpdir(), "climate-diary-release-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("the data release", () => {
  it("is named by web/data-version.txt", async () => {
    expect(await releaseVersion()).toMatch(/^\d{4}\.\d{2}\.\d{2}(\.\d+)?$/);
  });

  it("is read from both zips into a set the loader accepts", async () => {
    const { download, asked } = release();
    const target = join(folder, "release");
    expect(await isComplete(target, version)).toBe(false);
    await writeSet(target, await readRelease(version, download));
    expect(asked).toEqual([MANIFEST, SITE_ZIP, RESTRICTED_ZIP]);
    expect(await isComplete(target, version)).toBe(true);
    expect(await isComplete(target, "1999.01.01")).toBe(false);
    expect(openDataSet(target).series("GRC")).not.toBeNull();
    expect(readFileSync(join(target, ...HELD.split("/"))).equals(bytes[HELD]!)).toBe(true);
    expect(existsSync(`${target}.partial`)).toBe(false);
  });

  it("asks for no restricted zip when no file is restricted", async () => {
    const { download, asked } = release({ restricted: [] });
    await readRelease(version, download);
    expect(asked).toEqual([MANIFEST, SITE_ZIP]);
  });

  it("is refused when its manifest lists a path outside the set", async () => {
    const outside = { ...manifest.files[0]!, path: "series/../../escape.json" };
    const bytesOf = Buffer.from(JSON.stringify({ ...manifest, files: [outside] }), "utf8");
    await expect(readRelease(version, () => Promise.resolve(bytesOf))).rejects.toThrow("outside");
  });

  it("is refused when its version, a file or a zip is not what the manifest says", async () => {
    await expect(readRelease("1999.01.01", release().download)).rejects.toThrow("holds data");
    const cases: [NonNullable<Changes["zips"]>, string][] = [
      [(z) => delete z[RESTRICTED_ZIP]![HELD], `lacks ${HELD}`],
      [(z) => (z[RESTRICTED_ZIP]![HELD] = Buffer.from("{}")), "does not match"],
      // A restricted file must not come in the free zip.
      [(z) => (z[SITE_ZIP]![HELD] = bytes[HELD]!), "unexpected file"],
      [(z) => (z[SITE_ZIP]!["../escape.json"] = Buffer.from("{}")), "unexpected file"],
      [(z) => (z[SITE_ZIP]![MANIFEST] = Buffer.from("{}")), "differs"],
    ];
    for (const [change, message] of cases) {
      await expect(readRelease(version, release({ zips: change }).download)).rejects.toThrow(
        message,
      );
    }
  });
});
