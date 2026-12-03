"""Read the GSOY archive as a stream, in memory, checking every entry.

Nothing is extracted to disk, so no name in the archive can write anywhere. Each entry
must still look like what NCEI publishes (a flat, regular `<station ID>.csv` file), and
sizes are capped so a damaged or hostile archive cannot exhaust memory. This stands in
for `tarfile.data_filter`, which guards extraction: there is none here, the name pattern
allows no folders, drive letters or `..`, and links, devices and folders are refused.
(Calling `data_filter` anyway resolved real paths on disk for every entry, a third of
the run time on Windows, without guarding anything that is not already refused.) A damaged archive
raises `ArchiveError`; an unexpected entry is returned with an error instead of data.
"""

import re
import tarfile
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

from climate_diary.sources.tar_stream import ArchiveError, read_member, stream_tar

# GHCN IDs: a two-letter country code, then 9 letters, digits, hyphens or underscores.
# All 86,215 real names fit; 1,968 use lower case, '-' or '_' (BR00A6-0010, US10box_001).
STATION_FILE = re.compile(r"[A-Z]{2}[A-Za-z0-9_-]{9}\.csv")
MAX_ENTRY_BYTES = 16 * 1024**2  # the largest real station file is 134 KB
MAX_TOTAL_BYTES = 8 * 1024**3  # the whole archive decompresses to about 1 GB
MAX_NAME_SHOWN = 100

__all__ = ["ArchiveError", "Entry", "read_entries", "shown_name"]


@dataclass(frozen=True)
class Entry:
    """One archive member: its content, or why it was rejected."""

    name: str
    data: bytes | None
    error: str | None = None
    duplicate: bool = False


def shown_name(name: str) -> str:
    """A member name safe to print and store: short, and without control characters."""
    if len(name) <= MAX_NAME_SHOWN and name.isprintable():
        return name
    return repr(name[:MAX_NAME_SHOWN]) + ("..." if len(name) > MAX_NAME_SHOWN else "")


def _check(member: tarfile.TarInfo, seen: set[str], max_entry_bytes: int) -> str | None:
    if not STATION_FILE.fullmatch(member.name):
        return "not a station file (<11-character GHCN station ID>.csv at the top level)"
    if member.type not in (tarfile.REGTYPE, tarfile.AREGTYPE):  # no links, folders, devices
        return "not a regular file"
    if member.name in seen:
        return "appears more than once in the archive"
    if member.size > max_entry_bytes:
        return f"{member.size:,} bytes, more than the limit of {max_entry_bytes:,} bytes"
    return None


def read_entries(
    path: Path,
    *,
    max_entry_bytes: int = MAX_ENTRY_BYTES,
    max_total_bytes: int = MAX_TOTAL_BYTES,
) -> Iterator[Entry]:
    """Yield every member of the `.tar.gz` at `path`, in archive order.

    Iterate to the end before trusting any entry: a damaged archive may only show its
    damage (gzip checksum, missing tar end) after the last member. A second copy of a
    station file comes back rejected with `duplicate=True`; the caller decides about the
    first copy.
    """
    seen: set[str] = set()
    with stream_tar(path, max_total_bytes) as archive:
        for member in archive:
            error = _check(member, seen, max_entry_bytes)
            if error is not None:
                duplicate = member.name in seen
                if STATION_FILE.fullmatch(member.name):
                    seen.add(member.name)  # so a later copy is not used either
                yield Entry(shown_name(member.name), None, error, duplicate)
                continue
            data = read_member(archive, member)
            seen.add(member.name)
            yield Entry(member.name, data)
