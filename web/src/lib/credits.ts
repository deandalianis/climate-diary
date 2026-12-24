// The credits the About page owes, whatever set a build reads (the sample set names only
// itself). The wording follows NOTICE.md, docs/research/station-source-terms.md and
// docs/research/ghcnm-source-terms.md; the
// Data page shows what the manifest of the set in use says. No climate values here.

import published from "../../../pipeline/src/climate_diary/publish/sources.json";
import { BOUNDARIES_CREDIT } from "./map/boundaries";

export interface Link {
  label: string;
  href: string;
}

const GWIS_PROFILES = {
  label: "GWIS country profiles",
  href: "https://gwis.jrc.ec.europa.eu/apps/country.profile/",
};

/** The dataset of the CO2 emissions, for the line beside their charts. */
const EMISSIONS_DATASET: Link = {
  label: "doi:10.5281/zenodo.5569234",
  href: "https://doi.org/10.5281/zenodo.5569234",
};
export const CC_BY_4: Link = {
  label: "CC BY 4.0 licence",
  href: "https://creativecommons.org/licenses/by/4.0/",
};

/** Where the towns of the lifetime page come from. */
export const GEONAMES: Link = { label: "GeoNames", href: "https://www.geonames.org/" };

export interface SourceCredit {
  /** The source ID of the pipeline (`gsoy`, ...). */
  id: string;
  name: string;
  /** What Climate Diary uses it for. */
  use: string;
  /** The credit and notices the source asks for. */
  credit: string;
  terms: string;
  citation?: string;
  links: Link[];
}

