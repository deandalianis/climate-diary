# Deploy and security headers

Design for CLIMATEDIARY-28: how the built site reaches Cloudflare Pages
([hosting](hosting.md)) and which headers it is served with. The 2023 site was HTTP only,
with CORS `*` and no security headers (review F14, F27).

## Deploying

```mermaid
flowchart LR
  push["Push to main or<br/>pull request"] --> ci["CI job<br/>lint, tests, build"]
  ci -->|artifact web/dist| deploy["Deploy job<br/>wrangler pages deploy"]
  deploy -->|main| prod["climate-diary.pages.dev"]
  deploy -->|pull request| preview["&lt;branch&gt;.climate-diary.pages.dev<br/>noindex"]
```

- **One workflow.** The deploy is a second job of `.github/workflows/ci.yml` that needs
  the CI job, so only a commit that passed lint, tests and the build is deployed. The CI
  job uploads `web/dist/` as an artifact kept for a day; the deploy job downloads it and
  uploads it with `wrangler pages deploy` (Direct Upload project `climate-diary`). It has
  no checkout and only reads the two secrets `CLOUDFLARE_API_TOKEN` and
  `CLOUDFLARE_ACCOUNT_ID`.
- **Production and previews.** A push to `main` deploys to production
  (`--branch=main`, the project's production branch). A pull request from a branch of this
  repository deploys a preview under its branch name; Cloudflare serves every preview
  address with `X-Robots-Tag: noindex`. Pull requests from forks and from Dependabot get
  no secrets, so they get no preview; their CI still runs.
- **Order.** Deploys of one branch queue (job concurrency per branch, never cancelled
  halfway), so production always ends on the last pushed commit.
- **Wrangler** is run with `npm exec` at a pinned version, not added to `web/`: it pulls
  in large native packages that no local step needs. Dependabot does not see that pin;
  update it by hand.
- **Limits.** The build stops when the site passes the Pages limits: 20,000 files, or one
  file over 25 MiB.

## Data

No data release exists until CLIMATEDIARY-62 splits off the values that may only be used
non-commercially, so the deployed site is the made-up sample build with its "sample data"
banner. Dean chose on 2026-12-03 to deploy it rather than wait, with every page marked
`<meta name="robots" content="noindex">` while it shows the sample (`Base.astro`, from
`isSample`). Building from the release, linking to it and dropping the noindex is
CLIMATEDIARY-69.

## Headers

The headers are in [`web/deploy/_headers`](../../web/deploy/_headers), in Cloudflare's
`_headers` format. After every build an Astro integration
(`web/scripts/security-headers.mjs`) writes it to `dist/_headers`, with the SHA-256 hashes
of the page's inline scripts filled into the CSP.

| Header | Value | Why |
|---|---|---|
| `Content-Security-Policy` | `default-src 'none'`, then `'self'` for scripts (plus inline script hashes), styles, images, fonts, fetches and the web app manifest; `data:` and `blob:` images and `blob:` workers for MapLibre; `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`, `upgrade-insecure-requests` | Only the site's own origin; there are no basemap tiles, fonts or third-party scripts ([site shell](site-shell.md), [world map](world-map.md)). |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | HTTPS only for a year, previews included. `.dev` names are HSTS-preloaded in browsers already. |
| `X-Content-Type-Options` | `nosniff` | |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Other sites see only the origin. |
| `Permissions-Policy` | every powerful feature off (camera, microphone, geolocation, …) | The site uses none of them. |
| `X-Frame-Options` | `DENY` | Same as `frame-ancestors` for old browsers. |
| `Cross-Origin-Opener-Policy` | `same-origin` | |
| `Access-Control-Allow-Origin` | removed (`! Access-Control-Allow-Origin`) | Pages sends `*` by default (F14). |

- **No inline styles.** `build.inlineStylesheets: "never"` and
  `vite.build.assetsInlineLimit: 0` keep every stylesheet and every bundled script in a
  file of its own, so the CSP needs no `'unsafe-inline'`. The only inline script left is
  the theme script in `Base.astro`, which must run before the first paint. The
  integration stops the build if a page has an inline `<style>`, a `style` attribute or
  an inline event handler (`onclick=` and the like), since the CSP would block them, and
  if the CSP line would pass the 2,000 characters `_headers` allows.

### Caching

| Path | `Cache-Control` | Why |
|---|---|---|
| `/_astro/*` | `public, max-age=31536000, immutable` | Astro puts a content hash in every name. |
| `/boundaries/*` | `public, max-age=31536000, immutable` | The boundary file has its hash in its name ([world map](world-map.md)). |
| `/files/*` | `public, max-age=86400` | Data files: at most a day, although the data version is in the path. |
| everything else | Pages' default, `public, max-age=0, must-revalidate` | Pages and the favicon change in place. |

## Domain

The site stays on `https://climate-diary.pages.dev` ([hosting](hosting.md), decision of
CLIMATEDIARY-4). Pages serves it over HTTPS only and redirects HTTP; it has no `www`
variant. Every deploy also gets its own `<hash>.climate-diary.pages.dev` address, which
Cloudflare marks noindex. If a domain is bought later, the redirects from `pages.dev` and
`www` are Bulk Redirects in Dean's account (`_redirects` cannot match hosts).

## Checking

After the first deploy the live headers were checked with securityheaders.com; the
grade is saved in a comment on CLIMATEDIARY-28.
