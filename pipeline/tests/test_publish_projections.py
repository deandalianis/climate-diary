"""The CMIP6 projections in the published output set (CLIMATEDIARY-59)."""

import hashlib
import json
import shutil
import subprocess
from datetime import UTC, datetime
from pathlib import Path

import polars as pl
import pytest
from jsonschema import Draft202012Validator
from publish_fixtures import cckp_anomaly, write_projections, write_stage_outputs

from climate_diary.publish.inputs import PublishError
from climate_diary.publish.release import release
from climate_diary.publish.run import run
from climate_diary.sources.cckp_cmip6.parse import PERCENTILES, PERIODS, SCENARIOS

SCHEMA_DIR = Path(__file__).parents[1] / "schema"
MOMENT = datetime(2026, 12, 3, 10, 15, tzinfo=UTC)
SCENARIO_TABLE = "cckp_cmip6-country-projections.parquet"
SCENARIO_REPORT = "cckp_cmip6-report.json"
LEVELS_TABLE = "cckp_cmip6-warming-levels.parquet"
LEVELS_REPORT = "cckp_cmip6-warming-levels-report.json"
OFFSET_SOURCES = {"BIG": "ghcnm", "NON": "cckp_era5", "SML": "gsoy"}
TABLES = [
    "tables/cckp_cmip6-country-projections.parquet",
    "tables/cckp_cmip6-country-projections-restricted.parquet",
    "tables/cckp_cmip6-warming-levels.parquet",
    "tables/cckp_cmip6-warming-levels-restricted.parquet",
]


def read(folder: Path, path: str) -> dict:
    return json.loads((folder / path).read_text("utf-8"))


def publish(stages: Path, out: Path) -> Path:
    return run(stages, out, now=lambda: MOMENT)["folder"]


def validate(folder: Path, path: str, schema: str) -> None:
    document = json.loads((SCHEMA_DIR / f"{schema}.schema.json").read_text("utf-8"))
    Draft202012Validator.check_schema(document)
    Draft202012Validator(document).validate(read(folder, path))


def listed(folder: Path) -> dict[str, dict]:
    return {entry["path"]: entry for entry in read(folder, "manifest.json")["files"]}


@pytest.fixture(scope="module")
def stages(tmp_path_factory: pytest.TempPathFactory) -> Path:
    work = tmp_path_factory.mktemp("projections")
    return write_projections(write_stage_outputs(work / "out"), work, levels=True)


@pytest.fixture(scope="module")
def published(stages: Path, tmp_path_factory: pytest.TempPathFactory) -> Path:
    return publish(stages, tmp_path_factory.mktemp("publish"))


@pytest.fixture
def copy(stages: Path, tmp_path: Path) -> Path:
    """The stage outputs, free to change."""
    return Path(shutil.copytree(stages, tmp_path / "out"))


def rewrite(stages: Path, table: str, report: str, change) -> None:
    """Change a table and record its new checksum in its report, as a stage would."""
    path = stages / table
    change(pl.read_parquet(path)).write_parquet(path)
    document = read(stages, report)
    document["outputs"][table] = hashlib.sha256(path.read_bytes()).hexdigest()
    (stages / report).write_text(json.dumps(document), "utf-8")


def test_each_country_has_every_scenario_period_and_percentile(published: Path) -> None:
    paths = sorted(p for p in listed(published) if p.startswith("projections/"))
    assert paths == [f"projections/{code}.json" for code in sorted(OFFSET_SOURCES)]
    for path in paths:
        validate(published, path, "projections")
    for code, source in OFFSET_SOURCES.items():
        document = read(published, f"projections/{code}.json")
        assert document["code"] == code
        assert document["data_version"] == "2026.11.28"
        assert document["measurement"] == "temperature.mean"
        assert document["baseline"] == [1991, 2020]
        assert document["offset"]["source"] == source
        assert document["periods"] == [{"first_year": a, "last_year": b} for a, b in PERIODS]
        assert set(document["scenarios"]) == set(SCENARIOS)
        offset = document["offset"]["value"]
        for scenario, values in document["scenarios"].items():
            assert set(values) == set(PERCENTILES)
            for percentile, series in values.items():
                expected = [
                    cckp_anomaly(code, scenario, index, percentile) + offset
                    for index in range(len(PERIODS))
                ]
                assert series == pytest.approx(expected, abs=0.011)


def test_warming_levels_are_beside_the_scenario_values(published: Path) -> None:
    document = read(published, "projections/BIG.json")
    levels = document["warming_levels"]
    assert [entry["level"] for entry in levels] == sorted(entry["level"] for entry in levels)
    assert levels[0]["level"] == 1.5
    assert levels[0]["p10"] <= levels[0]["median"] <= levels[0]["p90"]
    assert levels[0]["model_count"] == 10
    table = pl.concat([pl.read_parquet(published / path) for path in TABLES[2:]])
    median = table.filter(
        (pl.col("country") == "BIG") & (pl.col("level") == 1.5) & (pl.col("percentile") == "median")
    )
    assert median["value"].to_list() == [levels[0]["median"]]
    assert len(median["models"][0]) == 10


