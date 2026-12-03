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

import gzip
import re
import tarfile
import zlib
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

# GHCN IDs: a two-letter country code, then 9 letters, digits, hyphens or underscores.
# All 86,215 real names fit; 1,968 use lower case, '-' or '_' (BR00A6-0010, US10box_001).
STATION_FILE = re.compile(r"[A-Z]{2}[A-Za-z0-9_-]{9}\.csv")
MAX_ENTRY_BYTES = 16 * 1024**2  # the largest real station file is 134 KB
MAX_TOTAL_BYTES = 8 * 1024**3  # the whole archive decompresses to about 1 GB
MAX_HEADER_BYTES = 64 * 1024  # long-name and PAX records; a real one is a few hundred bytes
MAX_NAME_SHOWN = 100
END_OF_ARCHIVE_BYTES = 1024  # two zero blocks
_METADATA_TYPES = {
    tarfile.GNUTYPE_LONGNAME,
    tarfile.GNUTYPE_LONGLINK,
    tarfile.XHDTYPE,
    tarfile.XGLTYPE,
    tarfile.SOLARIS_XHDTYPE,
}


class ArchiveError(Exception):
    """The archive as a whole cannot be read: damaged, cut short, or too large."""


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


class _BoundedTarInfo(tarfile.TarInfo):
    """Refuse oversized long-name and PAX records before tarfile reads them into memory."""

    def _proc_member(self, tarfile_: tarfile.TarFile) -> tarfile.TarInfo:
        if self.type in _METADATA_TYPES and self.size > MAX_HEADER_BYTES:
            raise ArchiveError(
                f"a tar metadata record of {self.size:,} bytes, more than {MAX_HEADER_BYTES:,}"
            )
        return super()._proc_member(tarfile_)  # type: ignore[misc]


class _LimitedReader:
    """Pass reads through, failing once more than `limit` bytes have come out."""

    def __init__(self, raw: gzip.GzipFile, limit: int) -> None:
        self.raw = raw
        self.limit = limit
        self.count = 0
        self.last_nonzero = -1  # offset of the last non-zero byte read

    def read(self, size: int = -1) -> bytes:
        data = self.raw.read(size)
        stripped = data.rstrip(b"\x00")
        if stripped:
            self.last_nonzero = self.count + len(stripped) - 1
        self.count += len(data)
        if self.count > self.limit:
            raise ArchiveError(f"the archive decompresses to more than {self.limit:,} bytes")
        return data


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
    try:
        with open(path, "rb") as raw, gzip.GzipFile(fileobj=raw, mode="rb") as unzipped:
            limited = _LimitedReader(unzipped, max_total_bytes)
            with tarfile.open(  # type: ignore[call-overload]
                fileobj=limited, mode="r|", tarinfo=_BoundedTarInfo
            ) as archive:
                for member in archive:
                    error = _check(member, seen, max_entry_bytes)
                    if error is not None:
                        duplicate = member.name in seen
                        if STATION_FILE.fullmatch(member.name):
                            seen.add(member.name)  # so a later copy is not used either
                        yield Entry(shown_name(member.name), None, error, duplicate)
                        continue
                    content = archive.extractfile(member)
                    if content is None:  # pragma: no cover - isreg() was checked
                        raise ArchiveError(f"{member.name}: no content")
                    data = content.read()
                    if len(data) != member.size:
                        raise ArchiveError(f"{member.name}: {len(data)} of {member.size} bytes")
                    seen.add(member.name)
                    yield Entry(member.name, data)
                # tarfile stops quietly at a damaged header or a missing end, so check
                # that it stopped at the real end: only zero blocks from here on.
                end = archive.offset
            # Read to the end so gzip checks its length and CRC, and see what follows.
            while limited.read(1024 * 1024):
                pass
            if limited.last_nonzero >= end or limited.count - end < END_OF_ARCHIVE_BYTES:
                raise ArchiveError(
                    f"the tar archive does not end cleanly after byte {end:,}: "
                    "a damaged header or a cut-off archive"
                )
    except ArchiveError:
        raise
    except (tarfile.TarError, EOFError, OSError, zlib.error) as error:
        raise ArchiveError(f"cannot read {Path(path).name}: {error}") from error
