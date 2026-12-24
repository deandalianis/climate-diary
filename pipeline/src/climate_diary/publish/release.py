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
RESTRICTED_ZIP = "site-data-restricted.zip"  # the JSON files that hold restricted values
TERMS_FILE = "LICENCES.md"  # the terms of the restricted zip's own files, from the manifest
NOTES_FILE = "release-notes.md"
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


def zip_of(entry: dict) -> str:
    """The release zip that holds a JSON file: restricted ones apart from the others."""
    return RESTRICTED_ZIP if entry["restricted"] else SITE_ZIP


def site_zips(folder: Path, manifest: dict, work: Path) -> list[Path]:
    """`site-data.zip` with the manifest and every JSON file that holds no restricted value,
    and `site-data-restricted.zip` with those that do plus `LICENCES.md`, the terms of its
    own files written from the manifest, when there are any."""
    json_files = [e for e in manifest["files"] if e["path"].endswith(".json")]
    zips = [
        site_zip(
            folder,
            [MANIFEST, *(e["path"] for e in json_files if not e["restricted"])],
            work / SITE_ZIP,
        )
    ]
    held = [e for e in json_files if e["restricted"]]
    if held:
        zips.append(
            site_zip(
                folder,
                [e["path"] for e in held],
                work / RESTRICTED_ZIP,
                {TERMS_FILE: terms(manifest, held)},
            )
        )
    return zips


def site_zip(
    folder: Path, paths: list[str], target: Path, text: dict[str, str] | None = None
) -> Path:
    """Files of the set, and `text` written straight into the zip, in one zip: entries
    sorted, fixed timestamps. Nothing is added to the set folder itself."""
    entries = {path: (folder / PurePosixPath(path)).read_bytes() for path in paths}
    entries.update({path: body.encode("utf-8") for path, body in (text or {}).items()})
    with zipfile.ZipFile(target, "w") as archive:
        for path in sorted(entries):
            entry = zipfile.ZipInfo(path, date_time=ZIP_TIME)
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = 0o644 << 16
            archive.writestr(entry, entries[path], compresslevel=9)
    return target


def assets(folder: Path, manifest: dict, zips: list[Path]) -> list[Path]:
    """The manifest, the zips, then every table, Parquet or CSV, as an asset of its own."""
    tables = [
        folder / PurePosixPath(e["path"])
        for e in manifest["files"]
        if e["path"].endswith(licences.TABLE_FORMATS)
    ]
    names = [p.name for p in tables]
    if len(set(names)) != len(names):
        raise PublishError("two tables share a name; release assets need unique names")
    return [folder / MANIFEST, *zips, *sorted(tables)]


def _asset_licences(manifest: dict) -> list[str]:
    """One line per release asset that holds data: the licences that apply to it."""
    names = {licence["id"]: licence["name"] for licence in manifest["licences"]}
    holds: dict[str, list[dict]] = {}
    for entry in manifest["files"]:
        path = PurePosixPath(entry["path"])
        asset = zip_of(entry) if path.suffix == ".json" else path.name
        holds.setdefault(asset, []).append(entry)
    lines = []
    for asset, entries in sorted(holds.items()):
        ids = sorted({i for entry in entries for i in entry["licences"]})
        line = f"- `{asset}`: {'; '.join(names[i] for i in ids)}."
        if not all(entry["commercial_use"] for entry in entries):
            line += " **Not for commercial use.**"
        held = sorted({source for entry in entries for source in entry["restricted"]})
        if held:
            line += f" **Restricted:** holds restricted values of {', '.join(held)}."
        if asset in (SITE_ZIP, RESTRICTED_ZIP):
            line += " Its files differ: `manifest.json` gives the licences of each."
        lines.append(line)
    return lines


RESTRICTED_NOTE = (
    "Restricted values. Values from the European Climate Assessment & Dataset (ECA&D, its "
    "daily and monthly series), the Met Office's HadISD, HISTALP and SACA&D, and from "
    "synoptic summaries of stations outside the United States, may not be used "
    "commercially. They, and every series, decade, trend and projection computed from one, are "
    "only in the assets marked restricted: the Parquet and CSV tables whose names end in "
    "`-restricted`, and `site-data-restricted.zip` with the JSON files `manifest.json` marks "
    "so (`restricted`). Those files carry the licences below for these values as well; "
    "several ask for their citation, and HadISD's terms ask that its statement of usage go "
    "with any redistribution. Each Parquet table also states its licences and terms "
    "in its own metadata; a CSV table cannot, so its terms are those listed here and in "
    "`manifest.json`, the same as its Parquet partner's. A source flag names only the "
    "supplier of most of the days or months behind a value, so every value of a station and "
    "measurement with one such value counts as restricted, and so does every series "
    "computed from one, as a whole, and every projection whose offset comes from such a "
    "series."
)


