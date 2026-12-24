"""Checks of the scheduled refresh (docs/design/refresh.md).

`changed_sources` says whether the source files just downloaded differ from those the
live data release was built from, so a refresh without new data ends early.
`drop_problems` compares a new output set with the live one and lists every drop beyond
the tolerance, so a broken download or parse is never published.
"""

import json
from dataclasses import dataclass
from pathlib import Path

from climate_diary.regions import load_regions
from climate_diary.sources import STATION_SOURCES

TOLERANCE = 0.05
# The sources the change check reads: their downloads are cheap and they change often.
# ERA5 changes once a year and needs `assign` first; it is read whenever the rest runs.
CHECKED_SOURCES = ("gsoy", "ghcnm", "noaa_gml", "nsidc_sea_ice")


class RefreshError(Exception):
    """A report or output set could not be read."""


def read_json(path: Path) -> dict:
    try:
        data = json.loads(path.read_text("utf-8"))
    except FileNotFoundError:
        raise RefreshError(f"{path} is missing") from None
    except (OSError, ValueError) as error:
        raise RefreshError(f"{path}: {error}") from None
    if not isinstance(data, dict):
        raise RefreshError(f"{path} is not a JSON object")
    return data


def _file_checksums(value: object) -> set[str]:
    """The SHA-256 of every file a run report records, found as the publish stage finds
    them: a dict with a SHA-256 and a file name or URL, outside outputs, inputs and errors."""
    found: set[str] = set()
    if isinstance(value, dict):
        if isinstance(value.get("sha256"), str) and (value.get("file") or value.get("url")):
            found.add(value["sha256"])
        else:
            for key, item in value.items():
                if key not in ("outputs", "inputs", "errors"):
                    found |= _file_checksums(item)
    elif isinstance(value, list):
        for item in value:
            found |= _file_checksums(item)
    return found


@dataclass(frozen=True)
class SourceChange:
    source: str
    changed: bool
    why: str


def changed_sources(data_dir: Path, manifest: dict) -> list[SourceChange]:
    """For each checked source, whether its files differ from the manifest's."""
    previous = {
        entry["id"]: {file["sha256"] for file in entry.get("files", [])}
        for entry in manifest.get("sources", [])
    }
    changes = []
    for source in CHECKED_SOURCES:
        report = read_json(Path(data_dir) / f"{source}-report.json")
        section = report.get("archive") if source in STATION_SOURCES else report
        now = _file_checksums(section)
        if not now:
            raise RefreshError(f"the {source} run report names no source file")
        if source not in previous:
            changes.append(SourceChange(source, True, "not in the live release"))
        elif now != previous[source]:
            changes.append(SourceChange(source, True, f"{len(now - previous[source])} new file(s)"))
        else:
            changes.append(SourceChange(source, False, f"{len(now)} file(s) unchanged"))
    return changes


def _series(countries: dict) -> dict[str, dict[str, int | None]]:
    """For each measurement, the last year of every shown series, by code. Without the world
    regions: they follow their countries, and one large country leaving moves several back."""
    shown: dict[str, dict[str, int | None]] = {}
    for code, country in countries.items():
        if code in load_regions():
            continue
        for measurement, entry in (country.get("measurements") or {}).items():
            if entry.get("status") == "shown":
                shown.setdefault(measurement, {})[code] = entry.get("last_year")
    return shown


def _stations(countries: dict) -> int:
    return sum(int(country.get("stations") or 0) for country in countries.values())


def glaciers_shown(folder: Path) -> int | None:
    """How many glaciers the country files of a set hold; None where it has none."""
    files = sorted((Path(folder) / "glaciers").glob("*.json"))
    return sum(len(read_json(path).get("glaciers") or []) for path in files) if files else None


def too_low(new: float, old: float, tolerance: float) -> bool:
    return new < old * (1 - tolerance)


def drop_problems(new_dir: Path, old_dir: Path, tolerance: float = TOLERANCE) -> list[str]:
    """Every drop of the set in `new_dir` from the one in `old_dir` beyond `tolerance`:
    fewer stations or glaciers, fewer shown series of a measurement, or more of its series
    whose last year moved back; a source the live set has and the new one lacks, or files gone. An
    empty list means the new set may be published."""
    new_manifest = read_json(Path(new_dir) / "manifest.json")
    old_manifest = read_json(Path(old_dir) / "manifest.json")
    problems = []

    sources = [{s["id"] for s in m.get("sources", [])} for m in (new_manifest, old_manifest)]
    for source in sorted(sources[1] - sources[0]):
        problems.append(f"the source {source} is gone")
    files = [{f["path"] for f in m.get("files", [])} for m in (new_manifest, old_manifest)]
    gone = sorted(files[1] - files[0])
    if len(gone) > len(files[1]) * tolerance:
        problems.append(f"{len(gone)} of {len(files[1])} files are gone ({', '.join(gone[:10])})")

    new = read_json(Path(new_dir) / "countries.json")
    old = read_json(Path(old_dir) / "countries.json")

    stations = (_stations(new), _stations(old))
    if too_low(*stations, tolerance):
        problems.append(f"stations dropped from {stations[1]} to {stations[0]}")

    glaciers, before_them = glaciers_shown(new_dir), glaciers_shown(old_dir)
    if before_them and too_low(glaciers or 0, before_them, tolerance):
        problems.append(f"glaciers dropped from {before_them} to {glaciers or 0}")

    new_series, old_series = _series(new), _series(old)
    for measurement, before in sorted(old_series.items()):
        after = new_series.get(measurement, {})
        if too_low(len(after), len(before), tolerance):
            problems.append(
                f"{measurement}: shown series dropped from {len(before)} to {len(after)}"
            )
        moved_back = sorted(
            code
            for code, last in before.items()
            if code in after and last is not None and (after[code] or 0) < last
        )
        if len(moved_back) > len(before) * tolerance:
            problems.append(
                f"{measurement}: the last year moved back in {len(moved_back)} of "
                f"{len(before)} series ({', '.join(moved_back[:10])})"
            )
    return problems


def _with_towns(folder: Path) -> set[str]:
    """The countries that have a town with a weather station (docs/design/lifetime.md)."""
    paths = [Path(file["path"]) for file in read_json(Path(folder) / "manifest.json")["files"]]
    return {path.stem for path in paths if path.parent.name == "towns"}


def summary(new_dir: Path, old_dir: Path) -> list[str]:
    """One line per figure the drop check compares, old and new, for the run's log, and the
    countries whose towns lost their stations, which is no error: records do end."""
    new = read_json(Path(new_dir) / "countries.json")
    old = read_json(Path(old_dir) / "countries.json")
    lines = [f"stations: {_stations(old)} -> {_stations(new)}"]
    new_series, old_series = _series(new), _series(old)
    for measurement in sorted(set(new_series) | set(old_series)):
        before, after = old_series.get(measurement, {}), new_series.get(measurement, {})
        lines.append(f"{measurement}: {len(before)} -> {len(after)} shown series")
    with_towns = [_with_towns(folder) for folder in (old_dir, new_dir)]
    lines.append(
        f"countries with towns that have a station: {len(with_towns[0])} -> {len(with_towns[1])}"
    )
    if lost := sorted(with_towns[0] - with_towns[1]):
        lines.append(f"  no town has a station any more in {', '.join(lost)}")
    glaciers = glaciers_shown(new_dir), glaciers_shown(old_dir)
    if glaciers != (None, None):
        lines.append(f"glaciers: {glaciers[1] or 0} -> {glaciers[0] or 0}")
    return lines
