"""Download a source's file into a cache, only when its publisher has changed it.

The cache folder holds each file and a JSON file with where and when it came from. A new
copy replaces the cached one only after it arrived completely (exactly `Content-Length`
bytes, or, where a caller allows it, a chunked answer up to its last chunk), so a failed or
cut-off download leaves the last good copy.
"""

import hashlib
import http.client
import json
import os
import re
import tempfile
import time
import urllib.error
import urllib.request
from collections.abc import Iterator, Mapping
from contextlib import contextmanager
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from email.message import Message
from pathlib import Path
from typing import IO
from urllib.parse import urlsplit

CHUNK_BYTES = 1024 * 1024
DEADLINE_SECONDS = 60 * 60  # the whole download; `timeout` is per network read
CONTENT_LENGTH = re.compile(r"[0-9]{1,15}")


class DownloadError(Exception):
    """The file could not be downloaded; the cache is unchanged."""


@dataclass(frozen=True)
class CachedFile:
    """A cached file and the version of it the publisher served."""

    path: Path
    url: str
    etag: str | None
    last_modified: str | None
    size: int
    sha256: str
    downloaded_at: str
    changed: bool = False

    def metadata(self) -> dict[str, object]:
        data = asdict(self)
        del data["path"], data["changed"]
        return data


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as file:
        while chunk := file.read(CHUNK_BYTES):
            digest.update(chunk)
    return digest.hexdigest()


def _metadata_path(cache_dir: Path, name: str, metadata_name: str | None) -> Path:
    return cache_dir / (metadata_name or f"{name}.json")


def _read_metadata(cache_dir: Path, name: str, metadata_name: str | None) -> CachedFile | None:
    metadata_path = _metadata_path(cache_dir, name, metadata_name)
    file_path = cache_dir / name
    if not metadata_path.is_file() or not file_path.is_file():
        return None
    try:
        data = json.loads(metadata_path.read_text("utf-8"))
        return CachedFile(path=file_path, **data)
    except ValueError, TypeError:
        return None


def _matches(info: CachedFile) -> bool:
    return info.path.stat().st_size == info.size and _sha256(info.path) == info.sha256


def cached_file(cache_dir: Path, name: str, *, metadata_name: str | None = None) -> CachedFile:
    """The copy of `name` already in the cache, checked against its recorded SHA-256."""
    info = _read_metadata(Path(cache_dir), name, metadata_name)
    if info is None:
        raise DownloadError(f"no cached copy of {name} in {cache_dir}")
    if not _matches(info):
        raise DownloadError(f"the cached file no longer matches its recorded SHA-256 ({info.path})")
    return info


def _check_scheme(url: str, allowed_schemes: tuple[str, ...]) -> None:
    scheme = urlsplit(url).scheme.lower()
    if scheme not in allowed_schemes:
        allowed = ", ".join(allowed_schemes)
        raise DownloadError(
            f"refusing {scheme or 'a relative'} URL {url!r}: only {allowed} is allowed"
        )


def _opener(allowed_schemes: tuple[str, ...]) -> urllib.request.OpenerDirector:
    class RedirectHandler(urllib.request.HTTPRedirectHandler):
        def redirect_request(
            self,
            req: urllib.request.Request,
            fp: IO[bytes],
            code: int,
            msg: str,
            headers: Message,
            newurl: str,
        ) -> urllib.request.Request | None:
            _check_scheme(newurl, allowed_schemes)
            return super().redirect_request(req, fp, code, msg, headers, newurl)

    return urllib.request.build_opener(RedirectHandler)


