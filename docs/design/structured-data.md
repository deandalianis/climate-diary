# Structured data and social preview images

Design for CLIMATEDIARY-25 (review F29). Page metadata is in [page metadata](seo.md).

## Structured data

schema.org as JSON-LD, one `<script type="application/ld+json">` per object in the
shell's `<head>`. Such a script is a data block the browser never runs, so the CSP
([deploy](deploy.md), "Headers") needs no hash for it; `<` is written as `\u003c`, so no
text can close the element. `src/lib/jsonld.ts` builds the objects.

| Page | Objects |
|---|---|
| `/` | `WebSite` |
| `/data/` | `Dataset`: the whole data version |
| Country or region with series | `Dataset`, `BreadcrumbList` |
| Country without any series | `BreadcrumbList` only: there is no data to describe |

A `Dataset` says only what the manifest and the country's series file say:

| Property | Country page | Data page |
|---|---|---|
| `name`, `description` | Country, years, measurements, the trend sentence | The data version, the measurements, the number of sources |
| `temporalCoverage` | First and last shown year, `1959/2025` | The same over every country; the tables also keep years the site does not show, and the description says the years are the shown ones |
| `spatialCoverage` | A `Place` with the country's or region's name | "World" |
| `variableMeasured` | The shown measurements with their units | Every measurement of the manifest |
| `license` | The URLs of the licences of `series/<code>.json` | Those of every licence in the manifest |
| `isBasedOn`, `citation` | The sources of that file, with their credits and citations | Every source |
| `creator` | The Climate Diary project | The same |
| `distribution` | The release assets that hold the country: the zip with its series file and the country series tables | Every release asset |

Where a licence of the data forbids commercial use, the description says that some values
may not be used commercially. A build from the made-up sample says so in every
description.

`distribution` names only files that can be downloaded: assets of the GitHub release of
the data version ([published outputs](published-outputs.md), "The release"). A sample
build has no release, so it has none.

A `BreadcrumbList` is "Countries" (`/countries/`) and then the country.

## Preview images

Every page names a 1200×630 PNG as `og:image` and `twitter:image`, with its size and a
text alternative, and the Twitter card is `summary_large_image`.

| Page | Image |
|---|---|
| Country or region | `/og/country/<slug>.png` |
| Every other page | `/og/site.png` |

The address carries `?v=<data version>`, so that services which keep an image by its
address fetch it again after a data update.

A country's image holds its name, the headline trend of its mean temperature as the page
title words it, the years and the source ("ERA5 reanalysis" where it is that), and a bar
per year of the difference from the 1991–2020 mean: warmer above the line in the charts'
red, colder below it in their blue, no bar for a year that is not shown. A series without
anomalies (ERA5 in releases made before CLIMATEDIARY-61) is drawn as a line of its yearly values. Where the
page names no rate, the image carries the page's sentence saying why. Without a mean
temperature series the image holds the name, the years of its records and a line of the
first shown series, or says that there is no series yet. Every number, bar and line is
the pipeline's.

What a reader must know travels on the picture, since it goes where the page does not: an
image from sample data says so across it; every image points to the terms on `/data/`, and
says so where the drawn values may not be used commercially
([published outputs](published-outputs.md), "Licences"), as its text alternative does.
Under the graphic it carries the drawn source's credit from the manifest (its first two
sentences, which for ERA5 are the Copernicus notice and disclaimer), the DOI of its
citation and, where the source has a single licence, that licence's name. The commercial
mark is worked out per source of the series file, since the manifest does not say which of
a file's series are the restricted ones.

### Drawing

`src/lib/og.ts` writes the image as SVG and `src/lib/png.ts` turns it into a PNG with
[resvg](https://github.com/thx/resvg-js) at build time, from two static endpoints under
`src/pages/og/`. Text is drawn with the Inter font files of the
`@expo-google-fonts/inter` package (SIL Open Font License) and no system fonts, so
Windows and CI draw the same image. Long names are measured with resvg and shrunk to fit.

About 260 images of some tens of kilobytes each stay far inside the Pages limits
(20,000 files, 25 MiB a file), which the build checks.

## Tests

`tests/build.test.ts` fails when a country page names no preview image or one that is not
in the build, when an image is not 1200×630, or when a page lacks its structured data.
`tests/jsonld.test.ts` and `tests/og.test.ts` cover the contents.

The JSON-LD of sample pages was checked with the Schema.org validator and Google's Rich
Results Test; the results are kept in the work item.
