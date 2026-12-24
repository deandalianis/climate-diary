"""Find CCKP's per-model yearly mean temperature files: in the public bucket (S3
ListObjectsV2) or in a local folder laid out like it."""

import re
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import quote

from climate_diary.sources.cckp_cmip6.levels import FILE_PREFIX, HISTORICAL, PREFIX
from climate_diary.sources.cckp_era5 import BUCKET_URL
from climate_diary.sources.cckp_era5.bucket import S3, list_bucket, listed_files
from climate_diary.sources.download import DownloadError

FOLDER = re.compile(
    r"(?P<model>[a-z0-9-]+?)-(?P<variant>r[0-9]+i[0-9]+p[0-9]+f[0-9]+)-(?P<experiment>historical|ssp[0-9]{3})"
)


@dataclass(frozen=True)
class YearlyFile:
    """One model run's yearly file: where it is and the version the listing gives."""

    model: str  # "<model>-<variant>", as CCKP names it
    experiment: str  # "historical" or a scenario such as "ssp245"
    name: str  # file name
    key: str  # bucket key, or the path under the local folder
    size: int
    etag: str | None  # None for local files
    url: str | None = None  # None for local files
    path: Path | None = None  # None for files in the bucket

    @property
    def folder(self) -> str:
        return f"{self.model}-{self.experiment}"


def file_pattern(folder: str) -> re.Pattern[str]:
    return re.compile(
        re.escape(f"{FILE_PREFIX}cmip6-x0.25_{folder}_timeseries_mean_") + r"[0-9]{4}-[0-9]{4}\.nc"
    )


def bucket_folders(timeout: float = 60) -> list[str]:
    """The model run folders (`<model>-<variant>-<experiment>`) under the CMIP6 tas prefix."""
    root = list_bucket(f"prefix={quote(PREFIX)}&delimiter=%2F", timeout)
    found = []
    for prefix in root.iter(f"{S3}Prefix"):
        name = (prefix.text or "").removeprefix(PREFIX).rstrip("/")
        if prefix.text != PREFIX and FOLDER.fullmatch(name):
            found.append(name)
    if not found:
        raise DownloadError(f"{BUCKET_URL}{PREFIX}: no model folders in the listing")
    return sorted(found)


def bucket_file(folder: str, timeout: float = 60) -> YearlyFile | None:
    """The yearly mean file in a model run folder of the bucket; None if it has none
    (CCKP's TaiESM1 folders, on 2026-12-03)."""
    match = FOLDER.fullmatch(folder)
    if match is None:
        raise ValueError(f"{folder!r} is not a model run folder")
    root = list_bucket(f"prefix={quote(f'{PREFIX}{folder}/{FILE_PREFIX}')}", timeout)
    found = [
        YearlyFile(
            model=f"{match['model']}-{match['variant']}",
            experiment=match["experiment"],
            name=file.name,
            key=file.key,
            size=file.size,
            etag=file.etag,
            url=file.url,
        )
        for file in listed_files(root, file_pattern(folder))
    ]
    if len(found) > 1:
        raise DownloadError(f"{PREFIX}{folder}/: {len(found)} yearly files instead of one")
    return found[0] if found else None


def local_files(files_dir: Path) -> list[YearlyFile]:
    """The yearly files in a local folder laid out like the bucket (`<folder>/<file>`);
    a folder without one is passed over."""
    found = []
    for folder in sorted(p for p in Path(files_dir).iterdir() if p.is_dir()):
        match = FOLDER.fullmatch(folder.name)
        if match is None:
            continue
        names = [p for p in folder.iterdir() if file_pattern(folder.name).fullmatch(p.name)]
        if len(names) > 1:
            raise DownloadError(f"{folder}: {len(names)} yearly files instead of one")
        if not names:
            continue
        found.append(
            YearlyFile(
                model=f"{match['model']}-{match['variant']}",
                experiment=match["experiment"],
                name=names[0].name,
                key=f"{folder.name}/{names[0].name}",
                size=names[0].stat().st_size,
                etag=None,
                path=names[0],
            )
        )
    return found


def chosen_runs(
    folders: list[str], scenarios: tuple[str, ...]
) -> tuple[list[tuple[str, str]], dict[str, str]]:
    """The (model, experiment) pairs to read: every model with a historical run and at
    least one of `scenarios`; and the models left out, with the reason."""
    by_model: dict[str, set[str]] = {}
    for folder in folders:
        match = FOLDER.fullmatch(folder)
        if match:
            model = f"{match['model']}-{match['variant']}"
            by_model.setdefault(model, set()).add(match["experiment"])
    runs: list[tuple[str, str]] = []
    left_out: dict[str, str] = {}
    for model, experiments in sorted(by_model.items()):
        wanted = [s for s in scenarios if s in experiments]
        if HISTORICAL not in experiments:
            left_out[model] = "no historical run"
        elif not wanted:
            left_out[model] = "none of the scenarios asked for"
        else:
            runs += [(model, HISTORICAL)] + [(model, s) for s in wanted]
    return runs, left_out
