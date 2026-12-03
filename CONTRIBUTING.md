# Contributing to Climate Diary

Thanks for helping. By taking part you agree to follow the
[Code of Conduct](CODE_OF_CONDUCT.md).

## How work is planned

Bug reports, data problems and ideas are welcome as
[GitHub issues](https://github.com/deandalianis/climate-diary/issues). Accepted ones
are copied into the maintainer's planning tracker, and the issue is updated when the
work lands. Before starting anything bigger than a small fix, open an issue or comment
on an existing one, so the approach can be agreed first. Design decisions are written in
[`docs/design/`](docs/design/architecture.md) before they are built.

The 2023 stack (`diary/`, `diary_api/`, `gsoy_importer/`, `grafana/`, `nginx/`) will
be removed once the new site replaces it, so it takes no new features.

## Setup

The data pipeline needs [uv](https://docs.astral.sh/uv/), which installs the right
Python version on its own:

```sh
cd pipeline
uv sync
```

The site needs the Node.js version in [`web/.nvmrc`](web/.nvmrc):

```sh
cd web
npm ci
npm run dev
```

More commands are in the [pipeline](pipeline/README.md) and [web](web/README.md)
READMEs.

## Tests and checks

From the repository root, this runs every test suite (it needs Python 3, uv and
Node.js; run `npm ci` in `web/` first, and `npx playwright install --only-shell chromium`
there for the [end-to-end tests](docs/design/end-to-end-tests.md)):

```sh
python tools/run_tests.py
```

Before committing, format and lint the parts you change; CI fails on unformatted
files.

In `pipeline/` (ruff, for Python):

```sh
uv run ruff format
uv run ruff check
```

In `web/` ([Prettier](https://prettier.io), which also covers the JSON, YAML and
Markdown files under `pipeline/`, and [ESLint](https://eslint.org)):

```sh
npm run format        # rewrite files; format:check only reports
npm run lint
npm run build         # type check and build
```

[`.editorconfig`](.editorconfig) gives editors the line endings and indentation.

## Commits and pull requests

- Write a one-line commit subject that says what the change does, as an instruction:
  "Fix the year range on country pages".
- Keep each pull request to one change and link its issue.
- Add tests for new behaviour.
- If a change affects what a README says, update it in the same pull request.
- Climate values shown on the site must come from the pipeline's outputs, never from
  numbers typed into site code.

Contributions are released under the [MIT licence](LICENSE).
