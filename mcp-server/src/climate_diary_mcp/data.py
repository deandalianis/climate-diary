"""The published files: the index, downloads, checksums and the copy on this computer
(docs/design/mcp.md, "The data"). The only part of the package that uses the network and disk.

A tool is a function of the files it reads. It is run with the files at hand; when it asks
for one that is not, the file is fetched and the tool runs again from the start. So a tool
needs no network code, and one answer never mixes two data versions.
"""

import asyncio
import hashlib
import json
import logging
import os
import re
import shutil
import tempfile
import time
from collections.abc import Callable
from contextlib import suppress
from pathlib import Path

import httpx2
from platformdirs import user_cache_dir

from climate_diary_mcp import __version__

log = logging.getLogger("climate_diary_mcp")

SITE = "https://climatediary.org"
INDEX_PATH = "/data/latest/index.json"
INDEX_FORMAT = 1
SCHEMA_VERSION = 1

CHECK_AGAIN_AFTER = 3600.0
RETRY_AFTER = 60.0
CONNECT_SECONDS = 10.0
TOTAL_SECONDS = 30.0
MAX_INDEX_BYTES = 5_000_000
KEPT_VERSIONS = 2

_VERSION = re.compile(r"\d{4}\.\d{2}\.\d{2}(\.[1-9]\d*)?")
_SET_FILE = re.compile(
    r"(series|projections|compare)/[A-Z]{3}\.json|(countries|measurements|regions|ranking)\.json"
)


class NoData(Exception):
    """Nothing to answer from: the message says why, for the person who asked."""


class _Need(Exception):
    def __init__(self, path: str):
        self.path = path


class _Failed(Exception):
    """A download that did not arrive whole."""


class _Gone(_Failed):
    """The site no longer has the file: it may have moved on to a new version."""


class _NotKept(Exception):
    """An offline answer needs a file the copy does not have."""


class Files:
    """One data version, as a tool sees it."""

    def __init__(self, index: dict, loaded: dict[str, object]):
        self.index = index
        self.version: str = index["data_version"]
        self._loaded = loaded

    def has(self, path: str) -> bool:
        return path in self.index["files"]

    def read(self, path: str):
        """The parsed file of the set. The path must be one the index has."""
        if path not in self._loaded:
            raise _Need(path)
        return self._loaded[path]

    def restricted(self, path: str) -> list[str]:
        """The sources whose restricted values the file holds."""
        return self.index["terms"][self.index["files"][path]["terms"]]["restricted"]

    def sources_of(self, path: str) -> list[str]:
        return self.index["terms"][self.index["files"][path]["terms"]]["sources"]


def _version_key(version: str) -> tuple[int, ...]:
    return tuple(int(part) for part in version.split("."))


def _supported(index: dict) -> bool:
    return index.get("format") == INDEX_FORMAT and index.get("schema_version") == SCHEMA_VERSION


def _check_index(index: object) -> dict:
    """The index, or ValueError when it is not one this server can use safely."""
    try:
        version = index["data_version"]
        if not _VERSION.fullmatch(version) or index["base"] != f"/files/{version}/set/":
            raise ValueError("unexpected version or base")
        for path, entry in index["files"].items():
            index["terms"][entry["terms"]]["restricted"]
            if not isinstance(entry["bytes"], int) or len(entry["sha256"]) != 64:
                raise ValueError(f"unexpected entry for {path}")
        index["sources"], index["licences"], index["reference_period"]
    except (KeyError, IndexError, TypeError, AttributeError) as error:
        raise ValueError(f"not an index: {error!r}") from error
    return index


def default_cache_dir() -> Path:
    moved = os.environ.get("CLIMATE_DIARY_CACHE_DIR")
    return Path(moved) if moved else Path(user_cache_dir("climate-diary-mcp", appauthor=False))