def test_the_tables_hold_the_rows_of_the_stages_rounded(stages: Path, published: Path) -> None:
    for name, (free, kept) in ((SCENARIO_TABLE, TABLES[:2]), (LEVELS_TABLE, TABLES[2:])):
        source = pl.read_parquet(stages / name)
        both = pl.concat([pl.read_parquet(published / free), pl.read_parquet(published / kept)])
        assert both.height == source.height
        assert both.columns == source.columns
        for column in ("value", "cckp_anomaly", "offset"):
            assert both[column].to_list() == both[column].round(2).to_list()
    metadata = pl.read_parquet_metadata(published / TABLES[0])
    assert "cc-by-4.0" in metadata["climate_diary.licences"]


def test_the_manifest_lists_the_cckp_source(stages: Path, published: Path) -> None:
    validate(published, "manifest.json", "manifest")
    manifest = read(published, "manifest.json")
    source = {s["id"]: s for s in manifest["sources"]}["cckp_cmip6"]
    report = read(stages, SCENARIO_REPORT)
    assert source["licence"] == report["licence"]
    assert source["licences"] == ["cc-by-4.0"]
    assert source["credit"].startswith(report["credit"])
    assert "per-model yearly grids" in source["credit"]
    assert source["citation"] == report["citation"]
    assert source["date"] is None
    assert source["fetched"] is None  # read from local files
    read_files = {f["sha256"] for f in source["files"]}
    assert read_files >= {f["version"]["sha256"] for f in report["files"]}
    assert read_files >= {f["sha256"] for f in read(stages, LEVELS_REPORT)["files"]}
    assert len(source["files"]) == len(PERIODS) + 20


def test_the_date_fetched_and_the_files_of_a_download_are_kept(copy: Path, tmp_path: Path) -> None:
    report = read(copy, SCENARIO_REPORT)
    report["fetched"] = "2026-12-02"
    for entry in report["files"]:
        entry["version"] |= {"url": f"https://example.org/{entry['path']}", "file": None}
    (copy / SCENARIO_REPORT).write_text(json.dumps(report), "utf-8")
    levels = read(copy, LEVELS_REPORT)
    for entry in levels["files"]:
        entry["downloaded_at"] = "2026-12-01T10:00:00+00:00"
    (copy / LEVELS_REPORT).write_text(json.dumps(levels), "utf-8")

    folder = publish(copy, tmp_path / "publish")

    manifest = read(folder, "manifest.json")
    source = {s["id"]: s for s in manifest["sources"]}["cckp_cmip6"]
    assert source["fetched"] == "2026-12-01"
    assert "accessed 2026-12-01" in source["credit"]
    assert all(f["url"].startswith("https://") for f in source["files"])
    # Fetching does not date the set: the version is still the newest source file's
    assert manifest["data_version"] == "2026.11.28"
    done = release(folder, dry_run=True, runner=_no_release, work_dir=tmp_path / "work")
    assert "fetched 2026-12-01" in done.notes
    assert {p.name for p in done.assets} >= {Path(p).name for p in TABLES}


def _no_release(command):
    return subprocess.CompletedProcess(command, 1, "", "release not found")


def test_each_projection_file_carries_the_licences_of_its_offset(published: Path) -> None:
    files = listed(published)
    for code, source in OFFSET_SOURCES.items():
        entry = files[f"projections/{code}.json"]
        assert entry["sources"] == sorted({"cckp_cmip6", source, "naturalearth"})
        assert entry["restricted"] == []
    assert files["projections/NON.json"]["commercial_use"] is True
    assert files["projections/BIG.json"]["commercial_use"] is False  # ghcnm-unchecked
    for path in TABLES[::2]:
        assert files[path]["sources"] == sorted(
            {"cckp_cmip6", "naturalearth", *OFFSET_SOURCES.values()}
        )
        assert files[path]["restricted"] == []


def test_an_offset_from_a_restricted_series_restricts_the_projections(tmp_path: Path) -> None:
    stages = write_stage_outputs(tmp_path / "out", restricted_big=True)
    write_projections(stages, tmp_path, levels=True)

    folder = publish(stages, tmp_path / "publish")

    files = listed(folder)
    assert files["projections/BIG.json"]["restricted"] == ["ghcnm"]
    assert "ecad" in files["projections/BIG.json"]["licences"]
    assert files["projections/BIG.json"]["commercial_use"] is False
    assert files["projections/SML.json"]["restricted"] == []
    for free, kept in (TABLES[:2], TABLES[2:]):
        assert set(pl.read_parquet(folder / free)["country"]) == {"NON", "SML"}
        assert set(pl.read_parquet(folder / kept)["country"]) == {"BIG"}
        assert files[kept]["restricted"] == ["ghcnm"]
        assert files[free]["restricted"] == []