export const SOURCE_CREDITS: readonly SourceCredit[] = [
  {
    id: "gsoy",
    name: "Global Summary of the Year (GSOY), version 1",
    use: "Yearly values of weather stations.",
    credit:
      "NOAA National Centers for Environmental Information (NCEI). Country values, charts and trends are calculated by Climate Diary; they are not NOAA products, and NOAA does not endorse this site.",
    terms: `${published.gsoy.licence}.`,
    citation:
      "Lawrimore, J., Ray, R., Applequist, S., Korzeniewski, B. & Menne, M. J. (2016). Global Summary of the Year (GSOY), Version 1. NOAA National Centers for Environmental Information.",
    links: [{ label: "doi:10.7289/jwpf-y430", href: "https://doi.org/10.7289/jwpf-y430" }],
  },
  {
    id: "ghcnm",
    name: "Global Historical Climatology Network Monthly (GHCN-Monthly), version 4, adjusted",
    use: "Homogenised monthly mean temperature of weather stations.",
    credit: "NOAA National Centers for Environmental Information (NCEI).",
    terms: `${published.ghcnm.licence}.`,
    citation:
      "Menne, M. J., Gleason, B. E., Lawrimore, J., Rennie, J. & Williams, C. N. (2017). Global Historical Climatology Network - Monthly Temperature, mean temperature, adjusted (QCF), version 4. NOAA National Centers for Environmental Information.",
    links: [
      { label: "doi:10.7289/V5XW4GTH", href: "https://doi.org/10.7289/V5XW4GTH" },
      {
        label: "GHCN-Monthly source flags",
        href: "https://www.ncei.noaa.gov/pub/data/ghcn/v4/ghcnm-flags.txt",
      },
    ],
  },
  {
    id: "cckp_era5",
    name: "ERA5 reanalysis, through the World Bank Climate Change Knowledge Portal",
    use: "Temperature on a grid: shown for countries whose stations give no series, and beside a station series as a comparison line with its own trends. Its precipitation, where the data version has it, is only a comparison line.",
    credit:
      "Contains modified Copernicus Climate Change Service information 2026. Neither the European Commission nor ECMWF is responsible for any use that may be made of the Copernicus information or data it contains. ERA5 from ECMWF, Copernicus Climate Data Store, accessed through the World Bank Climate Change Knowledge Portal. Country averages are calculated by Climate Diary over Natural Earth country shapes; they are not World Bank products, and the World Bank does not endorse this site.",
    terms:
      "CC BY 4.0. The data page gives the notice of the data version this site was built from.",
    citation:
      "Hersbach, H. et al. (2020). The ERA5 global reanalysis. Q. J. R. Meteorol. Soc. 146, 1999–2049.",
    links: [
      CC_BY_4,
      { label: "doi:10.1002/qj.3803", href: "https://doi.org/10.1002/qj.3803" },
      { label: "Copernicus Climate Data Store", href: "https://cds.climate.copernicus.eu" },
      {
        label: "Climate Change Knowledge Portal",
        href: "https://climateknowledgeportal.worldbank.org",
      },
      {
        label: "World Bank licence entry",
        href: "https://datacatalog.worldbank.org/search/dataset/0065626",
      },
    ],
  },
  {
    id: "cckp_cmip6",
    name: "CMIP6 temperature projections, through the World Bank Climate Change Knowledge Portal",
    use: "Projected mean temperature per country on the country pages, under emission scenarios.",
    credit:
      "World Bank Climate Change Knowledge Portal, from NASA NEX-GDDP-CMIP6 and the CMIP6 models; re-based to 1991–2020 by Climate Diary, and not endorsed by the World Bank. We acknowledge the World Climate Research Programme, which, through its Working Group on Coupled Modelling, coordinated and promoted CMIP6. We thank the climate modeling groups for producing and making available their model output, the Earth System Grid Federation (ESGF) for archiving the data and providing access, and the multiple funding agencies who support CMIP6 and ESGF. Climate scenarios used were from the NEX-GDDP-CMIP6 dataset, prepared by the Climate Analytics Group and NASA Ames Research Center using the NASA Earth Exchange and distributed by the NASA Center for Climate Simulation (NCCS).",
    terms: "CC BY 4.0. The CMIP6 models also fall under the CMIP6 terms of use.",
    citation:
      "Thrasher, B. et al. (2022). NASA Global Daily Downscaled Projections, CMIP6. Sci. Data 9, 262.",
    links: [
      CC_BY_4,
      {
        label: "doi:10.1038/s41597-022-01393-4",
        href: "https://doi.org/10.1038/s41597-022-01393-4",
      },
      {
        label: "Climate Change Knowledge Portal",
        href: "https://climateknowledgeportal.worldbank.org",
      },
    ],
  },
  {
    id: "gcb_fossil_co2",
    name: "Global Carbon Budget, national fossil CO2 emissions",
    use: "Each country's yearly fossil CO2 emissions, in total and per person.",
    credit:
      "Global Carbon Project; R. M. Andrew and G. P. Peters. Emissions per person are calculated by Climate Diary from the emissions and the population of the data set; the authors do not endorse this site.",
    terms: "CC BY 4.0. Once the site's data holds them, the data page gives the edition.",
    citation:
      "Andrew, R. M. & Peters, G. P. The Global Carbon Project's fossil CO2 emissions dataset [Data set]. Zenodo.",
    links: [
      CC_BY_4,
      EMISSIONS_DATASET,
      { label: "Global Carbon Budget", href: "https://globalcarbonbudget.org/" },
    ],
  },
  {
    id: "gwis_burned_area",
    name: "Global Wildfire Information System (GWIS), monthly burned area from MODIS MCD64A1",
    use: "The area burned by fires in each country and year, and the length of the fire season. The country pages show them.",
    credit:
      "Global Wildfire Information System, European Commission Joint Research Centre, from NASA's burned area product MCD64A1. Climate Diary adds up the regions and months of each country and works out the fire season; the Commission does not endorse this site.",
    terms: "CC BY 4.0.",
    citation:
      "European Commission, Joint Research Centre (2026). GWIS Country Profile: MODIS Global Monthly Burned Area, 2002–2025 [Data set]. Giglio, L. et al. (2018). The Collection 6 MODIS burned area mapping algorithm and product. Remote Sensing of Environment 217, 72–85.",
    links: [
      CC_BY_4,
      GWIS_PROFILES,
      { label: "GWIS data licence", href: "https://gwis.jrc.ec.europa.eu/about-gwis/data-license" },
      { label: "doi:10.1016/j.rse.2018.08.005", href: "https://doi.org/10.1016/j.rse.2018.08.005" },
    ],
  },
  {
    id: "wgms_fog",
    name: "Fluctuations of Glaciers database, World Glacier Monitoring Service (WGMS)",
    use: "The yearly mass balance of the measured glaciers and its running total. Data releases made since the source was added hold them; the pages do not show them yet.",
    credit:
      "World Glacier Monitoring Service (WGMS), and the observers and agencies who measure the glaciers. The running totals, the marks on single years and the choice of glaciers are by Climate Diary.",
    terms: "Open access under the requirement of correct citation.",
    citation:
      "WGMS. Fluctuations of Glaciers (FoG) Database. World Glacier Monitoring Service (WGMS), Zurich, Switzerland. Once the site's data holds them, the data page gives the version.",
    links: [
      { label: "WGMS data policy", href: "https://wgms.ch/data_policy/" },
      { label: "Database versions", href: "https://wgms.ch/data_databaseversions/" },
    ],
  },
  {
    id: "noaa_gml",
    name: "Atmospheric carbon dioxide",
    use: "Yearly CO2 in the air, as a global marine-surface mean and at Mauna Loa.",
    credit:
      "NOAA Global Monitoring Laboratory, Boulder, Colorado, USA; the Mauna Loa record is shared with the Scripps Institution of Oceanography. This credit does not mean that NOAA endorses Climate Diary.",
    terms: "Public domain; credit asked.",
    citation: "For the global marine-surface mean: Lan, Tans & Thoning.",
    links: [
      { label: "doi:10.15138/9N0H-ZH07", href: "https://doi.org/10.15138/9N0H-ZH07" },
      { label: "NOAA GML trends", href: "https://gml.noaa.gov/ccgg/trends/" },
      { label: "NOAA GML disclaimer", href: "https://gml.noaa.gov/about/disclaimer.html" },
    ],
  },
  {
    id: "nsidc_sea_ice",
    name: "Sea Ice Index (G02135, version 4)",
    use: "Arctic and Antarctic sea ice extent; yearly values are calculated by Climate Diary from the monthly ones.",
    credit: "National Snow and Ice Data Center (NSIDC), Boulder, Colorado, USA.",
    terms: "Citing the data set is a condition of use.",
    citation:
      "Fetterer, F., Knowles, K., Meier, W. N., Savoie, M., Windnagel, A. K. & Stafford, T. (2025). Sea Ice Index (G02135, Version 4) [Data set]. National Snow and Ice Data Center, Boulder, Colorado, USA.",
    links: [
      { label: "doi:10.7265/a98x-0f50", href: "https://doi.org/10.7265/a98x-0f50" },
      { label: "NSIDC terms of use", href: "https://nsidc.org/about/data-use-and-copyright" },
    ],
  },
  {
    id: "geonames",
    name: "GeoNames, places with 1,000 people or more",
    use: "The towns a reader can choose in Weather in your lifetime, with their names in several languages, places and heights. Data releases made since the towns were added hold them.",
    credit:
      "GeoNames. Climate Diary keeps the names in the languages of the site and of each country, leaves out places that are gone, and adds the weather stations near each town; GeoNames does not endorse this site.",
    terms: "CC BY 4.0.",
    links: [
      CC_BY_4,
      GEONAMES,
      {
        label: "Read me of the files",
        href: "https://download.geonames.org/export/dump/readme.txt",
      },
    ],
  },
  {
    id: "naturalearth",
    name: "Natural Earth country boundaries, 1:10m",
    use: "Country shapes: which country a station is in, the weighting of the grids, and the map.",
    credit: "Made with Natural Earth.",
    terms: "Public domain.",
    links: [
      { label: "Natural Earth", href: "https://www.naturalearthdata.com/" },
      { label: "Terms of use", href: "https://www.naturalearthdata.com/about/terms-of-use/" },
    ],
  },
  {
    id: "un_m49",
    name: "Standard country or area codes for statistical use (M49)",
    use: "Which countries make up each world region and continent.",
    credit:
      "United Nations Statistics Division. The grouping is for statistical convenience and implies no assumption about the political or other affiliation of countries or territories.",
    terms: "No licence is stated; only the grouping and the names of the regions are used.",
    links: [{ label: "M49 standard", href: "https://unstats.un.org/unsd/methodology/m49/" }],
  },
];

