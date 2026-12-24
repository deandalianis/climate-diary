# Analytics and consent

Design for CLIMATEDIARY-45: how visits are counted, and how consent is asked. Dean chose
Google Analytics 4 behind a consent banner on 2026-12-03, in place of the cookie-free
Cloudflare Web Analytics noted in [hosting](hosting.md). Facts about Google were read from
its pages on 2026-12-03.

## Build settings

| Setting | Effect when set | When unset |
|---|---|---|
| `PUBLIC_GA_MEASUREMENT_ID` | Banner, footer button, GA4 after consent, Google's sources in the CSP | No analytics code runs, no banner, the CSP allows the site's own origin only |
| `PUBLIC_GOOGLE_SITE_VERIFICATION` | `<meta name="google-site-verification">` on every page [G1] | No tag |
| `PUBLIC_BING_SITE_VERIFICATION` | `<meta name="msvalidate.01">` on every page | No tag |

- There is no default. `web/scripts/site-settings.mjs` reads them from the environment
  (not from `.env` files), trims them and stops the build on a value of the wrong shape.
  `astro.config.mjs` is the one caller; pages and the CSP get the same values from it.
- In the deploy they are GitHub repository variables of the same names, given to the CI
  job's build step **only for pushes to `main`** ([deploy](deploy.md), "Build settings").
  Pull request previews, forks and local builds have none.
- A changed variable takes effect with the next build of `main`.

## Consent

```mermaid
stateDiagram-v2
  [*] --> Asking: no stored choice (banner shown)
  Asking --> Accepted: Accept
  Asking --> Rejected: Reject
  Accepted --> Rejected: Cookie settings, Reject
  Rejected --> Accepted: Cookie settings, Accept
  note right of Accepted: Google's tag is loaded, page view sent
  note right of Rejected: nothing sent, _ga cookies deleted
```

- Nothing is requested from Google before Accept: the tag is not in the HTML, the script
  adds it after consent. No "cookieless pings" of Google's consent mode.
- Accept and Reject are two buttons of the same size and style. The footer's "Cookie
  settings" button shows the banner again; on the home page, which has no footer, it is
  behind the map's "i" (CLIMATEDIARY-102), and the "i" stays open while the banner is
  answered, so focus goes back to it.
- The choice is kept in `localStorage` as `climate-diary.analytics-consent`
  (`granted` or `denied`). With storage off, it holds for the page.
- A build without the ID may still write the banner's script to `dist/_astro/`; no page
  loads it.
- On Reject after Accept, Google's `ga-disable-<ID>` flag stops the loaded tag and the
  `_ga` and `_ga_*` cookies are deleted. The cleanup runs again on every later page view
  while the choice is `denied`, and an answer given in another tab applies here too.