def test_a_release_without_projections_still_publishes(tmp_path: Path) -> None:
    folder = publish(write_stage_outputs(tmp_path / "out"), tmp_path / "publish")

    assert not [path for path in listed(folder) if "cckp_cmip6" in path or "projections" in path]
    manifest = read(folder, "manifest.json")
    assert "cckp_cmip6" not in {s["id"] for s in manifest["sources"]}


def test_scenario_values_publish_without_warming_levels(tmp_path: Path) -> None:
    stages = write_projections(write_stage_outputs(tmp_path / "out"), tmp_path)

    folder = publish(stages, tmp_path / "publish")

    assert "warming_levels" not in read(folder, "projections/BIG.json")
    validate(folder, "projections/BIG.json", "projections")
    assert [p for p in TABLES if p in listed(folder)] == TABLES[:2]
    source = {s["id"]: s for s in read(folder, "manifest.json")["sources"]}["cckp_cmip6"]
    assert source["credit"] == read(stages, SCENARIO_REPORT)["credit"]


@pytest.mark.parametrize(
    ("name", "command"),
    [
        (SCENARIO_TABLE, "cckp-cmip6"),
        (SCENARIO_REPORT, "cckp-cmip6"),
        (LEVELS_TABLE, "cckp-cmip6-levels"),
        (LEVELS_REPORT, "cckp-cmip6-levels"),
    ],
)
@pytest.mark.parametrize("how", ["missing", "changed"])
def test_a_table_that_does_not_match_its_report_is_refused(
    copy: Path, tmp_path: Path, name: str, command: str, how: str
) -> None:
    if how == "missing":
        (copy / name).unlink()
    elif name.endswith(".parquet"):
        pl.read_parquet(copy / name).head(3).write_parquet(copy / name)
    else:
        report = read(copy, name)
        report["outputs"] = {key: "0" * 64 for key in report["outputs"]}
        (copy / name).write_text(json.dumps(report), "utf-8")
    with pytest.raises(PublishError, match=f"climate-diary {command}`"):
        run(copy, tmp_path / "publish")
    assert not (tmp_path / "publish" / "2026.11.28").exists()


def test_warming_levels_without_scenario_values_are_refused(copy: Path, tmp_path: Path) -> None:
    (copy / SCENARIO_TABLE).unlink()
    (copy / SCENARIO_REPORT).unlink()
    with pytest.raises(PublishError, match="climate-diary cckp-cmip6`"):
        run(copy, tmp_path / "publish")


@pytest.mark.parametrize(
    "name",
    [
        "ghcnm-country-yearly.parquet",
        "gsoy-country-yearly.parquet",
        "cckp_era5-country-yearly.parquet",
    ],
)
def test_projections_of_other_yearly_tables_are_refused(
    copy: Path, tmp_path: Path, name: str
) -> None:
    report = read(copy, SCENARIO_REPORT)
    report["inputs"][name] = "0" * 64
    (copy / SCENARIO_REPORT).write_text(json.dumps(report), "utf-8")
    with pytest.raises(PublishError, match=name):
        run(copy, tmp_path / "publish")


@pytest.mark.parametrize("name", [SCENARIO_TABLE, "boundaries.geojson"])
def test_warming_levels_of_other_inputs_are_refused(copy: Path, tmp_path: Path, name: str) -> None:
    report = read(copy, LEVELS_REPORT)
    report["inputs"][name] = "0" * 64
    (copy / LEVELS_REPORT).write_text(json.dumps(report), "utf-8")
    with pytest.raises(PublishError, match="climate-diary cckp-cmip6-levels`"):
        run(copy, tmp_path / "publish")


def test_warming_levels_of_fewer_scenarios_are_refused(copy: Path, tmp_path: Path) -> None:
    report = read(copy, LEVELS_REPORT)
    report["method"]["scenarios"] = ["ssp245"]
    (copy / LEVELS_REPORT).write_text(json.dumps(report), "utf-8")
    with pytest.raises(PublishError, match="without ssp126"):
        run(copy, tmp_path / "publish")


def test_a_country_without_every_value_is_refused(tmp_path: Path) -> None:
    stages = write_projections(write_stage_outputs(tmp_path / "out"), tmp_path)
    rewrite(stages, SCENARIO_TABLE, SCENARIO_REPORT, lambda t: t.slice(1))
    with pytest.raises(PublishError, match="BIG"):
        run(stages, tmp_path / "publish")


def test_warming_levels_with_another_offset_are_refused(copy: Path, tmp_path: Path) -> None:
    rewrite(
        copy, LEVELS_TABLE, LEVELS_REPORT, lambda t: t.with_columns(offset=pl.col("offset") + 1)
    )
    with pytest.raises(PublishError, match="offset"):
        run(copy, tmp_path / "publish")


def test_two_runs_give_identical_bytes(stages: Path, published: Path, tmp_path: Path) -> None:
    again = publish(stages, tmp_path / "publish")
    for path in [*TABLES, "projections/BIG.json"]:
        assert (again / path).read_bytes() == (published / path).read_bytes()
