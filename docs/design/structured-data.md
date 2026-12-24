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

The French and Greek pages have images in their language, under `/og/fr/` and `/og/el/`.

The address carries `?v=<data version>`, so that services which keep an image by its
address fetch it again after a data update.

Every image is the night scene of the [visual design](visual-design.md) (CLIMATEDIARY-93),
whatever the visitor's theme: its night tokens, its night map colours and its type (Inter
at 400, 600 and 800; the logo's wordmark keeps its bold).

### A country's image

The warming stripes of the country fill a band across the whole width, below the logo:
the same years and values as on its page ([warming stripes](warming-stripes.md)), one
stripe per year of the mean temperature's difference from the 1991–2020 mean, in the
stripes' colours and scale, hatched in the night "no records" tones for a year that is not
shown. The line under the figures names the band's years, which can reach past the last
shown year. The band fades into the page colour, and the
name sits on the part where that colour covers at least 85 % of the stripes, in the type of
a country page's hero. Below come the years and the source ("ERA5 reanalysis" where it is
that) and the headline trend in a few words ("+0.35 °C per decade since 1971", or "no clear
trend" where its 95 % interval includes zero), in the accent where it is a rise.
A series without anomalies (ERA5 in releases made before CLIMATEDIARY-61) is drawn as a
line of its yearly values instead. Where the page names no rate, the image carries the
page's sentence saying why. Without a mean temperature series the image holds the name,
the years of its records and a line of the first shown series, or says that there is no
series yet.

### The home page's image

A globe in space, turned to 20° E, 30° N as the phone's first view is, shows the latest
year of the measurement the map opens on: every country in the night map's colour for its
value, "no records" hatched, ERA5 countries dotted. Beside it are the page's title and
description, the measurement and that year in large type, and over the globe's lower
right the legend with its unit, ends and middle, the "no records" swatch and what the dots
mean. `src/lib/og-globe.ts` draws the globe at build time with d3-geo's orthographic view
from the map's boundary file and the map file, so no MapLibre and no browser is involved.

Every number, stripe, line and country colour is the pipeline's.

### Credits and terms

What a reader must know travels on the picture, since it goes where the page does not: an
image from sample data says so across it; every image points to the terms on `/data/`, and
says so where the drawn values may not be used commercially
([published outputs](published-outputs.md), "Licences"), as its text alternative does.
It carries the credit of each drawn source from the manifest (its first two sentences,
which for ERA5 are the Copernicus notice and disclaimer), the DOI of its citation and,
where the source has a single licence, that licence's name. An image with stripes credits
Professor Ed Hawkins for the idea ([warming stripes](warming-stripes.md), "Credit"); the
home page's image credits Natural Earth for the country shapes. The commercial mark is
worked out per drawn source of the series file or map file, the same check as the stripes
make, since the manifest does not say which of a file's series are the restricted ones.

### Drawing

`src/lib/og.ts` writes the image as SVG and `src/lib/png.ts` turns it into a PNG with
[resvg](https://github.com/thx/resvg-js) at build time, from two static endpoints under
`src/pages/og/`. The night tokens are written out in `og.ts`, since an image cannot read
the stylesheet; a test keeps them equal to those of `global.css`. Text is drawn with the Inter font files of the
`@expo-google-fonts/inter` package (SIL Open Font License) and no system fonts, so
Windows and CI draw the same image. Long names are measured with resvg and shrunk to fit.

About 260 images of around 100 KB each (the home page's about 350 KB) stay far inside the Pages limits
(20,000 files, 25 MiB a file), which the build checks.

## Tests

`tests/build.test.ts` fails when a country page names no preview image or one that is not
in the build, when an image is not 1200×630, or when a page lacks its structured data.
`tests/jsonld.test.ts` and `tests/og.test.ts` cover the contents; the latter also checks
that the images stay under 500 KB.

The JSON-LD of sample pages was checked with the Schema.org validator and Google's Rich
Results Test; the results are kept in the work item.
