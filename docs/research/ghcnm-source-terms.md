# Use terms of GHCN-Monthly's source collections

Research for CLIMATEDIARY-68, done on 2026-12-03. It asks of GHCN-Monthly what
[the GSOY source terms](station-source-terms.md) asked of GSOY: which values may be
published for any use, commercial use included
([methodology](../design/methodology.md)).

This is a reading of published terms, not legal advice. Where a page could not be read,
the tables say so.

## Summary

- NCEI's [`ghcnm-flags.txt`](https://www.ncei.noaa.gov/pub/data/ghcn/v4/ghcnm-flags.txt)
  names **91 source flags**; 89 occur in the run counted below.
- **Four more collections than GSOY's two are non-commercial:** ECA&D's monthly series
  (flag `k`, which the list calls only `knmi`; identified below), the Met Office's HadISD
  (`]`), HISTALP (`h`) and SACA&D (`:`). ECA&D (`E`) and, outside the United States, the
  synoptic summaries (`S`) were already known.
- **34 flags have open terms** or are United States government data or WMO climate
  reports.
- **For 50 flags nothing read settles the terms**, most of them compilations of NCEI's
  own, and for one (Australia, `a`) they are probably open.
- The databank that most of these flags come from states no terms of its own that
  forbid or grant reuse: NCEI's record of its source files says "No constraint
  information available".

| Publish derived values? | Flags | Station-years |
|---|---|---|
| Yes | 34 | 547,299 |
| Probably | 1 | 30,615 |
| Not settled | 50 | 266,735 |
| **No** | 5 (`E` `k` `]` `h` `:`) | 140,299 |
| **No** outside the United States | 1 (`S`) | 54,468 |

A station-year can carry several flags, so the rows add up to more than the 1,018,562
station-years there are.

## How the values were counted

The quality table of a full run on GHCN-Monthly 4.0.1.20261202, adjusted mean
temperature (archive SHA-256
`c9a8af30ca48737362db06691b74bede63dd98d34db788db1f81521da73272d7`), holds 1,018,562
station-years, all used by the [quality rules](../design/quality-rules.md). GHCN-Monthly
gives one source flag per month, so the flags were read from the `attributes` column:

- **Used**: station-years with the flag in at least one month. This is what the
  restricted split goes by ([published outputs](../design/published-outputs.md),
  "Restricted values").
- **All 12 months**: station-years whose `source_flag` is the flag.

## How the collections were identified

