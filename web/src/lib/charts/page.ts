// The charts of a country page, grouped (docs/design/country-charts.md, "Groups").
import { areaOf } from "../country";
import type { DataSet } from "../data/load";
import { isFires } from "../fires";
import { DEFAULT_PERIOD } from "../reference";
import { CHART_GROUPS, compareMeasurements, type ChartGroupId } from "./groups";
import { chartModel, type ChartModel } from "./model";

export interface ChartGroup {
  id: ChartGroupId;
  name: string;
  charts: ChartModel[];
}

/** Every shown series of a country as a chart, in groups; a group without one is left out. */
export function countryCharts(data: DataSet, code: string): ChartGroup[] {
  const country = data.countries()[code];
  if (!country) throw new Error(`No country ${code} in the output set`);
  const measurements = data.measurements();
  const series = data.series(code)?.measurements ?? {};
  const charts = Object.entries(country.measurements)
    .filter(([id, index]) => index.status === "shown" && !isFires(id))
    .map(([id]) => {
      const measurement = measurements[id];
      const entry = series[id];
      if (!measurement) throw new Error(`${code} has an unknown measurement, ${id}`);
      if (!entry) throw new Error(`${code} shows ${id} but series/${code}.json lacks it`);
      return { id, name: measurement.name, measurement, entry };
    })
    .sort(compareMeasurements)
    .flatMap(({ id, measurement, entry }) => {
      const model = chartModel(
        id,
        entry,
        measurement,
        data.manifest.sources,
        DEFAULT_PERIOD,
        areaOf(code, country.kind),
      );
      return model ? [model] : [];
    });
  return CHART_GROUPS.map((g) => ({ ...g, charts: charts.filter((c) => c.group === g.id) })).filter(
    (g) => g.charts.length > 0,
  );
}