def fetch_file(
    url: str,
    cache_dir: Path,
    name: str,
    *,
    max_bytes: int,
    temp_prefix: str | None = None,
    metadata_name: str | None = None,
    timeout: float = 60,
    deadline_seconds: float = DEADLINE_SECONDS,
    allowed_schemes: tuple[str, ...] = ("https",),
    allow_chunked: bool = False,
    user_agent: str | None = None,
    conditional: bool = True,
) -> CachedFile:
    """Make sure the cache holds the current file at `url`, saved as `name`, and return it.

    Sends `If-None-Match`/`If-Modified-Since` from the cached copy; on `304` the cached
    copy is returned (`changed=False`) after checking its SHA-256. `allow_chunked` accepts
    an answer sent in chunks without a length, as APIs send them. `user_agent` names the
    client to a publisher that refuses Python's default name. `conditional=False` always
    downloads, for a URL whose `ETag` does not tell two versions apart.
    """
    _check_scheme(url, allowed_schemes)
    temp_prefix = temp_prefix or f".{name}-"
    cache_dir = Path(cache_dir)
    metadata_path = _metadata_path(cache_dir, name, metadata_name)
    cache_dir.mkdir(parents=True, exist_ok=True)
    # Remove what a killed run left; a file younger than the deadline may be a running one.
    for stale in cache_dir.glob(f"{temp_prefix}*.part"):
        try:
            if time.time() - stale.stat().st_mtime > deadline_seconds:
                stale.unlink()
        except OSError:
            pass

    cached = _read_metadata(cache_dir, name, metadata_name)
    if cached is not None and (cached.url != url or not _matches(cached)):
        cached = None

    request = urllib.request.Request(url, headers={"Accept-Encoding": "identity"})
    if user_agent is not None:
        request.add_header("User-Agent", user_agent)
    if cached is not None and conditional:
        if cached.etag:
            request.add_header("If-None-Match", cached.etag)
        if cached.last_modified:
            request.add_header("If-Modified-Since", cached.last_modified)

    try:
        with _opener(allowed_schemes).open(request, timeout=timeout) as response:
            if response.status != 200:
                raise DownloadError(f"{url}: HTTP {response.status} instead of 200")
            deadline = time.monotonic() + deadline_seconds
            path = cache_dir / name
            return _store(
                response, url, path, metadata_path, temp_prefix, max_bytes, deadline, allow_chunked
            )
    except urllib.error.HTTPError as error:
        if error.code == 304 and cached is not None:
            return cached
        raise DownloadError(f"{url}: HTTP {error.code} {error.reason}") from None
    except (urllib.error.URLError, OSError, http.client.HTTPException) as error:
        raise DownloadError(f"{url}: {error}") from None


@dataclass(frozen=True)
class ServedFile:
    """What a publisher says of a file without sending it."""

    size: int
    etag: str | None  # without quotes
    last_modified: str | None

    def same_as(self, version: Mapping[str, object]) -> bool:
        """Whether the file of an earlier download (`CachedFile.metadata`) is this one."""
        etag = str(version.get("etag") or "").strip('"') or None
        if version.get("size") != self.size or (self.etag is None and self.last_modified is None):
            return False
        return (etag, version.get("last_modified")) == (self.etag, self.last_modified)


def served_file(
    url: str, *, timeout: float = 60, allowed_schemes: tuple[str, ...] = ("https",)
) -> ServedFile:
    """The size and version of the file at `url`, from a HEAD request."""
    _check_scheme(url, allowed_schemes)
    request = urllib.request.Request(url, headers={"Accept-Encoding": "identity"}, method="HEAD")
    try:
        with _opener(allowed_schemes).open(request, timeout=timeout) as response:
            headers = response.headers
    except urllib.error.HTTPError as error:
        raise DownloadError(f"{url}: HTTP {error.code} {error.reason}") from None
    except (urllib.error.URLError, OSError, http.client.HTTPException) as error:
        raise DownloadError(f"{url}: {error}") from None
    length = (headers.get("Content-Length") or "").strip()
    if not CONTENT_LENGTH.fullmatch(length):
        raise DownloadError(f"{url}: no Content-Length")
    etag = (headers.get("ETag") or "").strip('"') or None
    return ServedFile(int(length), etag, headers.get("Last-Modified"))


