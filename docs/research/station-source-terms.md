# Use terms of GSOY's station sources

Research for CLIMATEDIARY-52, done on 2026-12-03. It asks which values in the GSOY
archive Climate Diary may publish, given that [the methodology](../design/methodology.md)
requires every published output to allow reuse, commercial use included.

This is a reading of published terms, not legal advice. Where a page could not be read,
the table says so.

GHCN-Monthly's source collections are in [a note of their own](ghcnm-source-terms.md)
(CLIMATEDIARY-68).

## Summary

- GSOY is computed from GHCN-Daily, which merges about thirty sources. Each GSOY value
  carries one source flag. The archive's 22 measurements the pipeline reads use **34
  flags** and, in 540,637 values, none.
- **One source states a non-commercial rule that covers station data: ECA&D** (flag
  `E`, 2,598,213 values, almost all of Europe and parts of the Mediterranean).
- **The synoptic summaries** (`S`, and its successor `2`) carry NCEI's own WMO
  Resolution 40 notice for stations outside the United States.
- **Open terms were read** for United States government data, CoCoRaHS (CC BY 4.0) and
  Environment and Climate Change Canada. Mexico's open-data terms allow commercial use,
  but nothing read ties them to the climate records.
- **No terms were found** for the rest, among them the large international collection
  `I` (India, Brazil, South Africa), Russia, China and the Australian Bureau of
  Meteorology (its site refuses automated reading).
- NOAA distributes GHCN-Daily itself on AWS with the words "There are no restrictions
  on the use of the data", while ECA&D's policy and NCEI's own synoptic readme say
  otherwise for their parts.

## How the values were counted

The `gsoy` and `quality` commands were run on the GSOY archive NCEI last modified on
2026-11-28 (SHA-256 `d82276d333d0fbba292959f704652c4f5121eb80bca55614542785f4204f4bc6`),
giving 25,463,817 values at 85,627 stations for the 22 measurements of
`pipeline/src/climate_diary/sources/gsoy/measurements.json`. "Values" counts every row
of the quality table, "used" those the [quality rules](../design/quality-rules.md) keep.

Two limits:

- The flag is coarse. GSOY gives one source per value, the most frequent one among the
  days behind it ([the GSOY archive](gsoy-archive.md)), so a value flagged `E` can hold
  some days from another source and the other way round. An exact split needs
  GHCN-Daily.
- The columns the pipeline does not read were scanned too. They add no flag of the
  GHCN-Daily list. Soil temperature columns hold 120 values with `3`, `4` or `5` in the
  first attribute field, which the list does not define.

## Counts

