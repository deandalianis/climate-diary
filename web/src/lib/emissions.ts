// CO2 emissions (docs/design/co2-emissions.md) are the one kind of measurement on the site
// that is no climate record: no stations, no 1991–2020 normal and no trend stand behind
// them, so the pages keep them out of what they say about a country's climate.

/** Whether a measurement ID is of CO2 emissions. */
export function isEmissions(id: string): boolean {
  return id.startsWith("co2.emissions.");
}

/** The emissions per person, which Climate Diary calculates; not every country has them. */
export const EMISSIONS_PER_PERSON = "co2.emissions.fossil_per_person";

/** What a page says beside a country's emissions. */
export const EMISSIONS_NOTE =
  "CO2 from burning coal, oil and gas and from making cement, counted in the country where it " +
  "is given off. It leaves out land use, international ships and aircraft, and the goods a " +
  "country imports. CO2 mixes through the whole atmosphere, so a country's own emissions do " +
  "not set its own temperature.";
