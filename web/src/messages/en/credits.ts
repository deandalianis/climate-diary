// The sources and suppliers the About page credits, and the short credits under the map.
// What a source asks for in its own words, its name and its citation stay English
// (lib/credits.ts); these are the site's words about it. Read NOTICE.md and
// docs/research/station-source-terms.md before changing one.
export default {
  terms: "<strong>Terms:</strong> {terms}",
  cite: "<strong>Cite:</strong> {citation}",
  ccBy: "CC BY 4.0 licence",
  ccByNc: "CC BY-NC 4.0 licence",
  termsOfUse: "Terms of use",

  gsoyUse: "Yearly values of weather stations.",
  gsoyNote:
    "Country values, charts and trends are calculated by Climate Diary; they are not NOAA " +
    "products, and NOAA does not endorse this site.",
  ghcnmUse: "Homogenised monthly mean temperature of weather stations.",
  ghcnmFlags: "GHCN-Monthly source flags",
  era5Use:
    "Temperature on a grid: shown for countries whose stations give no series, and beside a " +
    "station series as a comparison line with its own trends. Its precipitation, where the data " +
    "version has it, is only a comparison line.",
  era5Note:
    "Country averages are calculated by Climate Diary over Natural Earth country shapes; they are " +
    "not World Bank products, and the World Bank does not endorse this site.",
  era5Terms:
    "CC BY 4.0. The data page gives the notice of the data version this site was built from.",
  era5Entry: "World Bank licence entry",
  gpccUse:
    "Precipitation of the world and its regions from rain gauges, and of the countries compared " +
    "with them.",
  gpccNote:
    "The averages over areas and years are calculated by Climate Diary; they are not products of " +
    "Deutscher Wetterdienst.",
  cmip6Use:
    "Projected mean temperature per country on the country pages, under emission scenarios.",
  cmip6Terms: "CC BY 4.0. The CMIP6 models also fall under the CMIP6 terms of use.",
  emissionsUse: "Each country's yearly fossil CO2 emissions, in total and per person.",
  emissionsNote:
    "Emissions per person are calculated by Climate Diary from the emissions and the population " +
    "of the data set; the authors do not endorse this site.",
  emissionsTerms: "CC BY 4.0. Once the site's data holds them, the data page gives the edition.",
  firesUse:
    "The area burned by fires in each country and year and the length of the fire season, on the " +
    "country pages, and the share of the country's land that burned, on the map.",
  firesNote:
    "Climate Diary adds up the regions and months of each country and works out the share of its " +
    "land and the fire season; the Commission does not endorse this site.",
  firesProfiles: "GWIS country profiles",
  firesLicence: "GWIS data licence",
  glaciersUse:
    "The yearly mass balance of the measured glaciers and its running total, on a page for each " +
    "glacier with enough years in data releases that hold them.",
  glaciersNote:
    "The running totals, the marks on single years and the choice of glaciers are by Climate " +
    "Diary.",
  glaciersTerms: "Open access under the requirement of correct citation.",
  glaciersVersion: "Once the site's data holds them, the data page gives the version.",
  glaciersPolicy: "WGMS data policy",
  glaciersVersions: "Database versions",
  co2Use: "Yearly CO2 in the air, as a global marine-surface mean and at Mauna Loa.",
  co2Note: "This credit does not mean that NOAA endorses Climate Diary.",
  co2Terms: "Public domain; credit asked.",
  co2Citation: "For the global marine-surface mean: {citation}",
  co2Trends: "NOAA GML trends",
  co2Disclaimer: "NOAA GML disclaimer",
  seaIceUse:
    "Arctic and Antarctic sea ice extent; yearly values are calculated by Climate Diary from the " +
    "monthly ones.",
  seaIceTerms: "Citing the data set is a condition of use.",
  seaIceLink: "NSIDC terms of use",
  townsUse:
    "The towns a reader can choose in Weather in your lifetime, with their names in several " +
    "languages, places and heights. Data releases made since the towns were added hold them.",
  townsNote:
    "Climate Diary keeps the names in the languages of the site and of each country, leaves out " +
    "places that are gone, and adds the weather stations near each town; GeoNames does not " +
    "endorse this site.",
  townsReadme: "Read me of the files",
  shapesUse:
    "Country shapes: which country a station is in, the weighting of the grids, and the map.",
  shapesTerms: "Public domain.",
  regionsUse: "Which countries make up each world region and continent.",
  regionsNote:
    "The grouping is for statistical convenience and implies no assumption about the political " +
    "or other affiliation of countries or territories.",
  regionsTerms: "No licence is stated; only the grouping and the names of the regions are used.",
  regionsLink: "M49 standard",

  // Under the map and in the footer; the Copernicus notice keeps its own words.
  shortEra5: "ERA5 through the World Bank",
  shortGwis: "GWIS (European Commission)",
  shortCo2: "NOAA GML and Scripps",

  // The suppliers of station values. `quote` is a supplier's credit in its own words.
  ecadName: "{name}, most of Europe among its stations",
  ecadTerms: "For non-commercial research and education only. {quote}",
  ecadPolicy: "ECA&D data policy",
  ecadMonthlyName: "{name}, monthly series",
  ecadMonthlyTerms:
    "For non-commercial research and education only, with the acknowledgement and citation of " +
    "ECA&D above. NCEI's list calls these series knmi; that they are ECA&D's is inferred.",
  hadisdTerms:
    "HadISD is distributed under the Non-Commercial Government Licence. The data are available " +
    "for non-commercial use with attribution to the data providers; some may be governed by WMO " +
    "Resolution 40 or carry restrictions of their owners. Any redistribution should be " +
    "accompanied by a similar statement of usage policy. {quote}",
  hadisdLink: "HadISD terms and conditions",
  histalpTerms:
    "For non-commercial research, with the sources acknowledged (CC BY-NC 4.0). {quote}",
  histalpLink: "HISTALP datasets",
  sacadTerms: "For non-commercial research and education only. {quote}",
  sacadPolicy: "SACA&D data policy (archived)",
  synopticName: "Synoptic summaries of stations outside the United States",
  synopticTerms:
    "Not for commercial use. NOAA NCEI says that they, and products derived from them, are not to " +
    "be passed on to other users.",
  synopticLink: "NCEI readme",
  cocorahsPolicy: "CoCoRaHS data policy",
  canadaLicence: "End-use licence",
  climatName: "WMO climate reports (CLIMAT and Monthly Climatic Data for the World)",
  climatTerms:
    "Exchanged between WMO members without conditions on use; credited through NOAA NCEI.",
  climatLink: "WMO Resolution 40",
  metnoLink: "MET Norway licensing",
  dwdLink: "DWD terms of use",
  jmaLink: "JMA terms of use",
  metOfficeName: "Met Office historic station data",
  meteoswissName: "MeteoSwiss and ETH Zurich",
  meteoswissLink: "MeteoSwiss terms of use",
  smhiLink: "SMHI terms",
  readerLink: "READER catalogue record",
  amrdcLink: "AMRDC repository",
  centralAsiaName: "National Snow and Ice Data Center, Central Asia data set",
  centralAsiaLink: "NSIDC data set G02174",
  usName: "United States government networks, the National Weather Service among them",
  usTerms: "No restrictions on use; credited through NOAA NCEI.",
  usLink: "GHCN-Daily on AWS",

  // Suppliers whose own terms were not found, of GSOY and then of GHCN-Monthly.
  unsettledBom: "the Australian Bureau of Meteorology",
  unsettledConagua: "Mexico's National Water Commission (CONAGUA)",
  unsettledRaws: "the RAWS network, through the Western Regional Climate Center",
  unsettledPersonal: "the international collection built from personal contacts",
  unsettledGcos: "data supplied through the Global Climate Observing System or by governments",
  unsettledRussia: "RIHMI-WDC in Russia",
  unsettledChina: "the China Meteorological Administration",
  unsettledAfrica: "African weather services whose data were released from quarantine",
  unsettledFiji: "the Fiji Meteorological Service",
  unsettledUpdates: "updates from Belarus, Ukraine and Uzbekistan",
  unsettledMonthlyMany:
    "RAWS, RIHMI-WDC in Russia, the China Meteorological Administration, the international " +
    "collection from personal contacts, government-supplied data, African data released from " +
    "quarantine, and updates from Belarus, Ukraine and Uzbekistan",
  unsettledMonthlyCompiled:
    "compilations held by NOAA NCEI or NCAR: the sources of GHCN-Monthly version 2, the Monthly " +
    "Surface Station Climatology, World Weather Records and colonial-era archives",
  unsettledMonthlyVose:
    "R. Vose's compilations of maximum and minimum temperatures at NCEI, one of them from FAO",
  unsettledMonthlyOthers:
    "INMET and INPE (Brazil), the International Arctic Research Center, Universitat Rovira i " +
    "Virgili, the University of Alabama in Huntsville, INTA (Argentina), records of Mexico and " +
    "Vietnam digitised by NOAA, Universidad de la República and INIA (Uruguay), the States of " +
    "Jersey Meteorological Department, the International Surface Pressure Databank, INAMHI " +
    "(Ecuador), the University of Giessen, the India Meteorological Department and MetService " +
    "(New Zealand)",
} as const;
