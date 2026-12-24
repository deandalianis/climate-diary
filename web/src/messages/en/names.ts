// Names and words that come with the data. English is the data set's own language, so this
// holds only the places whose name takes an article inside a sentence.
import type { NameTable } from "../../lib/i18n/server";

export default {
  places: {
    WLD: ["World", "the world"],
    XAM: ["Americas", "the Americas"],
    XCB: ["Caribbean", "the Caribbean"],
  },
  measurements: {},
  units: {},
  reasons: {},
  reasonPatterns: [],
} as const satisfies NameTable<"en">;
