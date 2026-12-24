# Hosting and domain

Status: **accepted** by Dean on 2026-12-03 (CLIMATEDIARY-4): Cloudflare Pages at its
free `pages.dev` address. Since 2026-12-23 the site has its own domain, `climatediary.org`
(CLIMATEDIARY-124). Facts were read from the providers' pages on 2026-12-03.

The site is static files built by Astro, deployed from GitHub Actions
([architecture](architecture.md), decisions 6 and 7). It must run on a free plan.

## Hosts compared

| | Cloudflare Pages (Free) | GitHub Pages | Netlify (Free) | Vercel (Hobby) |
|---|---|---|---|---|
| Builds | 500 a month, 20 min each [CF1] | 10 an hour, soft; not for custom Actions workflows [GH1] | 15 credits per production deploy, 300 credits a month [N1] | 100 deployments a day [V1] |
| Files | 20,000 files, 25 MiB each [CF1] | site up to 1 GB [GH1] | not stated | 100 MB static upload [V1] |
| Bandwidth | no limit stated [CF1] | 100 GB a month, soft [GH1] | 20 credits per GB (about 15 GB if nothing else is used); all sites pause at zero [N1] | 100 GB a month [V2] |
| Deploy from Actions | `wrangler pages deploy` [CF2] | `actions/deploy-pages` [GH2] | `netlify deploy` [N2] | `vercel deploy --prebuilt` [V5] |
| Custom domain, HTTPS | yes; a bare (apex) domain needs Cloudflare nameservers, a subdomain only a CNAME [CF3] | yes, Let's Encrypt, apex or subdomain [GH3] [GH4] | yes [N3] | yes [V2] |
| Custom response headers | `_headers`, 100 rules [CF4] | no setting in the documentation [GH3] [GH4] | `_headers` or `netlify.toml` [N4] | `vercel.json` [V3] |
| Pull request previews | yes, noindex by default; none for forks with the Git integration [CF5] | not publicly available [GH2] | yes, noindex, free [N5] | yes, noindex by default [V6] |
| Analytics | Web Analytics, free [CF6] | none documented [GH5] | not stated for Free | 50,000 events a month [V2] |
| Lock-in | `_headers`, `_redirects`; output is plain files | none beyond the workflow | `_headers`, `netlify.toml`; plain files | `vercel.json`; plain files |

### What decides it

- **Headers.** CLIMATEDIARY-28 requires CSP, HSTS and other headers kept in the
  repository. GitHub Pages documents no way to set them; a request to
  `https://pages.github.com/` on 2026-12-03 returned `Cache-Control: max-age=600`
  and no HSTS or CSP. It cannot meet that item on its own.
- **Netlify** can pause the site when credits run out, with little bandwidth in the
  free allowance.
- **Vercel** stops a feature for 30 days when a Hobby limit is passed [V4].
- **Cloudflare Pages against Workers static assets.** Cloudflare's documentation now
  points new static sites to Workers [CF2]; no page read calls Pages deprecated.
  Workers serves static requests free and unlimited and reads `_headers` too [CF7],
  but a custom domain needs Cloudflare nameservers [CF8], and its `workers.dev`
  addresses are noindex only if `_headers` says so [CF9]. Pages keeps a shorter free
  address (`<project>.pages.dev`), documented noindex previews and free choice of DNS
  for a subdomain. Moving to Workers later keeps the same built files.

### Limits to design around

- Build minutes: the site is built in GitHub Actions, where standard runners are free
  for public repositories [GH7]. The pages read do not say whether a direct upload
  counts against Cloudflare's 500 builds a month; a data refresh twice a week and pull requests
  are expected to stay well below it.
- 20,000 files and 25 MiB per file: country and measurement pages are far below this;
  the CLIMATEDIARY-28 deploy should still fail early if either is passed.
- Large downloads (Parquet, CSV) stay on GitHub releases: under 2 GiB per file, no
  stated limit on total size or bandwidth [GH6].
- Fork pull requests: whether an Actions-based (direct upload) deploy previews them
  depends on the workflow; secrets are not given to fork pull requests, so expect no
  preview there.
- A Direct Upload project cannot be switched to the Git integration later [CF10].

### Analytics (for CLIMATEDIARY-45)

Not used: Dean chose Google Analytics 4 instead ([analytics](analytics.md)).

Cloudflare Web Analytics is free, works with or without Cloudflare proxying, and
collects no visitor personal data [CF6]. It uses no cookies or `localStorage` [CF13]
and reports referrers and countries [CF14]. Raw beacons are kept 7 days, then about
10%; six months are viewable [CF11]. The CSP needs `static.cloudflareinsights.com`
for the script, plus `cloudflareinsights.com` for connections with the manual
snippet [CF11]. Ad blockers block it [CF11].

