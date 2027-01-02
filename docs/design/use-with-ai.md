# The "Use with AI" page

Design for CLIMATEDIARY-138: `/use-with-ai/`, where a reader learns that their own AI assistant
can answer from the site's data through the [local MCP server](mcp.md), and how to set it up. In
the header's navigation, after Data, and in [every language](translations.md).

## What it says

Written for people who have never heard of MCP. In this order:

1. **What it is**, where it works and where not yet (claude.ai and ChatGPT in a browser, phone
   apps), and that the site itself uses no AI.
2. **Set it up**: the install file for Claude Desktop, one command for Claude Code and for Codex,
   and the bare command for other apps. The steps are those of
   [`mcp-server/README.md`](../../mcp-server/README.md); a test holds the commands equal. What was
   tried is in [publishing](mcp-publishing.md#tried).
3. **What you can ask**: three questions with their answers, and what it does not know.
4. **Good to know**: assistants make mistakes, some data is not for commercial use, what goes
   over the network ([mcp.md](mcp.md#what-goes-over-the-network)), and where to report a problem.

## The examples

The answers are written at build time from the data set (`web/src/lib/use-with-ai.ts`); no number
is typed into the page. They are about the mean temperature of Greece: its trend since 1971, with
the country page's own sentence; whether it warmed faster than the world, from the pipeline's
test; and its warmest year, by the difference from the normal as the server picks it. The data
version and the sources stand under them, and a note where Greece's file holds values that are
not for commercial use. A set without that series gets no examples, and one without projections
of Greece no word about them.

They show what the data says, not a recorded answer: an assistant words it differently each time.

## The commands

Each is selected whole by a click or the Tab key. With scripts a button copies it and says so, to
screen readers too; where the browser refuses, the command is left selected. Without scripts
there is no button.

## The version

`MCP_VERSION` in `web/src/lib/mcp.ts` is the published version whose install file the page links.
It is not read from `mcp-server/`, whose version is raised before the new file exists.
