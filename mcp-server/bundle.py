"""Build the one-file install for Claude Desktop (docs/design/mcp-publishing.md).

`python bundle.py` writes dist/climate-diary-mcp-<version>.mcpb: a zip of the manifest, the
project files and the source. The same files give the same bytes.
"""

import json
import pathlib
import tomllib
import zipfile

HERE = pathlib.Path(__file__).parent
FILES = ("manifest.json", "pyproject.toml", "uv.lock", "README.md", "LICENSE")
FIXED_TIME = (1980, 1, 1, 0, 0, 0)


def build(out: pathlib.Path = HERE / "dist") -> pathlib.Path:
    project = tomllib.loads((HERE / "pyproject.toml").read_text(encoding="utf-8"))["project"]
    names = [*FILES, *(p.relative_to(HERE).as_posix() for p in (HERE / "src").rglob("*.py"))]
    out.mkdir(parents=True, exist_ok=True)
    target = out / f"climate-diary-mcp-{project['version']}.mcpb"
    with zipfile.ZipFile(target, "w") as bundle:
        for name in sorted(names):
            entry = zipfile.ZipInfo(name, FIXED_TIME)
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            bundle.writestr(entry, (HERE / name).read_bytes())
    return target


def tools() -> list[dict[str, str]]:
    """The manifest's list of tools, from the contract."""
    contract = json.loads((HERE / "contract" / "tools.json").read_text(encoding="utf-8"))
    return [{"name": tool["name"], "description": tool["description"]} for tool in contract]


if __name__ == "__main__":
    print(build())
