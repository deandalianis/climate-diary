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

/** Whether any file of the set may not be used commercially. */
export function anyRestricted(manifest: Manifest): boolean {
  return manifest.files.some((file) => !file.commercial_use);
}
