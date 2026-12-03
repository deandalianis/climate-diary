"""Publish one output set as a GitHub release: `climate-diary release`.

Uses the GitHub CLI (`gh`). See docs/design/published-outputs.md, "The release".
"""

import json
import shutil
import subprocess
import tempfile
import zipfile
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

from climate_diary.publish import licences
from climate_diary.publish.inputs import PublishError, sha256
from climate_diary.publish.run import MANIFEST

SITE_ZIP = "site-data.zip"
TAG_PREFIX = "data-"
ZIP_TIME = (1980, 1, 1, 0, 0, 0)  # the earliest a zip entry can hold; fixed so zips repeat

Runner = Callable[[Sequence[str]], subprocess.CompletedProcess]


def run_command(command: Sequence[str]) -> subprocess.CompletedProcess:
    return subprocess.run(list(command), capture_output=True, text=True, check=False)


@dataclass(frozen=True)
class Release:
    tag: str
    title: str
    assets: list[Path]
    notes: str
    status: str  # "created", "exists" or "dry run"
    command: list[str]


def read_manifest(folder: Path) -> dict:
    try:
        manifest = json.loads((folder / MANIFEST).read_text("utf-8"))
        manifest["files"], manifest["data_version"]
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise PublishError(f"{folder / MANIFEST} is missing or unreadable") from error
    try:
        problem = licences.stale(manifest)
    except KeyError, TypeError:
        problem = "it lacks a licence field of a source or file, or has one of the wrong kind"
    if problem:
        raise PublishError(f"{folder / MANIFEST}: {problem}; publish again")
    return manifest


def check_files(folder: Path, manifest: dict) -> None:
    """Every file the manifest lists is there with its checksum, and nothing else is."""
    listed = {entry["path"] for entry in manifest["files"]}
    for entry in manifest["files"]:
        path = folder / PurePosixPath(entry["path"])
        if not path.is_file() or sha256(path) != entry["sha256"]:
            raise PublishError(f"{entry['path']} is missing or does not match the manifest")
    present = {p.relative_to(folder).as_posix() for p in folder.rglob("*") if p.is_file()} - {
        MANIFEST
    }
    if present - listed:
        raise PublishError(f"files not in the manifest: {', '.join(sorted(present - listed))}")


def site_zip(folder: Path, manifest: dict, target: Path) -> Path:
    """The manifest and every JSON file in one zip, entries sorted, fixed timestamps."""
    paths = sorted(
        [MANIFEST, *(e["path"] for e in manifest["files"] if e["path"].endswith(".json"))]
    )
    with zipfile.ZipFile(target, "w") as archive:
        for path in paths:
            entry = zipfile.ZipInfo(path, date_time=ZIP_TIME)
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = 0o644 << 16
            archive.writestr(entry, (folder / PurePosixPath(path)).read_bytes(), compresslevel=9)
    return target


def assets(folder: Path, manifest: dict, zip_path: Path) -> list[Path]:
    parquet = [
        folder / PurePosixPath(e["path"])
        for e in manifest["files"]
        if e["path"].endswith(".parquet")
    ]
    names = [p.name for p in parquet]
    if len(set(names)) != len(names):
        raise PublishError("two Parquet files share a name; release assets need unique names")
    return [folder / MANIFEST, zip_path, *sorted(parquet)]


def _asset_licences(manifest: dict) -> list[str]:
    """One line per release asset that holds data: the licences that apply to it."""
    names = {licence["id"]: licence["name"] for licence in manifest["licences"]}
    holds: dict[str, list[dict]] = {}
    for entry in manifest["files"]:
        path = PurePosixPath(entry["path"])
        asset = SITE_ZIP if path.suffix == ".json" else path.name
        holds.setdefault(asset, []).append(entry)
    lines = []
    for asset, entries in sorted(holds.items()):
        ids = sorted({i for entry in entries for i in entry["licences"]})
        line = f"- `{asset}`: {'; '.join(names[i] for i in ids)}."
        if not all(entry["commercial_use"] for entry in entries):
            line += " **Not for commercial use.**"
        held = sorted({source for entry in entries for source in entry["restricted"]})
        if held and asset != SITE_ZIP:
            line += f" **Restricted:** holds restricted values of {', '.join(held)}."
        if asset == SITE_ZIP:
            line += " Its files differ: `manifest.json` gives the licences of each"
            line += ", and marks those that hold restricted values (`restricted`)." if held else "."
        lines.append(line)
    return lines


RESTRICTED_NOTE = (
    "Restricted values. Values from the European Climate Assessment & Dataset (ECA&D), and "
    "from synoptic summaries of stations outside the United States, may not be used "
    "commercially. They, and every series, decade and trend computed from one of them, are "
    "only in the files marked restricted: the Parquet tables whose names end in "
    "`-restricted`, and the JSON files `manifest.json` marks so (`restricted`). Those files "
    "carry the licences below for these values as well; ECA&D's asks for its citation. No "
    "other file holds such a value. A series with one restricted value is restricted as a "
    "whole."
)


