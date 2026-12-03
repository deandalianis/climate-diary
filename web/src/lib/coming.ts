// What the Methodology page names as computed by the pipeline but absent from the set the
// site is built from ("Not on the site yet"). A set from an older release lacks more.
import type { DataSet } from "./data/load";
import { ERA5 } from "./era5";

export interface Coming {
  /** The set has no ERA5 trends, neither on a headline series nor on a comparison line. */
  era5: boolean;
  /** The set has no temperature projections. */
  projections: boolean;
}

export function notYetPublished(data: DataSet): Coming {
  const hasEra5Trends = Object.keys(data.countries()).some((code) => {
    const entry = data.series(code)?.measurements["temperature.mean"];
    if (!entry) return false;
    if (entry.source === ERA5) return entry.trends.length > 0;
    return !!entry.comparison?.some((line) => line.source === ERA5 && !!line.trends?.length);
  });
  return {
    era5: !hasEra5Trends,
    projections: !data.manifest.files.some((file) => file.path.startsWith("projections/")),
  };
}

const list = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** The paragraph of "Not on the site yet": what the pipeline computes and the set lacks. */
export function comingText(coming: Coming): string {
  const absent = [
    ...(coming.era5 ? ["ERA5 anomalies and trends"] : []),
    "the smoothed line",
    ...(coming.projections
      ? [
          "temperature projections (from the CMIP6 climate models, under five scenarios of " +
            "future emissions)",
        ]
      : []),
  ];
  const lines = coming.era5
    ? "no smoothed line and no ERA5 line beside the station series"
    : "no smoothed line";
  return (
    `The pipeline already works out ${list.format(absent)}, but the data this site reads ` +
    `does not carry ${absent.length === 1 ? "it" : "them"} yet. Until it does, the country ` +
    `charts draw ${lines}.` +
    (coming.projections
      ? " Projections are model results about the future, not observations."
      : " The data does carry temperature projections, which no page shows yet.")
  );
}
