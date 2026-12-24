# Output schemas

JSON Schema (draft 2020-12) for every JSON file of a published output set. The meaning of
each field, the rounding, the data version and the release are in
[../../docs/design/published-outputs.md](../../docs/design/published-outputs.md).

| Schema                       | File                                              |
| ---------------------------- | ------------------------------------------------- |
| `manifest.schema.json`       | `manifest.json`                                   |
| `measurements.schema.json`   | `measurements.json`                               |
| `countries.schema.json`      | `countries.json`                                  |
| `series.schema.json`         | `series/<CODE>.json`                              |
| `map.schema.json`            | `map/<measurement>.json`                          |
| `projections.schema.json`    | `projections/<CODE>.json`                         |
| `lifetime.schema.json`       | `lifetime/<CODE>.json`                            |
| `regions.schema.json`        | `regions.json`                                    |
| `compare.schema.json`        | `compare/<CODE>.json`                             |
| `ranking.schema.json`        | `ranking.json`                                    |
| `towns.schema.json`          | `towns/<CODE>.json`                               |
| `town-stations.schema.json`  | `town-stations/<CODE>/<part>.json`                |
| `comparison.schema.json`     | `comparison-era5.json`                            |
| `glaciers.schema.json`       | `glaciers/<CODE>.json`                            |
| `stations.schema.json`       | `stations/<CODE>.json`                            |
| `station-values.schema.json` | `stations/<CODE>/<measurement>/<first year>.json` |
| `station-counts.schema.json` | `station-counts/<measurement>.json`               |

`tables.json` is not a JSON Schema: it describes every column of the Parquet and CSV
tables, for the site's Data page ([data downloads](../../docs/design/data-downloads.md)),
and the tests keep it equal to the tables the publish stage writes.

The pipeline's tests validate a published set against these files; the site reads its
types from them (CLIMATEDIARY-19). A change that an older site build cannot read raises
`schema_version` in all of them.
