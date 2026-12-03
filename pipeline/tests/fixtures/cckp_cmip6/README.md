# CCKP CMIP6 test fixtures

Four answers of the World Bank Climate Change Knowledge Portal API, saved byte for byte on
2026-12-03: the same calls the `cckp-cmip6` command makes, but for four areas (`ARG`,
`GRC`, `KSV`, `TCD`) instead of `all_countries`. The path is in
[`docs/design/projections.md`](../../../../docs/design/projections.md).

| File | Period | Size | SHA-256 |
|---|---|---|---|
| `tas-anomaly-2020-2039.json` | 2020–2039 | 1,642 B | `e5b7f81090e90f3296af00a0a88814241b490a6683b47354297b6daaa0d3983e` |
| `tas-anomaly-2040-2059.json` | 2040–2059 | 1,641 B | `495bcc49a554fb6b2294dcbc3130d7583a36901fa86a1c416af160f19690c0fe` |
| `tas-anomaly-2060-2079.json` | 2060–2079 | 1,644 B | `2f68dd8cc22812f99c939fe4310e2970aa4dcf7a73a1106d8e5d95486781fa86` |
| `tas-anomaly-2080-2099.json` | 2080–2099 | 1,637 B | `3b19dc66f4dbf6f399229ab2ad95ab64d3aea1648069592e8dbb7a5534103117` |

Credit: World Bank Climate Change Knowledge Portal
(https://climateknowledgeportal.worldbank.org), accessed 2026-12-03, CC BY 4.0, from the
NEX-GDDP-CMIP6 dataset (Climate Analytics Group and NASA Ames Research Center) and the
CMIP6 models (WCRP).

Tests that need broken answers build them from these files in the test, so a fixture never
claims to be real data when it is not. No test calls the live API.
