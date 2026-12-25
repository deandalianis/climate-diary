// The credits the About page owes, whatever set a build reads (the sample set names only
// itself). What is here in English stays English on every page: names, citations and the words
// a source asks for. The site's own words about a source are the messages of
// messages/<locale>/credits.ts. The wording follows NOTICE.md, docs/research/station-source-terms.md and
// docs/research/ghcnm-source-terms.md; the
// Data page shows what the manifest of the set in use says. No climate values here.

import published from "../../../pipeline/src/climate_diary/publish/sources.json";
import { escapeHtml, quoted, type Lang, type MessageKey } from "./i18n/lang";
import { BOUNDARIES_CREDIT } from "./map/boundaries";

/** A link named by a message, or by a name that is the same in every language. */
export type Link = { href: string } & ({ label: string } | { key: MessageKey });

export const linkText = (l: Lang, link: Link): string =>
  "key" in link ? l.t(link.key) : link.label;

const GWIS_PROFILES: Link = {
  key: "credits.firesProfiles",
  href: "https://gwis.jrc.ec.europa.eu/apps/country.profile/",
};

/** The dataset of the CO2 emissions, for the line beside their charts. */
const EMISSIONS_DATASET: Link = {
  label: "doi:10.5281/zenodo.5569234",
  href: "https://doi.org/10.5281/zenodo.5569234",
};
export const CC_BY_4: Link = {
  key: "credits.ccBy",
  href: "https://creativecommons.org/licenses/by/4.0/",
};

/** Where the towns of the lifetime page come from. */
export const GEONAMES: Link = { label: "GeoNames", href: "https://www.geonames.org/" };

export interface SourceCredit {
  /** The source ID of the pipeline (`gsoy`, ...). */
  id: string;
  name: string;
  /** What Climate Diary uses it for. */
  use: MessageKey;
  /** The credit and notices the source asks for. */
  credit: string;
  /** What Climate Diary adds to the credit, such as what it calculated itself. */
  note?: MessageKey;
  /** The terms: the site's words, or the source's or a licence's name as it is. */
  terms: MessageKey | { quote: string };
  citation?: string;
  /** Words around the citation (`{citation}`), or after it. */
  citationAs?: MessageKey;
  citationNote?: MessageKey;
  links: Link[];
}

