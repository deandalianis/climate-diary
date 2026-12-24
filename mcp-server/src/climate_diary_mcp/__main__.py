"""The package's one command: an MCP server on stdio. Standard output is the protocol's."""

import argparse
import logging
import sys

from climate_diary_mcp import __version__


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="climate-diary-mcp",
        description="A local MCP server for Climate Diary's published climate data. An "
        "assistant app starts it; it speaks MCP on standard input and output.",
    )
    parser.add_argument("--version", action="version", version=__version__)
    parser.parse_args()

    # Imported here so that --version and --help answer at once.
    from climate_diary_mcp.server import build_server

    logging.basicConfig(stream=sys.stderr, format="%(name)s: %(message)s")
    logging.getLogger("climate_diary_mcp").setLevel(logging.INFO)
    build_server().run("stdio")


if __name__ == "__main__":
    main()