@contextmanager
def temporary_download(
    url: str, folder: Path, name: str, *, size: int, etag: str | None, max_bytes: int
) -> Iterator[CachedFile]:
    """A large file that is not kept: downloaded into `folder` for the `with` block, checked
    to be the version a listing gave (`size`, and `etag` without quotes), and deleted after
    it whatever happens, with what a killed run left there."""
    folder = Path(folder)
    try:
        info = fetch_file(url, folder, name, max_bytes=max_bytes)
        if info.size != size:
            raise DownloadError(f"{url}: {info.size} bytes, the listing says {size}")
        now = (info.etag or "").strip('"') or None
        if now and etag and now != etag:
            raise DownloadError(f"{url} changed since it was listed; run again")
        yield info
    finally:
        (folder / name).unlink(missing_ok=True)
        _metadata_path(folder, name, None).unlink(missing_ok=True)
        for partial in folder.glob(".*.part"):
            partial.unlink(missing_ok=True)


def _store(
    response: http.client.HTTPResponse,
    url: str,
    path: Path,
    metadata_path: Path,
    temp_prefix: str,
    max_bytes: int,
    deadline: float,
    allow_chunked: bool,
) -> CachedFile:
    headers = response.headers
    encoding = headers.get("Content-Encoding", "identity").strip().lower()
    if encoding != "identity":
        raise DownloadError(f"{url}: the server sent Content-Encoding {encoding!r}")
    # http.client raises IncompleteRead if a chunked answer stops before its last chunk.
    chunked = allow_chunked and response.chunked
    expected: int | None = None
    if not chunked:
        length_header = headers.get("Content-Length")
        if length_header is None or not CONTENT_LENGTH.fullmatch(length_header.strip()):
            raise DownloadError(
                f"{url}: no Content-Length, so a complete download cannot be checked"
            )
        expected = int(length_header)
        if expected == 0:
            raise DownloadError(f"{url}: the server sent an empty file")
        if expected > max_bytes:
            raise DownloadError(
                f"{url}: {expected:,} bytes is larger than the limit of {max_bytes:,}"
            )

    digest = hashlib.sha256()
    received = 0
    temporary_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            dir=path.parent, prefix=temp_prefix, suffix=".part", delete=False
        ) as temporary:
            temporary_path = Path(temporary.name)
            try:
                # read1 returns what has arrived, so the deadline is checked even when a
                # server sends a byte at a time.
                while chunk := response.read1(CHUNK_BYTES):
                    received += len(chunk)
                    if received > (max_bytes if expected is None else expected):
                        break
                    digest.update(chunk)
                    temporary.write(chunk)
                    if time.monotonic() > deadline:
                        raise DownloadError(
                            f"{url}: download too slow, stopped after {received:,} bytes"
                        )
            except (OSError, http.client.HTTPException) as error:
                raise DownloadError(
                    f"{url}: download broke off after {received:,} bytes: {error}"
                ) from None
        if expected is None:
            if received == 0:
                raise DownloadError(f"{url}: the server sent an empty file")
            if received > max_bytes:
                raise DownloadError(f"{url}: larger than the limit of {max_bytes:,} bytes")
        elif received != expected:
            raise DownloadError(
                f"{url}: received {received:,} bytes, Content-Length says {expected:,} bytes"
            )
        info = CachedFile(
            path=path,
            url=url,
            etag=headers.get("ETag"),
            last_modified=headers.get("Last-Modified"),
            size=received,
            sha256=digest.hexdigest(),
            downloaded_at=datetime.now(UTC).isoformat(timespec="seconds"),
            changed=True,
        )
        # File first: if this stops between the two, the old metadata no longer matches
        # the new file's checksum, and the next run downloads again.
        os.replace(temporary_path, info.path)
        _write_json(metadata_path, info.metadata())
        return info
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def _write_json(path: Path, data: dict[str, object]) -> None:
    temporary = path.with_name(f".{path.name}.part")
    temporary.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)