export const SOURCE_CREDITS: readonly SourceCredit[] = [
  {
    id: "gsoy",
    name: "Global Summary of the Year (GSOY), version 1",
    use: "credits.gsoyUse",
    credit: "NOAA National Centers for Environmental Information (NCEI).",
    note: "credits.gsoyNote",
    terms: { quote: `${published.gsoy.licence}.` },
    citation:
      "Lawrimore, J., Ray, R., Applequist, S., Korzeniewski, B. & Menne, M. J. (2016). Global Summary of the Year (GSOY), Version 1. NOAA National Centers for Environmental Information.",
    links: [{ label: "doi:10.7289/jwpf-y430", href: "https://doi.org/10.7289/jwpf-y430" }],
  },
  {
    id: "ghcnm",
    name: "Global Historical Climatology Network Monthly (GHCN-Monthly), version 4, adjusted",
    use: "credits.ghcnmUse",
    credit: "NOAA National Centers for Environmental Information (NCEI).",
    terms: { quote: `${published.ghcnm.licence}.` },
    citation:
      "Menne, M. J., Gleason, B. E., Lawrimore, J., Rennie, J. & Williams, C. N. (2017). Global Historical Climatology Network - Monthly Temperature, mean temperature, adjusted (QCF), version 4. NOAA National Centers for Environmental Information.",
    links: [
      { label: "doi:10.7289/V5XW4GTH", href: "https://doi.org/10.7289/V5XW4GTH" },
      {
        key: "credits.ghcnmFlags",
        href: "https://www.ncei.noaa.gov/pub/data/ghcn/v4/ghcnm-flags.txt",
      },
    ],
  },
  {
    id: "cckp_era5",
    name: "ERA5 reanalysis, through the World Bank Climate Change Knowledge Portal",
    use: "credits.era5Use",
    credit:
      "Contains modified Copernicus Climate Change Service information 2026. Neither the European Commission nor ECMWF is responsible for any use that may be made of the Copernicus information or data it contains. ERA5 from ECMWF, Copernicus Climate Data Store, accessed through the World Bank Climate Change Knowledge Portal.",
    note: "credits.era5Note",
    terms: "credits.era5Terms",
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
        key: "credits.era5Entry",
        href: "https://datacatalog.worldbank.org/search/dataset/0065626",
      },
    ],
  },
  {
    id: "gpcc",
    name: "GPCC Precipitation Analysis Monthly, Version 2025, 1.0° (rain gauges)",
    use: "credits.gpccUse",
    credit:
      "Based on data from Deutscher Wetterdienst (DWD), Global Precipitation Climatology Centre (GPCC), averaged over areas and years by Climate Diary.",
    note: "credits.gpccNote",
    terms: { quote: "CC BY 4.0." },
    citation:
      "Rustemeier, E., Finger, P., Schirmeister, Z. & Ziese, M. (2025). GPCC Precipitation Analysis Monthly Version 2025 at 1.0°: Monthly Land-Surface Precipitation Analysis for every Month from Rain-Gauges built on GTS-based and Historical Data.",
    links: [
      CC_BY_4,
      {
        label: "doi:10.5676/DWD_GPCC/MONTHLY_V2025_100",
        href: "https://doi.org/10.5676/DWD_GPCC/MONTHLY_V2025_100",
      },
      { label: "GPCC", href: "https://gpcc.dwd.de" },
    ],
  },
  {
    id: "cckp_cmip6",
    name: "CMIP6 temperature projections, through the World Bank Climate Change Knowledge Portal",
    use: "credits.cmip6Use",
    credit:
      "World Bank Climate Change Knowledge Portal, from NASA NEX-GDDP-CMIP6 and the CMIP6 models; re-based to 1991–2020 by Climate Diary, and not endorsed by the World Bank. We acknowledge the World Climate Research Programme, which, through its Working Group on Coupled Modelling, coordinated and promoted CMIP6. We thank the climate modeling groups for producing and making available their model output, the Earth System Grid Federation (ESGF) for archiving the data and providing access, and the multiple funding agencies who support CMIP6 and ESGF. Climate scenarios used were from the NEX-GDDP-CMIP6 dataset, prepared by the Climate Analytics Group and NASA Ames Research Center using the NASA Earth Exchange and distributed by the NASA Center for Climate Simulation (NCCS).",
    terms: "credits.cmip6Terms",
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
    use: "credits.emissionsUse",
    credit: "Global Carbon Project; R. M. Andrew and G. P. Peters.",
    note: "credits.emissionsNote",
    terms: "credits.emissionsTerms",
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
    use: "credits.firesUse",
    credit:
      "Global Wildfire Information System, European Commission Joint Research Centre, from NASA's burned area product MCD64A1.",
    note: "credits.firesNote",
    terms: { quote: "CC BY 4.0." },
    citation:
      "European Commission, Joint Research Centre (2026). GWIS Country Profile: MODIS Global Monthly Burned Area, 2002–2025 [Data set]. Giglio, L. et al. (2018). The Collection 6 MODIS burned area mapping algorithm and product. Remote Sensing of Environment 217, 72–85.",
    links: [
      CC_BY_4,
      GWIS_PROFILES,
      {
        key: "credits.firesLicence",
        href: "https://gwis.jrc.ec.europa.eu/about-gwis/data-license",
      },
      { label: "doi:10.1016/j.rse.2018.08.005", href: "https://doi.org/10.1016/j.rse.2018.08.005" },
    ],
  },
  {
    id: "wgms_fog",
    name: "Fluctuations of Glaciers database, World Glacier Monitoring Service (WGMS)",
    use: "credits.glaciersUse",
    credit:
      "World Glacier Monitoring Service (WGMS), and the observers and agencies who measure the glaciers.",
    note: "credits.glaciersNote",
    terms: "credits.glaciersTerms",
    citation:
      "WGMS. Fluctuations of Glaciers (FoG) Database. World Glacier Monitoring Service (WGMS), Zurich, Switzerland.",
    citationNote: "credits.glaciersVersion",
    links: [
      { key: "credits.glaciersPolicy", href: "https://wgms.ch/data_policy/" },
      { key: "credits.glaciersVersions", href: "https://wgms.ch/data_databaseversions/" },
    ],
  },
  {
    id: "noaa_gml",
    name: "Atmospheric carbon dioxide",
    use: "credits.co2Use",
    credit:
      "NOAA Global Monitoring Laboratory, Boulder, Colorado, USA; the Mauna Loa record is shared with the Scripps Institution of Oceanography.",
    note: "credits.co2Note",
    terms: "credits.co2Terms",
    citation: "Lan, Tans & Thoning.",
    citationAs: "credits.co2Citation",
    links: [
      { label: "doi:10.15138/9N0H-ZH07", href: "https://doi.org/10.15138/9N0H-ZH07" },
      { key: "credits.co2Trends", href: "https://gml.noaa.gov/ccgg/trends/" },
      { key: "credits.co2Disclaimer", href: "https://gml.noaa.gov/about/disclaimer.html" },
    ],
  },
  {
    id: "nsidc_sea_ice",
    name: "Sea Ice Index (G02135, version 4)",
    use: "credits.seaIceUse",
    credit: "National Snow and Ice Data Center (NSIDC), Boulder, Colorado, USA.",
    terms: "credits.seaIceTerms",
    citation:
      "Fetterer, F., Knowles, K., Meier, W. N., Savoie, M., Windnagel, A. K. & Stafford, T. (2025). Sea Ice Index (G02135, Version 4) [Data set]. National Snow and Ice Data Center, Boulder, Colorado, USA.",
    links: [
      { label: "doi:10.7265/a98x-0f50", href: "https://doi.org/10.7265/a98x-0f50" },
      { key: "credits.seaIceLink", href: "https://nsidc.org/about/data-use-and-copyright" },
    ],
  },
  {
    id: "geonames",
    name: "GeoNames, places with 1,000 people or more",
    use: "credits.townsUse",
    credit: "GeoNames.",
    note: "credits.townsNote",
    terms: { quote: "CC BY 4.0." },
    links: [
      CC_BY_4,
      GEONAMES,
      {
        key: "credits.townsReadme",
        href: "https://download.geonames.org/export/dump/readme.txt",
      },
    ],
  },
  {
    id: "naturalearth",
    name: "Natural Earth country boundaries, 1:10m",
    use: "credits.shapesUse",
    credit: "Made with Natural Earth.",
    terms: "credits.shapesTerms",
    links: [
      { label: "Natural Earth", href: "https://www.naturalearthdata.com/" },
      { key: "credits.termsOfUse", href: "https://www.naturalearthdata.com/about/terms-of-use/" },
    ],
  },
  {
    id: "un_m49",
    name: "Standard country or area codes for statistical use (M49)",
    use: "credits.regionsUse",
    credit: "United Nations Statistics Division.",
    note: "credits.regionsNote",
    terms: "credits.regionsTerms",
    links: [{ key: "credits.regionsLink", href: "https://unstats.un.org/unsd/methodology/m49/" }],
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
 * World Bank portal, GPCC, the Global Carbon Project and GWIS are CC BY 4.0, whose section 3(a)(2) allows
 * a link to them;
 * WGMS asks for its citation, which the Data page gives;
 * NOAA and NSIDC data are public domain with a credit asked; Natural Earth asks for none.
 * The Copernicus notice keeps its own words (docs/design/visual-design.md, "Home's i").
 */
const SHORT_NAMES: readonly (readonly [
  id: string,
  name: string | { key: MessageKey } | { credit: string },
])[] = [
  ["gsoy", "NOAA NCEI"],
  ["ghcnm", "NOAA NCEI"],
  ["cckp_era5", { key: "credits.shortEra5" }],
  ["gpcc", "GPCC (Deutscher Wetterdienst)"],
  ["gcb_fossil_co2", "Global Carbon Project"],
  ["gwis_burned_area", { key: "credits.shortGwis" }],
  ["wgms_fog", "WGMS"],
  ["noaa_gml", { key: "credits.shortCo2" }],
  ["nsidc_sea_ice", "NSIDC"],
  ["geonames", "GeoNames"],
  ["naturalearth", { credit: BOUNDARIES_CREDIT }],
];

/** The notice the Copernicus licence words, with its year, as the manifest gives it. */
const COPERNICUS_NOTICE = /Contains modified Copernicus Climate Change Service information \d{4}/;

const whole = (credit: string): string => credit.replace(/\.$/, "");

/**
 * The short credits line of the home page's "i" and the footer: each source of the set
 * by its short name, once. A source the list does not know keeps its whole credit, and so
 * does every source of the sample set, whose credits say the numbers are made up. The
 * boundary file ships with every build, so its credit closes the line whatever the set.
 * As HTML, since a credit in its own English words says so on a page in another language.
 */
export function mapCredits(
  l: Lang,
  sources: readonly { id: string; credit: string }[],
  sample: boolean,
): string {
  const rank = (id: string): number => {
    const i = SHORT_NAMES.findIndex(([known]) => known === id);
    return i < 0 ? SHORT_NAMES.length : i;
  };
  const english = (text: string) => quoted(l, whole(text)).html;
  const names = [...sources]
    .sort((a, b) => rank(a.id) - rank(b.id))
    .map((source) => {
      const short = SHORT_NAMES[rank(source.id)]?.[1];
      if (sample || short === undefined) return english(source.credit);
      if (typeof short === "string") return escapeHtml(short);
      if ("credit" in short) return english(short.credit);
      const name = escapeHtml(l.t(short.key));
      if (source.id !== "cckp_era5") return name;
      // ERA5 is named with the licence's notice, or in full if the notice is missing.
      const notice = COPERNICUS_NOTICE.exec(source.credit)?.[0];
      return notice ? `${english(notice)} (${name})` : english(source.credit);
    });
  return [...new Set([...names, english(BOUNDARIES_CREDIT)])].join(" · ");
}

/** A supplier of station values inside GSOY and GHCN-Monthly whose terms ask for something. */
export interface SupplierCredit {
  /** The supplier's name, or the message that has it as `{name}` or describes the supplier. */
  name?: string;
  nameAs?: MessageKey;
  /** The terms: the site's words, with `{quote}` where the supplier's own belong. */
  terms?: MessageKey;
  /** A credit or a citation, as the supplier words it. */
  quote?: string;
  links: Link[];
}

export const SUPPLIER_CREDITS: readonly SupplierCredit[] = [
  {
    name: "European Climate Assessment & Dataset (ECA&D)",
    nameAs: "credits.ecadName",
    terms: "credits.ecadTerms",
    quote:
      "We acknowledge the data providers in the ECA&D project: Klein Tank, A. M. G. and coauthors (2002). Daily dataset of 20th-century surface air temperature and precipitation series for the European Climate Assessment. Int. J. of Climatol. 22, 1441–1453.",
    links: [
      { key: "credits.ecadPolicy", href: "https://www.ecad.eu/documents/ECAD_datapolicy.pdf" },
      { label: "ECA&D", href: "https://www.ecad.eu" },
    ],
  },
  {
    name: "European Climate Assessment & Dataset",
    nameAs: "credits.ecadMonthlyName",
    terms: "credits.ecadMonthlyTerms",
    links: [
      { key: "credits.ecadPolicy", href: "https://www.ecad.eu/documents/ECAD_datapolicy.pdf" },
    ],
  },
  {
    name: "Met Office Hadley Centre, HadISD",
    terms: "credits.hadisdTerms",
    quote:
      "British Crown Copyright, Met Office. Dunn, R. J. H. et al. (2012). HadISD: a quality-controlled global synoptic report database for selected variables at long-term stations from 1973–2011. Clim. Past 8, 1649–1679.",
    links: [
      {
        key: "credits.hadisdLink",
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
    terms: "credits.histalpTerms",
    quote:
      "Auer, I. et al. (2007). HISTALP – historical instrumental climatological surface time series of the Greater Alpine Region. Int. J. Climatol. 27, 17–46.",
    links: [
      { key: "credits.histalpLink", href: "https://www.zamg.ac.at/histalp/datasets.php" },
      { key: "credits.ccByNc", href: "https://creativecommons.org/licenses/by-nc/4.0/" },
    ],
  },
  {
    name: "Southeast Asian Climate Assessment & Dataset (SACA&D)",
    terms: "credits.sacadTerms",
    quote: "Source: SACA&D.",
    links: [
      {
        key: "credits.sacadPolicy",
        href: "https://web.archive.org/web/20250329060416id_/https://sacad.bmkg.go.id/documents/SACAD_DataPolicy.pdf",
      },
    ],
  },
  {
    nameAs: "credits.synopticName",
    terms: "credits.synopticTerms",
    links: [
      {
        key: "credits.synopticLink",
        href: "https://www.ncei.noaa.gov/data/global-summary-of-the-day/doc/readme.txt",
      },
    ],
  },
  {
    name: "Community Collaborative Rain, Hail and Snow Network (CoCoRaHS)",
    quote: "CC BY 4.0.",
    links: [
      CC_BY_4,
      {
        key: "credits.cocorahsPolicy",
        href: "https://www.cocorahs.org/Content.aspx?page=datausagepolicy",
      },
    ],
  },
  {
    name: "Environment and Climate Change Canada",
    quote: "Data Source: Environment and Climate Change Canada.",
    links: [
      {
        key: "credits.canadaLicence",
        href: "https://eccc-msc.github.io/open-data/licence/readme_en",
      },
    ],
  },
  {
    nameAs: "credits.climatName",
    terms: "credits.climatTerms",
    links: [
      {
        key: "credits.climatLink",
        href: "https://weather.gov/media/im/wmo_827_enCG-XII-Res40.pdf",
      },
    ],
  },
  {
    name: "The Norwegian Meteorological Institute (MET Norway)",
    quote: "Data from MET Norway, under NLOD and CC BY 4.0.",
    links: [
      CC_BY_4,
      {
        key: "credits.metnoLink",
        href: "https://www.met.no/en/free-meteorological-data/Licensing-and-crediting",
      },
    ],
  },
  {
    name: "Deutscher Wetterdienst",
    quote: "Source: Deutscher Wetterdienst, CC BY 4.0.",
    links: [
      CC_BY_4,
      {
        key: "credits.dwdLink",
        href: "https://opendata.dwd.de/climate_environment/CDC/Terms_of_use.pdf",
      },
    ],
  },
  {
    name: "Japan Meteorological Agency",
    quote:
      "Source: Japan Meteorological Agency website, edited by Climate Diary (Public Data License, version 1.0).",
    links: [{ key: "credits.jmaLink", href: "https://www.jma.go.jp/jma/en/copyright.html" }],
  },
  {
    nameAs: "credits.metOfficeName",
    quote: "Source: Met Office, under the UK Open Government Licence.",
    links: [
      {
        label: "Open Government Licence",
        href: "https://www.nationalarchives.gov.uk/doc/open-government-licence/",
      },
    ],
  },
  {
    nameAs: "credits.meteoswissName",
    quote: "Source: MeteoSwiss, CC BY 4.0.",
    links: [
      CC_BY_4,
      {
        key: "credits.meteoswissLink",
        href: "https://opendatadocs.meteoswiss.ch/general/terms-of-use",
      },
    ],
  },
  {
    name: "Swedish Meteorological and Hydrological Institute (SMHI)",
    quote: "Source: SMHI, Creative Commons Attribution 4.0 SE.",
    links: [
      {
        key: "credits.smhiLink",
        href: "https://www.smhi.se/data/om-smhis-data/villkor-for-anvandning",
      },
    ],
  },
  {
    name: "SCAR Reference Antarctic Data for Environmental Research (READER)",
    quote: "Source: SCAR READER, under the UK Open Government Licence v3.0.",
    links: [
      {
        key: "credits.readerLink",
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
    quote: "Source: AMRDC, CC BY 4.0.",
    links: [CC_BY_4, { key: "credits.amrdcLink", href: "https://amrdcdata.ssec.wisc.edu/about" }],
  },
  {
    nameAs: "credits.centralAsiaName",
    quote:
      "Williams, M. W. & Konovalov, V. G. (2008). Central Asia Temperature and Precipitation Data, 1879-2003 (G02174, Version 1) [Data set]. National Snow and Ice Data Center, Boulder, Colorado, USA.",
    links: [
      { label: "doi:10.7265/N5NK3BZ8", href: "https://doi.org/10.7265/N5NK3BZ8" },
      { key: "credits.centralAsiaLink", href: "https://nsidc.org/data/g02174/versions/1" },
    ],
  },
  {
    nameAs: "credits.usName",
    terms: "credits.usTerms",
    links: [{ key: "credits.usLink", href: "https://registry.opendata.aws/noaa-ghcn/" }],
  },
];

/**
 * Suppliers whose own terms were not found: their values are published on NOAA's statement
 * that GHCN-Daily has no restrictions (docs/design/methodology.md, "Station sources and
 * their terms").
 */
export const UNSETTLED_SUPPLIERS: readonly MessageKey[] = [
  "credits.unsettledBom",
  "credits.unsettledConagua",
  "credits.unsettledRaws",
  "credits.unsettledPersonal",
  "credits.unsettledGcos",
  "credits.unsettledRussia",
  "credits.unsettledChina",
  "credits.unsettledAfrica",
  "credits.unsettledFiji",
  "credits.unsettledUpdates",
];

/**
 * Suppliers of GHCN-Monthly whose own terms were not found: their values are published on
 * NCEI's distribution of GHCN-Monthly (docs/research/ghcnm-source-terms.md).
 */
export const UNSETTLED_GHCNM_SUPPLIERS: readonly MessageKey[] = [
  "credits.unsettledBom",
  "credits.unsettledMonthlyMany",
  "credits.unsettledMonthlyCompiled",
  "credits.unsettledMonthlyVose",
  "credits.unsettledMonthlyOthers",
];
