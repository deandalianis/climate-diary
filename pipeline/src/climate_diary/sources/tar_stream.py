"""Read a source's `.tar.gz` as a stream, without extracting it, and check it is whole.

A damaged or hostile archive raises `ArchiveError`: sizes are capped, tar's metadata
records are bounded, and the tar must end in its zero blocks, because `tarfile` stops
reading quietly at a damaged header or a missing end.
"""

import gzip
import tarfile
import zlib
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

MAX_HEADER_BYTES = 64 * 1024  # long-name and PAX records; a real one is a few hundred bytes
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


@contextmanager
def stream_tar(path: Path, max_total_bytes: int) -> Iterator[tarfile.TarFile]:
    """The `.tar.gz` at `path` as a stream of members.

    Read every member before trusting any: damage may only show (gzip checksum, missing
    tar end) when the `with` block ends. An error while reading becomes `ArchiveError`.
    """
    try:
        with open(path, "rb") as raw, gzip.GzipFile(fileobj=raw, mode="rb") as unzipped:
            limited = _LimitedReader(unzipped, max_total_bytes)
            with tarfile.open(  # type: ignore[call-overload]
                fileobj=limited, mode="r|", tarinfo=_BoundedTarInfo
            ) as archive:
                yield archive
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


def read_member(archive: tarfile.TarFile, member: tarfile.TarInfo) -> bytes:
    """The whole content of a regular member, checked against its size."""
    content = archive.extractfile(member)
    if content is None:  # pragma: no cover - callers check for a regular file
        raise ArchiveError(f"{member.name}: no content")
    data = content.read()
    if len(data) != member.size:
        raise ArchiveError(f"{member.name}: {len(data)} of {member.size} bytes")
    return data
