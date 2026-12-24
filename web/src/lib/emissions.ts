// CO2 emissions (docs/design/co2-emissions.md) are the one kind of measurement on the site
// that is no climate record: no stations, no 1991–2020 normal and no trend stand behind
// them, so the pages keep them out of what they say about a country's climate.

/** Whether a measurement ID is of CO2 emissions. */
export function isEmissions(id: string): boolean {
  return id.startsWith("co2.emissions.");
}

/** The emissions per person, which Climate Diary calculates; not every country has them. */
export const EMISSIONS_PER_PERSON = "co2.emissions.fossil_per_person";