## Domain

Yearly prices in USD. Porkbun figures are its own pages [D1]; Cloudflare Registrar
sells at cost [D2], and its per-ending figures here come from a third-party table [D3].

| Name | Porkbun first year / renewal | Cloudflare Registrar renewal (third party) |
|---|---|---|
| `<project>.pages.dev` or `<owner>.github.io/<repo>` | free | free |
| `.org` | 7.98 / 11.84 | 11.20 |
| `.com` | 11.81 / 11.81 | 10.46 |
| `.earth` | 5.66 / 15.96 | not sold [D4] |
| `.app` | 8.75 / 14.93 | 14.20 |
| `.dev` | 8.75 / 12.87 | 12.20 |

Whether a particular name is free to register was not checked. Domains bought at
Cloudflare Registrar must use Cloudflare nameservers [D5].

## Chosen setup

```mermaid
flowchart LR
  actions["GitHub Actions<br/>build web/"] -->|wrangler pages deploy| pages["Cloudflare Pages<br/>headers, previews"]
  releases["GitHub releases<br/>data downloads"] --> visitor["Visitor"]
  pages -->|HTTPS| visitor
```

- **Host:** Cloudflare Pages, deployed by direct upload from GitHub Actions.
- **Domain:** `climatediary.org`, bought at Cloudflare Registrar and renewed every year,
  so that links and citations point to an address the project owns. The default
  `pages.dev` address and `www` redirect to it ([deploy](deploy.md), "Domain").
- **Fallback:** GitHub Pages, accepting that it cannot send the security headers.

## Steps only Dean can do

Needed before CLIMATEDIARY-28:

1. Create or sign in to a Cloudflare account.
2. Create a Pages project (Direct Upload). Its name sets the `pages.dev` address.
3. Create an API token with *Account > Cloudflare Pages > Edit* and add it and the
   account ID to the repository's Actions secrets as `CLOUDFLARE_API_TOKEN` and
   `CLOUDFLARE_ACCOUNT_ID` [CF2].

Later:

4. For analytics and the search consoles: the steps in
   [analytics](analytics.md), "Switching it on".
5. For another domain: add it under the project's custom domains before creating any DNS
   record [CF3], deploy the site with the new address, and only then redirect the old ones
   to it (Bulk Redirects; `_redirects` cannot match domains [CF12]).

## Monitoring and alerts

CLIMATEDIARY-46. The 2023 site went down and its data stopped refreshing without anyone
noticing (review findings F3, F27). `.github/workflows/monitor.yml` runs daily at 06:47 UTC,
and by hand (**Run workflow** on the Actions tab, or `gh workflow run monitor.yml`). It
runs `web/scripts/check-live-site.mjs`, which needs nothing installed. A scheduled job on a
public repository is free and needs no further account; the other way, an outside
monitoring service, would need one.

```mermaid
flowchart LR
  monitor["monitor.yml<br/>daily"] -->|home page, data files, index| pages["climatediary.org"]
  monitor -->|manifest of the<br/>shown version| releases["GitHub release"]
  monitor -->|Last-Modified| sources["NOAA and NSIDC"]
  monitor -->|a check fails| mail["GitHub email to Dean"]
```

| Check | Fails when |
| --- | --- |
| Home page | `/` does not answer 200 with a page titled Climate Diary, or it says it shows sample data. |
| Data file | `/data/latest/manifest.json` does not redirect to a data release, that release's manifest cannot be read, or `/files/<version>/map/temperature.mean.json` on the site differs in size or SHA-256 from what the manifest lists. |
| Index | `/data/latest/index.json`, which [installed MCP servers](mcp.md#the-index) read, does not answer, has another `format` than 1 or another data version than the site shows, or one file it lists (`series/WLD.json`) differs on the site in size or SHA-256 from what it states. |
| Freshness | The newest source file is more than **10 days** newer than the data version the site shows. |

- **Freshness.** The sources asked are those whose change starts a [refresh](refresh.md)
  (GSOY, GHCN-Monthly, NOAA GML, NSIDC), at the file addresses the shown version's manifest
  records. The newest `Last-Modified` day among them is compared with the day in the data
  version. So nothing new at the sources is no alert, and a refresh that stops, fails,
  refuses a drop or does not reach the site is one. With refreshes on Mondays and Thursdays
  and GHCN-Monthly updating almost daily, the gap is normally under 5 days; 10 days is two
  missed refreshes. A source that does not answer is a warning in the run's log, and the
  check fails only when none answers. A source that only rewrites a file unchanged moves its
  date without a new release; if that alone passes the limit, run the refresh with *force*.
- **Retries.** Every request is tried three times before it counts as failed.
- **How alerts reach Dean.** A failed run fails the workflow, and GitHub emails the failure
  of a scheduled run to the user who last changed its `cron` line, so the line is Dean's to
  change (GitHub sends it to whoever re-enabled a workflow that had been disabled, so a
  schedule turned off by hand is turned on again by Dean). The email links the run; its
  summary names each check that failed. A run started
  by hand emails whoever started it. A failed [data refresh](refresh.md) reaches Dean the
  same way. The emails depend on Dean's GitHub notification setting for Actions (Settings,
  Notifications, System, Actions: email, failed workflows only); nothing is sent when a run
  passes.
