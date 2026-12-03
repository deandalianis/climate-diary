"""Find the stage outputs the publish stage reads and check each against its run report."""

import hashlib
import json
import re
from dataclasses import dataclass, field
from datetime import UTC
from email.utils import parsedate_to_datetime
from pathlib import Path

GSOY = "gsoy"
YEARLY = "gsoy-country-yearly.parquet"
YEARLY_REPORT = "gsoy-country-yearly-report.json"
DECADAL = "gsoy-country-decadal.parquet"
TRENDS = "gsoy-country-trends.parquet"
TRENDS_REPORT = "gsoy-country-trends-report.json"
QUALITY = "gsoy-quality.parquet"
QUALITY_REPORT = "gsoy-quality-report.json"
GSOY_REPORT = "gsoy-report.json"
INVENTORY = "stations.parquet"
BOUNDARIES = "boundaries.geojson"
STATIONS_REPORT = "stations-report.json"
SERIES_SUFFIX = "-country-series.parquet"
VERSION = re.compile(r"\d{4}\.\d{2}\.\d{2}(\.[1-9]\d*)?")


class PublishError(Exception):
    """An input is missing, changed or inconsistent; nothing was written."""


@dataclass(frozen=True)
class SourceFile:
    """One file a source read, as its run report records it."""

    name: str
    url: str | None
    last_modified: str | None
    etag: str | None
    size: int | None
    sha256: str

    def date(self) -> str | None:
        """The `Last-Modified` day (UTC) as YYYY-MM-DD, or None."""
        if not self.last_modified:
            return None
        try:
            moment = parsedate_to_datetime(self.last_modified)
        except TypeError, ValueError:
            raise PublishError(
                f"{self.name}: unreadable Last-Modified {self.last_modified!r}"
            ) from None
        return moment.astimezone(UTC).date().isoformat()


@dataclass
class Inputs:
    """The checked input files and what the manifest needs from their reports."""

    data_dir: Path
    files: dict[str, Path] = field(default_factory=dict)  # role -> path
    series: dict[str, Path] = field(default_factory=dict)  # source -> country-series table
    reports: dict[str, dict] = field(default_factory=dict)  # source -> its run report
    source_files: dict[str, list[SourceFile]] = field(default_factory=dict)


