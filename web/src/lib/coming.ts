// What the Methodology page names as computed by the pipeline but absent from the set the
// site is built from ("Not on the site yet"). A set from an older release lacks more.
import type { DataSet } from "./data/load";
import { ERA5 } from "./era5";

export interface Coming {
  /** No ERA5 series of the set has trends, neither a headline nor a comparison line. */
  era5Trends: boolean;
  /** The set has no ERA5 comparison line beside a station series. */
  era5Lines: boolean;
  /** The set has no temperature projections. */
  projections: boolean;
}

export function notYetPublished(data: DataSet): Coming {
  const entries = Object.keys(data.countries()).flatMap((code) => {
    const entry = data.series(code)?.measurements["temperature.mean"];
    return entry ? [entry] : [];
  });
  const lines = entries.flatMap((e) => (e.comparison ?? []).filter((l) => l.source === ERA5));
  const headlines = entries.filter((e) => e.source === ERA5);
  return {
    era5Trends: ![...headlines, ...lines].some((series) => !!series.trends?.length),
    era5Lines: lines.length === 0,
    projections: !data.manifest.files.some((file) => file.path.startsWith("projections/")),
  };
}

const list = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** The paragraph of "Not on the site yet": what the pipeline computes and the set lacks. */
export function comingText(coming: Coming): string {
  const absent = [
    ...(coming.era5Trends ? ["the trends of the ERA5 series"] : []),
    "the smoothed line",
    ...(coming.projections
      ? [
          "temperature projections (from the CMIP6 climate models, under five scenarios of " +
            "future emissions)",
        ]
      : []),
  ];
  const lines = coming.era5Lines
    ? "no smoothed line and no ERA5 line beside the station series"
    : "no smoothed line";
  return (
    `The pipeline already works out ${list.format(absent)}, but the data this site reads ` +
    `does not carry ${absent.length === 1 ? "it" : "them"} yet. Until it does, the country ` +
    `charts draw ${lines}.` +
    (coming.projections ? " Projections are model results about the future, not observations." : "")
  );
}
