// The licences of published files, as the manifest states them
// (docs/design/published-outputs.md, "Licences").
import type { Manifest } from "./schema";

export type Licence = Manifest["licences"][number];
type FileEntry = Manifest["files"][number];

export interface FileTerms {
  licences: Licence[];
  /** False where any of the file's licences forbids commercial use. */
  commercialUse: boolean;
}

/** A function giving the licences that apply to one file of the set, looked up by ID. */
export function fileTerms(manifest: Manifest): (file: FileEntry) => FileTerms {
  const byId = new Map(manifest.licences.map((licence) => [licence.id, licence]));
  return (file) => ({
    licences: file.licences.map((id) => {
      const licence = byId.get(id);
      if (!licence) {
        throw new Error(`${file.path} names the licence ${id}, which the manifest lacks`);
      }
      return licence;
    }),
    commercialUse: file.commercial_use,
  });
}

/**
 * The licences of the restricted values a file of the set holds or is computed from
 * (those of each source it lists in `restricted`), each once; empty where it holds none
 * or the set has no such file (docs/design/published-outputs.md, "Restricted values").
 */
export function restrictedLicences(manifest: Manifest, path: string): Licence[] {
  const file = manifest.files.find((f) => f.path === path);
  const ids = new Set(
    (file?.restricted ?? []).flatMap((source) => {
      const listed = manifest.sources.find((s) => s.id === source);
      if (!listed) throw new Error(`${path} restricts ${source}, which the manifest lacks`);
      return listed.restricted_licences;
    }),
  );
  return [...ids].map((id) => {
    const licence = manifest.licences.find((l) => l.id === id);
    if (!licence) throw new Error(`${path} needs the licence ${id}, which the manifest lacks`);
    return licence;
  });
}

/** Whether any file of the set may not be used commercially. */
export function anyRestricted(manifest: Manifest): boolean {
  return manifest.files.some((file) => !file.commercial_use);
}
