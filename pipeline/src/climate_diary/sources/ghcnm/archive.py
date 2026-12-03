"""Read the two files of the GHCN-Monthly archive in memory, checking the archive.

The archive must hold exactly the station list and the data file of one version's
adjusted (QCF) mean temperature, in that version's folder. Nothing is extracted to disk.
"""

import re
import tarfile
from dataclasses import dataclass
from pathlib import Path

from climate_diary.sources.tar_stream import ArchiveError, read_member, stream_tar

__all__ = ["Archive", "ArchiveError", "read_archive"]

MEMBER = re.compile(
    r"(?:\./)?ghcnm\.v(?P<dataset>4\.[0-9]+\.[0-9]+)\.(?P<date>[0-9]{8})/"
    r"ghcnm\.tavg\.v(?P=dataset)\.(?P=date)\.qcf\.(?P<kind>dat|inv)"
)
MAX_BYTES = {"dat": 1024**3, "inv": 32 * 1024**2}  # about 173 MB and 2 MB
MAX_TOTAL_BYTES = 1536 * 1024**2


@dataclass(frozen=True)
class Archive:
    dataset: str  # "4.0.1"
    date: str  # "20261202", the day NCEI built the files
    data: bytes
    inventory: bytes


def _check(member: tarfile.TarInfo) -> re.Match[str]:
    shown = repr(member.name[:100])
    match = MEMBER.fullmatch(member.name)
    if match is None:
        raise ArchiveError(
            f"unexpected member {shown}: not a GHCN-Monthly QCF mean temperature file"
        )
    if member.type not in (tarfile.REGTYPE, tarfile.AREGTYPE):  # no links, folders, devices
        raise ArchiveError(f"{shown} is not a regular file")
    if member.size > MAX_BYTES[match["kind"]]:
        raise ArchiveError(f"{shown}: {member.size:,} bytes, more than the limit")
    return match


def read_archive(path: Path) -> Archive:
    """The station list and data file of the `.tar.gz` at `path`, or ArchiveError."""
    files: dict[str, bytes] = {}
    versions: set[tuple[str, str]] = set()
    with stream_tar(path, MAX_TOTAL_BYTES) as archive:
        for member in archive:
            match = _check(member)
            if match["kind"] in files:
                raise ArchiveError(f"more than one .{match['kind']} file in the archive")
            versions.add((match["dataset"], match["date"]))
            files[match["kind"]] = read_member(archive, member)
    for kind, what in (("dat", "data file"), ("inv", "station list")):
        if kind not in files:
            raise ArchiveError(f"no {what} (.{kind}) in the archive")
    if len(versions) != 1:
        raise ArchiveError(f"the two files are of different versions: {sorted(versions)}")
    [(dataset, date)] = versions
    return Archive(dataset, date, files["dat"], files["inv"])
