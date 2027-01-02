// The local MCP server as people install it (docs/design/use-with-ai.md, "The version").
import { REPOSITORY } from "./paths";

/**
 * The newest published version, whose install file the page links. Raised only once that
 * version is out (docs/design/mcp-publishing.md), so the link always leads somewhere.
 */
export const MCP_VERSION = "0.1.0";

/** The one-file install of Claude Desktop. */
export const MCP_BUNDLE_URL = `${REPOSITORY}/releases/download/mcp-v${MCP_VERSION}/climate-diary-mcp-${MCP_VERSION}.mcpb`;

/** What starts the server from PyPI, for any app that runs local MCP servers. */
export const MCP_COMMAND = "uvx climate-diary-mcp";

export const CLAUDE_CODE_COMMAND = `claude mcp add --scope user climate-diary -- ${MCP_COMMAND}`;
export const CODEX_COMMAND = `codex mcp add climate-diary -- ${MCP_COMMAND}`;

/** How to install uv, which runs the server. */
export const UV_INSTALL_URL = "https://docs.astral.sh/uv/getting-started/installation/";
