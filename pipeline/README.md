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

The JSON, YAML and Markdown files here (not test fixtures) are formatted by Prettier:
`npm run format` in [`../web/`](../web/README.md).
