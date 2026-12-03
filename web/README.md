# Climate Diary site

The static site, built with [Astro](https://astro.build) in strict TypeScript. The
design is in [../docs/design/architecture.md](../docs/design/architecture.md); the shell,
data loading and URLs in [../docs/design/site-shell.md](../docs/design/site-shell.md).

## Setup

Needs the Node.js version in `.nvmrc` (with nvm: `nvm install` then `nvm use`).

```sh
npm ci            # install the exact versions in package-lock.json
npm run dev       # local server with live reload
npm test          # unit tests (Vitest)
npm run format    # format web/ and pipeline/ with Prettier
npm run format:check  # fail on unformatted files, as CI does
npm run lint      # lint with ESLint
npm run build     # type check (astro check), then build to dist/
npm run types     # regenerate src/lib/data/schema.ts after a change in ../pipeline/schema/
npm run sample    # regenerate the made-up sample set in sample-data/
```

## Data

The site is built from one published output set
([../docs/design/published-outputs.md](../docs/design/published-outputs.md)) and shows
only what it holds. It takes the first of:

- `DATA_DIR`, a folder holding a set (relative to `web/`), for example
  `DATA_DIR=../pipeline/data/publish/2026.12.02 npm run build`;
- `.data/`, a copy of a local pipeline run (ignored by Git);
- `sample-data/`, a small made-up set in Git, so a fresh checkout and CI build without
  real data. Every page built from it says it shows sample data.

The build checks every file against the manifest and the schemas and stops on a mismatch.