Flags marked GHCND in NCEI's list are GHCN-Daily's, covered in
[the GSOY source terms](station-source-terms.md). Most others name a source of the
International Surface Temperature Initiative's databank. Its release paper
([Rennie et al. 2014](https://doi.org/10.1002/gdj3.8), read in the
[Maynooth copy](https://mural.maynoothuniversity.ie/6476/1/PT_databank.pdf)) says who
supplied each, and the names in brackets in the table are its names. NCEI's databank
folders now answer "not found", so their per-source readme files were not read.

- **`russsource`** is not a Russian supplier. The paper's table calls it "Max/Min
  Stations from R. Vose NCDC", and the databank's
  [technical report](https://web.archive.org/web/20240612051225id_/https://www.ncei.noaa.gov/pub/data/globaldatabank/monthly/stage3/ISTI_Databank_Technical_Report_v1.1.0.pdf)
  (version 1.1.0) says it was split into the individual sources behind it, 20 of which
  were merged: the 20 flags of that name. Who supplied each of them is not stated.
- **`knmi` is ECA&D.** This is an inference; nothing read says it in one sentence. The
  paper's list of sources has three of the European Climate Assessment, one of them
  monthly. Its merge order names no source after the assessment, but has `knmi`, and
  KNMI, the Royal Netherlands Meteorological Institute, runs ECA&D.
  The flag's 1,797 stations lie in ECA&D's region (Europe, North Africa, the eastern
  Mediterranean and Central Asia; Germany 23,337 station-years, Italy 4,018, the United
  Kingdom 3,376). 609 of them have GSOY mean temperature flagged `E`: of the 1,373
  station-years in both, 1,223 agree within 0.5 °C (median difference 0.06 °C), although
  GHCN-Monthly's values are homogenised and GSOY's are not.

## Every flag

The letters in "Terms" name the rows of the next table.

| Flag | Collection | Used | All 12 months | Stations | Years | Terms | Publish derived values? |
|---|---|---|---|---|---|---|---|
| `0` | US Cooperative Summary of the Day | 251,256 | 248,283 | 8,835 | 1869–2010 | us | Yes |
| `C` | Environment Canada | 88,287 | 87,569 | 3,562 | 1841–2025 | eccc | Yes |
| `E` | European Climate Assessment & Dataset | 68,256 | 65,328 | 2,044 | 1706–2025 | ecad | **No** |
| `"` | GHCN-Monthly version 2 sources (`ghcnsource`) | 64,436 | 63,505 | 2,854 | 1702–1994 | ncei-comp | Not settled |
| `6` | CDMP Cooperative Summary of the Day | 58,569 | 57,309 | 3,900 | 1868–1994 | us | Yes |
| `S` | Global Summary of the Day (synoptic reports) | 54,468 | 39,059 | 3,594 | 1929–2025 | synoptic | **No** outside the US |
| `k` | European Climate Assessment & Dataset, monthly (`knmi`) | 48,014 | 46,606 | 1,797 | 1726–2014 | ecad (see below) | **No** |
| `7` | US Cooperative via WxCoder3 | 43,100 | 39,692 | 4,800 | 2011–2025 | us | Yes |
| `r` | RIHMI-WDC, Russia | 41,492 | 40,562 | 579 | 1875–2013 | gsoy | Not settled |
| `\|` | CLIMAT reports, Met Office (`climat-uk`) | 32,607 | 19,944 | 2,801 | 2000–2023 | wmo | Yes |
| `a` | Australian Bureau of Meteorology | 30,615 | 30,139 | 1,221 | 1856–2025 | gsoy | Probably |
| `U` | RAWS, Western Regional Climate Center | 28,335 | 28,332 | 1,293 | 1984–2025 | gsoy | Not settled |
| `_` | Vose's maximum and minimum compilation (`russsource-ghcn`) | 26,202 | 25,889 | 1,055 | 1864–2004 | vose | Not settled |
| `T` | SNOTEL, USDA | 19,868 | 19,868 | 651 | 1983–2025 | us | Yes |
| `W` | WBAN/ASOS from ISD | 16,173 | 13,989 | 966 | 1998–2025 | us | Yes |
| `I` | International collection, personal contacts | 15,782 | 14,715 | 656 | 1833–2003 | gsoy | Not settled |
| `]` | Met Office HadISD (`hadisd`) | 13,267 | 11,401 | 1,435 | 1973–2013 | hadisd | **No** |
| `y` | Vose's maximum and minimum compilation (`russsource-australia`) | 11,711 | 11,673 | 439 | 1858–2005 | vose | Not settled |
| `J` | Colonial-era archives (`colonialera`) | 11,511 | 11,436 | 521 | 1819–1996 | ncei-comp | Not settled |
| `h` | HISTALP (`histalp`) | 11,345 | 11,304 | 126 | 1760–2013 | histalp | **No** |
| `s` | China Meteorological Administration | 11,036 | 11,036 | 200 | 1951–2012 | gsoy | Not settled |
| `{` | World Weather Records, WMO (`wwr`) | 11,025 | 10,535 | 1,089 | 1924–1990 | ncei-comp | Not settled |
| `X` | US First-Order Summary of the Day | 9,235 | 8,064 | 885 | 1873–2013 | us | Yes |
| `G` | GCOS or other government-supplied data | 8,470 | 7,842 | 258 | 1864–2017 | gsoy | Not settled |
| `=` | Norwegian Meteorological Institute (`eklima`) | 7,149 | 7,135 | 250 | 1818–2012 | metno | Yes |
| `w` | Monthly Surface Station Climatology, NCAR (`wmssc`) | 6,851 | 6,715 | 377 | 1841–2013 | ncei-comp | Not settled |
| `@` | NSIDC Central Asia data set (`central-asia`) | 5,934 | 5,857 | 151 | 1875–2003 | nsidc | Yes |
| `i` | INMET, Brazil (`brazil-inmet`) | 4,628 | 4,480 | 258 | 1961–2012 | national | Not settled |
| `P` | CLIMAT reports, NCEI (`climat-ncdc`) | 4,513 | 860 | 1,895 | 2008–2025 | wmo | Yes |
| `v` | Vose's maximum and minimum compilation (`russsource-mexico`) | 4,048 | 4,023 | 222 | 1906–2003 | vose | Not settled |
| `Z` | Datzilla corrections | 3,721 | 2,212 | 1,896 | 1846–2025 | us | Yes |
| `t` | Vose's maximum and minimum compilation (`russsource-south_africa`) | 3,088 | 3,078 | 189 | 1960–2001 | vose | Not settled |
| `H` | High Plains Regional Climate Center | 2,890 | 407 | 1,969 | 2004–2025 | us | Yes |
| `R` | NCEI Reference Network | 2,529 | 2,527 | 143 | 2002–2025 | us | Yes |
| `K` | US Cooperative, digitised paper forms | 2,364 | 666 | 1,920 | 2010–2012 | us | Yes |
| `?` | Deutscher Wetterdienst (`germany`) | 2,280 | 2,243 | 57 | 1811–1994 | dwd | Yes |
| `3` | Preliminary CLIMAT reports (`climat-prelim`) | 2,036 | 170 | 1,281 | 2019–2025 | wmo | Yes |
| `&` | Monthly Climatic Data for the World, unpublished (`mcdw-unpublished`) | 1,903 | 18 | 809 | 1986–2018 | wmo | Yes |
| `` ` `` | Vose's maximum and minimum compilation (`russsource-conus_climat`) | 1,686 | 1,655 | 39 | 1872–2003 | vose | Not settled |
| `[` | International Arctic Research Center, Alaska (`arctic`) | 1,685 | 1,630 | 61 | 1881–1999 | national | Not settled |
| `'` | Vose's maximum and minimum compilation (`russsource-climat`) | 1,511 | 633 | 403 | 1995–2004 | vose | Not settled |
| `<` | Met Office historic station data (`ukmet-hist`) | 1,510 | 1,470 | 30 | 1855–2013 | ukmo | Yes |
| `q` | Vose's maximum and minimum compilation (`russsource-new_zealand`) | 1,507 | 1,489 | 34 | 1863–1994 | vose | Not settled |
| `Q` | African data released from quarantine | 1,182 | 1,153 | 53 | 1944–1990 | gsoy | Not settled |
| `,` | CLIMAT reports in BUFR (`climat-bufr`) | 1,145 | 17 | 797 | 2010–2024 | wmo | Yes |
| `+` | Universitat Rovira i Virgili (`spain`) | 982 | 952 | 20 | 1850–2004 | national | Not settled |
| `;` | Japan Meteorological Agency (`japan`) | 955 | 913 | 59 | 1897–2010 | jma | Yes |
| `9` | University of Alabama in Huntsville (`east-africa`) | 952 | 923 | 56 | 1892–2004 | national | Not settled |
| `g` | Vose's maximum and minimum compilation (`russsource-brazil`) | 925 | 919 | 41 | 1911–1978 | vose | Not settled |
| `2` | INTA, Argentina (`argentina`) | 924 | 913 | 30 | 1952–2011 | national | Not settled |
| `>` | Vose's maximum and minimum compilation (`russsource-australia_de`) | 824 | 812 | 25 | 1902–1992 | vose | Not settled |
| `b` | Belarus update | 772 | 457 | 45 | 1990–2009 | gsoy | Not settled |
| `f` | Vose's maximum and minimum compilation (`russsource-argentina`) | 720 | 549 | 32 | 1961–1990 | vose | Not settled |
| `}` | Monthly Climatic Data for the World, NCEI (`mcdw`) | 559 | 458 | 162 | 1987–2013 | wmo | Yes |
| `m` | Mexico, digitised by NOAA's CDMP (`mexico`) | 541 | 488 | 27 | 1883–2013 | national | Not settled |
| `x` | Vose's compilation, from FAO (`russsource-fao`) | 531 | 502 | 61 | 1950–1990 | vose, fao | Not settled |
| `8` | Environment Canada, raw monthly (`canada-raw`) | 501 | 443 | 90 | 1873–2011 | eccc | Yes |
| `o` | Vose's maximum and minimum compilation (`russsource-iran`) | 474 | 468 | 19 | 1951–1995 | vose | Not settled |
| `.` | Universidad de la República, Uruguay (`uruguay`) | 396 | 346 | 9 | 1907–2005 | national | Not settled |
| `B` | US ASOS, 2000–2005 | 388 | 0 | 388 | 2005–2005 | us | Yes |
| `z` | Uzbekistan update | 376 | 344 | 26 | 1990–2006 | gsoy | Not settled |
| `*` | SCAR READER (`antarctica-scar-reader`) | 369 | 352 | 21 | 1904–2011 | reader | Yes |
| `L` | Vose's maximum and minimum compilation (`russsource-cuba`) | 357 | 356 | 10 | 1951–1994 | vose | Not settled |
| `!` | University of Alabama in Huntsville (`uganda`) | 341 | 341 | 18 | 1905–2011 | national | Not settled |
| `#` | Antarctic Meteorological Research Center, automatic stations (`antarctica-aws`) | 312 | 298 | 29 | 1984–2014 | amrc | Yes |
| `F` | US Forts | 309 | 286 | 41 | 1861–1931 | us | Yes |
| `M` | Monthly METAR extract | 307 | 112 | 211 | 1996–2007 | us | Yes |
| `u` | Ukraine update | 297 | 225 | 101 | 2000–2008 | gsoy | Not settled |
| `^` | Vose's maximum and minimum compilation (`russsource-australia_wwr`) | 235 | 226 | 12 | 1941–2000 | vose | Not settled |
| `V` | Vietnam, digitised by NOAA's CDMP (`vietnam`) | 234 | 234 | 21 | 1880–1919 | national | Not settled |
| `l` | Vose's maximum and minimum compilation (`russsource-chile`) | 224 | 203 | 10 | 1901–1992 | vose | Not settled |
| `\` | Vose's maximum and minimum compilation (`russsource-antarctica`) | 198 | 184 | 7 | 1957–2005 | vose | Not settled |
| `O` | Vose's maximum and minimum compilation (`russsource-indonesia`) | 193 | 192 | 24 | 1957–1975 | vose | Not settled |
| `A` | US ASOS, since 2006 | 151 | 11 | 137 | 2007–2012 | us | Yes |
| `~` | Vose's maximum and minimum compilation (`russsource-ak_hi_climat`) | 118 | 113 | 9 | 1893–1951 | vose | Not settled |
| `c` | States of Jersey Meteorological Department (`channel-islands`) | 109 | 109 | 1 | 1894–2010 | national | Not settled |
| `Y` | Vose's maximum and minimum compilation (`russsource-fwa`) | 100 | 100 | 10 | 1914–1983 | vose | Not settled |
| `-` | INIA, Uruguay (`uruguay-inia`) | 88 | 68 | 4 | 1972–2008 | national | Not settled |
| `/` | International Surface Pressure Databank (`ispd-tunisia-morocco`) | 49 | 49 | 5 | 1924–1962 | national | Not settled |
| `e` | INAMHI, Ecuador (`ecuador`) | 40 | 39 | 1 | 1965–2010 | national | Not settled |
| `n` | Vose's maximum and minimum compilation (`russsource-greece`) | 26 | 25 | 6 | 1951–1958 | vose | Not settled |
| `j` | University of Giessen (`giessen`) | 23 | 21 | 5 | 1892–1936 | national | Not settled |
| `d` | MeteoSwiss and ETH Zurich (`swiss-digihom`) | 22 | 22 | 1 | 1836–1862 | meteoswiss | Yes |
| `$` | Antarctic Meteorological Research Center, Palmer Station (`antarctica-palmer`) | 21 | 21 | 1 | 1990–2013 | amrc | Yes |
| `D` | National Weather Service CF6 via HPRCC | 19 | 0 | 19 | 2025–2025 | us | Yes |
| `:` | Southeast Asian Climate Assessment & Dataset (`sacad_non-blended`) | 10 | 8 | 1 | 1969–2001 | sacad | **No** |
| `1` | INPE, Brazil (`brazil`) | 7 | 0 | 3 | 2009–2011 | national | Not settled |
| `4` | India Meteorological Department (`india`) | 6 | 2 | 4 | 2009–2012 | national | Not settled |
| `p` | MetService, New Zealand (`pitcairnisland`) | 1 | 1 | 1 | 2006–2006 | national | Not settled |
| `5` | Swedish GCOS Surface Network (`gsn-sweden`) | 0 | 0 | 0 | – | smhi | Yes |
| `N` | CoCoRaHS | 0 | 0 | 0 | – | cocorahs | Yes |

## Terms

| Terms | Terms read | Quote | Publish derived values? |
|---|---|---|---|
| us | United States government data; [the GSOY source terms](station-source-terms.md), which read NOAA's [AWS statement](https://registry.opendata.aws/noaa-ghcn/) | "There are no restrictions on the use of the data." | **Yes**, crediting NOAA NCEI |
| eccc | Environment and Climate Change Canada [end-use licence](https://eccc-msc.github.io/open-data/licence/readme_en). For `8` the paper names Environment Canada as supplier; no separate terms for those files | "including for commercial purposes, subject to the terms below." | **Yes**, with "Data Source: Environment and Climate Change Canada" |
| cocorahs | As in [the GSOY source terms](station-source-terms.md); no values in this run | "released under a Creative Commons Attribution 4.0 License." | **Yes**, crediting CoCoRaHS |
| ecad | ECA&D [data policy](https://www.ecad.eu/documents/ECAD_datapolicy.pdf), section 1b | "strictly for use in non-commercial research and education projects only" | **No** |
| histalp | HISTALP [datasets page](https://www.zamg.ac.at/histalp/datasets.php); GeoSphere Austria's data hub lists "HISTALP - Homogenisierte Stationsdaten und abgeleitete Datensätze" under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Its [station page](https://www.zamg.ac.at/histalp/dataset/station.php) also asks users of most non-Austrian series to notify, or get permission from, the national provider | "All HISTALP Data are provided for non-commerical research" (sic) | **No** |
| sacad | SACA&D data policy, section 1b, read in the [Internet Archive's copy of 2025-03-29](https://web.archive.org/web/20250329060416id_/https://sacad.bmkg.go.id/documents/SACAD_DataPolicy.pdf); the site itself was under maintenance | "strictly for use in non-commercial research and education projects only" | **No** |
| hadisd | HadISD [terms and conditions](https://www.metoffice.gov.uk/hadobs/hadisd/terms_and_conditions.html); the [current page](https://www.metoffice.gov.uk/hadobs/hadisd/) names the same Non-Commercial Government Licence. The terms add that some data may carry owners' restrictions, and: "Any redistribution of this product should be accompanied by a similar statement of usage policy." | "The data are available for non-commercial use with attribution to the data providers." | **No**, at US stations too: the licence is on the product |
| synoptic | As in [the GSOY source terms](station-source-terms.md) | "the data or any derived product shall not be provided to other users" | **No** outside the United States |
| metno | Norwegian Meteorological Institute, [licensing and crediting](https://www.met.no/en/free-meteorological-data/Licensing-and-crediting) | "licensed under Norwegian license for public data (NLOD) and Creative Commons 4.0 BY" | **Yes**, crediting MET Norway |
| dwd | DWD, [terms of use of the climate data centre](https://opendata.dwd.de/climate_environment/CDC/Terms_of_use.pdf). They cover its open data, not the databank's copy by name | "The Creative Commons BY 4.0 - Licence \"CC BY 4.0\" apply." | **Yes**, crediting DWD |
| jma | Japan Meteorological Agency, [website terms](https://www.jma.go.jp/jma/en/copyright.html), which cover website content | "may be used in accordance with the terms and conditions of use stipulated in Public Data License (Version 1.0)" | **Yes**, citing JMA |
| ukmo | Met Office "Historical monthly data for meteorological stations", as listed on data.gov.uk. Another listing there, "Historical Station Observations", names a "Fair Usage" page that no longer exists | "UK Open Government Licence (OGL)" | **Yes**, crediting the Met Office |
| meteoswiss | MeteoSwiss [open data terms](https://opendatadocs.meteoswiss.ch/general/terms-of-use). The paper also names ETH Zurich | "may be reused without restriction" | **Yes**, "Source: MeteoSwiss" |
| smhi | SMHI [terms for its data](https://www.smhi.se/data/om-smhis-data/villkor-for-anvandning); no values in this run | "licensvillkoren Creative commons Erkännande 4.0 SE" | **Yes**, crediting SMHI |
| reader | The [catalogue record of READER](https://hosted-metadata.bgs.ac.uk/geonetwork/srv/api/records/f6f69041-907e-4ba3-a8ca-4c78b8cd32a8/formatters/xml) | "This dataset is supplied under the Open Government Licence v3.0" | **Yes**, crediting SCAR READER |
| amrc | Antarctic Meteorological Research [data repository](https://amrdcdata.ssec.wisc.edu/about), which covers what it holds today; the centre's own site did not answer | "open-access use via the Creative Commons CC-BY 4.0 license" | **Yes**, crediting the AMRC |
| nsidc | NSIDC [data set G02174](https://nsidc.org/data/g02174/versions/1) and its [citation policy](https://nsidc.org/about/data-use-and-copyright); no restriction found | "As a condition of use, NSIDC requests that authors include a data citation" | **Yes**, citing the data set |
| wmo | WMO [Resolution 40](https://weather.gov/media/im/wmo_827_enCG-XII-Res40.pdf), Annex 1 item 5, "to be exchanged without charge and with no conditions on use"; the [2021 policy](https://wmo.int/wmo-unified-data-policy-resolution-res1) that replaced it keeps core data free of conditions. Whether each station is in the networks meant was not checked, and the Met Office's decoding (`climat-uk`) has no terms of its own that were found | "data in CLIMAT/CLIMAT TEMP and CLIMAT SHIP/CLIMAT TEMP SHIP codes" | **Yes**, crediting NOAA NCEI |
| gsoy | As in [the GSOY source terms](station-source-terms.md): `a` probably open, the rest without terms found | – | `a` **Probably**; the rest **Not settled** |
| ncei-comp | Compilations held by NCEI or NCAR (GHCN-Monthly version 2's sources, the Monthly Surface Station Climatology, World Weather Records, colonial-era archives). No terms found; NCAR's data archive was not read (its certificate was refused) | none found | **Not settled** |
| vose | NCEI compilation by R. Vose of sources not named. No terms found | none found | **Not settled** |
| fao | FAO's [website terms](https://www.fao.org/contact-us/terms/en/) limit its general content to non-commercial use and put statistical databases under an open data policy. Nothing read ties either to these station records | none that names the records | **Not settled** |
| national | See below | none that names the records | **Not settled** |

The collections under "national":

| Flags | What was tried |
|---|---|
| `m` `V` | Digitised in NOAA's Climate Database Modernization Program from Mexican and Vietnamese records; no terms found for the records |
| `c` | Jersey's government site blocks automated reading |
| `i` | INMET's portal reset the connection |
| `1` | INPE's terms were not read |
| `2` | argentina.gob.ar licenses its web content under CC BY 4.0; nothing ties that to INTA's records |
| `-` | INIA's site refuses automated reading |
| `e` `4` `p` `j` `.` `9` `!` | The suppliers' sites, where they answered, showed no terms for the records |
| `/` | The International Surface Pressure Databank's page at NCAR was not read |
| `+` `[` | A search found no terms of Universitat Rovira i Virgili's or the International Arctic Research Center's data sets |

### The databank itself

| Statement | Where |
|---|---|
| "No constraint information available" (use constraints of the source files) | [Stage 1 record, C00847](https://www.ncei.noaa.gov/metadata/geoportal/rest/metadata/item/gov.noaa.ncdc:C00847/html) |
| Asks for a citation and disclaims liability | [Stage 3 record, C00849](https://www.ncei.noaa.gov/metadata/geoportal/rest/metadata/item/gov.noaa.ncdc:C00849/html) |
| The paper, itself under CC BY, states no terms for the data; it calls the databank open and transparent | [Rennie et al. 2014](https://doi.org/10.1002/gdj3.8) |
| GHCN-Monthly's readme states no licence | [readme](https://www.ncei.noaa.gov/pub/data/ghcn/v4/readme.txt) |

NOAA's "no restrictions" sentence is about GHCN-Daily. Publishing the unsettled databank
collections on it would rest on less than it does for GSOY.

## What restricting the four would change

The split makes a whole country series restricted when one used value of it is
([published outputs](../design/published-outputs.md), "Restricted values"), and the
synoptic summaries already do that to most GHCN-Monthly series. Of the 122 countries
whose GHCN-Monthly series has 30 or more shown years with an anomaly:

| Restricted flags | Series free of restricted values | Station-years in the restricted files |
|---|---|---|
| `E`, and `S` outside the United States (today) | 10 | 268,214 |
| also `k` `]` `h` `:` | 4 (American Samoa, Guam, Marshall Islands, Puerto Rico) | 349,865 |

The six that would stop being free are Guernsey, the Isle of Man, Jersey, Liechtenstein,
Saint Helena and the **United States** (HadISD values at US stations). 72,590
station-years carry one of the four flags.

Restricting removes nothing: the site shows restricted series as it shows the others, and
only their reuse is limited. Before the decision, `ghcnm-unchecked` already kept every GHCN-Monthly
file from commercial use.

## What leaving them out would cost

The `aggregate` and `trends` stages were run again on the same quality table without the
station-years carrying the named flags. This counts GHCN-Monthly series only; whether
GSOY or ERA5 would stand in on a country page was not run.

| Left out of every output | Countries with 30 or more shown years | With a trend since 1971 | Shown country-years |
|---|---|---|---|
| Nothing | 122 | 106 | 11,577 |
| `]` | 114 | 101 | 10,986 |
| `k` `]` `h` `:` | 108 | 100 | 10,338 |

- Leaving out `]` loses Bermuda, Belize, Brazil, Egypt, Lebanon, Peru, Saint Pierre and
  Miquelon, Trinidad and Tobago and Tuvalu, and gains North Korea. The United States
  series keeps its 132 shown years from 1894 and is free of restricted values again; with
  `k` `h` `:` restricted, six series are free (those four, Saint Helena and the United
  States).
- Leaving out all four loses Bulgaria, Belize, Bermuda, Brazil, Egypt, Guernsey, the
  Isle of Man, Jersey, Lebanon, Liechtenstein, North Macedonia, Peru, Saint Pierre and
  Miquelon, Trinidad and Tobago and Tuvalu, and gains North Korea. Italy's series falls
  from 130 shown years from 1879 to 74 from 1951.

## Recommendation

| Collections | Do |
|---|---|
| `k` `]` `h` `:` | Treat like ECA&D: restricted everywhere, in the files marked restricted, each under its own licence, HadISD's with its statement of usage |
| Flags with open terms | Publish, with each supplier's credit |
| `a` and the unsettled | Publish on NCEI's distribution, as GSOY's unsettled sources are, named, with the note that their own terms were not found; remove `ghcnm-unchecked`. The basis is weaker than for GSOY (above). Keeping `ghcnm-unchecked` instead keeps every GHCN-Monthly file from commercial use |

## Decision

Dean, 2026-12-03:

- `k` `]` `h` `:` are **kept and published as ECA&D's values are**: restricted everywhere,
  in the files marked restricted, each under its own terms. Chosen over leaving HadISD, or
  all four, out of every output.
- `a` and the unsettled flags are **published on NCEI's distribution**, named, with the
  note that their own terms were not found, and `ghcnm-unchecked` is removed, though the
  basis is weaker than for GSOY (above).

For the licence texts, CLIMATEDIARY-80 also read, the same day: HadISD's terms in full
(Crown copyright, WMO Resolution 40, owners' restrictions), HISTALP's condition that
sources be acknowledged, MeteoSwiss's CC BY 4.0 with no implied endorsement, JMA's rule
that edited content be said to be edited, the citation of NSIDC G02174, and the name
Antarctic Meteorological Research and Data Center.

The pipeline applies this since CLIMATEDIARY-80
([published outputs](../design/published-outputs.md#licences)). What stays open, as for
ECA&D: some of these terms allow non-commercial research only, and nothing read says
whether a free public site is that.
