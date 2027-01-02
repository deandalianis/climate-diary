# climate-diary-mcp

<!-- mcp-name: io.github.deandalianis/climate-diary -->

A local [MCP](https://modelcontextprotocol.io/) server for the climate data of
[Climate Diary](https://climatediary.org): yearly records per country, world region and the
world, from NOAA, ERA5 and others. Your own AI assistant calls its tools and answers from
the published files. It runs on your computer and needs no account or key.

Design: [docs/design/mcp.md](https://github.com/deandalianis/climate-diary/blob/main/docs/design/mcp.md).

## Install

Releases are on PyPI and on [GitHub](https://github.com/deandalianis/climate-diary/releases)
(tags `mcp-v*`).

**Claude Desktop:** download the `.mcpb` file of a release and open it. If the server does not
start, install [uv](https://docs.astral.sh/uv/) and restart the app.

**Claude Code**, with [uv](https://docs.astral.sh/uv/) installed:

```sh
claude mcp add --scope user climate-diary -- uvx climate-diary-mcp
```

**Codex**, with uv installed:

```sh
codex mcp add climate-diary -- uvx climate-diary-mcp
```

**Other apps** that run local MCP servers: give them the command `uvx climate-diary-mcp`.

Then ask, for example: "How fast is Greece warming?" or "Which countries warmed most since
1971?"

## Run it from a clone

You need [uv](https://docs.astral.sh/uv/), which installs a fitting
Python (3.11 or later) itself.

```sh
git clone https://github.com/deandalianis/climate-diary.git
```

Give the assistant app this command, with the folder of your clone:

```sh
uv run --directory /path/to/climate-diary/mcp-server --no-dev climate-diary-mcp
```

**Claude Code:**

```sh
claude mcp add climate-diary -- uv run --directory /path/to/climate-diary/mcp-server --no-dev climate-diary-mcp
```

**Claude Desktop:** Settings, Developer, Edit Config, then add to
`claude_desktop_config.json` and restart the app:

```json
{
  "mcpServers": {
    "climate-diary": {
      "command": "uv",
      "args": [
        "run",
        "--directory",
        "/path/to/climate-diary/mcp-server",
        "--no-dev",
        "climate-diary-mcp"
      ]
    }
  }
}
```

On Windows write the folder with `/` or `\\`. If the app cannot find `uv`, give its full
path as `command`.

## Tools

All read-only.

| Tool | Answers |
|---|---|
| `find_place` | Which code a country or region has |
| `list_measurements` | What there is, for all or for one place |
| `get_yearly_series` | A value year by year, with the highest and lowest year |
| `get_trends` | Published trends, decades and 30-year normals |
| `compare_places` | 2 to 5 places, with published tests of the difference |
| `rank_countries` | Countries by warming since 1971, with how sure each place is |
| `get_projections` | What climate models show under emission paths (only where the data version has projections) |
| `get_sources` | Where the data is from and on what terms |

Every answer names the data version, the reference period, its sources and any terms that
forbid commercial use. **Many records may not be used commercially**; the answer says so.
The server's code is MIT; the data keeps the terms of its sources
([NOTICE.md](https://github.com/deandalianis/climate-diary/blob/main/NOTICE.md)). There are
no weather forecasts and no daily, monthly or city data.

## What it sends and keeps

- It only downloads the index and data files from `https://climatediary.org`. It sends
  nothing about you or your question, and has no analytics. As with any visit, the host
  sees your network address and which file was asked for, and so the country. Your question
  and the answer go through your assistant app to its AI provider.
- It keeps the files it has read, under 20 MB, so it can answer without a network and says
  which data version it used. The folder is `%LOCALAPPDATA%\climate-diary-mcp\Cache` on
  Windows, `~/Library/Caches/climate-diary-mcp` on macOS and `~/.cache/climate-diary-mcp`
  on Linux. Deleting it is safe.
- `CLIMATE_DIARY_CACHE_DIR` moves the folder; `CLIMATE_DIARY_SITE` points it at a preview or
  test site.

## Work on it

In this folder:

```sh
uv run pytest
uv run ruff check
uv run ruff format
```

The tests use a frozen copy of the made-up sample data, never the network. The example
questions are in `contract/examples.json`; `contract/tools.json` holds the tools' schemas
and is rewritten with `UPDATE_CONTRACT=1 uv run pytest`.
