"""Download the GSOY archive into a cache, only when NCEI has changed it.

See `climate_diary.sources.download` for how the cache and the checks work.
"""

from pathlib import Path

from climate_diary.sources.download import CachedFile, DownloadError, cached_file, fetch_file

__all__ = ["DownloadError", "cached_archive", "fetch_archive"]

ARCHIVE_NAME = "gsoy-latest.tar.gz"
METADATA_NAME = "gsoy-latest.json"
MAX_DOWNLOAD_BYTES = 2 * 1024**3  # the archive is 142 MB


def cached_archive(cache_dir: Path) -> CachedFile:
    """The archive already in the cache, checked against its recorded SHA-256."""
    return cached_file(cache_dir, ARCHIVE_NAME, metadata_name=METADATA_NAME)


def fetch_archive(url: str, cache_dir: Path, **options) -> CachedFile:
    """Make sure the cache holds the current archive at `url` and return it.

    `options` are those of `fetch_file` (timeouts, allowed schemes, size limit).
    """
    options.setdefault("max_bytes", MAX_DOWNLOAD_BYTES)
    return fetch_file(
        url, cache_dir, ARCHIVE_NAME, temp_prefix=".gsoy-", metadata_name=METADATA_NAME, **options
    )