/** What a country page names beside its fires. */
export const FIRES_SOURCE = {
  dataset: GWIS_PROFILES,
  licence: CC_BY_4,
  about: "/about/#gwis_burned_area",
};

/** What a country page names beside its emissions, which no licence note further down covers. */
export const EMISSIONS_SOURCE = { dataset: EMISSIONS_DATASET, licence: CC_BY_4 };

/**
 * The short names of the sources in the home map's credits line, in the order shown.
 * Every licence lets the line point to the Data page for the full notices: ERA5, the
 * World Bank portal, the Global Carbon Project and GWIS are CC BY 4.0, whose section 3(a)(2) allows
 * a link to them;
 * WGMS asks for its citation, which the Data page gives;
 * NOAA and NSIDC data are public domain with a credit asked; Natural Earth asks for none.
 * The Copernicus notice keeps its own words (docs/design/visual-design.md, "Home's i").
 */
const SHORT_NAMES: readonly (readonly [id: string, name: string])[] = [
  ["gsoy", "NOAA NCEI"],
  ["ghcnm", "NOAA NCEI"],
  ["cckp_era5", "ERA5 through the World Bank"],
  ["gcb_fossil_co2", "Global Carbon Project"],
  ["gwis_burned_area", "GWIS (European Commission)"],
  ["wgms_fog", "WGMS"],
  ["noaa_gml", "NOAA GML and Scripps"],
  ["nsidc_sea_ice", "NSIDC"],
  ["geonames", "GeoNames"],
  ["naturalearth", "Made with Natural Earth"],
];

