# Climate Diary site

The static site, built with [Astro](https://astro.build) in strict TypeScript. The
design is in [../docs/design/architecture.md](../docs/design/architecture.md).

## Setup

Needs the Node.js version in `.nvmrc` (with nvm: `nvm install` then `nvm use`).

```sh
npm ci            # install the exact versions in package-lock.json
npm run dev       # local server with live reload
npm test          # unit tests (Vitest)
npm run build     # type check (astro check), then build to dist/
```
