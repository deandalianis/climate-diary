"""Find CCKP's yearly ERA5 grids in its public bucket (S3 ListObjectsV2)."""

import re
import urllib.error
import urllib.request
import xml.etree.ElementTree as ElementTree
from dataclasses import dataclass
from urllib.parse import quote

from climate_diary.sources.cckp_era5 import BUCKET_URL
from climate_diary.sources.cckp_era5.variables import Variable
from climate_diary.sources.download import DownloadError

MAX_LISTING_BYTES = 1024 * 1024
S3 = "{http://s3.amazonaws.com/doc/2006-03-01/}"
FOLDER = "data/era5-x0.25/{name}/era5-x0.25-historical/"
FILE_NAME = "{grid}_era5-x0.25_era5-x0.25-historical_timeseries_mean_1950-"  # then the last year


@dataclass(frozen=True)
class ListedFile:
    """A file as the bucket's listing gives it."""

    key: str
    size: int
    etag: str | None

    @property
    def name(self) -> str:
        return self.key.rsplit("/", 1)[-1]

    @property
    def url(self) -> str:
        return BUCKET_URL + quote(self.key)


def list_bucket(params: str, timeout: float = 60) -> ElementTree.Element:
    """The bucket's answer to a listing; DownloadError if it is not whole."""
    url = f"{BUCKET_URL}?list-type=2&{params}"
    try:
        with urllib.request.urlopen(url, timeout=timeout) as response:
            data = response.read(MAX_LISTING_BYTES + 1)
    except (urllib.error.URLError, OSError) as error:
        raise DownloadError(f"{url}: {error}") from None
    if len(data) > MAX_LISTING_BYTES:
        raise DownloadError(f"{url}: the listing is longer than expected")
    try:
        root = ElementTree.fromstring(data)
    except ElementTree.ParseError as error:
        raise DownloadError(f"{url}: the listing is not XML ({error})") from None
    if root.findtext(f"{S3}IsTruncated") != "false":
        raise DownloadError(f"{url}: the listing is cut short")
    return root


def listed_files(root: ElementTree.Element, pattern: re.Pattern[str]) -> list[ListedFile]:
    """The files of a listing whose whole name matches `pattern`."""
    found = []
    for item in root.iter(f"{S3}Contents"):
        key = item.findtext(f"{S3}Key") or ""
        if pattern.fullmatch(key.rsplit("/", 1)[-1]):
            size, etag = item.findtext(f"{S3}Size"), item.findtext(f"{S3}ETag")
            if size is None or not size.isdigit():
                raise DownloadError(f"{key}: the listing gives no size")
            found.append(ListedFile(key, int(size), (etag or "").strip('"') or None))
    return found


def newest_file(variable: Variable, timeout: float = 60) -> ListedFile:
    """The yearly file of a variable with the latest last year, which its name carries."""
    start = FILE_NAME.format(grid=variable.in_file)
    prefix = FOLDER.format(name=variable.name) + start
    pattern = re.compile(re.escape(start) + r"[0-9]{4}\.nc")
    found = listed_files(list_bucket(f"prefix={quote(prefix)}", timeout), pattern)
    if not found:
        raise DownloadError(f"{BUCKET_URL}{prefix}: no yearly file in the listing")
    return max(found, key=lambda file: file.name)
