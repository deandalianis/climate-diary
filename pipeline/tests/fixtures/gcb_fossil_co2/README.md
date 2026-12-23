# Global Carbon Budget test fixtures

Cut from the Zenodo record [23667912](https://zenodo.org/records/23667912), the Global Carbon
Project's fossil CO2 emissions dataset, 2026v11, read on 2026-12-24. How they are read is in
[`docs/design/co2-emissions.md`](../../../../docs/design/co2-emissions.md).

| File | What was changed |
|---|---|
| `GCB2026v11_MtCO2_flat.csv` | Only the rows of Antarctica, Côte d'Ivoire, Greece, Kosovo, the Netherlands, the Ryukyu Islands and the world; line endings LF instead of CRLF |
| `GCB2026v11_population_flat.csv` | The same places, where it has them, and line endings |
| `record.json` | The record's JSON with only the fields the adapter reads; the MD5 of the two CSV files is that of the cut files |

Andrew, R. M. & Peters, G. P. (2026). The Global Carbon Project's fossil CO2 emissions
dataset (2026v11) [Data set]. Zenodo. doi:10.5281/zenodo.23667912. The data are under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Tests that need broken files build them in the test, so a fixture never claims to be real
data when it is not.
