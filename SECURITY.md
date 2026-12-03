# Security policy

## Reporting a vulnerability

Please do not report security problems in public issues, discussions or pull requests.

Report them privately through GitHub: open the repository's
[Security tab and choose "Report a vulnerability"](https://github.com/deandalianis/climate-diary/security/advisories/new).
Only the maintainer sees the report.

Include what is affected, how to reproduce it and what an attacker could do with it.
You will get a reply on the report, and credit in the fix if you want it.

## What is covered

The code on the `main` branch: the data pipeline, the site and the repository's
workflows. The 2023 stack (`diary/`, `diary_api/`, `gsoy_importer/`, `grafana/`,
`nginx/`) is being replaced and is not fixed; do not deploy it on a public network.
