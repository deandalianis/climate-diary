"""Find the stage outputs the publish stage reads and check each against its run report."""

import hashlib
import json
import re
from dataclasses import dataclass, field
from datetime import UTC
from email.utils import parsedate_to_datetime
from importlib.resources import files
from pathlib import Path

from climate_diary.headline import station_order
from climate_diary.sources import STATION_SOURCES
from climate_diary.sources.cckp_cmip6 import API_URL
from climate_diary.sources.cckp_cmip6 import SOURCE as CMIP6
from climate_diary.sources.cckp_cmip6.levels import LEVELS_NOTE
from climate_diary.sources.cckp_cmip6.levels import OUTPUT as LEVELS_TABLE
from climate_diary.sources.cckp_cmip6.levels import REPORT as LEVELS_REPORT
from climate_diary.sources.cckp_cmip6.levels import SCENARIOS as LEVEL_SCENARIOS
from climate_diary.sources.cckp_cmip6.run import MEASUREMENT as PROJECTED
from climate_diary.sources.cckp_cmip6.run import OUTPUT as SCENARIO_TABLE
from climate_diary.sources.cckp_cmip6.run import REPORT as SCENARIO_REPORT
from climate_diary.sources.cckp_era5 import BUCKET_URL
from climate_diary.sources.cckp_era5 import SOURCE as ERA5
from climate_diary.sources.cckp_era5.compare import OUTPUT as COMPARISON
from climate_diary.sources.cckp_era5.compare import PUBLISHED as COMPARED
from climate_diary.sources.geonames import SNAPSHOT_REPORT
from climate_diary.sources.geonames import SOURCE as GEONAMES
from climate_diary.sources.gpcc import SOURCE as GPCC
from climate_diary.sources.wgms_fog import BALANCE as GLACIER_BALANCE
from climate_diary.sources.wgms_fog import GLACIERS
from climate_diary.sources.wgms_fog import REPORT as GLACIER_REPORT
from climate_diary.sources.wgms_fog import SOURCE as WGMS
from climate_diary.trends.gridded import GRIDDED_SOURCES

YEARLY = "{source}-country-yearly.parquet"
YEARLY_REPORT = "{source}-country-yearly-report.json"
DECADAL = "{source}-country-decadal.parquet"
TRENDS = "{source}-country-trends.parquet"
TRENDS_REPORT = "{source}-country-trends-report.json"
SMOOTHED = "{source}-country-smoothed.parquet"
QUALITY = "{source}-quality.parquet"
QUALITY_REPORT = "{source}-quality-report.json"
SOURCE_REPORT = "{source}-report.json"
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
    stations: dict[str, dict[str, Path]] = field(default_factory=dict)  # source -> role -> path
    series: dict[str, Path] = field(default_factory=dict)  # source -> country-series table
    # gridded source -> role (yearly, decadal, trends, smoothed) -> path
    gridded: dict[str, dict[str, Path]] = field(default_factory=dict)
    # (country, measurement, station source) -> whether that station series' trend since
    # 1971 differs from ERA5's (compare-era5); None where one of the two has no trend
    trends_differ: dict[tuple[str, str, str], bool | None] = field(default_factory=dict)
    # the same keys -> the correlation of that station series with ERA5's in the shown years
    closeness: dict[tuple[str, str, str], float | None] = field(default_factory=dict)
    # the mean temperature part of cckp_era5-comparison.json, where there is an ERA5 series
    comparison: dict | None = None
    # the CMIP6 projections, where made: role (scenarios, levels) -> table
    projections: dict[str, Path] = field(default_factory=dict)
    # the glaciers, where read: role (glaciers, balance) -> table
    glaciers: dict[str, Path] = field(default_factory=dict)
    reports: dict[str, dict] = field(default_factory=dict)  # source -> its run report
    source_files: dict[str, list[SourceFile]] = field(default_factory=dict)
    # source whose files carry no Last-Modified -> the day they were fetched, or None
    fetched: dict[str, str | None] = field(default_factory=dict)


