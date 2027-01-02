# Page metadata, sitemap, robots and icons

Design for CLIMATEDIARY-24. The 2023 site had one static title, no description, no
sitemap and a favicon that broke on `/about` (review F27, F30). Preview images and
structured data are in [structured data and preview images](structured-data.md).

## Site address

Canonical URLs, `og:url`, the sitemap and `robots.txt` use `site` in
`web/astro.config.mjs`: `https://climatediary.org` ([hosting](hosting.md)), unless
the build is given `SITE_URL`. The site is served from the root of that address.

## What each page says

`src/components/PageMeta.astro`, in the shell's `<head>`: title (with " · Climate
Diary" where both fit in 60 characters, about what search results show), description, canonical URL, Open Graph (`type`, `site_name`, `locale`, `title`,
`description`, `url`, `image`) and a `summary_large_image` Twitter card. Every page passes
its own title and description; those that depend on the data are put together in
`src/lib/seo.ts`.

| Page | Title | Description |
|---|---|---|
| `/` | World climate map and the years of the default map | Those years and how many measurements the map has |
| `/countries/` | Climate records by country and region | How many of each |
| Country with mean temperature | "Greece temperature by year, 1959–2025"; without the years where a long name would take it past 60 characters | The page's trend sentence, with its interval and source; "ERA5 reanalysis" also before the sentence ([methodology](methodology.md): every number from it says so) |
| Country without it | "…: climate records 1959–2025" | The measurements it shows |
| Country without any series | "…: no climate series yet" | The same in a sentence |
| `/data/` | "Climate data by country: CSV downloads" | The version and the number of sources |
| `/about/`, `/methodology/`, `/privacy/`, `/use-with-ai/` | Fixed | Fixed |

Numbers are the pipeline's. A country's title has the words people search for and no
climate number, so the source and the trend are the description's to give
(CLIMATEDIARY-129; before that, titles held both and were cut in search results).

The 404 page is the answer to any unknown address, so it has no canonical URL or
`og:url` and is always `noindex`.

## Search engines

- **Sample data.** A build from the made-up sample marks every page `noindex`. The
  deployed site is built from a data release and is indexable; CI refuses a build where
  a page other than the 404 page is `noindex` or two pages share a title or description
  ([deploy](deploy.md), "Data").
- **Per-deploy addresses.** Cloudflare serves every per-deploy address with
  `X-Robots-Tag: noindex`; their canonical URLs name the production site.
- **Robots.** `/robots.txt` allows everything, so that crawlers can read the `noindex`,
  and names the sitemap.
- **Languages.** Every page names its address in each language with `hreflang`, in its head and
  in the sitemap, and has a canonical address of its own ([translations](translations.md),
  "Each page's head").
- **Sitemap.** `/sitemap.xml` lists, in every language, the pages of the navigation, the privacy page,
  the contact page where the build has its form ([contact](contact.md)) and every country page.
  `lastmod` is the day in the data version, the date of the newest source file
  ([published outputs](published-outputs.md), "Data version"): one day for the whole set,
  as the site keeps no history of single pages. A change of wording or code, or a rerun
  without a new source file, does not move it.

## Icons

In `web/public/`, linked from absolute paths: `favicon.svg`,
`favicon.ico` (16, 32 and 48 px), `apple-touch-icon.png` (180 px, on the page
background, as iOS paints transparency black), and `icon-192.png` and `icon-512.png` for
`site.webmanifest`. All of them are written by `npm run logo` from the hand-written mark
([logo](logo.md)); `tests/logo.test.ts` fails when they are out of date.

Browsers keep a favicon long after the file at its address has changed, whatever the
cache headers say. So the pages' links and the manifest's icons name each file as
`/favicon.ico?v=<version>`, the version being the start of the file's SHA-256. The same
script writes those addresses, into `src/assets/logo/icon-addresses.json` and
`site.webmanifest`.

## Tests

`tests/build.test.ts` builds the site and fails when a page lacks a title, description,
canonical URL or card tags, when two pages share a title or description, when a page has
not exactly one `h1` or skips a heading level, when the sitemap and the pages differ, or
when an icon or the manifest is missing. `tests/seo.test.ts` covers the wording.
