"""The test site holds to the schemas of the files the site serves, so that a change of shape
that would break installed servers fails here first."""

import json
from pathlib import Path

import pytest
from conftest import FIXTURES
from jsonschema import Draft202012Validator

ROOT = Path(__file__).parents[2]
INDEX = json.loads((FIXTURES / "data" / "latest" / "index.json").read_text("utf-8"))
SET = FIXTURES / INDEX["base"].strip("/")


def check(content, schema: Path):
    Draft202012Validator(json.loads(schema.read_text("utf-8"))).validate(content)


def test_the_index_holds_to_the_site_schema():
    check(INDEX, ROOT / "web" / "schema" / "set-index.schema.json")


@pytest.mark.parametrize("path", sorted(INDEX["files"]))
def test_every_file_holds_to_its_schema(path):
    name = path.split("/")[0].removesuffix(".json")
    content = json.loads((SET / path).read_text("utf-8"))
    check(content, ROOT / "pipeline" / "schema" / f"{name}.schema.json")