| Flag | Source (GHCN-Daily readme 3.35) | Values | Used | Stations | Years | Mean temperature | Precipitation total | Mostly in |
|---|---|---|---|---|---|---|---|---|
| `0` | US Cooperative Summary of the Day | 7,274,831 | 7,274,831 | 17,084 | 1851–2010 | 276,148 | 469,289 | United States |
| `a` | Australian Bureau of Meteorology | 3,389,113 | 3,388,918 | 15,969 | 1832–2026 | 33,501 | 627,262 | Australia |
| `E` | European Climate Assessment & Dataset | 2,598,213 | 2,595,498 | 5,691 | 1763–2026 | 114,499 | 226,591 | 52 countries: Germany, Sweden, Finland, Norway, Netherlands, Spain, United Kingdom |
| `I` | International collection, personal contacts | 2,363,712 | 2,363,287 | 13,679 | 1833–2003 | 11,083 | 445,272 | 124 countries: India, Brazil, South Africa, Russia, Japan |
| `C` | Environment Canada | 2,045,709 | 2,045,684 | 6,272 | 1841–2026 | 92,328 | 114,291 | Canada |
| `m` | Mexican National Water Commission (CONAGUA) | 1,754,983 | 1,754,168 | 4,920 | 1903–2013 | 97,807 | 114,324 | Mexico |
| `6` | CDMP Cooperative Summary of the Day | 1,435,354 | 1,435,354 | 8,886 | 1866–2000 | 70,178 | 94,310 | United States |
| `7` | US Cooperative via WxCoder3 | 1,025,898 | 1,025,898 | 7,486 | 2011–2026 | 46,206 | 63,624 | United States |
| `r` | RIHMI-WDC, Russia | 653,692 | 653,692 | 579 | 1875–2012 | 36,482 | 40,846 | Russia, Kazakhstan, Ukraine |
| none | No source given | 540,637 | – | 29,013 | 1814–2026 | 0 | 0 | mostly snow-depth day counts (519,749) |
| `N` | CoCoRaHS | 430,884 | 430,844 | 13,976 | 1999–2025 | 0 | 83,613 | United States, Canada |
| `T` | SNOTEL, USDA | 423,521 | 423,521 | 858 | 1979–2026 | 20,727 | 30,003 | United States |
| `U` | RAWS, Western Regional Climate Center | 348,823 | 348,823 | 1,475 | 1984–2026 | 29,005 | 0 | United States |
| `W` | WBAN/ASOS from NCDC's ISD | 290,552 | 290,537 | 1,158 | 1998–2025 | 16,063 | 16,605 | United States |
| `X` | US First-Order Summary of the Day | 216,401 | 216,401 | 1,054 | 1872–2012 | 10,546 | 10,511 | United States and 45 others |
| `s` | China Meteorological Administration | 193,971 | 193,971 | 200 | 1951–2012 | 11,388 | 11,458 | China |
| `S` | Global Summary of the Day (synoptic reports) | 161,366 | 103,904 | 2,671 | 1933–2024 | 2,098 | 14,363 | 158 countries: Japan, China, Russia, India |
| `G` | GCOS or other government-supplied data | 104,239 | 104,239 | 260 | 1864–2017 | 8,458 | 0 | 72 countries: Argentina, South Africa, New Zealand, Japan, Turkey |
| `Z` | Datzilla official corrections | 51,836 | 51,836 | 578 | 1844–2026 | 2,312 | 2,762 | United States |
| `R` | NCEI Reference Network | 48,196 | 48,196 | 233 | 2002–2026 | 2,826 | 2,845 | United States |
| `Q` | African data released from "quarantine" | 37,392 | 37,392 | 128 | 1901–1997 | 1,279 | 4,283 | 14 countries: Zimbabwe, Ethiopia, Mozambique, Botswana |
| `K` | US Cooperative, digitised paper forms | 17,678 | 17,678 | 1,585 | 2010–2012 | 884 | 1,136 | United States |
| `1` | National Weather Service CF6 | 15,643 | 15,643 | 812 | 2020–2026 | 786 | 758 | United States |
| `2` | Synoptic Summary of the Day, version 2 | 9,429 | 9,429 | 955 | 2025–2026 | 835 | 23 | 76 countries: Japan, United States, Kazakhstan, China |
| `B` | US ASOS, 2000–2005 | 7,119 | 7,119 | 456 | 2000–2005 | 407 | 440 | United States |
| `H` | High Plains Regional Climate Center | 5,634 | 5,634 | 1,565 | 2018–2026 | 250 | 175 | United States |
| `f` | Fiji Met Service | 4,330 | 4,330 | 25 | 1980–2022 | 0 | 866 | Fiji |
| `F` | US Fort data | 4,218 | 4,218 | 33 | 1845–1932 | 206 | 341 | United States |
| `b` | Belarus update | 4,090 | 4,090 | 47 | 1990–2008 | 0 | 818 | Belarus |
| `z` | Uzbekistan update | 1,915 | 1,915 | 29 | 1990–2006 | 0 | 383 | Uzbekistan |
| `M` | Monthly METAR extract (ASOS) | 1,361 | 1,361 | 119 | 1996–2006 | 116 | 0 | United States |
| `d` | National Weather Service daily messages, via HPRCC | 1,143 | 1,143 | 114 | 2025–2026 | 78 | 35 | United States |
| `u` | Ukraine update | 1,079 | 1,079 | 118 | 2001–2003 | 69 | 0 | Ukraine |
| `A` | US ASOS, since 2006 | 674 | 674 | 40 | 2006–2011 | 27 | 69 | United States |
| `D` | National Weather Service CF6, via HPRCC | 181 | 181 | 20 | 2024–2026 | 8 | 12 | United States |

How much of each European country's yearly mean temperature is flagged `E` (share of
used values): 100 % in Denmark, the Faroe Islands, Åland, Hungary, Luxembourg, the
Netherlands, Jersey, Guernsey, the Isle of Man, Slovenia, Croatia, Slovakia, Sweden and
Finland; over 90 % in Serbia, Ireland, Switzerland, Austria, Germany, Spain, Lebanon,
Norway, Romania, Montenegro, Portugal, Greece, Tunisia, the United Kingdom and Israel;
over 60 % in Greenland, Cyprus, France, Svalbard, Estonia, the Czech Republic, Libya,
Bosnia and Herzegovina, Lithuania, Iceland and Italy.

## Terms

