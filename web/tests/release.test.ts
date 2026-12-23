import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { zipSync } from "fflate";
import { afterAll, describe, expect, it } from "vitest";
import {
  MANIFEST,
  RESTRICTED_ZIP,
  SITE_ZIP,
  TERMS_FILE,
  compareVersions,
  isComplete,
  newestVersion,
  readRelease,
  releaseVersion,
  writeSet,
} from "../scripts/fetch-data.mjs";
import { builtVersion } from "../scripts/check-release-build.mjs";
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
    // The sample marks files of its own; here only the named ones are restricted.
    files: manifest.files.map((file) => ({
      ...file,
      restricted: restricted.includes(file.path) ? ["sample"] : [],
    })),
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
  it("is the newest data release, or the one DATA_VERSION names", async () => {
    const releases = [
      { tag_name: "data-2026.12.03", draft: false, prerelease: false },
      { tag_name: "data-2026.12.03.1", draft: false, prerelease: false },
      { tag_name: "data-2026.11.28.2", draft: false, prerelease: false },
      // Taken off the site, not a data release, or not a version:
      { tag_name: "data-2026.12.10", draft: false, prerelease: true },
      { tag_name: "data-2026.12.11", draft: true, prerelease: false },
      { tag_name: "v2027.01.01", draft: false, prerelease: false },
      { tag_name: "data-latest", draft: false, prerelease: false },
    ];
    expect(newestVersion(releases)).toBe("2026.12.03.1");
    expect(() => newestVersion(releases.slice(3))).toThrow("no data release");
    const list = () => Promise.resolve(releases);
    expect(await releaseVersion({}, list)).toBe("2026.12.03.1");
    expect(await releaseVersion({ DATA_VERSION: " 2026.11.28.2\n" }, list)).toBe("2026.11.28.2");
    await expect(releaseVersion({ DATA_VERSION: "latest" }, list)).rejects.toThrow("DATA_VERSION");
  });

  it("orders versions by date, then by rerun", () => {
    const versions = ["2026.12.03.1", "2027.01.02", "2026.12.03", "2026.12.03.10", "2026.12.03.2"];
    expect(versions.sort(compareVersions)).toEqual([
      "2026.12.03",
      "2026.12.03.1",
      "2026.12.03.2",
      "2026.12.03.10",
      "2027.01.02",
    ]);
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
    expect(builtVersion({ DATA_DIR: target })).toBe(version);
    expect(readFileSync(join(target, ...HELD.split("/"))).equals(bytes[HELD]!)).toBe(true);
    expect(existsSync(`${target}.partial`)).toBe(false);
  });

  it("asks for no restricted zip when no file is restricted", async () => {
    const { download, asked } = release({ restricted: [] });
    await readRelease(version, download);
    expect(asked).toEqual([MANIFEST, SITE_ZIP]);
  });

  it("reads the restricted zip's terms file without putting it in the set", async () => {
    const terms = Buffer.from("# Licences\n", "utf8");
    const set = await readRelease(
      version,
      release({ zips: (z) => (z[RESTRICTED_ZIP]![TERMS_FILE] = terms) }).download,
    );
    expect(set.has(TERMS_FILE)).toBe(false);
    expect(set.has(HELD)).toBe(true);
    await expect(
      readRelease(
        version,
        release({ zips: (z) => (z[RESTRICTED_ZIP]!["notes.txt"] = terms) }).download,
      ),
    ).rejects.toThrow("unexpected file");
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
