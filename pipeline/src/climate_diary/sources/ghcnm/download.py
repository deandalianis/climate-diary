"""Download the GHCN-Monthly archive into a cache, only when NCEI has changed it.

See `climate_diary.sources.download` for how the cache and the checks work.
"""

from pathlib import Path

from climate_diary.sources.download import CachedFile, cached_file, fetch_file

ARCHIVE_NAME = "ghcnm.tavg.latest.qcf.tar.gz"
METADATA_NAME = "ghcnm.tavg.latest.qcf.json"
MAX_DOWNLOAD_BYTES = 512 * 1024**2  # the archive is 44 MB


def cached_archive(cache_dir: Path) -> CachedFile:
    """The archive already in the cache, checked against its recorded SHA-256."""
    return cached_file(cache_dir, ARCHIVE_NAME, metadata_name=METADATA_NAME)


def fetch_archive(url: str, cache_dir: Path) -> CachedFile:
    """Make sure the cache holds the current archive at `url` and return it."""
    return fetch_file(
        url,
        cache_dir,
        ARCHIVE_NAME,
        max_bytes=MAX_DOWNLOAD_BYTES,
        temp_prefix=".ghcnm-",
        metadata_name=METADATA_NAME,
    )