### NOAA, who distributes everything

| Statement | Where |
|---|---|
| NCEI attaches no licence to GSOY; it asks for a citation and disclaims liability | [GSOY archive research](gsoy-archive.md#licence-and-attribution) |
| The GHCN-Daily readme (3.35) has no licence, redistribution or commercial-use text; flag `Q` data were "withheld from public release until permission was granted" | [readme](https://www.ncei.noaa.gov/pub/data/ghcn/daily/readme.txt) |
| The NCEI metadata record of GHCN-Daily states no licence | [C00861](https://www.ncei.noaa.gov/metadata/geoportal/rest/metadata/item/gov.noaa.ncdc:C00861/html) |
| GHCN-Daily on AWS: "There are no restrictions on the use of the data." The page names CC0-1.0 for the datasets of NOAA's open data programme | [AWS registry](https://registry.opendata.aws/noaa-ghcn/) |

NOAA's statement is the broadest permission found, but NOAA cannot give more than its
suppliers gave it, and it does not say that it overrides theirs.

### By source

| Flags | Terms read | Quote | Publish derived values? |
|---|---|---|---|
| `0` `1` `6` `7` `A` `B` `K` `M` `R` `W` `X` `F` `Z` | United States government data. Works of the federal government carry no US copyright (17 U.S.C. § 105); NOAA's statement above | "There are no restrictions on the use of the data." | **Yes**, crediting NOAA NCEI |
| `H` `d` `D` | National Weather Service data passed on by the High Plains Regional Climate Center; none of its own found | – | **Yes** as National Weather Service data |
| `T` | SNOTEL is run by a federal agency (USDA NRCS); its pages did not answer | none found | **Yes** as a federal work |
| `U` | RAWS, through the Western Regional Climate Center; its pages did not answer or were gone | none found | **Not settled** |
| `N` | CoCoRaHS [data usage policy](https://www.cocorahs.org/Content.aspx?page=datausagepolicy) | "Unless otherwise noted, all CoCoRaHS content and data are released under a Creative Commons Attribution 4.0 License." | **Yes**, crediting CoCoRaHS |
| `C` | Environment and Climate Change Canada [end-use licence](https://eccc-msc.github.io/open-data/licence/readme_en), which its [climate data page](https://eccc-msc.github.io/open-data/msc-data/climate_obs/readme_climateobs_en) names | "including for commercial purposes, subject to the terms below." | **Yes**, with "Data Source: Environment and Climate Change Canada". The climate website also keeps an older [limited-use agreement](https://climate.weather.gc.ca/prods_servs/attachment1_e.html) that forbids charging for the data |
| `E` | ECA&D [data policy](https://www.ecad.eu/documents/ECAD_datapolicy.pdf), section 1b, updated 2019-09-16 | "strictly for use in non-commercial research and education projects only" | **No.** Section 1c says derived products ECA&D itself makes are public; it gives others no right to make commercial-use ones |
| `S` `2`, stations outside the US | NCEI [GSOD readme](https://www.ncei.noaa.gov/data/global-summary-of-the-day/doc/readme.txt) (2020), under WMO Resolution 40. `2` is GSOD's successor; no separate terms found. The [AWS page of GSOD](https://registry.opendata.aws/noaa-gsod/) says "There are no restrictions on the use of this data" | for non-US locations "the data or any derived product shall not be provided to other users" | **No**, on the stricter of NOAA's two statements. WMO's [2021 data policy](https://wmo.int/wmo-unified-data-policy-resolution-res1) replaced Resolution 40 and makes "core" data free "with no conditions on use", but does not say which of these values are core or what applies to earlier ones |
| `S` `2`, US stations | As US government data | – | **Yes** |
| `a` | Bureau of Meteorology: `bom.gov.au` refuses automated reading, so its copyright page was not read. A web search reported that the page offers content under CC BY 4.0 | none verified | **Probably**; read the [copyright page](https://www.bom.gov.au/copyright) in a browser to settle it |
| `m` | Mexico's open-data terms "Libre Uso MX", read only in a [2015 copy](https://wiki.openstreetmap.org/wiki/LIBRE_USO_MX); the government portal refused. The general [gob.mx terms](https://www.gob.mx/terminos) allow personal, non-commercial use of site material. Neither names these records | "Commercially exploit the dataset and its contents" | **Not settled** |
| `r` | RIHMI-WDC: `meteo.ru` refused the connection | none found | **Not settled** |
| `s` | China Meteorological Administration: the data centre's pages gave no text. New data rules (order 49, from 2026-11-01) were announced; their text was not found | none found | **Not settled** |
| `I` | Data received through personal contacts; no provider to read | none found | **Not settled** |
| `G` | "GCOS or other government-supplied data"; no single provider | none found | **Not settled** |
| `Q` | Released from quarantine with the permission of African weather services; the permission's conditions are not published | none found | **Not settled** |
| `f` `b` `u` `z` | Fiji Met Service ("courtesy of"), and updates from Belarus, Ukraine and Uzbekistan | none found | **Not settled** |
| none | Cannot be attributed. Mostly the snow-depth day count, which the pipeline does not combine into countries | – | **Not settled** |

"Derived values" means country series, station pages and downloads alike: ECA&D's rule
is on use of the data, and NCEI's synoptic notice names derived products. ECA&D's
[FAQ](https://www.ecad.eu/FAQ/index.php) and policy say nothing about the series NOAA
holds in GHCN-Daily, so nothing read shows that passing them through NOAA lifts the rule.

## What leaving sources out would cost

The `aggregate` and `trends` stages were run again on the same quality table with the
named flags left out. A country has a page series when at least 30 years are shown with
an anomaly ([methodology](../design/methodology.md)). Because the flag is coarse (above),
these are close estimates of an exact split.

| Left out | Countries with a mean temperature series | With a precipitation series | With a mean temperature trend since 1971 | Shown country-years, all measurements |
|---|---|---|---|---|
| Nothing (the run above) | 46 | 49 | 42 | 63,226 |
| `E` | 15 | 18 | 11 | 19,461 |
| `E` `S` `2` | 15 | 18 | 9 | 16,715 |
| `E` `S` `2` `s` `r` `I` | 11 | 14 | 9 | 12,933 |
| Everything but US government (including `H` `d` `D`), `C`, `N`, `a`, `m` | 11 | 13 | 9 | 12,763 |
| Everything but US government (including `H` `d` `D`), `C`, `N` | 8 | 10 | 8 | 9,394 |

The `S` `2` rows leave out US stations too, which the terms do not require.

Leaving out `E` removes the mean temperature series of Austria, Bosnia and Herzegovina,
Croatia, Cyprus, Denmark, Estonia, Finland, France, Germany, Greece, Guernsey, Hungary,
Iceland, Ireland, the Isle of Man, Israel, Jersey, Luxembourg, the Netherlands, Norway,
Poland, Romania, Serbia, Slovakia, Slovenia, Spain, Sweden, Switzerland, Ukraine, the
United Kingdom and Åland, and the precipitation series of most of the same countries,
Belgium, the Czech Republic and North Macedonia among them. For mean temperature the
methodology already shows ERA5 where a country has no station series. Precipitation,
extremes and day counts have no second source today.

## Recommendation

| Sources | Do |
|---|---|
| Open terms read, and US government data (`0` `1` `6` `7` `A` `B` `K` `M` `R` `W` `X` `F` `Z` `H` `d` `D` `T` `N` `C`, US `S` `2`) | Publish, with each supplier's credit |
| `E`, and `S` `2` outside the United States | Leave out of every published output (country series, station pages, downloads). Ask ECA&D (eca@knmi.nl) whether this use is allowed; later, take European stations straight from national services that publish under open licences (not surveyed here) |
| Not settled (`a` `m` `U` `I` `G` `r` `s` `Q` `f` `b` `u` `z`) | Publish on NOAA's "no restrictions" statement, name the suppliers and say their own terms were not found; read the Australian and Mexican pages by hand |
| No flag | Publish only what the pipeline combines; leave the snow-depth day count out of downloads or mark it unattributed |

Publishing the restricted values under their own non-commercial terms is the other
route. It breaks the methodology's rule that every output may be reused commercially,
and ECA&D's rule also limits use to research and education, which a public site may not
count as.

## Decision

Dean, 2026-12-03 (recorded in [the methodology](../design/methodology.md), "Station
sources and their terms"):

- `E`, and `S` `2` outside the United States, are **published in separate files under
  their own non-commercial terms**, so no country loses its series. This was chosen over
  the recommendation above to leave them out.
- Sources with no terms found are **published on NOAA's statement**, named, with the
  note that their own terms were not found.

What stays open under that choice: ECA&D limits use to non-commercial research and
education projects, and nothing read says whether a free public site is one. NCEI's
synoptic notice goes further than non-commercial: it says such data and derived products
of non-US stations are not to be provided to other users. ECA&D answers questions about
its terms at eca@knmi.nl.

