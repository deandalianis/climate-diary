import hashlib
import io
import threading
import zipfile
from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
import shapefile

from climate_diary.assign.naturalearth import (
    NATURAL_EARTH_FILES,
    DownloadError,
    PinnedFile,
    fetch_pinned,
    read_features,
)

BODY = b"PK" + bytes(range(256)) * 50


@pytest.fixture
def server() -> Iterator[tuple[str, list[str]]]:
    requests: list[str] = []

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: object) -> None:
            pass

        def do_GET(self) -> None:
            requests.append(self.path)
            if self.path == "/missing.zip":
                self.send_response(404)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Length", str(len(BODY)))
            self.end_headers()
            self.wfile.write(BODY)

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{httpd.server_port}", requests
    httpd.shutdown()


def pinned(base: str, name: str = "file.zip", body: bytes = BODY) -> PinnedFile:
    return PinnedFile(name, f"{base}/{name}", len(body), hashlib.sha256(body).hexdigest())


def test_downloads_once_and_then_uses_the_cache(
    server: tuple[str, list[str]], tmp_path: Path
) -> None:
    base, requests = server
    file = pinned(base)
    path = fetch_pinned(file, tmp_path, allowed_schemes=("http",))
    assert path.read_bytes() == BODY
    assert fetch_pinned(file, tmp_path, allowed_schemes=("http",)) == path
    assert requests == ["/file.zip"]


def test_a_file_that_does_not_match_its_pin_is_refused(
    server: tuple[str, list[str]], tmp_path: Path
) -> None:
    base, _ = server
    file = PinnedFile("file.zip", f"{base}/file.zip", len(BODY), "0" * 64)
    with pytest.raises(DownloadError, match="SHA-256"):
        fetch_pinned(file, tmp_path, allowed_schemes=("http",))
    assert list(tmp_path.iterdir()) == []


def test_a_damaged_cached_file_is_downloaded_again(
    server: tuple[str, list[str]], tmp_path: Path
) -> None:
    base, requests = server
    file = pinned(base)
    (tmp_path / "file.zip").write_bytes(b"damaged")
    assert fetch_pinned(file, tmp_path, allowed_schemes=("http",)).read_bytes() == BODY
    assert requests == ["/file.zip"]


def test_offline_uses_only_the_cache(server: tuple[str, list[str]], tmp_path: Path) -> None:
    base, requests = server
    with pytest.raises(DownloadError, match="not in the cache"):
        fetch_pinned(pinned(base), tmp_path, offline=True)
    assert requests == []


def test_http_errors_and_plain_http_are_refused(
    server: tuple[str, list[str]], tmp_path: Path
) -> None:
    base, _ = server
    with pytest.raises(DownloadError, match="404"):
        fetch_pinned(pinned(base, "missing.zip"), tmp_path, allowed_schemes=("http",))
    with pytest.raises(DownloadError, match="only https"):
        fetch_pinned(pinned(base), tmp_path)


def test_the_natural_earth_files_are_pinned_to_release_5_1_1() -> None:
    assert [file.name for file in NATURAL_EARTH_FILES.values()] == [
        "ne_10m_admin_0_countries_iso.zip",
        "ne_10m_admin_0_countries.zip",
        "ne_10m_admin_0_countries_ukr.zip",
    ]
    for file in NATURAL_EARTH_FILES.values():
        assert file.url == f"https://naciscdn.org/naturalearth/10m/cultural/{file.name}"
        assert len(file.sha256) == 64


def test_reads_features_from_a_zipped_shapefile(tmp_path: Path) -> None:
    shp, shx, dbf = io.BytesIO(), io.BytesIO(), io.BytesIO()
    with shapefile.Writer(shp=shp, shx=shx, dbf=dbf, shapeType=shapefile.POLYGON) as writer:
        writer.field("ISO_A3_EH", "C", size=3)
        writer.field("NAME_EN", "C", size=40)
        writer.poly([[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]])
        writer.record("ALA", "Åland")
    path = tmp_path / "ne_test.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("ne_test.shp", shp.getvalue())
        archive.writestr("ne_test.shx", shx.getvalue())
        archive.writestr("ne_test.dbf", dbf.getvalue())
        archive.writestr("ne_test.cpg", "UTF-8")

    [feature] = read_features(path)
    assert feature.fields == {"ISO_A3_EH": "ALA", "NAME_EN": "Åland"}
    assert feature.geometry.area == 1
