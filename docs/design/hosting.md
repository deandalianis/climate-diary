# Hosting and domain

Status: **proposed** (CLIMATEDIARY-4), waiting for Dean's choice. Facts were read from
the providers' pages on 2026-12-03.

The site is static files built by Astro, deployed from GitHub Actions
([architecture](architecture.md), decisions 6 and 7). It must run on a free plan.

## Hosts compared

| | Cloudflare Pages (Free) | GitHub Pages | Netlify (Free) | Vercel (Hobby) |
|---|---|---|---|---|
| Builds | 500 a month, 20 min each [CF1] | 10 an hour, soft; not for custom Actions workflows [GH1] | 15 credits per production deploy, 300 credits a month [N1] | 100 deployments a day [V1] |
| Files | 20,000 files, 25 MiB each [CF1] | site up to 1 GB [GH1] | not stated | 100 MB static upload [V1] |
| Bandwidth | no limit stated [CF1] | 100 GB a month, soft [GH1] | 20 credits per GB (about 15 GB if nothing else is used); all sites pause at zero [N1] | 100 GB a month [V2] |
| Deploy from Actions | `wrangler pages deploy` [CF2] | `actions/deploy-pages` [GH2] | `netlify deploy` [N2] | CLI (page not checked) |
| Custom domain, HTTPS | yes; a bare (apex) domain needs Cloudflare nameservers, a subdomain only a CNAME [CF3] | yes, Let's Encrypt, apex or subdomain [GH3] [GH4] | yes [N3] | yes [V2] |
| Custom response headers | `_headers`, 100 rules [CF4] | no setting in the documentation [GH3] [GH4] | `_headers` or `netlify.toml` [N4] | `vercel.json` [V3] |
| Pull request previews | yes, noindex by default; none for forks with the Git integration [CF5] | not publicly available [GH2] | yes, noindex, free [N5] | not checked |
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

- 20,000 files and 25 MiB per file: country and measurement pages are far below this;
  the CLIMATEDIARY-28 deploy should still fail early if either is passed.
- Large downloads (Parquet, CSV) stay on GitHub releases: under 2 GiB per file, no
  stated limit on total size or bandwidth [GH6].
- Fork pull requests: whether an Actions-based (direct upload) deploy previews them
  depends on the workflow; secrets are not given to fork pull requests, so expect no
  preview there.
- A Direct Upload project cannot be switched to the Git integration later [CF10].

### Analytics (for CLIMATEDIARY-45)

Cloudflare Web Analytics is free, works with or without Cloudflare proxying, and the
page says it collects no visitor personal data [CF6]. Raw beacons are kept 7 days,
then about 10%; six months are viewable [CF11]. The CSP needs
`static.cloudflareinsights.com` for the script, plus `cloudflareinsights.com` for
connections with the manual snippet [CF11]. Not confirmed from the pages read: that it
sets no cookies, and that it reports referrers and countries. CLIMATEDIARY-45 checks
both before relying on it. Ad blockers block it.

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

## Recommendation

```mermaid
flowchart LR
  actions["GitHub Actions<br/>build web/"] -->|wrangler pages deploy| pages["Cloudflare Pages<br/>headers, previews"]
  releases["GitHub releases<br/>data downloads"] --> visitor["Visitor"]
  pages -->|HTTPS| visitor
```

- **Host:** Cloudflare Pages, deployed by direct upload from GitHub Actions.
- **Domain:** start on `<project>.pages.dev` at no cost. If a name is wanted, a
  `.org` (about 11 to 12 USD a year), bought at Cloudflare Registrar so the bare
  domain works without extra steps.
- **Fallback:** GitHub Pages, accepting that it cannot send the security headers.

## Steps only Dean can do

1. Create or sign in to a Cloudflare account.
2. Create a Pages project (Direct Upload); its name sets the `pages.dev` address.
3. Create an API token with *Account > Cloudflare Pages > Edit* and add it and the
   account ID to the repository's Actions secrets as `CLOUDFLARE_API_TOKEN` and
   `CLOUDFLARE_ACCOUNT_ID` [CF2].
4. Only if buying a domain: buy it, add it under the project's custom domains before
   creating any DNS record [CF3], and set up the redirect from `www` and `pages.dev`
   to it (Bulk Redirects; `_redirects` cannot match domains [CF12]).
5. Later (CLIMATEDIARY-45): enable Web Analytics for the project.

## Decision

Not yet made.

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
- [GH1] <https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits>
- [GH2] <https://github.com/actions/deploy-pages>
- [GH3] <https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages>
- [GH4] <https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https>
- [GH5] <https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages>
- [GH6] <https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases>
- [N1] <https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/>
- [N2] <https://docs.netlify.com/api-and-cli-guides/cli-guides/get-started-with-cli/>
- [N3] <https://docs.netlify.com/manage/domains/secure-domains-with-https/https-ssl/>
- [N4] <https://docs.netlify.com/manage/routing/headers/>
- [N5] <https://docs.netlify.com/deploy/deploy-types/deploy-previews/>
- [V1] <https://vercel.com/docs/limits>
- [V2] <https://vercel.com/pricing>
- [V3] <https://vercel.com/docs/project-configuration/vercel-json>
- [V4] <https://vercel.com/docs/plans/hobby>
- [D1] <https://porkbun.com/tld/org>, <https://porkbun.com/tld/com>, <https://porkbun.com/tld/earth>, <https://porkbun.com/tld/app>, <https://porkbun.com/tld/dev>
- [D2] <https://www.cloudflare.com/products/registrar/>
- [D3] <https://cfdomainpricing.com/> (run by a third party, updated 2026-12-02)
- [D4] <https://www.cloudflare.com/tld-policies/> (`.earth` not listed)
- [D5] <https://developers.cloudflare.com/registrar/get-started/register-domain/>
