// The schema.org objects of a page (docs/design/structured-data.md). Every name, year,
// licence, source and number is the output set's.
import { WORLD, type CountryPage } from "./country";
import { isSample, type DataSet } from "./data/load";
import type { Manifest } from "./data/schema";
import { tableFile } from "./downloads";
import { isEmissions } from "./emissions";
import { isFires } from "./fires";
import type { Lang } from "./i18n/lang";
import type { GlacierModel } from "./glaciers/model";
import { COUNTRIES_PATH, countryPath, glacierPath } from "./paths";
import { releaseAssets, assetNameOf, type ReleaseAsset } from "./release";
import { SITE_NAME, dataChangedOn, homeMeta } from "./seo";
import { spanText } from "./years";

export type JsonLd = Record<string, unknown>;

type FileEntry = Manifest["files"][number];

const CONTEXT = "https://schema.org";

/** The text of a JSON-LD script element: no value of it can close the element. */
export function jsonLdText(value: JsonLd): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

const unique = <T>(values: T[]): T[] => [...new Set(values)];

/** One value as itself, several as a list. */
const oneOrMany = <T>(values: T[]): T | T[] => (values.length === 1 ? values[0]! : values);

const coverage = (years: { first: number; last: number }) => `${years.first}/${years.last}`;

function creator(site: URL): JsonLd {
  return { "@type": "Organization", name: SITE_NAME, url: new URL("/", site).href };
}

/** The licence URLs of files of the set, each once. */
function licenceUrls(manifest: Manifest, files: FileEntry[]): string[] {
  const ids = unique(files.flatMap((file) => file.licences)).sort();
  return unique(
    ids.map((id) => {
      const licence = manifest.licences.find((one) => one.id === id);
      if (!licence) throw new Error(`The manifest lacks the licence ${id}`);
      return licence.url;
    }),
  );
}

/** `license`, `isBasedOn` and `citation` of a dataset made from these sources. */
function provenance(manifest: Manifest, files: FileEntry[], ids: string[]): JsonLd {
  const sources = ids.map((id) => {
    const source = manifest.sources.find((s) => s.id === id);
    if (!source) throw new Error(`The manifest lacks the source ${id}`);
    return source;
  });
  const citations = sources.flatMap((source) => (source.citation ? [source.citation] : []));
  return {
    license: oneOrMany(licenceUrls(manifest, files)),
    isBasedOn: sources.map((source) => ({
      "@type": "CreativeWork",
      name: source.name,
      creditText: source.credit,
    })),
    ...(citations.length && { citation: citations }),
  };
}

/** The release assets as downloads; a sample build has no release, so none. */
function distribution(manifest: Manifest, assets: ReleaseAsset[]): JsonLd {
  if (isSample(manifest)) return {};
  return {
    distribution: assets.map((asset) => {
      const licences = licenceUrls(manifest, asset.files);
      return {
        "@type": "DataDownload",
        name: asset.name,
        contentUrl: asset.url,
        encodingFormat: asset.mediaType,
        ...(licences.length && { license: oneOrMany(licences) }),
      };
    }),
  };
}

function variables(l: Lang, data: DataSet, ids: string[]): JsonLd[] {
  const measurements = data.measurements();
  return ids.map((id) => {
    const { name, unit } = measurements[id]!;
    return {
      "@type": "PropertyValue",
      name: l.measurement(id, name).name,
      unitText: l.unit(unit),
    };
  });
}

/** The sentences every dataset description ends with, where they apply. */
function warnings(l: Lang, manifest: Manifest, files: FileEntry[]): string[] {
  return [
    ...(files.some((file) => !file.commercial_use) ? [l.t("meta.notCommercial")] : []),
    ...(isSample(manifest) ? [l.t("meta.sample")] : []),
  ];
}

/** The dataset at a page's English `path`: the pages of every language are about the same one. */
function dataset(l: Lang, data: DataSet, site: URL, path: string, fields: JsonLd): JsonLd {
  const url = new URL(l.path(path), site).href;
  return {
    "@context": CONTEXT,
    "@type": "Dataset",
    "@id": `${new URL(path, site).href}#dataset`,
    url,
    ...fields,
    inLanguage: l.tag,
    creator: creator(site),
    version: data.manifest.data_version,
    dateModified: dataChangedOn(data.manifest.data_version),
    isAccessibleForFree: true,
  };
}

export function websiteLd(l: Lang, data: DataSet, site: URL): JsonLd {
  const sample = isSample(data.manifest) ? ` ${l.t("meta.sample")}` : "";
  return {
    "@context": CONTEXT,
    "@type": "WebSite",
    name: SITE_NAME,
    url: new URL(l.path("/"), site).href,
    description: homeMeta(l, data).description + sample,
    inLanguage: l.tag,
    publisher: creator(site),
  };
}