/** The notice the Copernicus licence words, with its year, as the manifest gives it. */
const COPERNICUS_NOTICE = /Contains modified Copernicus Climate Change Service information \d{4}/;

const whole = (credit: string): string => credit.replace(/\.$/, "");

/**
 * The short credits line of the home page's "i" and the footer: each source of the set
 * by its short name, once. A source the list does not know keeps its whole credit, and so
 * does every source of the sample set, whose credits say the numbers are made up. The
 * boundary file ships with every build, so its credit closes the line whatever the set.
 */
export function mapCredits(
  sources: readonly { id: string; credit: string }[],
  sample: boolean,
): string[] {
  const rank = (id: string): number => {
    const i = SHORT_NAMES.findIndex(([known]) => known === id);
    return i < 0 ? SHORT_NAMES.length : i;
  };
  const names = [...sources]
    .sort((a, b) => rank(a.id) - rank(b.id))
    .map((source) => {
      const short = SHORT_NAMES[rank(source.id)]?.[1];
      if (sample || short === undefined) return whole(source.credit);
      if (source.id !== "cckp_era5") return short;
      // ERA5 is named with the licence's notice, or in full if the notice is missing.
      const notice = COPERNICUS_NOTICE.exec(source.credit)?.[0];
      return notice ? `${notice} (${short})` : whole(source.credit);
    });
  return [...new Set([...names, BOUNDARIES_CREDIT])];
}