- While the banner is up, a control the keyboard reaches scrolls clear of it
  (`--consent-room`, the banner's height and margin). The home page does not scroll; see
  below.
- Without scripts there is no banner, no button and no analytics.

Code: `web/src/lib/analytics.ts` (the tag), `web/src/lib/consent.ts` (the choice),
`web/src/components/Analytics.astro` (banner and wiring). The approach follows the
author's earlier site.

### The banner on the home page

The home page is one window that does not scroll, with its controls floating over the map.
The banner is lower and in smaller type there than on other pages, and shares that window in
one of two ways.

**Large windows** (at least 80rem by 45rem, 1280 by 720 px at the default text size): the
banner floats over the map (CLIMATEDIARY-128). Showing, answering or reopening it moves
nothing else.

- It lies above the timeline, between the large year and the legend, at most 44rem wide and
  centred. It keeps 23rem and the page's edge from each side of the window, the room of the
  opened "i" (22rem, the widest thing on the right), so it lies over no control, with the
  "i" or the year menu open too. In the middle of the window it covers only the map.
- The country card stays between the header and it, resting on it where it fits neither
  below its country nor above. A card left open while the banner is reopened can lie
  under it, and comes on top while the keyboard is in it.
- The map's messages and Retry button are in the middle of the window, above it.

**Every other window**: there is no free room for it, so while the banner is up the window
**ends above the banner** (CLIMATEDIARY-108): the map, the sheet, the timeline, the card and
the map's messages are all laid out in what is left, so none of them can lie under it. After
an answer the window is whole again.

- The banner lies at the foot of the window. It is in the page's flow there, and `main`
  takes what it leaves.
- The banner is the last thing in the page, after the map's long data, and a browser can
  paint the page before all of it has arrived. In these windows `main` is therefore not
  shown until the banner has its size (CLIMATEDIARY-140): shown at full height first, it
  moved when the banner cut it short, a layout shift of 0.25 on a phone.
- A small inline script after the banner shows it before the first paint to a visitor who
  has not answered, in large windows too. Shown later, it would move the page, which the
  [performance budget](performance.md) counts as layout shift.
- Where it leaves less than the controls need (20rem on a phone, 35rem on a desktop, as on
  a phone held sideways), the window keeps that height and the page scrolls (22rem on a
  phone while the legend carries a restricted map's note, which makes it taller); what the
  keyboard reaches scrolls clear of the banner and the header.
- The "i" moves beside the legend, as above it the window is too short for it.
- On a phone, a message of the map takes the room between the header and the sheet, and the
  legend and the year give way to it. A card left open can lie over the zoom switch, the "i" or the
  sheet: whichever of them has the keyboard is on top.
- On a phone the legend leaves out the [stations'](stations.md) key until then: with it the
  legend would run under the header.
- The year menu, which lies over everything, opens above the banner.
- With the sample data's note on screen and the "i" open, the note steps aside.

The styles are in `web/src/pages/[...lang]/index.astro`: where the window ends above the banner, `main`
is that window (`contain: layout` places what is fixed inside it within it).

## What is measured

Page views, with the events GA4 adds itself (first visit, session start, engagement time),
and the web stream's **Enhanced measurement**, which Dean chose on 2026-12-03 to keep on:
scrolls, outbound clicks, file downloads, form interactions, site search and a page view
on each history change, as when the map's year or measurement changes [G2].

- `page_location` (without query or fragment) and `page_referrer` (origin only) are set
  with `gtag("set", …)` before the config, and the config sends the one page view. Seen
  on this property on 2026-12-03: with `send_page_view: false` and the fields given to the
  config and a `page_view` event, the tag still sent a page view of its own with the full
  address and referrer, so each load counted twice.
- History page views and form events carry the page's real address, query included (the
  map keeps its state there). The privacy page says so.
- [Weather in your lifetime](lifetime.md) never loads the tag, nor asks for consent: its
  address holds a birth year and may hold a town, and those page views and form events would carry it. Its
  visits are therefore not counted (CLIMATEDIARY-116).
- Google signals and advertising personalisation are off in the tag; advertising consent
  is `denied`.

## Property settings

Set in Google Analytics, not in code, and stated on the privacy page, so all of them are
set **before** `PUBLIC_GA_MEASUREMENT_ID`:

- Enhanced measurement on (its events are listed on the privacy page; changing which are
  on means changing that page).
- Data sharing with Google (account settings) off; data processing terms accepted [G3].
- Google signals not activated; no link to Google Ads.
- Event and user data retention: 14 months [G4].

## Content-Security-Policy

With analytics on, `contentSecurityPolicy()` adds Google's GA4 sources without Ads
features [G5] [G6]:

- `script-src`: `https://*.googletagmanager.com`
- `img-src`, `connect-src`: `https://*.googletagmanager.com`,
  `https://*.google-analytics.com`, `https://*.analytics.google.com`

## Switching it on

Steps only the owner can do, in this order:

1. Create a Google Analytics 4 property and a web data stream for
   `https://climatediary.org`, with the property settings above.
2. Set the repository variable `PUBLIC_GA_MEASUREMENT_ID` (GitHub, Settings > Secrets and
   variables > Actions > Variables) and rebuild `main`.
3. Add the URL-prefix property in Google Search Console. On a domain of your own, verify by
   a DNS TXT record; otherwise choose the HTML tag method, set the tag's `content` value as
   `PUBLIC_GOOGLE_SITE_VERIFICATION`, rebuild, verify.
4. In Bing Webmaster Tools, import the property from Search Console, or set
   `PUBLIC_BING_SITE_VERIFICATION` from its meta tag the same way.
5. Submit the sitemap, `/sitemap.xml` ([page metadata](seo.md)), in both.

A fork that switches analytics on must first make the privacy page its own: it names
this site's owner and host and states this property's settings.

## Privacy page

`/privacy/` ("Privacy and cookies"), linked from the footer and the About page, exists in
every build and says what that build does: with analytics off, that nothing is measured.
It names the host (Cloudflare Pages), what is stored on the device, what goes to Google,
retention, how to change the choice and whom to contact.

## Search consoles

Google Search Console verifies the `https://climatediary.org/` URL-prefix property by a
`google-site-verification` TXT record on the domain in Cloudflare DNS; without the record
the property loses its verification. The meta tag above holds the token of the earlier
`https://climate-diary.pages.dev/` property, kept for the change of address. (The Analytics
method would need the Google tag before consent [G1].) Bing
Webmaster Tools can import the verified property from Search Console, or use its own meta
tag. The sitemap is described in [page metadata](seo.md).

## Tests

- `web/tests/analytics.test.ts`: with a stand-in for the browser, no script and no `_ga`
  cookie before consent or after a reject; one page view set up after accept; cleanup.
- `web/tests/security-headers.test.ts`: the CSP with and without analytics.
- `web/tests/build.test.ts`: a build without the settings has no banner, no Google source
  and no tag; a build with them has the banner, the sources and no Google script in any page.
- `web/tests/e2e/consent.spec.ts`: in a browser, on a build with a measurement ID, no control
  of the home page that Tab reaches is wholly covered (the country card, the year menu, the
  "i" and the opened sheet included), at eight window sizes from 320 to 1440 px, and the
  map's Retry button stays clear. At 1280×720, 1440×900 and 1920×1080 the floating banner
  moves nothing and lies over no control, the country card stays above it, and one pixel
  short of 1280×720 it ends the window instead. The banner has its place before the
  page's scripts run; nobody accepts, and no request leaves the test server.

## Sources

- [G1] <https://support.google.com/webmasters/answer/9008080>
- [G2] <https://support.google.com/analytics/answer/9216061>
- [G3] <https://business.safety.google/adsprocessorterms/>
- [G4] <https://support.google.com/analytics/answer/7667196>
- [G5] <https://developers.google.com/tag-platform/security/guides/csp>
- [G6] <https://support.google.com/analytics/answer/12017362>
