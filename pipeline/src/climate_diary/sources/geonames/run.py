"""Write the snapshot of the town list: `climate-diary towns`."""

import hashlib
import io
import json
import lzma
import unicodedata
import zipfile
from collections import defaultdict
from collections.abc import Iterator, Mapping
from pathlib import Path

from climate_diary.sources.download import CachedFile, cached_file, fetch_file
from climate_diary.sources.geonames import (
    BASE_URL,
    COUNTRIES,
    FILES,
    NAMES,
    REGIONS,
    SITE_LANGUAGES,
    SNAPSHOT,
    SNAPSHOT_REPORT,
    SOURCE,
    TOWNS,
)

MAX_BYTES = 500 * 1000 * 1000  # the names were 205 MB in December 2026
MIN_TOWNS = 100_000  # fewer means a file that is not the whole list
NO_LONGER_THERE = {"PPLQ", "PPLH", "PPLW"}  # abandoned, historical, destroyed
NO_HEIGHT = "-9999"
SEA_LEVEL = "0"
NAME_SEPARATOR, LANGUAGE_SEPARATOR = "|", ":"
PLAIN_LETTERS = str.maketrans(
    {"ı": "i", "ł": "l", "ø": "o", "đ": "d", "ð": "d", "þ": "th", "ß": "ss", "æ": "ae", "œ": "oe"}
    | {"ς": "σ"}
)
COLUMNS = (
    "id",
    "name",
    "other_names",
    "latitude",
    "longitude",
    "height",
    "country",
    "region",
    "population",
)


class RunFailed(Exception):
    """The files are not what the snapshot is made from; nothing was written."""


def fold(name: str) -> str:
    """A name as a plain keyboard types it: without case, accents and punctuation, with the
    letters no accent rule takes apart spelled out, and the Greek final sigma as any other.
    The site compares what a reader types in the same way (web/src/lib/lifetime/towns.ts)."""
    parts = unicodedata.normalize("NFKD", name.lower().translate(PLAIN_LETTERS))
    plain = "".join(c for c in parts if not unicodedata.combining(c))
    return " ".join("".join(c if c.isalnum() else " " for c in plain).split())


def _rows(text: io.TextIOBase, columns: int, name: str) -> Iterator[list[str]]:
    for number, line in enumerate(text, start=1):
        if line.startswith("#") or not line.strip():
            continue
        row = line.rstrip("\r\n").split("\t")
        if len(row) < columns:
            raise RunFailed(f"{name}, line {number}: {len(row)} columns instead of {columns}")
        yield row


def _member(path: Path) -> str:
    return path.name.removesuffix(".zip") + ".txt"


def _zipped(path: Path, columns: int) -> Iterator[list[str]]:
    member = _member(path)
    with zipfile.ZipFile(path) as archive, archive.open(member) as file:
        yield from _rows(io.TextIOWrapper(file, "utf-8", newline="\n"), columns, member)


def _plain(path: Path, columns: int) -> Iterator[list[str]]:
    with open(path, encoding="utf-8", newline="\n") as file:
        yield from _rows(file, columns, path.name)


def _names(path: Path, wanted: Mapping[str, set[str]]) -> dict[str, list[tuple[str, str]]]:
    """The names in use of each town with their language, in its wanted languages, the
    preferred ones first; nicknames are left out."""
    found: dict[str, list[tuple[bool, str, str]]] = defaultdict(list)
    ids = {town.encode() for town in wanted}
    with zipfile.ZipFile(path) as archive, archive.open(_member(path)) as file:
        for line in file:  # as bytes, since few of its 18 million lines are wanted
            _, _, rest = line.partition(b"\t")
            if rest.partition(b"\t")[0] in ids:
                row = line.decode("utf-8").rstrip("\r\n").split("\t")
                if len(row) < 8:
                    raise RunFailed(f"{_member(path)}: a line of {len(row)} columns")
                language = row[2].split("-")[0]
                if language in wanted[row[1]] and row[6] != "1" and row[7] != "1":
                    found[row[1]].append((row[4] != "1", language, row[3]))
    return {
        town: [(language, name) for _, language, name in sorted(names, key=lambda n: n[0])]
        for town, names in found.items()
    }


def _different(name: str, others: list[tuple[str, str]]) -> list[str]:
    """The other names that a search tells apart from the first and from one another, each
    after its language."""
    seen, kept = {fold(name)}, []
    for language, other in others:
        other = " ".join(other.replace(NAME_SEPARATOR, " ").split())
        key = fold(other)
        if key and key not in seen:
            seen.add(key)
            kept.append(f"{language}{LANGUAGE_SEPARATOR}{other}")
    return kept


def _height(elevation: str, surface: str) -> str:
    """The height model's elevation. It has none where its cell is sea, which is where every
    town without one lies: those take the one GeoNames gives, or 0 m."""
    return surface if surface != NO_HEIGHT else elevation or SEA_LEVEL


def snapshot(files: Mapping[str, Path]) -> list[tuple[str, ...]]:
    """The rows of the snapshot, by GeoNames ID."""
    towns = [row for row in _zipped(files[TOWNS], 19) if row[7] not in NO_LONGER_THERE]
    if len(towns) < MIN_TOWNS:
        raise RunFailed(f"{TOWNS} holds {len(towns):,} towns, fewer than {MIN_TOWNS:,}")
    regions = {row[0]: row[1] for row in _plain(files[REGIONS], 2)}
    spoken = {
        row[0]: {tag.split("-")[0] for tag in row[15].split(",") if tag}
        for row in _plain(files[COUNTRIES], 16)
    }
    wanted = {row[0]: {*SITE_LANGUAGES, *spoken.get(row[8], ())} for row in towns}
    names = _names(files[NAMES], wanted)
    return [
        (
            row[0],
            row[1],
            NAME_SEPARATOR.join(_different(row[1], names.get(row[0], []))),
            row[4],
            row[5],
            _height(row[15], row[16]),
            row[8],
            regions.get(f"{row[8]}.{row[10]}", ""),
            row[14],
        )
        for row in sorted(towns, key=lambda row: int(row[0]))
    ]


def run(
    out_dir: Path, cache_dir: Path = Path("data/cache"), offline: bool = False
) -> dict[str, object]:
    """Download the files if they changed, and write the snapshot and where it came from."""
    cache = Path(cache_dir) / SOURCE
    versions: dict[str, CachedFile] = {
        name: cached_file(cache, name)
        if offline
        else fetch_file(BASE_URL + name, cache, name, max_bytes=MAX_BYTES)
        for name in FILES
    }
    rows = snapshot({name: version.path for name, version in versions.items()})
    text = "".join("\t".join(row) + "\n" for row in (COLUMNS, *rows))
    data = lzma.compress(text.encode("utf-8"), preset=9)
    report = {
        "file": SNAPSHOT,
        "sha256": hashlib.sha256(data).hexdigest(),
        "towns": len(rows),
        "files": [{"file": name, **version.metadata()} for name, version in versions.items()],
    }
    out_dir = Path(out_dir)
    (out_dir / SNAPSHOT).write_bytes(data)
    (out_dir / SNAPSHOT_REPORT).write_text(
        json.dumps(report, indent=2) + "\n", encoding="utf-8", newline="\n"
    )
    return report
