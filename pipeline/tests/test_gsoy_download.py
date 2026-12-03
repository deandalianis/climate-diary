import hashlib
import json
import os
import threading
import time
from collections.abc import Iterator
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

from climate_diary.sources.gsoy.download import (
    DownloadError,
    cached_archive,
    fetch_archive,
)

ARCHIVE = b"\x1f\x8b" + bytes(range(256)) * 400
ETAG = '"18e02-6614f1178229b"'
LAST_MODIFIED = "Sat, 28 Nov 2026 05:01:23 GMT"


@dataclass
class Behaviour:
    """What the fake NCEI server does; tests change it between requests."""

    body: bytes = ARCHIVE
    etag: str | None = ETAG
    last_modified: str | None = LAST_MODIFIED
    status: int = 200
    send_length: bool = True
    claimed_length: int | None = None
    content_encoding: str | None = None
    redirect_to: str | None = None
    honour_conditions: bool = True
    drip_seconds: float = 0
    requests: list[dict[str, str]] = field(default_factory=list)


@pytest.fixture
def server() -> Iterator[tuple[str, Behaviour]]:
    behaviour = Behaviour()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: object) -> None:
            pass

        def do_GET(self) -> None:
            behaviour.requests.append(dict(self.headers.items()))
            if behaviour.redirect_to:
                self.send_response(302)
                self.send_header("Location", behaviour.redirect_to)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            if behaviour.status != 200:
                self.send_response(behaviour.status)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            if behaviour.honour_conditions and (
                (behaviour.etag and self.headers.get("If-None-Match") == behaviour.etag)
                or (
                    not self.headers.get("If-None-Match")
                    and behaviour.last_modified
                    and self.headers.get("If-Modified-Since") == behaviour.last_modified
                )
            ):
                self.send_response(304)
                self.end_headers()
                return
            self.send_response(200)
            if behaviour.etag:
                self.send_header("ETag", behaviour.etag)
            if behaviour.last_modified:
                self.send_header("Last-Modified", behaviour.last_modified)
            if behaviour.content_encoding:
                self.send_header("Content-Encoding", behaviour.content_encoding)
            if behaviour.send_length:
                length = behaviour.claimed_length or len(behaviour.body)
                self.send_header("Content-Length", str(length))
            self.end_headers()
            if behaviour.drip_seconds:
                for index in range(len(behaviour.body)):
                    self.wfile.write(behaviour.body[index : index + 1])
                    self.wfile.flush()
                    time.sleep(behaviour.drip_seconds)
            else:
                self.wfile.write(behaviour.body)
            self.close_connection = True

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{httpd.server_address[1]}/archive/gsoy-latest.tar.gz", behaviour
    finally:
        httpd.shutdown()
        httpd.server_close()


def fetch(url: str, cache: Path, **options: object):
    return fetch_archive(url, cache, allowed_schemes=("http",), **options)


def test_first_download_stores_archive_and_metadata(server, tmp_path: Path) -> None:
    url, _ = server
    info = fetch(url, tmp_path)
    assert info.changed is True
    assert info.path.read_bytes() == ARCHIVE
    assert info.size == len(ARCHIVE)
    assert info.sha256 == hashlib.sha256(ARCHIVE).hexdigest()
    assert (info.etag, info.last_modified, info.url) == (ETAG, LAST_MODIFIED, url)
    metadata = json.loads((tmp_path / "gsoy-latest.json").read_text())
    assert metadata["sha256"] == info.sha256
    assert list(tmp_path.glob("*.part")) == []


def test_unchanged_archive_is_not_downloaded_again(server, tmp_path: Path) -> None:
    url, behaviour = server
    fetch(url, tmp_path)
    info = fetch(url, tmp_path)
    assert info.changed is False
    assert behaviour.requests[-1]["If-None-Match"] == ETAG
    assert behaviour.requests[-1]["If-Modified-Since"] == LAST_MODIFIED
    assert behaviour.requests[-1]["Accept-Encoding"] == "identity"
    assert info.path.read_bytes() == ARCHIVE


def test_last_modified_alone_is_enough(server, tmp_path: Path) -> None:
    url, behaviour = server
    behaviour.etag = None
    fetch(url, tmp_path)
    info = fetch(url, tmp_path)
    assert info.changed is False
    assert "If-None-Match" not in behaviour.requests[-1]


