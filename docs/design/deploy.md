# Deploy and security headers

Design for CLIMATEDIARY-28: how the built site reaches Cloudflare Pages
([hosting](hosting.md)) and which headers it is served with. The 2023 site was HTTP only,
with CORS `*` and no security headers (review F14, F27).

## Deploying

```mermaid
flowchart LR
  rel["GitHub release<br/>data-&lt;version&gt;"] --> ci
  start["Started by hand<br/>or by the<br/>data refresh"] --> ci["CI job<br/>lint, tests,<br/>build, check"]
  start --> e2e["Browser test jobs<br/>two parts"]
  ci -->|artifact web/dist| deploy["Deploy job<br/>wrangler pages deploy"]
  e2e -->|both pass| deploy
  deploy -->|run on main only| prod["climatediary.org"]
```

- **One workflow.** The deploy is a job of `.github/workflows/ci.yml` that needs the CI
  job and every part of the [browser tests](end-to-end-tests.md), so only a commit that
  passed lint, tests and the build is deployed. The CI
  job uploads `web/dist/` as an artifact kept for a day; the deploy job downloads it and
  uploads it with `wrangler pages deploy` (Direct Upload project `climate-diary`). It
  checks out only `web/.nvmrc`, for the same Node as the build, and only its last step
  reads the two secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
- **Started by hand.** No push or pull request starts the workflow (CLIMATEDIARY-148,
  Dean): a merge is neither tested on GitHub nor deployed until someone runs it, with
  **Run workflow** on the Actions tab or

  ```sh
  gh workflow run ci.yml --ref main
  ```

  The [data refresh](refresh.md) stays automatic (Dean): after publishing a release on its
  schedule, it starts the workflow on `main` itself.
- **Production only.** A run on `main` deploys to production (`--branch=main`, the
  project's production branch). A run on another branch tests and builds, and deploys
  nothing; there are no previews.
- **Order.** Runs of one commit of a branch queue, and so do deploys. Before deploying, the job checks
  that its commit is still the tip of `main`, so a slow run of an older commit cannot
  replace a newer deploy. When `main` has moved on, the job fails and nothing is deployed:
  start a new run.
- **Wrangler** is installed at a pinned version in a step of its own, without the secrets,
  so no install script of its dependencies sees the token. It is not added to `web/`: it
  pulls in large native packages that no local step needs. Dependabot does not see that
  pin; update it by hand.
- **Failures.** The deploy step runs with `pipefail` and fails when Wrangler prints no
  deployment address, so a rejected deploy turns the job red.
- **Build settings.** The site is built once, in the CI job's "Type check and build web"
  step, and the deploy job uploads that build unchanged. A setting the build reads, such
  as `PUBLIC_GA_MEASUREMENT_ID` ([analytics](analytics.md), "Build settings"), goes in
  that step's `env` (from a repository variable), not in the deploy job. Runs on other
  branches build too, so a setting meant for production only is set only for runs on
  `main`.
- **Limits.** The build stops when the site passes the Pages limits: 20,000 files, or one
  file over 25 MiB.

## Data

Every site CI builds, on `main` or another branch, is built from the newest
data release, never from the sample (CLIMATEDIARY-69; the sample was deployed, marked
noindex, until the first release that could go out). The newest is the highest version
among the releases tagged `data-<version>`, drafts and pre-releases left out
(CLIMATEDIARY-27, Dean); the CI workflow's **Run workflow** takes a `data_version` to
build another.

- **In the CI job**, after the tests (which build from the sample on their own):
  `npm run data` downloads the release ([site shell](site-shell.md), "The release"), the
  build reads it through `DATA_DIR`, with the loader's checks (manifest checksums, schema
  version, JSON Schema), and `scripts/check-release-build.mjs` looks at the pages written.
  The deploy job gets the artifact only when all of that passed; it runs no project code,
  so no install script or build step sees the Cloudflare secrets.
- **The check** refuses a build where a page says it shows sample data, a page other than
  the 404 page is `noindex`, a page does not link the release, the Data page links no
  download of it, `_redirects` does not send `/data/latest/` to it
  ([data downloads](data-downloads.md), "URLs"), or two pages share a title or a
  description. So CI cannot deploy a build from the sample.
- **A new release.** The [data refresh](refresh.md) publishes it and starts CI on
  `main` with its version, which deploys it. A release made by hand goes live with the
  next run of CI on `main`.
- **Taking a release off.** Mark it a pre-release or a draft and run CI on `main`: the
  site goes back to the newest release left.
- **Schema changes.** A change to `pipeline/schema/` must leave the released set valid
  (a new field is optional), or go in with a release that has the new shape: otherwise
  the build fails and nothing is deployed. Since the site builds from the newest release,
  such a release is published as a pre-release, the code is merged, and then the
  pre-release mark is taken off, which makes it the newest, and CI is run on `main`.

## Headers

