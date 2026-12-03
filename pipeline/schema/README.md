# Output schemas

JSON Schema (draft 2020-12) for every JSON file of a published output set. The meaning of
each field, the rounding, the data version and the release are in
[../../docs/design/published-outputs.md](../../docs/design/published-outputs.md).

| Schema                     | File                      |
| -------------------------- | ------------------------- |
| `manifest.schema.json`     | `manifest.json`           |
| `measurements.schema.json` | `measurements.json`       |
| `countries.schema.json`    | `countries.json`          |
| `series.schema.json`       | `series/<CODE>.json`      |
| `map.schema.json`          | `map/<measurement>.json`  |
| `projections.schema.json`  | `projections/<CODE>.json` |

The pipeline's tests validate a published set against these files; the site reads its
types from them (CLIMATEDIARY-19). A change that an older site build cannot read raises
`schema_version` in all of them.
