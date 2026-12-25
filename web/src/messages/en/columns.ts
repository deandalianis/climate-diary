// The tables of the downloads, by name: what a row and each column is. The pipeline describes
// its own tables in English (pipeline/schema/tables.json), so this holds only the CSV that
// the site makes of each country's series (docs/design/data-downloads.md, "Country CSV").
import type { TableTexts } from "../../lib/i18n/server";

export default {
  "country-csv": {
    title: "Country CSV",
    rows: "One per measurement, line and year of the series a country page shows.",
    columns: {
      country: "ISO 3166-1 alpha-3 code, a region's code (regions.json), or WLD, XAR, XAN.",
      measurement: "Measurement ID.",
      line: "shown for the series the page shows; comparison for a line drawn beside it.",
      source: "Source ID of the line.",
      year: "Year.",
      value: "The country value; empty on comparison lines and where the year is not shown.",
      unit: "Unit of value.",
      anomaly: "Against the 1991–2020 normal (each line against its own).",
      anomaly_low: "Lower end of the 95 % band of the anomaly.",
      anomaly_high: "Upper end of the 95 % band of the anomaly.",
      anomaly_unit: "Unit of the anomaly.",
      uncertainty: "The source's own uncertainty (NOAA GML); else empty.",
      stations: "Stations behind the value (station series).",
      boxes: "Grid boxes behind the value (station series).",
      reason: "Why a year of a station series is not shown; empty where shown.",
      land_share:
        "The world's mean of the countries with records only: the share of the world's land " +
        "those countries cover (docs/design/world-series.md); empty otherwise.",
      gauged_share:
        "GPCC's series only: the share of the land in grid cells with a rain gauge in at least six " +
        "months of the year (docs/design/gpcc-precipitation.md); empty otherwise.",
    },
  },
} as const satisfies TableTexts;
