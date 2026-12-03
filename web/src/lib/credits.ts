// The credits the About page owes, whatever set a build reads (the sample set names only
// itself). The wording follows NOTICE.md and docs/research/station-source-terms.md; the
// Data page shows what the manifest of the set in use says. No climate values here.

import published from "../../../pipeline/src/climate_diary/publish/sources.json";

export interface Link {
  label: string;
  href: string;
}

const CC_BY_4: Link = {
  label: "CC BY 4.0 licence",
  href: "https://creativecommons.org/licenses/by/4.0/",
};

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
    use: "Mean temperature on a grid: shown for countries whose stations give no series, and beside a station series as a comparison line with its own trends.",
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
];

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