def _licence_line(licence: dict) -> str:
    """One licence as a list item: its name, where it is and what it asks."""
    return f"- {licence['name']} ({licence['url']}): {licence['conditions']}"


def _source_lines(source: dict) -> list[str]:
    """One source as a list item, with its suppliers' terms under it."""
    date = f", files of {source['date']}" if source.get("date") else ""
    if source.get("fetched"):
        date += f", fetched {source['fetched']}"
    cite = f" Cite: {source['citation']}" if source.get("citation") else ""
    line = f"- {source['name']}{date}. {source['credit']}. Licence: {source['licence']}.{cite}"
    return [line, *_suppliers(source)]


def terms(manifest: dict, entries: Sequence[dict]) -> str:
    """`LICENCES.md` of the restricted zip: the licences its JSON files list, and the terms
    of the sources and suppliers whose restricted values they hold."""
    licence_of = {licence["id"]: licence for licence in manifest["licences"]}
    listed = sorted({i for entry in entries for i in entry["licences"]})
    held = {source for entry in entries for source in entry["restricted"]}
    lines = [
        f"# Licences of {RESTRICTED_ZIP}",
        "",
        f"Climate Diary data version {manifest['data_version']}. The JSON files in this zip "
        "hold values that may not be used commercially; every licence below applies to them.",
        "",
        RESTRICTED_NOTE,
        "",
        *(_licence_line(licence_of[i]) for i in listed),
        "",
    ]
    for source in manifest["sources"]:
        if source["id"] in held:
            lines += _source_lines(source)
    return "\n".join(lines) + "\n"


def _code(flag: str) -> str:
    """A flag as Markdown code; the backtick, itself a flag, needs a double fence."""
    return "`` ` ``" if flag == "`" else f"`{flag}`"


def _suppliers(source: dict) -> list[str]:
    """One line per supplier of a station source: its flags and its terms."""
    lines = []
    for supplier in source.get("suppliers", []):
        flags = " ".join(_code(flag) for flag in supplier["flags"])
        flags = f"flags {flags}" if flags else "no flag of its own"
        lines.append(f"  - {supplier['name']} ({flags}): {supplier['terms']}.")
    if lines:
        lines.insert(0, "  Suppliers of its values, by source flag, and their terms:")
    return lines


def _rejected(source: dict) -> list[str]:
    """A line on the archive files a partial source run rejected, if it rejected any."""
    rejected = source.get("rejected")
    if not rejected:
        return []
    count, entries = len(rejected["files"]), rejected["entries"]
    return [
        f"  Archive files its run rejected, whose values are not in this set: {count} of "
        f"{entries}; `manifest.json` lists them (`rejected`)."
    ]


def notes(manifest: dict) -> str:
    lines = [
        f"Climate Diary data version {manifest['data_version']} "
        f"(schema version {manifest['schema_version']}), generated {manifest['generated_at']}.",
        "",
        "Sources:",
    ]
    for source in manifest["sources"]:
        lines += _source_lines(source)
        lines += _rejected(source)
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
        lines.append(_licence_line(licence))
    commit = manifest["pipeline"].get("commit")
    lines += [
        "",
        f"Pipeline {manifest['pipeline']['version']}" + (f", commit {commit}." if commit else "."),
        "",
        "`manifest.json` lists every file with its SHA-256; `site-data.zip` and "
        "`site-data-restricted.zip` hold the JSON files the site reads; the Parquet tables "
        "and their CSV versions are for downloads, each holding one source and named "
        "`<source>-<table>`; the projection tables also carry the terms of the series that "
        "gave their offsets. Values are calculated by "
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
    files = assets(folder, manifest, site_zips(folder, manifest, work))
    text = notes(manifest)
    # A file, not an argument: the notes outgrow the longest command line Windows takes
    notes_file = work / NOTES_FILE
    notes_file.write_text(text, encoding="utf-8", newline="\n")
    command = ["gh", "release", "create", tag, *map(str, files), "--title", title]
    command += ["--notes-file", str(notes_file)]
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