/** The whole data version, for the data page at `path`. */
export function dataVersionLd(l: Lang, data: DataSet, site: URL, path: string): JsonLd {
  const { manifest } = data;
  const countries = Object.values(data.countries());
  // The emissions reach back to 1750; the climate records do not.
  const years = countries.flatMap((c) =>
    Object.entries(c.measurements).flatMap(([id, m]) =>
      isEmissions(id) || isFires(id) ? [] : [m],
    ),
  );
  const firsts = years.flatMap((m) => (m.first_year === null ? [] : [m.first_year]));
  const lasts = years.flatMap((m) => (m.last_year === null ? [] : [m.last_year]));
  const span = firsts.length ? { first: Math.min(...firsts), last: Math.max(...lasts) } : null;
  const names = manifest.measurements
    .filter((m) => !isEmissions(m.id) && !isFires(m.id))
    .map((m) => l.measurement(m.id, m.name).low!);
  const emissions = manifest.measurements.some((m) => isEmissions(m.id));
  const fires = manifest.measurements.some((m) => isFires(m.id));
  return dataset(l, data, site, path, {
    name: l.t("meta.setName", { version: manifest.data_version }),
    description: [
      l.t("meta.setDescription", {
        shown: span ? "yes" : "no",
        first: span?.first ?? "",
        last: span?.last ?? "",
        names: names.join(", "),
      }),
      ...(emissions ? [l.t("meta.setEmissions")] : []),
      ...(fires ? [l.t("meta.setFires")] : []),
      l.t("meta.setMade", { version: manifest.data_version, count: manifest.sources.length }),
      ...warnings(l, manifest, manifest.files),
    ].join(" "),
    ...(span && { temporalCoverage: coverage(span) }),
    spatialCoverage: { "@type": "Place", name: l.place(WORLD, "World").name },
    variableMeasured: variables(
      l,
      data,
      manifest.measurements.map((m) => m.id),
    ),
    ...provenance(
      manifest,
      manifest.files,
      manifest.sources.map((s) => s.id),
    ),
    ...distribution(manifest, releaseAssets(manifest)),
  });
}

/**
 * Whether an asset is a country-series table with rows of a series file: of one of its
 * sources, and restricted rows only where the file holds that source's.
 */
function holdsSeriesOf(file: FileEntry, asset: ReleaseAsset): boolean {
  const held = tableFile(asset.name);
  if (held?.table.stem !== "country-series") return false;
  // Releases before CLIMATEDIARY-74 have one table for every source
  if (held.source === null) return !held.restricted || file.restricted.length > 0;
  const sources = held.restricted ? file.restricted : file.sources;
  return sources.includes(held.source);
}

/** The series of one country or region, or `null` when the set has none to describe. */
export function countryDatasetLd(
  l: Lang,
  data: DataSet,
  site: URL,
  page: CountryPage,
): JsonLd | null {
  const { manifest } = data;
  const { code, name: place, years, temperature, latest } = page;
  const file = manifest.files.find((f) => f.path === `series/${code}.json`);
  if (!page.hasData || !file) return null;
  const span = years ? spanText(years) : null;
  const measured = latest
    .filter((row) => !isEmissions(row.id))
    .map((row) => l.measurement(row.id, row.name).low!)
    .join(", ");
  const headline = temperature && [
    // Every number from the reanalysis says so (docs/design/methodology.md).
    temperature.reanalysis && temperature.summary ? l.t("meta.placeFromEra5") : null,
    temperature.sentence,
    l.t("meta.placeSource", { source: temperature.source }),
  ];
  const fires = Object.keys(data.series(code)?.measurements ?? {}).filter(isFires);
  const assets = releaseAssets(manifest).filter(
    (asset) => asset.name === assetNameOf(file) || holdsSeriesOf(file, asset),
  );
  return dataset(l, data, site, countryPath(code), {
    name: l.t("meta.placeName", { place, span: span ?? "" }).trim(),
    description: [
      l.t("meta.recordsDescription", {
        subject: [place.name, span].filter(Boolean).join(", "),
        names: measured,
      }),
      ...(headline || []),
      latest.some((row) => isEmissions(row.id)) && l.t("meta.placeEmissions"),
      fires.length > 0 && l.t("meta.placeFires"),
      ...warnings(l, manifest, [file]),
    ]
      .filter(Boolean)
      .join(" "),
    ...(years && { temporalCoverage: coverage(years) }),
    spatialCoverage: { "@type": "Place", name: place.name },
    variableMeasured: variables(l, data, [...latest.map((row) => row.id), ...fires]),
    ...provenance(manifest, [file], file.sources),
    ...distribution(manifest, assets),
  });
}

export function breadcrumbLd(l: Lang, site: URL, page: Pick<CountryPage, "code" | "name">): JsonLd {
  return breadcrumbs(l, site, [
    [l.t("shell.countries"), COUNTRIES_PATH],
    [page.name.name, countryPath(page.code)],
  ]);
}

/** A glacier under its country, or straight under Countries where the country has no page. */
export function glacierLd(l: Lang, site: URL, model: GlacierModel): JsonLd[] {
  const { code, country, hasCountryPage, glacier } = model;
  return [
    breadcrumbs(l, site, [
      [l.t("glacier.countries"), COUNTRIES_PATH],
      ...(hasCountryPage ? [[country.name, countryPath(code)] as const] : []),
      [glacier.name, glacierPath(glacier.id)],
    ]),
  ];
}

function breadcrumbs(l: Lang, site: URL, trail: readonly (readonly [string, string])[]): JsonLd {
  return {
    "@context": CONTEXT,
    "@type": "BreadcrumbList",
    itemListElement: trail.map(([name, path], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: new URL(l.path(path), site).href,
    })),
  };
}

export function countryLd(l: Lang, data: DataSet, site: URL, page: CountryPage): JsonLd[] {
  const described = countryDatasetLd(l, data, site, page);
  return [...(described ? [described] : []), breadcrumbLd(l, site, page)];
}