All headers but the CSP, and the cache rules, are in
[`web/deploy/_headers`](../../web/deploy/_headers), in Cloudflare's `_headers` format. The CSP is defined in one place,
`contentSecurityPolicy()` in `web/scripts/security-headers.mjs`, as a list of directives
and their sources. After every build that file's Astro integration writes `dist/_headers`
with the CSP, including the SHA-256 hashes of the pages' inline scripts, in place of the
template's placeholder. A build with a measurement ID adds Google's analytics sources
there ([analytics](analytics.md)), and one with the contact form adds its service to
`form-action` ([contact](contact.md)); the table shows the policy without them.

| Header                        | Value                                                                                                                                                                                                                                                                                                                   | Why                                                                                                                                                                                                                                                                                                |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Content-Security-Policy`     | `default-src 'none'`, then `'self'` for scripts (plus inline script hashes), styles, images, fonts, fetches, workers and the web app manifest; `data:` and `blob:` images for MapLibre (its controls use `data:` icons); `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`, `upgrade-insecure-requests` | Only the site's own origin; there are no basemap tiles, third-party fonts or third-party scripts (the site serves its own Inter, [site shell](site-shell.md)) apart from analytics after consent. The map (CLIMATEDIARY-20) loads MapLibre's worker from its own file, so workers need no `blob:`. |
| `Strict-Transport-Security`   | `max-age=31536000; includeSubDomains`                                                                                                                                                                                                                                                                                   | HTTPS only for a year, for `climatediary.org` and every subdomain of it. Per-deploy addresses send it too.                                                                                                                                                                                         |
| `X-Content-Type-Options`      | `nosniff`                                                                                                                                                                                                                                                                                                               |                                                                                                                                                                                                                                                                                                    |
| `Referrer-Policy`             | `strict-origin-when-cross-origin`                                                                                                                                                                                                                                                                                       | Other sites see only the origin.                                                                                                                                                                                                                                                                   |
| `Permissions-Policy`          | every powerful feature off (camera, microphone, geolocation, …)                                                                                                                                                                                                                                                         | The site uses none of them.                                                                                                                                                                                                                                                                        |
| `X-Frame-Options`             | `DENY`                                                                                                                                                                                                                                                                                                                  | Same as `frame-ancestors` for old browsers.                                                                                                                                                                                                                                                        |
| `Cross-Origin-Opener-Policy`  | `same-origin`                                                                                                                                                                                                                                                                                                           |                                                                                                                                                                                                                                                                                                    |
| `Access-Control-Allow-Origin` | removed (`! Access-Control-Allow-Origin`)                                                                                                                                                                                                                                                                               | Pages sends `*` by default (F14).                                                                                                                                                                                                                                                                  |

- **No inline styles.** `build.inlineStylesheets: "never"` and
  `vite.build.assetsInlineLimit: 0` keep every stylesheet and every bundled script in a
  file of its own, so the CSP needs no `'unsafe-inline'`. The only inline script left is
  the theme script in `Base.astro`, which must run before the first paint. The
  integration stops the build if a page has an inline `<style>`, a `style` attribute or
  an inline event handler (`onclick=` and the like), since the CSP would block them, and
  if the CSP line would pass the 2,000 characters `_headers` allows (about 30 hashes: an
  inline script that differs per page, such as `define:vars`, soon fills it).

### Caching

| Path                             | `Cache-Control`                                      | Why                                                                                                                       |
| -------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `/_astro/*`                      | `public, max-age=31536000, immutable`                | Astro puts a content hash in every name.                                                                                  |
| `/boundaries/*`                  | `public, max-age=31536000, immutable`                | The boundary file has its hash in its name (CLIMATEDIARY-20).                                                             |
| `/files/*`                       | `public, max-age=86400`                              | Data files: at most a day, although the data version is in the path.                                                      |
| `/stripes/*`                     | `public, max-age=86400`                              | [Warming stripes](warming-stripes.md) keep their paths from release to release.                                           |
| `/locator/*`, `/night-globe.svg` | `public, max-age=86400`                              | The static night globes of the country pages and the content pages' band ([visual design](visual-design.md), "One site"). |
| everything else                  | Pages' default, `public, max-age=0, must-revalidate` | Pages and the favicon change in place.                                                                                    |

## Domain

The site's one address is `https://climatediary.org` ([hosting](hosting.md), decision of
CLIMATEDIARY-124), a custom domain of the Pages project. HTTP redirects to HTTPS.

`climate-diary.pages.dev`, the address until 2026-12-23, and `www.climatediary.org`
redirect (301) to the same path and query on `climatediary.org`. These are Bulk Redirects
in Dean's Cloudflare account, since `_redirects` cannot match hosts. They stay for good:
the old address is in links and embeds outside the project. They match those two hosts
only, so the `<hash>.climate-diary.pages.dev` address every deploy gets, which Cloudflare
marks noindex, still opens.

## Checking

After the first production deploy the live headers are checked with securityheaders.com
and the grade is saved in a comment on CLIMATEDIARY-28.
