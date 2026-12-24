"""A stub of the site in place of the network. No test uses the network or the user's cache."""

import asyncio
import hashlib
import json
from pathlib import Path

import httpx2
import pytest

from climate_diary_mcp.data import INDEX_PATH, Store

FIXTURES = Path(__file__).parent / "fixtures" / "site"


class Site:
    """The files of a site, which a test may change, break or take offline."""

    def __init__(self):
        self.files = {
            "/" + p.relative_to(FIXTURES).as_posix(): p.read_bytes()
            for p in FIXTURES.rglob("*.json")
        }
        self.requests: list[httpx2.Request] = []
        self.offline = False
        self.redirect: str | None = None
        self.now = 0.0

    @property
    def index(self) -> dict:
        return json.loads(self.files[INDEX_PATH])

    @index.setter
    def index(self, value: dict) -> None:
        self.files[INDEX_PATH] = json.dumps(value).encode()

    def paths(self) -> list[str]:
        return [r.url.path for r in self.requests]

    def handle(self, request: httpx2.Request) -> httpx2.Response:
        self.requests.append(request)
        if self.offline:
            raise httpx2.ConnectError("no network", request=request)
        if self.redirect and request.url.host == "climatediary.org":
            return httpx2.Response(302, headers={"location": self.redirect + request.url.path})
        content = self.files.get(request.url.path)
        if content is None:
            return httpx2.Response(404)
        etag = f'"{hashlib.sha256(content).hexdigest()[:16]}"'
        if request.headers.get("if-none-match") == etag:
            return httpx2.Response(304, headers={"etag": etag})
        return httpx2.Response(200, content=content, headers={"etag": etag})

    def store(self, cache: Path) -> Store:
        return Store(
            "https://climatediary.org",
            cache,
            transport=httpx2.MockTransport(self.handle),
            clock=lambda: self.now,
        )

    def publish(self, version: str, *, drop: tuple[str, ...] = ()) -> None:
        """Move the site to a new data version with the same files, less those dropped."""
        index = self.index
        old = index["base"]
        index["data_version"], index["base"] = version, f"/files/{version}/set/"
        for path in list(index["files"]):
            content = self.files.pop(old + path)
            if path.startswith(drop) if drop else False:
                del index["files"][path]
            else:
                self.files[index["base"] + path] = content
        self.index = index

    def replace(self, path: str, data: object) -> None:
        """Change a file and its entry in the index."""
        content = json.dumps(data, ensure_ascii=False).encode()
        index = self.index
        self.files[index["base"] + path] = content
        entry = index["files"].setdefault(path, {"terms": 0})
        entry["bytes"], entry["sha256"] = len(content), hashlib.sha256(content).hexdigest()
        self.index = index

    def read(self, path: str) -> dict:
        return json.loads(self.files[self.index["base"] + path])


@pytest.fixture
def site() -> Site:
    return Site()


@pytest.fixture
def store(site, tmp_path) -> Store:
    return site.store(tmp_path / "cache")


def run(store: Store, tool, *args, **kwargs) -> dict:
    return asyncio.run(store.run(lambda files: tool(files, *args, **kwargs)))
