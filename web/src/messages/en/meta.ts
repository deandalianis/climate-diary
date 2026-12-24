// What a page says about itself: titles and descriptions for search engines, the pictures of
// a shared link and the structured data (docs/design/seo.md, docs/design/structured-data.md).
// A title over 60 characters is cut in search results; the shorter one is taken then.
export default {
  homeTitle: "World climate map {first}–{last}",
  homeDescription:
    "Map of yearly climate records by country, {first}–{last}: {name:low}{more, plural, =0 {} " +
    "one { and # more measurement} other { and # more measurements}}, compared with each " +
    "country's 1991–2020 normal.",
  countriesTitle: "Climate records by country and region",
  countriesDescription:
    "Pages for {countries, plural, one {# country} other {# countries}} and {regions, plural, " +
    "one {# region} other {# regions}}, with yearly climate records where the data allows.",
  dataTitle: "Climate data by country: CSV downloads",
  dataDescription:
    "What Climate Diary is built from: data version {version}, {sources, plural, one {# source " +
    "and its} other {# sources and their}} licences, and the files of the set.",
  // `subject` is the place with, where they apply, `era5` and the years, by commas.
  era5: "ERA5 reanalysis",
  countryTitle: "{place} temperature by year, {span}",
  countryTitleShort: "{place} temperature by year",
  countryDescription: "{subject}: {sentence} Source: {source}.",
  emissionsTitle: "{place}: CO2 emissions by year",
  emissionsDescription:
    "Yearly fossil CO2 emissions of {place:the}. Climate Diary has no climate series for it in " +
    "this data version.",
  emptyTitle: "{place}: no climate series yet",
  emptyDescription: "Climate Diary has no climate series for {place:the} in this data version.",
  recordsTitle: "{place}: climate records {span}",
  recordsDescription: "Yearly climate records for {subject}: {names}.",

  // The structured data.
  notCommercial: "Some of these values may not be used commercially.",
  sample: "This is made-up sample data, not climate records.",
  setName: "Climate Diary data version {version}",
  setDescription:
    "Yearly climate records by country and region{shown, select, yes {, shown from {first} to " +
    "{last}} other {}}: {names}.",
  setEmissions: "Also yearly fossil CO2 emissions by country.",
  setFires: "Also the area burned by fires each year by country.",
  setMade: "Data version {version}, made from {count} sources.",
  placeName: "{place}: yearly climate records {span}",
  placeFromEra5: "From the ERA5 reanalysis:",
  placeSource: "Source: {source}.",
  placeEmissions: "Also its yearly fossil CO2 emissions.",
  placeFires: "Also the area burned by fires each year.",

  // The pictures, and what a reader who cannot see them is told.
  imageSample: "Sample data: made up, not climate records",
  imageEra5: "ERA5 reanalysis {name:low}",
  imageStripes: "One stripe per year, {first}–{last}, against the {base} mean.",
  imageHatched: "Hatched: no value.",
  imageLine: "Line: {name}, one value per year.",
  imageShapes: "Country shapes: Natural Earth.",
  imageLicence: "Licence: {licence}.",
  imageConcept: "Stripes concept: {author}, {address}, CC BY 4.0.",
  imageTerms: "Data terms: {address}",
  imageVersion: "data version {version}",
  altStripes:
    "A stripe per year shows its difference from the {base} mean, blue below and red above.",
  altLine: "A line shows {name:low}, year by year.",
  altGlobe: "A globe coloured by each country's {name:low} in {year}.",
} as const;
