// The assets of a data version's GitHub release (docs/design/published-outputs.md, "The
// release"), as the manifest implies them.
import type { Manifest } from "./data/schema";
import { releaseAssetUrl } from "./paths";

const SITE_ZIP = "site-data.zip";
const RESTRICTED_ZIP = "site-data-restricted.zip";
const MANIFEST = "manifest.json";

type FileEntry = Manifest["files"][number];

export interface ReleaseAsset {
  name: string;
  url: string;
  mediaType: string;
  /** The files of the set the asset holds; none for the manifest itself. */
  files: FileEntry[];
}

const basename = (path: string) => path.split("/").at(-1) ?? path;

/** The release asset that holds a file of the set. */
export function assetNameOf(file: FileEntry): string {
  if (!file.path.endsWith(".json")) return basename(file.path);
  return file.restricted.length ? RESTRICTED_ZIP : SITE_ZIP;
}

function mediaType(name: string): string {
  if (name.endsWith(".zip")) return "application/zip";
  if (name.endsWith(".json")) return "application/json";
  if (name.endsWith(".csv")) return "text/csv";
  return "application/vnd.apache.parquet";
}

/** Every asset of the release of a set, the manifest first, then by name. */
export function releaseAssets(manifest: Manifest): ReleaseAsset[] {
  const held = new Map<string, FileEntry[]>();
  for (const file of manifest.files) {
    const name = assetNameOf(file);
    held.set(name, [...(held.get(name) ?? []), file]);
  }
  const names = [MANIFEST, ...[...held.keys()].sort()];
  return names.map((name) => ({
    name,
    url: releaseAssetUrl(manifest.data_version, name),
    mediaType: mediaType(name),
    files: held.get(name) ?? [],
  }));
}