- **Testing an alert.** Run the workflow by hand with *max_lag_days* set to `-1`: the
  freshness check fails and whoever started the run gets the email. To test the email of a
  scheduled run, set the repository variable `MONITOR_MAX_LAG_DAYS` to `-1` until the next
  06:47 UTC run has failed, then delete it.
- **Staying on.** Like the refresh, each run enables its own workflow again, so GitHub does
  not turn the schedule off after 60 quiet days.
- **Not covered.** The checks run on GitHub: while Actions itself is down or late, nothing
  is checked. Once a day means an outage can last a day before the email.

## Decision

- 2026-12-03, CLIMATEDIARY-4: Dean chose Cloudflare Pages with its free `pages.dev`
  address. No domain is bought and nothing is paid.

- 2026-12-03, CLIMATEDIARY-45: Dean chose Google Analytics 4 behind a consent banner in
  place of Cloudflare Web Analytics.

- 2026-12-03, CLIMATEDIARY-46: monitoring is a scheduled GitHub Actions job, with alerts by
  GitHub's failure email; no outside monitoring service.

- 2026-12-23, CLIMATEDIARY-124: Dean bought `climatediary.org` and it became the site's
  address. The `pages.dev` address stays as a permanent redirect.

Later changes are added here with their date and work item.

## Sources

- [CF1] <https://developers.cloudflare.com/pages/platform/limits/>
- [CF2] <https://developers.cloudflare.com/pages/get-started/direct-upload/>, <https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/>
- [CF3] <https://developers.cloudflare.com/pages/configuration/custom-domains/>
- [CF4] <https://developers.cloudflare.com/pages/configuration/headers/>
- [CF5] <https://developers.cloudflare.com/pages/configuration/preview-deployments/>
- [CF6] <https://developers.cloudflare.com/web-analytics/about/>
- [CF7] <https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/>, <https://developers.cloudflare.com/workers/static-assets/headers/>
- [CF8] <https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/>
- [CF9] <https://developers.cloudflare.com/workers/static-assets/headers/>
- [CF10] <https://developers.cloudflare.com/pages/get-started/direct-upload/>
- [CF11] <https://developers.cloudflare.com/web-analytics/faq/>
- [CF12] <https://developers.cloudflare.com/pages/configuration/redirects/>
- [CF13] <https://www.cloudflare.com/web-analytics/>
- [CF14] <https://developers.cloudflare.com/web-analytics/data-metrics/dimensions/>
- [GH1] <https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits>
- [GH2] <https://github.com/actions/deploy-pages>
- [GH3] <https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages>
- [GH4] <https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https>
- [GH5] <https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages>
- [GH6] <https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases>
- [GH7] <https://docs.github.com/en/billing/concepts/product-billing/github-actions>
- [N1] <https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/>
- [N2] <https://docs.netlify.com/api-and-cli-guides/cli-guides/get-started-with-cli/>
- [N3] <https://docs.netlify.com/manage/domains/secure-domains-with-https/https-ssl/>
- [N4] <https://docs.netlify.com/manage/routing/headers/>
- [N5] <https://docs.netlify.com/deploy/deploy-types/deploy-previews/>
- [V1] <https://vercel.com/docs/limits>
- [V2] <https://vercel.com/pricing>
- [V3] <https://vercel.com/docs/project-configuration/vercel-json>
- [V4] <https://vercel.com/docs/plans/hobby>
- [V5] <https://vercel.com/kb/guide/how-can-i-use-github-actions-with-vercel>
- [V6] <https://vercel.com/docs/deployments/environments>
- [D1] <https://porkbun.com/tld/org>, <https://porkbun.com/tld/com>, <https://porkbun.com/tld/earth>, <https://porkbun.com/tld/app>, <https://porkbun.com/tld/dev>
- [D2] <https://www.cloudflare.com/products/registrar/>
- [D3] <https://cfdomainpricing.com/> (run by a third party, updated 2026-12-02)
- [D4] <https://www.cloudflare.com/tld-policies/> (`.earth` not listed)
- [D5] <https://developers.cloudflare.com/registrar/get-started/register-domain/>
