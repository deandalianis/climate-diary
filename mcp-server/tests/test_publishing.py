"""What gets published agrees with itself (docs/design/mcp-publishing.md)."""

import json
import pathlib
import sys
import tomllib
import zipfile

HERE = pathlib.Path(__file__).parent.parent
sys.path.insert(0, str(HERE))

import bundle  # noqa: E402


def read(name: str) -> str:
    return (HERE / name).read_text(encoding="utf-8")


def test_one_version_everywhere():
    version = tomllib.loads(read("pyproject.toml"))["project"]["version"]
    server = json.loads(read("server.json"))
    assert json.loads(read("manifest.json"))["version"] == version
    assert server["version"] == version
    assert [package["version"] for package in server["packages"]] == [version]


def test_the_registry_entry_names_the_package_and_its_owner():
    server = json.loads(read("server.json"))
    assert len(server["description"]) <= 100
    assert server["packages"][0]["identifier"] == "climate-diary-mcp"
    assert f"<!-- mcp-name: {server['name']} -->" in read("README.md")


def test_the_manifest_lists_the_tools_of_the_contract():
    assert json.loads(read("manifest.json"))["tools"] == bundle.tools()


def test_the_bundle_holds_what_uv_needs_and_is_the_same_each_time(tmp_path):
    first = bundle.build(tmp_path / "a")
    second = bundle.build(tmp_path / "b")
    assert first.read_bytes() == second.read_bytes()
    with zipfile.ZipFile(first) as made:
        names = set(made.namelist())
    manifest = json.loads(read("manifest.json"))
    assert {"manifest.json", "pyproject.toml", "uv.lock", "README.md", "LICENSE"} <= names
    assert manifest["server"]["entry_point"] in names
    assert not [name for name in names if "__pycache__" in name or name.startswith(".venv")]


def test_the_licence_shipped_is_the_repositorys():
    assert read("LICENSE") == (HERE.parent / "LICENSE").read_text(encoding="utf-8")
