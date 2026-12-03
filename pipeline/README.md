# Climate Diary pipeline

Turns climate records into the versioned data files the site reads. The design is in
[../docs/design/architecture.md](../docs/design/architecture.md).

## Setup

Needs [uv](https://docs.astral.sh/uv/). uv installs the Python version in
`.python-version` on its own.

```sh
uv sync                     # create .venv with the pipeline and its dev tools
uv run climate-diary --version
uv run pytest               # tests
uv run ruff check           # lint
uv run ruff format          # format Python
```

## Running it

```sh
uv run climate-diary gsoy   # NOAA GSOY station data into data/out/
```

The `gsoy` command downloads NOAA's Global Summary of the Year archive into `data/cache/`
only when NCEI has changed it (conditional request on `ETag` and `Last-Modified`), reads it
in memory without extracting it, and writes to `data/out/`:

- `gsoy-observations.parquet`: one row per station, year and measurement, with the value,
  its unit and the GSOY attributes (trace flag, data source, date of an extreme);
- `gsoy-stations.parquet`: one row per station, with name, coordinates and elevation;
- `gsoy-report.json`: the archive version (ETag, SHA-256), counts, and every rejected file
  with its line and reason.

A rejected file contributes no rows. The run fails (exit code 1) and writes nothing if more
than `--max-failed-share` of the archive's files are rejected (default 0.001); below that
it writes the outputs, says so and exits with code 2. Other options:
`--archive <file>` reads a local archive, `--offline` uses the cache without asking NCEI,
`--out` and `--cache-dir` change the folders. `data/` is not committed.

The measurements read are listed in `src/climate_diary/measurements.json` (IDs, names,
units) and `src/climate_diary/sources/gsoy/measurements.json` (which GSOY column maps to
which ID). The tables and the failure rules are in
[../docs/design/station-observations.md](../docs/design/station-observations.md).

The JSON, YAML and Markdown files here (not test fixtures) are formatted by Prettier:
`npm run format` in [`../web/`](../web/README.md).
