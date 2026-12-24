// What the Methodology page names as computed by the pipeline but absent from the set the
// site is built from ("Not on the site yet"). A set from an older release lacks more.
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
  const lines = entries.flatMap((e) => (e.comparison ?? []).filter((l) => l.source === ERA5));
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

const list = new Intl.ListFormat("en-GB", { type: "conjunction" });

/**
 * The paragraph of "Not on the site yet": what the pipeline computes and the set lacks, or
 * `null` when the set lacks none of it.
 */
export function comingText(coming: Coming): string | null {
  const absent = [
    ...(coming.era5Trends ? ["the trends of the ERA5 series"] : []),
    ...(coming.era5Lines ? ["an ERA5 comparison line beside each station series"] : []),
    ...(coming.era5More
      ? ["ERA5's maximum and minimum temperature, and its precipitation beside the stations'"]
      : []),
    ...(coming.smooth ? ["the smoothed line"] : []),
    ...(coming.projections
      ? [
          "temperature projections (from the CMIP6 climate models, under five scenarios of " +
            "future emissions)",
        ]
      : []),
    ...(coming.emissions ? ["each country's fossil CO2 emissions"] : []),
  ];
  const undrawn = [
    ...(coming.smooth ? ["no smoothed line"] : []),
    ...(coming.era5Lines ? ["no ERA5 line beside the station series"] : []),
  ];
  // Every chart line not drawn is in `absent`, so "Until it does" always has its subject.
  if (absent.length === 0) return null;
  return [
    // The emissions and the further ERA5 series are plural even when nothing else is absent.
    `The pipeline already works out ${list.format(absent)}, but the data this site ` +
      `reads does not carry ${absent.length === 1 && !coming.emissions && !coming.era5More ? "it" : "them"} yet.`,
    ...(undrawn.length > 0
      ? [`Until it does, the country charts draw ` + `${list.format(undrawn)}.`]
      : []),
    ...(coming.projections
      ? ["Projections are model results about the future, not observations."]
      : []),
  ].join(" ");
}
