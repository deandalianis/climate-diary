"""Natural Earth 5.1.1 files: pinned download into a cache, and reading their shapefiles.

Natural Earth releases do not change once published, so each file is pinned by size and
SHA-256: it is downloaded once, and a file that does not match is refused.
"""

import hashlib
import io
import os
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from dataclasses import dataclass
from email.message import Message
from pathlib import Path, PurePosixPath
from typing import IO
from urllib.parse import urlsplit

import shapefile
from shapely.geometry import shape

from climate_diary.assign.boundaries import Feature

BASE_URL = "https://naciscdn.org/naturalearth/10m/cultural/"
CHUNK_BYTES = 1024 * 1024
DEADLINE_SECONDS = 15 * 60


class DownloadError(Exception):
    """A Natural Earth file could not be had; the cache is unchanged."""


@dataclass(frozen=True)
class PinnedFile:
    name: str
    url: str
    size: int
    sha256: str


def _natural_earth(name: str, size: int, sha256: str) -> PinnedFile:
    return PinnedFile(name, BASE_URL + name, size, sha256)


# Release 5.1.1, files dated 2022-05-13 on naciscdn.org (checked 2026-12-03).
NATURAL_EARTH_FILES = {
    "iso": _natural_earth(
        "ne_10m_admin_0_countries_iso.zip",
        4_893_552,
        "9a097f5c5fe0cd2e0f1f120a507f9f8e421c6ff7e20a2e4c8621311081b55453",
    ),
    "default": _natural_earth(
        "ne_10m_admin_0_countries.zip",
        4_930_492,
        "ce1ac7036499a0edd641fbc093cd209a98f96a49d2eca8480aaacad35138a7f6",
    ),
    "ukraine": _natural_earth(
        "ne_10m_admin_0_countries_ukr.zip",
        4_910_682,
        "6fcdaed26c8d551018fbd3b97185df863a4f15f489e602fceae1dee90d6a5ae8",
    ),
}


def _matches(path: Path, file: PinnedFile) -> bool:
    if not path.is_file() or path.stat().st_size != file.size:
        return False
    return hashlib.sha256(path.read_bytes()).hexdigest() == file.sha256


def _check_scheme(url: str, allowed_schemes: tuple[str, ...]) -> None:
    scheme = urlsplit(url).scheme.lower()
    if scheme not in allowed_schemes:
        raise DownloadError(f"refusing {url!r}: only {', '.join(allowed_schemes)} is allowed")


def fetch_pinned(
    file: PinnedFile,
    cache_dir: Path,
    *,
    offline: bool = False,
    timeout: float = 60,
    allowed_schemes: tuple[str, ...] = ("https",),
) -> Path:
    """The cached copy of `file`, downloaded first if the cache lacks a matching copy."""
    cache_dir = Path(cache_dir)
    path = cache_dir / file.name
    if _matches(path, file):
        return path
    if offline:
        raise DownloadError(f"{file.name} is not in the cache {cache_dir} (or does not match)")
    _check_scheme(file.url, allowed_schemes)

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

    request = urllib.request.Request(file.url, headers={"Accept-Encoding": "identity"})
    digest = hashlib.sha256()
    body = bytearray()
    try:
        with urllib.request.build_opener(RedirectHandler).open(request, timeout=timeout) as reply:
            deadline = time.monotonic() + DEADLINE_SECONDS
            while chunk := reply.read1(CHUNK_BYTES):
                body += chunk
                if len(body) > file.size:
                    break
                if time.monotonic() > deadline:
                    raise DownloadError(f"{file.url}: took longer than {DEADLINE_SECONDS} s")
    except urllib.error.HTTPError as error:
        raise DownloadError(f"{file.url}: HTTP {error.code} {error.reason}") from None
    except (urllib.error.URLError, OSError) as error:
        raise DownloadError(f"{file.url}: {error}") from None
    digest.update(body)
    if len(body) != file.size or digest.hexdigest() != file.sha256:
        raise DownloadError(
            f"{file.url}: got {len(body):,} bytes with SHA-256 {digest.hexdigest()}, "
            f"expected {file.size:,} bytes with SHA-256 {file.sha256}"
        )

    cache_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(
        dir=cache_dir, prefix=".ne-", suffix=".part", delete=False
    ) as temporary:
        temporary.write(body)
    try:
        os.replace(temporary.name, path)
    finally:
        Path(temporary.name).unlink(missing_ok=True)
    return path


def read_features(path: Path) -> list[Feature]:
    """Every feature of the one shapefile inside a Natural Earth zip file."""
    with zipfile.ZipFile(path) as archive:
        names = {PurePosixPath(name).suffix.lower(): name for name in archive.namelist()}
        missing = {".shp", ".shx", ".dbf"} - names.keys()
        if missing:
            raise ValueError(f"{path} has no {', '.join(sorted(missing))} file")
        parts = {
            suffix: io.BytesIO(archive.read(names[suffix])) for suffix in (".shp", ".shx", ".dbf")
        }
    reader = shapefile.Reader(
        shp=parts[".shp"], shx=parts[".shx"], dbf=parts[".dbf"], encoding="utf-8"
    )
    with reader:
        return [
            Feature(dict(record.as_dict()), shape(geometry.__geo_interface__))
            for record, geometry in zip(reader.records(), reader.shapes(), strict=True)
        ]