def test_changed_archive_replaces_the_cache(server, tmp_path: Path) -> None:
    url, behaviour = server
    fetch(url, tmp_path)
    behaviour.body = ARCHIVE[::-1]
    behaviour.etag = '"18e02-7000000000000"'
    info = fetch(url, tmp_path)
    assert info.changed is True
    assert info.path.read_bytes() == ARCHIVE[::-1]
    assert cached_archive(tmp_path).etag == '"18e02-7000000000000"'


def test_cached_file_that_no_longer_matches_is_downloaded_again(server, tmp_path: Path) -> None:
    url, behaviour = server
    info = fetch(url, tmp_path)
    info.path.write_bytes(b"damaged")
    info = fetch(url, tmp_path)
    assert info.changed is True
    assert info.path.read_bytes() == ARCHIVE
    assert "If-None-Match" not in behaviour.requests[-1]


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"claimed_length": len(ARCHIVE) + 1000}, "bytes"),
        ({"send_length": False}, "Content-Length"),
        ({"content_encoding": "gzip"}, "Content-Encoding"),
        ({"status": 503}, "503"),
        ({"claimed_length": 3 * 1024**3}, "larger"),
        ({"status": 204}, "204"),
        ({"body": b""}, "empty"),
    ],
    ids=["short-body", "no-length", "encoded", "server-error", "too-large", "no-content", "empty"],
)
def test_failed_download_keeps_the_previous_archive(
    server, tmp_path: Path, change, message
) -> None:
    url, behaviour = server
    first = fetch(url, tmp_path)
    behaviour.honour_conditions = False
    behaviour.body = b"\x1f\x8b new archive"
    for key, value in change.items():
        setattr(behaviour, key, value)
    with pytest.raises(DownloadError, match=message):
        fetch(url, tmp_path)
    assert first.path.read_bytes() == ARCHIVE
    assert cached_archive(tmp_path).sha256 == first.sha256
    assert list(tmp_path.glob("*.part")) == []


def test_slow_download_stops_at_the_deadline(server, tmp_path: Path) -> None:
    url, _ = server
    with pytest.raises(DownloadError, match="too slow"):
        fetch(url, tmp_path, deadline_seconds=-1)
    assert list(tmp_path.glob("*.part")) == []


def test_server_sending_a_byte_at_a_time_hits_the_deadline(server, tmp_path: Path) -> None:
    url, behaviour = server
    behaviour.body = bytes(40)
    behaviour.drip_seconds = 0.1
    started = time.monotonic()
    with pytest.raises(DownloadError, match="too slow"):
        fetch(url, tmp_path, deadline_seconds=0.5)
    assert time.monotonic() - started < 2.5  # the whole drip would take 4 s


def test_stale_partial_files_are_removed(server, tmp_path: Path) -> None:
    url, _ = server
    stale = tmp_path / ".gsoy-killed.part"
    running = tmp_path / ".gsoy-running.part"
    stale.write_bytes(b"x" * 100)
    running.write_bytes(b"x" * 100)
    old = time.time() - 2 * 3600
    os.utime(stale, (old, old))
    fetch(url, tmp_path)
    assert not stale.exists()
    assert running.exists()  # may belong to another run still downloading


def test_redirect_to_a_disallowed_scheme_is_refused(server, tmp_path: Path) -> None:
    url, behaviour = server
    behaviour.redirect_to = "ftp://example.invalid/gsoy-latest.tar.gz"
    with pytest.raises(DownloadError, match="ftp"):
        fetch(url, tmp_path)


def test_only_https_by_default(tmp_path: Path) -> None:
    with pytest.raises(DownloadError, match="https"):
        fetch_archive("http://example.invalid/gsoy-latest.tar.gz", tmp_path)


def test_cached_archive_without_a_download_fails(tmp_path: Path) -> None:
    with pytest.raises(DownloadError, match="no cached"):
        cached_archive(tmp_path)


def test_cached_archive_checks_its_checksum(server, tmp_path: Path) -> None:
    url, _ = server
    info = fetch(url, tmp_path)
    info.path.write_bytes(b"damaged")
    with pytest.raises(DownloadError, match="SHA-256"):
        cached_archive(tmp_path)
