# npm overrides in `web/`

`web/package.json` forces newer versions of a few indirect packages than their parents
ask for. `package.json` cannot hold comments, so the reasons are here. Each override is
scoped to the parent that needs it and can go once that parent asks for a fixed version
itself.

## Why they are there

In December 2026 GitHub reported four alerts in the build and test tools (visitors never
load them): three for `domutils` below 4.1.0 and one for `css-what` below 8.1.0. No
release of the parent packages accepted the fixed versions, so Dependabot could not
update them.

| Parent            | Override                              | Asks for itself                        |
| ----------------- | ------------------------------------- | -------------------------------------- |
| `svgo` 4.1.0      | `css-select` 7.0.0, `css-what` 8.1.0  | `css-select` ^6.0.0, `css-what` ^7.0.0 |
| `linkedom` 0.18.15 | `htmlparser2` 11.0.0                  | `htmlparser2` ^10.1.0                  |

`svgo` comes with Astro. The site does not turn its SVG optimiser on, so no build step
runs it. `linkedom` draws the charts at build time and parses pages in the tests; it
uses only `htmlparser2`'s `Parser`.

`htmlparser2` 11.0.0 is the first release built on `domutils` 4. It changes parsing only
in edge cases (how some comments and XML processing instructions end); 12.0.0 rewrites
much of HTML parsing, so it was not taken. These majors are ES modules only and need
Node 20.19 or later, which `web/.nvmrc` satisfies.

## When to remove them

Check when `svgo` or `linkedom` has a new release (`npm view <package> dependencies`):

- `svgo`: remove its override once it asks for `css-select` 7 or later and `css-what`
  8.1 or later.
- `linkedom`: remove its override once it asks for `htmlparser2` 11 or later.

An override also holds a parent back from anything newer than the pinned version, and
nothing updates these pins by itself, so do not keep one longer than needed. After
removing or changing one, run `npm install` in `web/`, check `npm ls domutils css-what`
and compare the charts of a build from the data release before and after.
