"""The command itself: it answers on stdio, asks nothing of the site before a tool is called,
and needs none of the forecasting libraries."""

import asyncio
import importlib.util
import socket
import subprocess
import sys
import tomllib
from pathlib import Path

from mcp import Client, StdioServerParameters
from mcp.client.stdio import stdio_client

from climate_diary_mcp import __version__

COMMAND = [sys.executable, "-m", "climate_diary_mcp"]
FORECASTING = {"torch", "chronos-forecasting", "pandas", "transformers", "numpy"}


def test_the_command_lists_its_tools_without_a_request(tmp_path):
    listener = socket.create_server(("127.0.0.1", 0))
    listener.setblocking(False)
    server = StdioServerParameters(
        command=COMMAND[0],
        args=COMMAND[1:],
        env={
            "CLIMATE_DIARY_SITE": f"http://127.0.0.1:{listener.getsockname()[1]}",
            "CLIMATE_DIARY_CACHE_DIR": str(tmp_path),
        },
    )

    async def list_them():
        async with Client(stdio_client(server)) as client:
            return client.instructions, (await client.list_tools()).tools

    with listener:
        instructions, listed = asyncio.run(list_them())
        try:
            listener.accept()
            asked = True
        except BlockingIOError:
            asked = False
    assert [t.name for t in listed] == [
        "find_place",
        "list_measurements",
        "get_yearly_series",
        "get_trends",
        "compare_places",
        "rank_countries",
        "get_projections",
        "get_sources",
    ]
    assert instructions.startswith("Climate Diary:")
    assert not asked
    assert list(tmp_path.iterdir()) == []


def test_version():
    out = subprocess.run([*COMMAND, "--version"], capture_output=True, text=True, check=True)
    assert out.stdout.strip() == __version__


def test_installing_brings_no_forecasting_library():
    lock = tomllib.loads((Path(__file__).parents[1] / "uv.lock").read_text("utf-8"))
    assert not FORECASTING & {package["name"] for package in lock["package"]}
    assert importlib.util.find_spec("torch") is None