class Store:
    def __init__(
        self,
        site: str | None = None,
        cache_dir: Path | None = None,
        *,
        transport: httpx2.AsyncBaseTransport | None = None,
        clock: Callable[[], float] = time.monotonic,
    ):
        self.site = (site or os.environ.get("CLIMATE_DIARY_SITE") or SITE).rstrip("/")
        self.cache = Path(cache_dir) if cache_dir else default_cache_dir()
        if self.site != SITE:
            # A preview or test site may use the version numbers of the real one.
            self.cache = self.cache / "sites" / hashlib.sha256(self.site.encode()).hexdigest()[:12]
        self._transport = transport
        self._clock = clock
        self._lock = asyncio.Lock()
        self._index: dict | None = None
        self._etag: str | None = None
        self._next_check: float | None = None
        self._problem: str | None = None  # "offline" or "too_new"

    async def run(self, tool: Callable[[Files], dict]) -> dict:
        """The tool's answer from the current version, or else from the newest kept one."""
        try:
            client = self._client()
        except Exception as error:  # such as a proxy of a kind httpx2 cannot use
            log.warning("cannot make an HTTP client, check the proxy settings: %s", error)
            async with self._lock:
                if self._index is None:
                    self._load_newest()
            return await self._from_copy(tool, "offline")
        async with client:
            index, problem = await self._current(client)
            if problem is None:
                try:
                    try:
                        return await self._attempt(client, tool, index)
                    except _Gone:
                        # A deploy between the index and the file: start over, once.
                        newer, problem = await self._current(client, force=True)
                        if problem is not None or newer["data_version"] == index["data_version"]:
                            raise
                        return await self._attempt(client, tool, newer)
                except _Failed as error:
                    log.warning("download failed: %s", error)
                    problem = problem or "download"
            return await self._from_copy(tool, problem)

    async def _from_copy(self, tool: Callable[[Files], dict], problem: str) -> dict:
        for index in self._kept():
            note = _NOTES[problem].format(site=self.site, version=index["data_version"])
            try:
                answer = await self._attempt(None, tool, index)
            except _NotKept:
                continue
            except NoData as error:
                raise type(error)(f"{error} {note}") from None
            answer["data"]["note"] = note
            return answer
        if problem == "too_new":
            raise NoData(
                "The data on the site needs a newer version of climate-diary-mcp. Update it "
                "and ask again."
            )
        raise NoData(
            f"Could not download the data: {self.site} could not be reached or sent a damaged "
            "file, and what this question needs has not been read on this computer before. "
            "Check the network connection and try again."
        )

    async def _attempt(
        self, client: httpx2.AsyncClient | None, tool: Callable[[Files], dict], index: dict
    ) -> dict:
        loaded: dict[str, object] = {}
        files = Files(index, loaded)
        while True:
            try:
                return tool(files)
            except _Need as need:
                loaded[need.path] = await self._file(client, index, need.path)

    async def _file(self, client: httpx2.AsyncClient | None, index: dict, path: str):
        version = index["data_version"]
        if not _SET_FILE.fullmatch(path):
            raise _Failed(f"unexpected file name {path!r}")
        entry = index["files"][path]
        kept = self.cache / version / "set" / path
        with suppress(OSError):
            content = kept.read_bytes()
            if _matches(content, entry):
                return json.loads(content)
        if client is None:
            raise _NotKept
        content = (await self._get(client, index["base"] + path, limit=entry["bytes"])).content
        if not _matches(content, entry):
            raise _Failed(f"{path} does not have the size and checksum of the index")
        log.info("downloaded %s of data version %s", path, version)
        _write(kept, content)
        return json.loads(content)

    def _client(self) -> httpx2.AsyncClient:
        return httpx2.AsyncClient(
            base_url=self.site,
            transport=self._transport,
            timeout=httpx2.Timeout(TOTAL_SECONDS, connect=CONNECT_SECONDS),
            headers={"User-Agent": f"climate-diary-mcp/{__version__}"},
        )

    async def _get(
        self, client: httpx2.AsyncClient, path: str, *, limit: int, headers: dict | None = None
    ) -> httpx2.Response:
        """A GET that follows no redirect to another host and reads at most `limit` bytes."""
        url = client.base_url.join(path)
        origin = (url.scheme, url.host, url.port)
        try:
            async with asyncio.timeout(TOTAL_SECONDS):
                for _ in range(5):
                    async with client.stream("GET", url, headers=headers) as response:
                        if response.status_code in (301, 302, 303, 307, 308):
                            url = url.join(response.headers.get("location", ""))
                            if (url.scheme, url.host, url.port) != origin:
                                raise _Failed(f"{path} redirects to another host")
                            continue
                        if response.status_code == 404:
                            raise _Gone(f"{path} is not on the site")
                        if response.status_code == 304:
                            return httpx2.Response(304)
                        if response.status_code != 200:
                            raise _Failed(f"{path}: HTTP {response.status_code}")
                        content = bytearray()
                        async for chunk in response.aiter_bytes():
                            content += chunk
                            if len(content) > limit:
                                raise _Failed(f"{path} is larger than it should be")
                        # The body is already decoded: keep no Content-Encoding with it.
                        kept = {"etag": response.headers.get("etag", "")}
                        return httpx2.Response(200, content=bytes(content), headers=kept)
                raise _Failed(f"{path} redirects too often")
        except (httpx2.HTTPError, httpx2.InvalidURL, TimeoutError) as error:
            raise _Failed(f"{path}: {type(error).__name__} {error}") from error

    async def _current(
        self, client: httpx2.AsyncClient, *, force: bool = False
    ) -> tuple[dict | None, str | None]:
        """The current index and what kept it from being checked, if anything did."""
        async with self._lock:
            if not force and self._next_check is not None and self._clock() < self._next_check:
                return self._index, self._problem
            if self._index is None:
                self._load_newest()
            try:
                await self._ask(client)
            except (_Failed, ValueError, RecursionError) as error:
                log.warning("could not check for new data: %s", error)
                self._problem = "offline"
                self._next_check = self._clock() + RETRY_AFTER
            else:
                self._next_check = self._clock() + CHECK_AGAIN_AFTER
            return self._index, self._problem

    async def _ask(self, client: httpx2.AsyncClient) -> None:
        headers = {"If-None-Match": self._etag} if self._etag and self._index else {}
        response = await self._get(client, INDEX_PATH, limit=MAX_INDEX_BYTES, headers=headers)
        if response.status_code == 304:
            if not headers:
                raise _Failed("the site answered 304 to a request without an ETag")
            self._problem = None
            return
        index = json.loads(response.content)
        if not isinstance(index, dict):
            raise ValueError("the index is not a JSON object")
        if not _supported(index):
            log.warning("the site's data needs a newer climate-diary-mcp")
            self._problem = "too_new"
            return
        self._index = _check_index(index)
        self._etag = response.headers.get("etag") or None
        self._problem = None
        folder = self.cache / index["data_version"]
        with suppress(OSError):
            (folder / "etag").unlink()
        if _write(folder / "index.json", response.content):
            _write(folder / "etag", (self._etag or "").encode())
        self._prune(index["data_version"])

    def _versions(self) -> list[str]:
        """The versions of the copy, the newest first."""
        try:
            names = [p.name for p in self.cache.iterdir() if p.is_dir()]
        except OSError:
            return []
        return sorted(filter(_VERSION.fullmatch, names), key=_version_key, reverse=True)

    def _read_index(self, version: str) -> dict | None:
        try:
            index = json.loads((self.cache / version / "index.json").read_bytes())
            if _supported(index) and index["data_version"] == version:
                return _check_index(index)
        except (OSError, ValueError, KeyError, AttributeError, RecursionError):
            pass
        return None

    def _kept(self):
        """Every index that can still be answered from, the newest first."""
        current = self._index
        versions = set(self._versions())
        if current:
            versions.add(current["data_version"])
        for version in sorted(versions, key=_version_key, reverse=True):
            if current and version == current["data_version"]:
                yield current
            elif index := self._read_index(version):
                yield index

    def _load_newest(self) -> None:
        for version in self._versions():
            if index := self._read_index(version):
                self._index = index
                with suppress(OSError, UnicodeError):
                    self._etag = (self.cache / version / "etag").read_text("ascii") or None
                return

    def _prune(self, current: str) -> None:
        """Keep the current version and the newest other one; delete only version folders."""
        others = [v for v in self._versions() if v != current]
        for version in others[KEPT_VERSIONS - 1 :]:
            shutil.rmtree(self.cache / version, ignore_errors=True)


_NOTES = {
    "offline": (
        "Could not reach {site} to check for newer data. This comes from the copy of data "
        "version {version} kept on this computer."
    ),
    "download": (
        "The newest files could not be downloaded from {site}. This comes from the copy of "
        "data version {version} kept on this computer."
    ),
    "too_new": (
        "The site's data needs a newer climate-diary-mcp: update it. This comes from data "
        "version {version}, the last one this version can read."
    ),
}


def _matches(content: bytes, entry: dict) -> bool:
    return len(content) == entry["bytes"] and hashlib.sha256(content).hexdigest() == entry["sha256"]


def _write(path: Path, content: bytes) -> bool:
    """Write beside the file and move into place, so no other process reads half of it.

    A copy that cannot be written costs a download next time, not the answer.
    """
    temporary = None
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        handle, temporary = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
        with os.fdopen(handle, "wb") as file:
            file.write(content)
        os.replace(temporary, path)
        temporary = None
        return True
    except OSError as error:
        # On Windows the move fails while another process reads the file, which then has it.
        log.info("could not keep %s: %s", path.name, error)
        return False
    finally:
        if temporary:
            with suppress(OSError):
                os.unlink(temporary)
