// What the Methodology page names as computed by the pipeline but absent from the set the
// site is built from ("Not on the site yet"). A set from an older release lacks more.
import type { Lang } from "./i18n/lang";
import type { DataSet } from "./data/load";
import { isEmissions } from "./emissions";
import { ERA5 } from "./era5";

export interface Coming {
  /** No ERA5 series of the set has trends, neither a headline nor a comparison line. */
  era5Trends: boolean;
  /** The set has no ERA5 comparison line beside a station series. */
  era5Lines: boolean;
  /** The set has no maximum and minimum temperature or precipitation from ERA5. */
  era5More: boolean;
  /** No series of the set has a smoothed line. */
  smooth: boolean;
  /** The set has no temperature projections. */
  projections: boolean;
  /** The set has no CO2 emissions of countries. */
  emissions: boolean;
}

export function notYetPublished(data: DataSet): Coming {
  const entries = Object.keys(data.countries()).flatMap((code) => {
    const entry = data.series(code)?.measurements["temperature.mean"];
    return entry ? [entry] : [];
  });
  const hasSmooth = Object.keys(data.countries()).some((code) =>
    Object.values(data.series(code)?.measurements ?? {}).some((entry) =>
      entry.anomaly_smooth?.some((value) => value !== null),
    ),
  );
  // Before there were more, ERA5 was in the mean temperature only
  const more = Object.keys(data.countries()).some((code) =>
    Object.entries(data.series(code)?.measurements ?? {}).some(
      ([id, entry]) =>
        id !== "temperature.mean" &&
        [entry, ...(entry.comparison ?? [])].some(({ source }) => source === ERA5),
    ),
  );
  const lines = entries.flatMap((e) => (e.comparison ?? []).filter((line) => line.source === ERA5));
  const headlines = entries.filter((e) => e.source === ERA5);
  return {
    era5Trends: ![...headlines, ...lines].some((series) => !!series.trends?.length),
    era5Lines: lines.length === 0,
    era5More: !more,
    smooth: !hasSmooth,
    projections: !data.manifest.files.some((file) => file.path.startsWith("projections/")),
    emissions: !data.manifest.measurements.some((m) => isEmissions(m.id)),
  };
}

/**
 * The paragraph of "Not on the site yet": what the pipeline computes and the set lacks, or
 * `null` when the set lacks none of it.
 */
export function comingText(l: Lang, coming: Coming): string | null {
  const absent = [
    ...(coming.era5Trends ? [l.t("methodology.comingEra5Trends")] : []),
    ...(coming.era5Lines ? [l.t("methodology.comingEra5Lines")] : []),
    ...(coming.era5More ? [l.t("methodology.comingEra5More")] : []),
    ...(coming.smooth ? [l.t("methodology.comingSmooth")] : []),
    ...(coming.projections ? [l.t("methodology.comingProjections")] : []),
    ...(coming.emissions ? [l.t("methodology.comingEmissions")] : []),
  ];
  const undrawn = [
    ...(coming.smooth ? [l.t("methodology.comingNoSmooth")] : []),
    ...(coming.era5Lines ? [l.t("methodology.comingNoLine")] : []),
  ];
  // Every chart line not drawn is in `absent`, so "Until it does" always has its subject.
  if (absent.length === 0) return null;
  // The emissions and the further ERA5 series are plural even when nothing else is absent.
  const them = absent.length > 1 || coming.emissions || coming.era5More;
  return [
    l.t("methodology.coming", { absent: l.list(absent), them: them ? "yes" : "no" }),
    ...(undrawn.length > 0 ? [l.t("methodology.comingUndrawn", { undrawn: l.list(undrawn) })] : []),
    ...(coming.projections ? [l.t("methodology.comingModels")] : []),
  ].join(" ");
}