def _suppliers(source: dict) -> list[str]:
    """One line per supplier of a station source: its flags and its terms."""
    lines = []
    for supplier in source.get("suppliers", []):
        flags = " ".join(f"`{flag}`" for flag in supplier["flags"])
        flags = f"flags {flags}" if flags else "no flag of its own"
        lines.append(f"  - {supplier['name']} ({flags}): {supplier['terms']}.")
    if lines:
        lines.insert(0, "  Suppliers of its values, by source flag, and their terms:")
    return lines


def notes(manifest: dict) -> str:
    lines = [
        f"Climate Diary data version {manifest['data_version']} "
        f"(schema version {manifest['schema_version']}), generated {manifest['generated_at']}.",
        "",
        "Sources:",
    ]
    for source in manifest["sources"]:
        date = f", files of {source['date']}" if source.get("date") else ""
        cite = f" Cite: {source['citation']}" if source.get("citation") else ""
        lines.append(
            f"- {source['name']}{date}. {source['credit']}. Licence: {source['licence']}.{cite}"
        )
        lines += _suppliers(source)
    lines += [
        "",
        "Licences. The code is MIT; the data is not: each file keeps the terms of its "
        "sources, and every licence listed for a file applies to it.",
        "",
        RESTRICTED_NOTE,
        "",
        *_asset_licences(manifest),
        "",
        "The licences:",
    ]
    for licence in manifest["licences"]:
        lines.append(f"- {licence['name']} ({licence['url']}): {licence['conditions']}")
    commit = manifest["pipeline"].get("commit")
    lines += [
        "",
        f"Pipeline {manifest['pipeline']['version']}" + (f", commit {commit}." if commit else "."),
        "",
        "`manifest.json` lists every file with its SHA-256; `site-data.zip` holds the JSON "
        "files the site reads; the Parquet tables are for downloads. Values are calculated by "
        "Climate Diary and are not products of the data sources.",
    ]
    return "\n".join(lines) + "\n"


def _existing(tag: str, repo: str | None, runner: Runner) -> dict | None:
    """The manifest of an existing release with this tag, or None if there is none."""
    command = ["gh", "release", "view", tag, "--json", "tagName"]
    if repo:
        command += ["--repo", repo]
    viewed = runner(command)
    if viewed.returncode != 0:
        if "not found" in (viewed.stderr or "").lower():
            return None
        raise PublishError(f"cannot tell whether release {tag} exists: {viewed.stderr.strip()}")
    with tempfile.TemporaryDirectory() as folder:
        download = ["gh", "release", "download", tag, "--pattern", MANIFEST, "--dir", folder]
        if repo:
            download += ["--repo", repo]
        done = runner(download)
        if done.returncode != 0:
            raise PublishError(
                f"release {tag} exists but its manifest cannot be read: {done.stderr}"
            )
        try:
            return json.loads((Path(folder) / MANIFEST).read_text("utf-8"))
        except (OSError, ValueError) as error:
            raise PublishError(f"the manifest of release {tag} cannot be read") from error


def release(
    folder: Path,
    *,
    repo: str | None = None,
    dry_run: bool = False,
    runner: Runner | None = None,
    work_dir: Path | None = None,
) -> Release:
    """Check the set, pack it and create the release `data-<version>` unless it exists."""
    runner = runner or run_command
    folder = Path(folder)
    manifest = read_manifest(folder)
    check_files(folder, manifest)
    version = manifest["data_version"]
    if folder.name != version:
        raise PublishError(f"{folder} holds version {version}; the folder must be named after it")
    tag = f"{TAG_PREFIX}{version}"
    title = f"Data {version}"
    work = Path(work_dir) if work_dir else folder.parent / f".{version}.release"
    work.mkdir(parents=True, exist_ok=True)
    zip_path = site_zip(folder, manifest, work / SITE_ZIP)
    files = assets(folder, manifest, zip_path)
    text = notes(manifest)
    command = ["gh", "release", "create", tag, *map(str, files), "--title", title, "--notes", text]
    if manifest["pipeline"].get("commit"):
        command += ["--target", manifest["pipeline"]["commit"]]
    if repo:
        command += ["--repo", repo]

    existing = _existing(tag, repo, runner)
    if existing is not None:
        same = ("files", "licences", "sources")
        if all(existing.get(key) == manifest[key] for key in same):
            return Release(tag, title, files, text, "exists", command)
        raise PublishError(
            f"release {tag} exists with other data; publish again with "
            f"--version {'.'.join(version.split('.')[:3])}.<n>"
        )
    if dry_run:
        return Release(tag, title, files, text, "dry run", command)
    if manifest["pipeline"].get("dirty"):
        raise PublishError(
            "the set was built from uncommitted pipeline changes; commit and push them, "
            "then publish and release again"
        )
    done = runner(command)
    if done.returncode != 0:
        raise PublishError(f"gh release create failed: {done.stderr.strip()}")
    if work_dir is None:
        shutil.rmtree(work, ignore_errors=True)
    return Release(tag, title, files, text, "created", command)