/** Suppliers of station values inside GSOY and GHCN-Monthly whose terms ask for something. */
export const SUPPLIER_CREDITS: readonly { name: string; terms: string; links: Link[] }[] = [
  {
    name: "European Climate Assessment & Dataset (ECA&D), most of Europe among its stations",
    terms:
      "For non-commercial research and education only. We acknowledge the data providers in the ECA&D project: Klein Tank, A. M. G. and coauthors (2002). Daily dataset of 20th-century surface air temperature and precipitation series for the European Climate Assessment. Int. J. of Climatol. 22, 1441–1453.",
    links: [
      { label: "ECA&D data policy", href: "https://www.ecad.eu/documents/ECAD_datapolicy.pdf" },
      { label: "ECA&D", href: "https://www.ecad.eu" },
    ],
  },
  {
    name: "European Climate Assessment & Dataset, monthly series",
    terms:
      "For non-commercial research and education only, with the acknowledgement and citation of ECA&D above. NCEI's list calls these series knmi; that they are ECA&D's is inferred.",
    links: [
      { label: "ECA&D data policy", href: "https://www.ecad.eu/documents/ECAD_datapolicy.pdf" },
    ],
  },
  {
    name: "Met Office Hadley Centre, HadISD",
    terms:
      "HadISD is distributed under the Non-Commercial Government Licence. The data are available for non-commercial use with attribution to the data providers; some may be governed by WMO Resolution 40 or carry restrictions of their owners. Any redistribution should be accompanied by a similar statement of usage policy. British Crown Copyright, Met Office. Dunn, R. J. H. et al. (2012). HadISD: a quality-controlled global synoptic report database for selected variables at long-term stations from 1973–2011. Clim. Past 8, 1649–1679.",
    links: [
      {
        label: "HadISD terms and conditions",
        href: "https://www.metoffice.gov.uk/hadobs/hadisd/terms_and_conditions.html",
      },
      {
        label: "Non-Commercial Government Licence",
        href: "https://www.nationalarchives.gov.uk/doc/non-commercial-government-licence/version/2/",
      },
    ],
  },
  {
    name: "HISTALP (GeoSphere Austria)",
    terms:
      "For non-commercial research, with the sources acknowledged (CC BY-NC 4.0). Auer, I. et al. (2007). HISTALP – historical instrumental climatological surface time series of the Greater Alpine Region. Int. J. Climatol. 27, 17–46.",
    links: [
      { label: "HISTALP datasets", href: "https://www.zamg.ac.at/histalp/datasets.php" },
      { label: "CC BY-NC 4.0 licence", href: "https://creativecommons.org/licenses/by-nc/4.0/" },
    ],
  },
  {
    name: "Southeast Asian Climate Assessment & Dataset (SACA&D)",
    terms: "For non-commercial research and education only. Source: SACA&D.",
    links: [
      {
        label: "SACA&D data policy (archived)",
        href: "https://web.archive.org/web/20250329060416id_/https://sacad.bmkg.go.id/documents/SACAD_DataPolicy.pdf",
      },
    ],
  },
  {
    name: "Synoptic summaries of stations outside the United States",
    terms:
      "Not for commercial use. NOAA NCEI says that they, and products derived from them, are not to be passed on to other users.",
    links: [
      {
        label: "NCEI readme",
        href: "https://www.ncei.noaa.gov/data/global-summary-of-the-day/doc/readme.txt",
      },
    ],
  },
  {
    name: "Community Collaborative Rain, Hail and Snow Network (CoCoRaHS)",
    terms: "CC BY 4.0.",
    links: [
      CC_BY_4,
      {
        label: "CoCoRaHS data policy",
        href: "https://www.cocorahs.org/Content.aspx?page=datausagepolicy",
      },
    ],
  },
  {
    name: "Environment and Climate Change Canada",
    terms: "Data Source: Environment and Climate Change Canada.",
    links: [
      { label: "End-use licence", href: "https://eccc-msc.github.io/open-data/licence/readme_en" },
    ],
  },
  {
    name: "WMO climate reports (CLIMAT and Monthly Climatic Data for the World)",
    terms: "Exchanged between WMO members without conditions on use; credited through NOAA NCEI.",
    links: [
      {
        label: "WMO Resolution 40",
        href: "https://weather.gov/media/im/wmo_827_enCG-XII-Res40.pdf",
      },
    ],
  },
  {
    name: "The Norwegian Meteorological Institute (MET Norway)",
    terms: "Data from MET Norway, under NLOD and CC BY 4.0.",
    links: [
      CC_BY_4,
      {
        label: "MET Norway licensing",
        href: "https://www.met.no/en/free-meteorological-data/Licensing-and-crediting",
      },
    ],
  },
  {
    name: "Deutscher Wetterdienst",
    terms: "Source: Deutscher Wetterdienst, CC BY 4.0.",
    links: [
      CC_BY_4,
      {
        label: "DWD terms of use",
        href: "https://opendata.dwd.de/climate_environment/CDC/Terms_of_use.pdf",
      },
    ],
  },
  {
    name: "Japan Meteorological Agency",
    terms:
      "Source: Japan Meteorological Agency website, edited by Climate Diary (Public Data License, version 1.0).",
    links: [{ label: "JMA terms of use", href: "https://www.jma.go.jp/jma/en/copyright.html" }],
  },
  {
    name: "Met Office historic station data",
    terms: "Source: Met Office, under the UK Open Government Licence.",
    links: [
      {
        label: "Open Government Licence",
        href: "https://www.nationalarchives.gov.uk/doc/open-government-licence/",
      },
    ],
  },
  {
    name: "MeteoSwiss and ETH Zurich",
    terms: "Source: MeteoSwiss, CC BY 4.0.",
    links: [
      CC_BY_4,
      {
        label: "MeteoSwiss terms of use",
        href: "https://opendatadocs.meteoswiss.ch/general/terms-of-use",
      },
    ],
  },
  {
    name: "Swedish Meteorological and Hydrological Institute (SMHI)",
    terms: "Source: SMHI, Creative Commons Attribution 4.0 SE.",
    links: [
      {
        label: "SMHI terms",
        href: "https://www.smhi.se/data/om-smhis-data/villkor-for-anvandning",
      },
    ],
  },
  {
    name: "SCAR Reference Antarctic Data for Environmental Research (READER)",
    terms: "Source: SCAR READER, under the UK Open Government Licence v3.0.",
    links: [
      {
        label: "READER catalogue record",
        href: "https://hosted-metadata.bgs.ac.uk/geonetwork/srv/api/records/f6f69041-907e-4ba3-a8ca-4c78b8cd32a8/formatters/xml",
      },
      {
        label: "Open Government Licence v3.0",
        href: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
      },
    ],
  },
  {
    name: "Antarctic Meteorological Research and Data Center (AMRDC)",
    terms: "Source: AMRDC, CC BY 4.0.",
    links: [CC_BY_4, { label: "AMRDC repository", href: "https://amrdcdata.ssec.wisc.edu/about" }],
  },
  {
    name: "National Snow and Ice Data Center, Central Asia data set",
    terms:
      "Williams, M. W. & Konovalov, V. G. (2008). Central Asia Temperature and Precipitation Data, 1879-2003 (G02174, Version 1) [Data set]. National Snow and Ice Data Center, Boulder, Colorado, USA.",
    links: [
      { label: "doi:10.7265/N5NK3BZ8", href: "https://doi.org/10.7265/N5NK3BZ8" },
      { label: "NSIDC data set G02174", href: "https://nsidc.org/data/g02174/versions/1" },
    ],
  },
  {
    name: "United States government networks, the National Weather Service among them",
    terms: "No restrictions on use; credited through NOAA NCEI.",
    links: [{ label: "GHCN-Daily on AWS", href: "https://registry.opendata.aws/noaa-ghcn/" }],
  },
];

