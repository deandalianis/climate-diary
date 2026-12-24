"""The example questions of the design note, asked through the MCP SDK's own client, and the
list of tools with their schemas (contract/). The expected numbers are made up by a formula.
"""

import asyncio
import json
import os
from pathlib import Path

import pytest
from mcp import Client

from climate_diary_mcp.server import build_server

CONTRACT = Path(__file__).parent.parent / "contract"
EXAMPLES = json.loads((CONTRACT / "examples.json").read_text("utf-8"))


def matches(expected, actual) -> bool:
    """Whether the answer has the expected parts: named fields of an object, items anywhere in
    a list (a row by its first values), "~text" anywhere in a text, else the value itself."""
    if isinstance(expected, str) and expected.startswith("~"):
        texts = actual if isinstance(actual, list) else [actual]
        return any(expected[1:] in text for text in texts)
    if isinstance(expected, dict):
        return isinstance(actual, dict) and all(
            key in actual and matches(value, actual[key]) for key, value in expected.items()
        )
    if isinstance(expected, list) and expected and isinstance(expected[0], (dict, list, str)):
        if all(isinstance(item, str) and not item.startswith("~") for item in expected):
            return expected == actual
        return all(
            any(
                a[: len(item)] == item if isinstance(item, list) else matches(item, a)
                for a in actual
            )
            for item in expected
        )
    return expected == actual


async def call(server, tool: str, arguments: dict):
    async with Client(server) as client:
        return await client.call_tool(tool, arguments)


@pytest.mark.parametrize("example", EXAMPLES, ids=[f"q{e['number']}" for e in EXAMPLES])
def test_example(example, store):
    result = asyncio.run(call(build_server(store), example["tool"], example["arguments"]))
    text = result.content[0].text
    if "error" in example:
        assert result.is_error, text
        for part in example["error"]:
            assert part in text
        return
    assert not result.is_error, text
    answer = result.structured_content
    assert answer == json.loads(text)
    assert list(answer)[:5] == ["data", "terms", "sources", "reference_period", "notes"]
    expected = dict(example["expect"])
    if "first_row" in expected:
        first = expected.pop("first_row")
        assert answer["rows"][0][: len(first)] == first
    for key, value in expected.items():
        assert matches(value, answer[key]), f"{key}: {answer[key]}"


def test_every_tool_has_an_example():
    assert {e["tool"] for e in EXAMPLES} == {t["name"] for t in listed_tools()}


def listed_tools() -> list[dict]:
    async def list_them():
        async with Client(build_server()) as client:
            return (await client.list_tools()).tools

    return [
        {
            "name": tool.name,
            "title": tool.title,
            "description": tool.description,
            "annotations": tool.annotations.model_dump(mode="json", exclude_none=True),
            "inputSchema": tool.input_schema,
            "outputSchema": tool.output_schema,
        }
        for tool in asyncio.run(list_them())
    ]


def test_tools_are_as_the_contract_says():
    """A change of names, inputs or answers shows in review: rewrite tools.json with
    UPDATE_CONTRACT=1 and read the difference."""
    tools = listed_tools()
    path = CONTRACT / "tools.json"
    if os.environ.get("UPDATE_CONTRACT"):
        content = json.dumps(tools, ensure_ascii=False, indent=2) + "\n"
        path.write_text(content, "utf-8", newline="\n")
    assert tools == json.loads(path.read_text("utf-8"))
    for tool in tools:
        hints = tool["annotations"]
        assert hints["read_only_hint"] is True and hints["open_world_hint"] is False
