# Publishing the local MCP server

Design for CLIMATEDIARY-136: how people install the [server](mcp.md) without cloning the
repository, and how a new version of it gets out. Dean approves the first publication and the
registry listing; a published version cannot be fully taken back.

## Where it goes

```mermaid
flowchart LR
  tag["Tag mcp-v&lt;version&gt;"] --> run["Publish MCP server<br/>(started by hand)"]
  run --> pypi["PyPI<br/>climate-diary-mcp"]
  run --> release["GitHub release<br/>one-file install (.mcpb)"]
  pypi --> registry["MCP Registry<br/>io.github.deandalianis/climate-diary"]
  release --> registry
```

| Who installs | How | What they need |
|---|---|---|
| Claude Desktop | Open the `.mcpb` file of a release | Nothing named by the format's documents; [not tried](#not-tried-yet) without uv |
| Claude Code | `claude mcp add --scope user climate-diary -- uvx climate-diary-mcp` | [uv](https://docs.astral.sh/uv/) |
| Codex | `codex mcp add climate-diary -- uvx climate-diary-mcp` | uv |
| Other apps | The command `uvx climate-diary-mcp` | uv |

## Decisions

2026-12-25, CLIMATEDIARY-136. Dean can change any of it.

| Choice | Taken | Why |
|---|---|---|
| Tag of a server release | `mcp-v<version>` | The site builds from releases tagged `data-<version>`, so the two never mix. The release is created as not the latest, so the newest data release stays "Latest" |
| What starts a publication | A person, on the tag: `gh workflow run publish-mcp.yml --ref mcp-v<version>` | Workflows here start by hand ([deploy](deploy.md)), and pushing a tag alone publishes nothing |
| Credentials | None stored: PyPI and the registry take GitHub's OIDC token | A stored token can leak |
| Name in the registry | `io.github.deandalianis/climate-diary` | The namespace a GitHub sign-in proves. The package's README carries it, which is how the registry checks who owns the PyPI package |
| One-file install | An [MCPB](https://github.com/modelcontextprotocol/mcpb) bundle of server type `uv`: the source and the lock file, no libraries | The app installs Python and the locked libraries, so one small file serves Windows and macOS |
| Building the bundle | `mcp-server/bundle.py`, a zip with fixed times and order | On the same system the same commit gives the same bytes, so a second run does not change the file the registry names by hash. A bundle built on another system can differ in its compression alone |

## The version

It is written in `mcp-server/pyproject.toml`, `manifest.json` and `server.json`; a test holds
them equal. PyPI never takes the same version twice, so a fix is a new version.

## Publishing a new version

1. Raise the version in the three files, run `uv lock` in `mcp-server/`, and merge.
   `mcp-server/README.md` becomes the package's page on PyPI and cannot be changed for that
   version.
2. Tag the merged commit and push the tag:

   ```sh
   git tag mcp-v0.1.0 origin/main
   git push origin mcp-v0.1.0
   ```

3. Start the run (Dean, or when Dean asks):

   ```sh
   gh workflow run publish-mcp.yml --ref mcp-v0.1.0
   ```

4. Install what came out: the `.mcpb` in Claude Desktop, and the Claude Code command.
5. Raise `MCP_VERSION` in `web/src/lib/mcp.ts`, so that the [page](use-with-ai.md) links the
   new install file, and start a deploy.

The run refuses a tag that is not `mcp-v` and the version, or a commit that is not on `main`.
It tests the server first, then publishes to PyPI, the GitHub release and the registry, in
that order. It can be started again on the same tag after a failure: what is already there is
left as it is.

### Once, before the first run

- A PyPI account, and on it a *pending publisher* (Account, Publishing) for the project
  `climate-diary-mcp`: owner `deandalianis`, repository `climate-diary`, workflow
  `publish-mcp.yml`, environment `pypi`. It does not reserve the name; the first run takes it.
- In the repository's settings, an environment `pypi`, created before the first run (GitHub
  would otherwise create it open). Limit its deployment tags to `mcp-v*`, so that no branch
  can publish. A required reviewer makes every publication wait for a click.

## Tried

Version 0.1.0, published on 2027-01-02, on Windows:

- The bundle installs in Claude Desktop, and the installed copy answers with all eight tools.
  The app used the uv that was already on the computer.
- The bundle of the release and `uvx climate-diary-mcp` from PyPI each start with empty caches
  and no Python on the path, in about 12 seconds, and give the same answers.
- Claude Code 2.1.358 connects to `uvx climate-diary-mcp` and lists the eight tools.

## Not tried yet

- An answer in Codex: its install command works as written, and nothing more was tried.
- The bundle on macOS.
- The bundle on a computer without uv.
