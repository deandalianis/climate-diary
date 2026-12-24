# WGMS glacier test fixture

Cut from [`DOI-WGMS-FoG-2026-02-10.zip`](https://wgms.ch/downloads/DOI-WGMS-FoG-2026-02-10.zip),
read on 2026-12-24. How it is read is in
[`docs/design/glaciers.md`](../../../../docs/design/glaciers.md).

| File | What was changed |
|---|---|
| `mass_balance.csv`, `glacier.csv`, `state.csv` | Only the rows of twelve glaciers, and the columns that are read (with the country and short name); of `state.csv` only the rows with a front |
| `datapackage.json` | Only its name, title, version, terms, citation and the name, type and unit of those columns |

WGMS (2026): Fluctuations of Glaciers (FoG) Database. World Glacier Monitoring Service (WGMS),
Zurich, Switzerland. https://doi.org/10.5904/wgms-fog-2026-02-10. Open access under the
requirement of correct citation.

The tests zip the files, and build the broken ones they need from them, so a fixture never claims
to be real data when it is not.