/**
 * Suppliers whose own terms were not found: their values are published on NOAA's statement
 * that GHCN-Daily has no restrictions (docs/design/methodology.md, "Station sources and
 * their terms").
 */
export const UNSETTLED_SUPPLIERS: readonly string[] = [
  "the Australian Bureau of Meteorology",
  "Mexico's National Water Commission (CONAGUA)",
  "the RAWS network, through the Western Regional Climate Center",
  "the international collection built from personal contacts",
  "data supplied through the Global Climate Observing System or by governments",
  "RIHMI-WDC in Russia",
  "the China Meteorological Administration",
  "African weather services whose data were released from quarantine",
  "the Fiji Meteorological Service",
  "updates from Belarus, Ukraine and Uzbekistan",
];

/**
 * Suppliers of GHCN-Monthly whose own terms were not found: their values are published on
 * NCEI's distribution of GHCN-Monthly (docs/research/ghcnm-source-terms.md).
 */
export const UNSETTLED_GHCNM_SUPPLIERS: readonly string[] = [
  "the Australian Bureau of Meteorology",
  "RAWS, RIHMI-WDC in Russia, the China Meteorological Administration, the international collection from personal contacts, government-supplied data, African data released from quarantine, and updates from Belarus, Ukraine and Uzbekistan",
  "compilations held by NOAA NCEI or NCAR: the sources of GHCN-Monthly version 2, the Monthly Surface Station Climatology, World Weather Records and colonial-era archives",
  "R. Vose's compilations of maximum and minimum temperatures at NCEI, one of them from FAO",
  "INMET and INPE (Brazil), the International Arctic Research Center, Universitat Rovira i Virgili, the University of Alabama in Huntsville, INTA (Argentina), records of Mexico and Vietnam digitised by NOAA, Universidad de la República and INIA (Uruguay), the States of Jersey Meteorological Department, the International Surface Pressure Databank, INAMHI (Ecuador), the University of Giessen, the India Meteorological Department and MetService (New Zealand)",
];