def sha256(path: Path) -> str:
    with open(path, "rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def rejected(source: str, report: dict) -> dict[str, object] | None:
    """The manifest's `rejected` of a station source: the archive's entry count and every
    file its run rejected, or None for a complete run."""
    if report.get("status") != "partial":
        return None
    try:
        entries = report["files"]["entries"]
        files = [
            {"name": error["entry"], "line": error.get("line"), "reason": error["message"]}
            for error in report["errors"]
        ]
    except (KeyError, TypeError) as error:
        raise PublishError(f"the partial {source} run report does not list its files") from error
    if not files or not isinstance(entries, int):
        raise PublishError(f"the partial {source} run report does not list its files")
    files.sort(key=lambda f: (f["name"], f["line"] if f["line"] is not None else -1))
    return {"entries": entries, "files": files}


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


def _town_list() -> dict[str, object]:
    """What the town list of the repository was made from (`climate-diary towns`)."""
    return json.loads(files(__package__).joinpath(SNAPSHOT_REPORT).read_text("utf-8"))


def _unique(files: list[SourceFile]) -> list[SourceFile]:
    return sorted({file.sha256 + file.name: file for file in files}.values(), key=lambda f: f.name)


def _station_source(inputs: Inputs, source: str) -> None:
    """The checked tables of one station source, and the stages that wrote them checked to
    come from one another's outputs."""
    data_dir = inputs.data_dir
    option = "" if source == "gsoy" else f" --source {source}"
    names = {
        role: template.format(source=source)
        for role, template in (
            ("yearly", YEARLY),
            ("quality", QUALITY),
            ("decadal", DECADAL),
            ("trends", TRENDS),
            ("smoothed", SMOOTHED),
        )
    }
    yearly_name, quality_name, trends_name, source_name = (
        template.format(source=source)
        for template in (YEARLY_REPORT, QUALITY_REPORT, TRENDS_REPORT, SOURCE_REPORT)
    )
    aggregate, trends = f"climate-diary aggregate{option}", f"climate-diary trends{option}"
    quality = f"climate-diary quality{option}"
    yearly_report = _report(data_dir, yearly_name, aggregate)
    quality_report = _report(data_dir, quality_name, quality)
    source_report = _report(data_dir, source_name, f"climate-diary {source}")
    trends_report = _report(data_dir, trends_name, trends)

    files = {
        "yearly": _checked(data_dir, names["yearly"], yearly_report, yearly_name, aggregate),
        "quality": _checked(data_dir, names["quality"], quality_report, quality_name, quality),
        "decadal": _checked(data_dir, names["decadal"], trends_report, trends_name, trends),
        "trends": _checked(data_dir, names["trends"], trends_report, trends_name, trends),
        "smoothed": _checked(data_dir, names["smoothed"], trends_report, trends_name, trends),
    }
    try:
        aggregated = yearly_report["inputs"]["files"]
        observations = source_report["outputs"][f"{source}-observations.parquet"]
        quality_input = quality_report["input"]["sha256"]
        statuses = (source_report["status"], quality_report["input"]["status"])
    except (KeyError, TypeError) as error:
        raise PublishError(f"a run report in {data_dir} has an unexpected layout") from error
    for name, path in (
        (names["quality"], files["quality"]),
        (INVENTORY, inputs.files["inventory"]),
        (BOUNDARIES, inputs.files["boundaries"]),
    ):
        if aggregated.get(name) != sha256(path):
            raise PublishError(
                f"{names['yearly']} was not computed from this {name}; run `{aggregate}`"
            )
    if quality_input != observations:
        raise PublishError(
            f"{names['quality']} does not come from this {source_name}; run `{quality}`"
        )
    if not _mentions(trends_report.get("inputs"), sha256(files["yearly"])):
        raise PublishError(
            f"{names['decadal']}, {names['trends']} and {names['smoothed']} were not computed "
            f"from this {names['yearly']}; run `{trends}`"
        )
    # A partial run, below its limit, is published with its rejected files listed
    # (docs/design/published-outputs.md, "Partial source runs"); a failed one wrote nothing.
    if any(status not in ("complete", "partial") for status in statuses):
        raise PublishError(f"a {source} run report has an unknown status: {statuses}")
    if statuses[0] != statuses[1]:
        raise PublishError(
            f"{names['quality']} was written from a {statuses[1]} {source} run, "
            f"but {source_name} says {statuses[0]}; run `{quality}`"
        )
    if statuses[0] == "partial":
        rejected(source, source_report)  # refuses a partial report that lists no files
    inputs.stations[source] = files
    inputs.reports[source] = source_report
    inputs.source_files[source] = _unique(_files_in(source_report.get("archive")))


def _gridded_source(inputs: Inputs, source: str) -> None:
    """The anomalies, decades, trends and smoothed lines the trends stage computed from a
    gridded source's country series, checked to come from this series and these station
    trends (the end of the window since 1971 is theirs)."""
    data_dir = inputs.data_dir
    report_name = TRENDS_REPORT.format(source=source)
    command = f"climate-diary trends --source {source}"
    report = _report(data_dir, report_name, command)
    files = {
        role: _checked(data_dir, template.format(source=source), report, report_name, command)
        for role, template in (
            ("yearly", YEARLY),
            ("decadal", DECADAL),
            ("trends", TRENDS),
            ("smoothed", SMOOTHED),
        )
    }
    series = inputs.series[source]
    try:
        used = {series.name: sha256(series)}
        for station in report["window_end_from"].values():
            table = inputs.stations[station]["trends"]
            used[table.name] = sha256(table)
        stale = sorted(
            name for name, checksum in used.items() if report["inputs"][name] != checksum
        )
    except (AttributeError, KeyError, TypeError) as error:
        raise PublishError(f"{report_name} has an unexpected layout; run `{command}`") from error
    if stale:
        raise PublishError(f"{report_name} was not computed from this {stale[0]}; run `{command}`")
    inputs.gridded[source] = files


def _same_stations(inputs: Inputs) -> None:
    """GPCC's series checked to be of the countries of these boundaries whose stations make a
    series in this run."""
    command = "climate-diary gpcc"
    used = [inputs.files["boundaries"], *(files["yearly"] for files in inputs.stations.values())]
    try:
        read = dict(inputs.reports[GPCC]["inputs"])
    except (KeyError, TypeError, ValueError) as error:
        raise PublishError(
            f"the {GPCC} run report has an unexpected layout; run `{command}`"
        ) from error
    stale = [path.name for path in used if path.name in read and read[path.name] != sha256(path)]
    if stale or len(read) < 2:
        raise PublishError(
            f"the {GPCC} series was not computed from this {(stale or ['run'])[0]}; run `{command}`"
        )


def _comparison(inputs: Inputs) -> None:
    """Which station series' trends since 1971 differ from ERA5's, from the comparison
    `compare-era5` wrote, checked to compare these inputs."""
    command = "climate-diary compare-era5"
    report = _report(inputs.data_dir, COMPARISON, command)
    try:
        orders = [station_order(measurement) for measurement in report["measurements"]]
        compared = [inputs.series[ERA5]] + [
            inputs.stations[source][role]
            for source in sorted({source for order in orders for source in order})
            for role in ("yearly", "trends")
        ]
        for path in compared:
            if report["inputs"].get(path.name) != sha256(path):
                raise PublishError(
                    f"{COMPARISON} does not compare this {path.name}; run `{command}`"
                )
        for measurement, part in report["measurements"].items():
            for country, result in part["countries"].items():
                key = (country, measurement, result["station_source"])
                inputs.trends_differ[key] = result["trends_differ"]
                close = result["shown_years"]
                inputs.closeness[key] = close and close["correlation"]
        inputs.comparison = report["measurements"].get(COMPARED)
    except (AttributeError, KeyError, TypeError) as error:
        raise PublishError(f"{COMPARISON} has an unexpected layout; run `{command}`") from error


def _present(data_dir: Path, *names: str) -> bool:
    return any((data_dir / name).exists() for name in names)


def _scenario_values(inputs: Inputs) -> tuple[dict, list[SourceFile]]:
    """The scenario table of `cckp-cmip6`, checked against its report and to be computed
    from the yearly tables this run reads; its report and the answers it read."""
    data_dir, command = inputs.data_dir, "climate-diary cckp-cmip6"
    report = _report(data_dir, SCENARIO_REPORT, command)
    inputs.projections["scenarios"] = _checked(
        data_dir, SCENARIO_TABLE, report, SCENARIO_REPORT, command
    )
    if ERA5 not in inputs.gridded:
        raise PublishError(
            f"there are projections but no {ERA5} series; run `climate-diary cckp-era5`"
        )
    yearly = [inputs.stations[source]["yearly"] for source in station_order(PROJECTED)]
    yearly.append(inputs.gridded[ERA5]["yearly"])
    try:
        stale = [path.name for path in yearly if report["inputs"].get(path.name) != sha256(path)]
        files = []
        for entry in report["files"]:
            version = entry["version"]
            files.append(
                SourceFile(
                    name=entry["path"],
                    url=version.get("url") and f"{API_URL}{entry['path']}?_format=json",
                    last_modified=version.get("last_modified"),
                    etag=version.get("etag"),
                    size=version.get("size"),
                    sha256=version["sha256"],
                )
            )
    except (AttributeError, KeyError, TypeError) as error:
        raise PublishError(
            f"{SCENARIO_REPORT} has an unexpected layout; run `{command}`"
        ) from error
    if stale:
        raise PublishError(
            f"{SCENARIO_TABLE} was not computed from this {stale[0]}; run `{command}`"
        )
    return report, files


def _warming_levels(inputs: Inputs) -> tuple[list[SourceFile], str | None]:
    """The warming-levels table, checked against its report and to be computed from this
    scenario table and these boundaries; the grids it read and the day of the first
    download (None where all were local files)."""
    data_dir, command = inputs.data_dir, "climate-diary cckp-cmip6-levels"
    report = _report(data_dir, LEVELS_REPORT, command)
    inputs.projections["levels"] = _checked(data_dir, LEVELS_TABLE, report, LEVELS_REPORT, command)
    used = [inputs.projections["scenarios"], inputs.files["boundaries"]]
    try:
        stale = [path.name for path in used if report["inputs"].get(path.name) != sha256(path)]
        left_out = sorted(set(LEVEL_SCENARIOS) - set(report["method"]["scenarios"]))
        files, days = [], []
        for entry in report["files"]:
            downloaded = entry["downloaded_at"]
            if downloaded:
                days.append(str(downloaded)[:10])
            files.append(
                SourceFile(
                    name=entry["key"],
                    url=f"{BUCKET_URL}{entry['key']}" if downloaded else None,
                    last_modified=None,
                    etag=entry["etag"],
                    size=entry["size"],
                    sha256=entry["sha256"],
                )
            )
    except (AttributeError, KeyError, TypeError) as error:
        raise PublishError(f"{LEVELS_REPORT} has an unexpected layout; run `{command}`") from error
    if stale:
        raise PublishError(f"{LEVELS_TABLE} was not computed from this {stale[0]}; run `{command}`")
    if left_out:
        raise PublishError(
            f"{LEVELS_TABLE} was computed without {', '.join(left_out)}; run `{command}`"
        )
    return files, min(days, default=None)


def _projections(inputs: Inputs) -> None:
    """The CMIP6 projections, where there are any: the scenario values and, beside them,
    the warming levels."""
    levels = _present(inputs.data_dir, LEVELS_TABLE, LEVELS_REPORT)
    if not levels and not _present(inputs.data_dir, SCENARIO_TABLE, SCENARIO_REPORT):
        return
    report, files = _scenario_values(inputs)
    try:
        credit, fetched = str(report["credit"]), report["fetched"]
        described = {"licence": report["licence"], "citation": report["citation"]}
    except KeyError as error:
        raise PublishError(f"{SCENARIO_REPORT} lacks {error}") from error
    if levels:
        grids, downloaded = _warming_levels(inputs)
        files += grids
        accessed = f"accessed {downloaded}" if downloaded else "access date not recorded"
        credit = f"{credit} {LEVELS_NOTE} Their per-model grids: {accessed}."
        fetched = min(filter(None, (fetched, downloaded)), default=None)
    inputs.reports[CMIP6] = {**described, "credit": credit}
    inputs.source_files[CMIP6] = _unique(files)
    inputs.fetched[CMIP6] = fetched


def _glaciers(inputs: Inputs) -> None:
    """The tables of `wgms-fog`, where there are any, checked against their report and to be
    matched to these boundaries."""
    data_dir, command = inputs.data_dir, "climate-diary wgms-fog"
    if not _present(data_dir, GLACIERS, GLACIER_BALANCE, GLACIER_REPORT):
        return
    report = _report(data_dir, GLACIER_REPORT, command)
    for role, name in (("glaciers", GLACIERS), ("balance", GLACIER_BALANCE)):
        inputs.glaciers[role] = _checked(data_dir, name, report, GLACIER_REPORT, command)
    boundaries = (report.get("inputs") or {}).get(BOUNDARIES)
    if boundaries != sha256(inputs.files["boundaries"]):
        raise PublishError(f"{GLACIERS} was not matched to this {BOUNDARIES}; run `{command}`")
    inputs.reports[WGMS] = report
    inputs.source_files[WGMS] = _unique(_files_in(report.get("files")))


def find_inputs(data_dir: Path) -> Inputs:
    """Every input of the publish stage, each checked against the report of its stage, and
    the stages checked to come from one another's outputs."""
    data_dir = Path(data_dir)
    inputs = Inputs(data_dir)

    stations_report = _report(data_dir, STATIONS_REPORT, "climate-diary assign")
    for role, name in (("inventory", INVENTORY), ("boundaries", BOUNDARIES)):
        inputs.files[role] = _checked(
            data_dir, name, stations_report, STATIONS_REPORT, "climate-diary assign"
        )
    for source in STATION_SOURCES:
        _station_source(inputs, source)

    natural_earth = stations_report.get("natural_earth") or {}
    inputs.source_files["naturalearth"] = _unique(
        [
            SourceFile(name, entry.get("url"), None, None, entry.get("size"), entry["sha256"])
            for name, entry in natural_earth.items()
        ]
    )

    # The town list is a snapshot of the repository, not a stage's output
    inputs.source_files[GEONAMES] = _unique(_files_in(_town_list()["files"]))

    for path in sorted(data_dir.glob(f"*{SERIES_SUFFIX}")):
        source = path.name.removesuffix(SERIES_SUFFIX)
        report_name = f"{source}-report.json"
        report = _report(data_dir, report_name, f"climate-diary {source.replace('_', '-')}")
        inputs.series[source] = _checked(
            data_dir, path.name, report, report_name, f"climate-diary {source.replace('_', '-')}"
        )
        inputs.reports[source] = report
        inputs.source_files[source] = _unique(_files_in(report))
    for source in GRIDDED_SOURCES:
        if source in inputs.series:
            _gridded_source(inputs, source)
    if GPCC in inputs.series:
        _same_stations(inputs)
    if ERA5 in inputs.series:
        _comparison(inputs)
    _projections(inputs)
    _glaciers(inputs)
    return inputs


def data_version(inputs: Inputs, given: str | None) -> str:
    """The data version: the one given, or the date of the newest source file."""
    if given is not None:
        if not VERSION.fullmatch(given):
            raise PublishError(f"version {given!r} is not YYYY.MM.DD or YYYY.MM.DD.N")
        return given
    dates = {
        source: [f.date() for f in files]
        for source, files in inputs.source_files.items()
        if source != GEONAMES  # its files have dates, but new towns are not new climate data
    }
    undated = {"naturalearth", *inputs.fetched}  # never date the set
    missing = sorted(s for s, d in dates.items() if s not in undated and (not d or None in d))
    if missing:
        raise PublishError(
            f"no Last-Modified date for every file of {', '.join(missing)} (read from local "
            "files?); give the version with --version YYYY.MM.DD"
        )
    newest = max(date for values in dates.values() for date in values if date)
    return newest.replace("-", ".")