def sha256(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def _report(data_dir: Path, name: str, command: str) -> dict:
    path = data_dir / name
    try:
        report = json.loads(path.read_text("utf-8"))
    except (OSError, ValueError) as error:
        raise PublishError(f"{path} is missing or cannot be read; run `{command}`") from error
    if not isinstance(report, dict):
        raise PublishError(f"{path} has an unexpected layout")
    return report


def _checked(data_dir: Path, name: str, report: dict, report_name: str, command: str) -> Path:
    path = data_dir / name
    try:
        expected = report["outputs"][name]
    except (KeyError, TypeError) as error:
        raise PublishError(f"{report_name} does not list {name}; run `{command}`") from error
    if not path.is_file() or sha256(path) != expected:
        raise PublishError(f"{path} is missing or does not match {report_name}; run `{command}`")
    return path


def _mentions(value: object, checksum: str) -> bool:
    """Whether a report section names this SHA-256 anywhere."""
    if isinstance(value, dict):
        return any(_mentions(item, checksum) for item in value.values())
    if isinstance(value, list):
        return any(_mentions(item, checksum) for item in value)
    return value == checksum


def _files_in(value: object) -> list[SourceFile]:
    """Every file version a source report records: a dict with a SHA-256 and a name or URL."""
    found: list[SourceFile] = []
    if isinstance(value, dict):
        if isinstance(value.get("sha256"), str) and (value.get("file") or value.get("url")):
            url = value.get("url")
            found.append(
                SourceFile(
                    name=str(value.get("file") or str(url).rsplit("/", 1)[-1]),
                    url=url,
                    last_modified=value.get("last_modified"),
                    etag=value.get("etag"),
                    size=value.get("size"),
                    sha256=value["sha256"],
                )
            )
        else:
            for key, item in value.items():
                if key not in ("outputs", "inputs", "errors"):
                    found.extend(_files_in(item))
    elif isinstance(value, list):
        for item in value:
            found.extend(_files_in(item))
    return found


def _unique(files: list[SourceFile]) -> list[SourceFile]:
    return sorted({file.sha256 + file.name: file for file in files}.values(), key=lambda f: f.name)


def find_inputs(data_dir: Path) -> Inputs:
    """Every input of the publish stage, each checked against the report of its stage, and
    the stages checked to come from one another's outputs."""
    data_dir = Path(data_dir)
    inputs = Inputs(data_dir)

    yearly_report = _report(data_dir, YEARLY_REPORT, "climate-diary aggregate")
    quality_report = _report(data_dir, QUALITY_REPORT, "climate-diary quality")
    stations_report = _report(data_dir, STATIONS_REPORT, "climate-diary assign")
    gsoy_report = _report(data_dir, GSOY_REPORT, "climate-diary gsoy")
    trends_report = _report(data_dir, TRENDS_REPORT, "climate-diary trends")

    files = inputs.files
    files["yearly"] = _checked(
        data_dir, YEARLY, yearly_report, YEARLY_REPORT, "climate-diary aggregate"
    )
    files["quality"] = _checked(
        data_dir, QUALITY, quality_report, QUALITY_REPORT, "climate-diary quality"
    )
    for role, name in (("inventory", INVENTORY), ("boundaries", BOUNDARIES)):
        files[role] = _checked(
            data_dir, name, stations_report, STATIONS_REPORT, "climate-diary assign"
        )
    for role, name in (("decadal", DECADAL), ("trends", TRENDS)):
        files[role] = _checked(data_dir, name, trends_report, TRENDS_REPORT, "climate-diary trends")

    try:
        aggregated = yearly_report["inputs"]["files"]
        observations = gsoy_report["outputs"]["gsoy-observations.parquet"]
        quality_input = quality_report["input"]["sha256"]
        statuses = {
            "gsoy": gsoy_report["status"],
            "quality": quality_report["input"]["status"],
        }
    except (KeyError, TypeError) as error:
        raise PublishError(f"a run report in {data_dir} has an unexpected layout") from error
    for role, name in (("quality", QUALITY), ("inventory", INVENTORY), ("boundaries", BOUNDARIES)):
        if aggregated.get(name) != sha256(files[role]):
            raise PublishError(
                f"{YEARLY} was not computed from this {name}; run `climate-diary aggregate`"
            )
    if quality_input != observations:
        raise PublishError(
            f"{QUALITY} does not come from this {GSOY_REPORT}; run `climate-diary quality`"
        )
    if not _mentions(trends_report.get("inputs"), sha256(files["yearly"])):
        raise PublishError(
            f"{DECADAL} and {TRENDS} were not computed from this {YEARLY}; "
            "run `climate-diary trends`"
        )
    if "partial" in statuses.values():
        raise PublishError(
            "the gsoy run that wrote the inputs rejected some files; a partial run is not published"
        )

    inputs.reports[GSOY] = gsoy_report
    inputs.source_files[GSOY] = _unique(_files_in(gsoy_report.get("archive")))
    natural_earth = stations_report.get("natural_earth") or {}
    inputs.source_files["naturalearth"] = _unique(
        [
            SourceFile(name, entry.get("url"), None, None, entry.get("size"), entry["sha256"])
            for name, entry in natural_earth.items()
        ]
    )

    for path in sorted(data_dir.glob(f"*{SERIES_SUFFIX}")):
        source = path.name.removesuffix(SERIES_SUFFIX)
        report_name = f"{source}-report.json"
        report = _report(data_dir, report_name, f"climate-diary {source.replace('_', '-')}")
        inputs.series[source] = _checked(
            data_dir, path.name, report, report_name, f"climate-diary {source.replace('_', '-')}"
        )
        inputs.reports[source] = report
        inputs.source_files[source] = _unique(_files_in(report))
    return inputs


def data_version(inputs: Inputs, given: str | None) -> str:
    """The data version: the one given, or the date of the newest source file."""
    if given is not None:
        if not VERSION.fullmatch(given):
            raise PublishError(f"version {given!r} is not YYYY.MM.DD or YYYY.MM.DD.N")
        return given
    dates = {source: [f.date() for f in files] for source, files in inputs.source_files.items()}
    missing = sorted(s for s, d in dates.items() if s != "naturalearth" and (not d or None in d))
    if missing:
        raise PublishError(
            f"no Last-Modified date for every file of {', '.join(missing)} (read from local "
            "files?); give the version with --version YYYY.MM.DD"
        )
    newest = max(date for values in dates.values() for date in values if date)
    return newest.replace("-", ".")
