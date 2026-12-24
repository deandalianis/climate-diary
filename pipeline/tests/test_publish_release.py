import json
import shutil
import subprocess
import zipfile
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path

import pytest
from publish_fixtures import write_stage_outputs

from climate_diary.__main__ import main
from climate_diary.publish.inputs import PublishError
from climate_diary.publish.release import (
    NOTES_FILE,
    RESTRICTED_NOTE,
    RESTRICTED_ZIP,
    SITE_ZIP,
    TERMS_FILE,
    notes,
    release,
)
from climate_diary.publish.run import run

VERSION = "2026.11.28"


@pytest.fixture(scope="module")
def published(tmp_path_factory: pytest.TempPathFactory) -> Path:
    stages = write_stage_outputs(tmp_path_factory.mktemp("stages") / "out")
    out = tmp_path_factory.mktemp("publish")
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(
            "climate_diary.publish.run.git_commit",
            lambda: {"commit": "a" * 40, "dirty": False},
        )
        run(stages, out, now=lambda: datetime(2026, 12, 3, tzinfo=UTC))
    return out / VERSION


class FakeGh:
    """Records gh commands; `existing` is the manifest of a release already there, if any."""

    def __init__(
        self, existing: dict | None = None, create_fails: bool = False, view_error: str = ""
    ) -> None:
        self.existing = existing
        self.create_fails = create_fails
        self.view_error = view_error
        self.commands: list[list[str]] = []

    def __call__(self, command: Sequence[str]) -> subprocess.CompletedProcess:
        command = list(command)
        self.commands.append(command)
        code, error = 0, ""
        if command[:3] == ["gh", "release", "view"]:
            if self.view_error:
                code, error = 1, self.view_error
            elif self.existing is None:
                code, error = 1, "release not found"
        elif command[:3] == ["gh", "release", "download"]:
            folder = Path(command[command.index("--dir") + 1])
            (folder / "manifest.json").write_text(json.dumps(self.existing), encoding="utf-8")
        elif command[:3] == ["gh", "release", "create"] and self.create_fails:
            code, error = 1, "HTTP 403"
        return subprocess.CompletedProcess(command, code, "", error)

    def created(self) -> list[str] | None:
        return next((c for c in self.commands if c[:3] == ["gh", "release", "create"]), None)


def manifest_sources(published: Path) -> list[dict]:
    return json.loads((published / "manifest.json").read_text("utf-8"))["sources"]


def copy_of(published: Path, tmp_path: Path) -> Path:
    return Path(shutil.copytree(published, tmp_path / VERSION))


def test_creates_the_release_with_manifest_zip_and_tables(published: Path, tmp_path: Path) -> None:
    gh = FakeGh()
    done = release(published, repo="owner/repo", runner=gh, work_dir=tmp_path)
    assert done.status == "created" and done.tag == "data-2026.11.28"
    command = gh.created()
    assert command[3] == "data-2026.11.28"
    names = [Path(arg).name for arg in command[4 : command.index("--title")]]
    assert names == [
        "manifest.json",
        SITE_ZIP,
        RESTRICTED_ZIP,
        "cckp_era5-country-decadal.csv",
        "cckp_era5-country-decadal.parquet",
        "cckp_era5-country-series.csv",
        "cckp_era5-country-series.parquet",
        "cckp_era5-country-smoothed.csv",
        "cckp_era5-country-smoothed.parquet",
        "cckp_era5-country-trends.csv",
        "cckp_era5-country-trends.parquet",
        "ghcnm-country-decadal-restricted.csv",
        "ghcnm-country-decadal-restricted.parquet",
        "ghcnm-country-decadal.csv",
        "ghcnm-country-decadal.parquet",
        "ghcnm-country-series-restricted.csv",
        "ghcnm-country-series-restricted.parquet",
        "ghcnm-country-series.csv",
        "ghcnm-country-series.parquet",
        "ghcnm-country-smoothed-restricted.csv",
        "ghcnm-country-smoothed-restricted.parquet",
        "ghcnm-country-smoothed.csv",
        "ghcnm-country-smoothed.parquet",
        "ghcnm-country-trends-restricted.csv",
        "ghcnm-country-trends-restricted.parquet",
        "ghcnm-country-trends.csv",
        "ghcnm-country-trends.parquet",
        "ghcnm-station-years-restricted.parquet",
        "ghcnm-station-years.parquet",
        "ghcnm-stations.parquet",
        "gsoy-country-decadal-restricted.csv",
        "gsoy-country-decadal-restricted.parquet",
        "gsoy-country-decadal.csv",
        "gsoy-country-decadal.parquet",
        "gsoy-country-series-restricted.csv",
        "gsoy-country-series-restricted.parquet",
        "gsoy-country-series.csv",
        "gsoy-country-series.parquet",
        "gsoy-country-smoothed-restricted.csv",
        "gsoy-country-smoothed-restricted.parquet",
        "gsoy-country-smoothed.csv",
        "gsoy-country-smoothed.parquet",
        "gsoy-country-trends-restricted.csv",
        "gsoy-country-trends-restricted.parquet",
        "gsoy-country-trends.csv",
        "gsoy-country-trends.parquet",
        "gsoy-station-years-restricted.parquet",
        "gsoy-station-years.parquet",
        "gsoy-stations.parquet",
        "noaa_gml-country-series.csv",
        "noaa_gml-country-series.parquet",
    ]
    assert command[command.index("--title") + 1] == "Data 2026.11.28"
    assert command[command.index("--repo") + 1] == "owner/repo"
    assert command[command.index("--target") + 1] == "a" * 40
    notes_file = Path(command[command.index("--notes-file") + 1])
    assert notes_file.parent == tmp_path and "--notes" not in command
    notes = notes_file.read_text("utf-8")
    assert notes == done.notes
    assert "Global Summary of the Year" in notes and "files of 2026-11-28" in notes


def test_notes_state_the_licence_of_every_asset(published: Path, tmp_path: Path) -> None:
    notes = release(published, dry_run=True, runner=FakeGh(), work_dir=tmp_path).notes
    lines = notes.splitlines()
    ecad = "ECA&D data policy"
    tables = [
        f"{source}-{stem}"
        for source in ("ghcnm", "gsoy")
        for stem in ("country-decadal", "country-series", "country-trends", "station-years")
    ]
    for asset in (RESTRICTED_ZIP, *(f"{table}-restricted.parquet" for table in tables)):
        (line,) = [line for line in lines if line.startswith(f"- `{asset}`")]
        assert ecad in line and "Not for commercial use" in line, asset
        assert "restricted values" in line, asset
    for asset in (SITE_ZIP, *(f"{table}.parquet" for table in tables), "gsoy-stations.parquet"):
        (line,) = [line for line in lines if line.startswith(f"- `{asset}`")]
        assert ecad not in line and "restricted values" not in line, asset
        assert "HadISD" not in line and "Not for commercial use" not in line, asset
    (line,) = [line for line in lines if line.startswith(f"- `{RESTRICTED_ZIP}`")]
    assert "HadISD" in line and "HISTALP" in line and "SACA&D" in line
    assert "statement of usage" in notes
    for asset in ("cckp_era5-country-decadal.parquet", "cckp_era5-country-trends.parquet"):
        (line,) = [line for line in lines if line.startswith(f"- `{asset}`")]
        assert "Creative Commons" in line and "Not for commercial use" not in line, asset
    assert "Restricted values." in notes and "`-restricted`" in notes
    assert "code is MIT" in notes
    for source in manifest_sources(published):
        if source["citation"]:
            assert source["citation"] in notes, source["id"]
    manifest = json.loads((published / "manifest.json").read_text("utf-8"))
    assert manifest["licences"]
    for licence in manifest["licences"]:
        assert licence["url"] in notes and licence["conditions"] in notes


def test_notes_name_each_station_supplier_with_its_terms(published: Path) -> None:
    text = notes(json.loads((published / "manifest.json").read_text("utf-8")))
    for source in manifest_sources(published):
        for supplier in source["suppliers"]:
            assert f"  - {supplier['name']} (" in text and supplier["terms"] in text
    assert "European Climate Assessment & Dataset (ECA&D) (flags `E`)" in text
    assert "None found; published on NOAA's statement" in text
    assert "`` ` ``" in text  # the flag that is a backtick


def test_notes_count_the_files_a_partial_run_rejected(published: Path, tmp_path: Path) -> None:
    manifest = json.loads((published / "manifest.json").read_text("utf-8"))
    assert "rejected" not in notes(manifest)
    gsoy = next(source for source in manifest["sources"] if source["id"] == "gsoy")
    rejected = {"name": "US1INHN0011.csv", "line": 2, "reason": "LATITUDE is not a number"}
    gsoy["rejected"] = {"entries": 86215, "files": [rejected]}
    assert (
        "  Archive files its run rejected, whose values are not in this set: 1 of 86215; "
        "`manifest.json` lists them (`rejected`)."
    ) in notes(manifest)
    gsoy["rejected"]["files"].append({**rejected, "name": "US1INHN0012.csv"})
    assert "not in this set: 2 of 86215;" in notes(manifest)
    # A set with a partial source is released like any other
    folder = copy_of(published, tmp_path)
    (folder / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    done = release(folder, runner=FakeGh(), work_dir=tmp_path / "w")
    assert done.status == "created" and "2 of 86215;" in done.notes


def test_a_set_whose_free_table_holds_restricted_values_is_not_released(
    published: Path, tmp_path: Path
) -> None:
    folder = copy_of(published, tmp_path)
    manifest = json.loads((folder / "manifest.json").read_text("utf-8"))
    for entry in manifest["files"]:
        if entry["path"] == "tables/gsoy-country-series.parquet":
            entry["restricted"] = ["gsoy"]
            entry["licences"] = sorted({*entry["licences"], "ecad", "ncei-synoptic"})
    (folder / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    gh = FakeGh()
    with pytest.raises(PublishError, match="not a restricted table"):
        release(folder, runner=gh, work_dir=tmp_path / "w")
    assert gh.commands == []


def test_notes_do_not_restrict_a_file_that_is_free_to_reuse(
    published: Path, tmp_path: Path
) -> None:
    manifest = json.loads((published / "manifest.json").read_text("utf-8"))
    for entry in manifest["files"]:
        if entry["path"] == "tables/gsoy-stations.parquet":
            entry.update(licences=["natural-earth"], commercial_use=True)
    (line,) = [line for line in notes(manifest).splitlines() if "`gsoy-stations.parquet`" in line]
    assert "Not for commercial use" not in line and "Natural Earth" in line


def test_a_set_without_licences_is_not_released(published: Path, tmp_path: Path) -> None:
    folder = copy_of(published, tmp_path)
    manifest = json.loads((folder / "manifest.json").read_text("utf-8"))
    del manifest["files"][0]["licences"]
    (folder / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    gh = FakeGh()
    with pytest.raises(PublishError, match="licence"):
        release(folder, runner=gh, work_dir=tmp_path / "w")
    assert gh.commands == []


def test_a_file_marked_free_despite_a_restricting_licence_is_not_released(
    published: Path, tmp_path: Path
) -> None:
    folder = copy_of(published, tmp_path)
    manifest = json.loads((folder / "manifest.json").read_text("utf-8"))
    entry = next(e for e in manifest["files"] if "ecad" in e["licences"])
    entry["commercial_use"] = True
    (folder / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    with pytest.raises(PublishError, match="commercial_use"):
        release(folder, runner=FakeGh(), work_dir=tmp_path / "w")


def test_a_file_whose_licences_leave_out_a_source_is_not_released(
    published: Path, tmp_path: Path
) -> None:
    folder = copy_of(published, tmp_path)
    manifest = json.loads((folder / "manifest.json").read_text("utf-8"))
    entry = next(e for e in manifest["files"] if e["path"] == "countries.json")
    entry.update(licences=["ncei"], commercial_use=True)  # consistent, but not its sources'
    (folder / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    with pytest.raises(PublishError, match="countries.json do not follow its sources"):
        release(folder, runner=FakeGh(), work_dir=tmp_path / "w")


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (
            lambda m: next(s for s in m["sources"] if s["id"] == "gsoy").update(
                licence="Free for any use"
            ),
            "licence of the source gsoy",
        ),
        (lambda m: m["sources"].append(dict(m["sources"][0])), "a source twice"),
        (
            lambda m: m["files"][0].update(commercial_use=int(m["files"][0]["commercial_use"])),
            "do not follow",
        ),
        (lambda m: m["files"][0].update(sources=[]), "has no source"),
    ],
)
def test_a_manifest_that_misstates_its_terms_is_not_released(
    published: Path, tmp_path: Path, change, message: str
) -> None:
    folder = copy_of(published, tmp_path)
    manifest = json.loads((folder / "manifest.json").read_text("utf-8"))
    change(manifest)
    (folder / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    with pytest.raises(PublishError, match=message):
        release(folder, runner=FakeGh(), work_dir=tmp_path / "w")


def test_a_set_published_with_older_licences_is_not_released(
    published: Path, tmp_path: Path
) -> None:
    """Such as one published before GHCN-Monthly carried all of its licences."""
    folder = copy_of(published, tmp_path)
    manifest = json.loads((folder / "manifest.json").read_text("utf-8"))
    for source in manifest["sources"]:
        if source["id"] == "ghcnm":
            source["licences"] = ["ecad", "ncei"]
    for entry in manifest["files"]:
        if "ghcnm" in entry["sources"]:
            entry["licences"] = sorted(set(entry["licences"]) - {"wmo"})
    (folder / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    with pytest.raises(PublishError, match="source ghcnm"):
        release(folder, runner=FakeGh(), work_dir=tmp_path / "w")


def test_changed_licence_terms_are_not_taken_for_the_same_release(
    published: Path, tmp_path: Path
) -> None:
    manifest = json.loads((published / "manifest.json").read_text("utf-8"))
    manifest["licences"][0]["conditions"] = "Older wording."
    with pytest.raises(PublishError, match="exists with other data"):
        release(published, runner=FakeGh(existing=manifest), work_dir=tmp_path)
    manifest = json.loads((published / "manifest.json").read_text("utf-8"))
    manifest["sources"][0]["name"] = "Older name"
    with pytest.raises(PublishError, match="exists with other data"):
        release(published, runner=FakeGh(existing=manifest), work_dir=tmp_path)


def test_site_zip_holds_every_json_file_and_repeats_byte_for_byte(
    published: Path, tmp_path: Path
) -> None:
    release(published, runner=FakeGh(), work_dir=tmp_path / "a")
    release(published, runner=FakeGh(), work_dir=tmp_path / "b")
    for name in (SITE_ZIP, RESTRICTED_ZIP):
        first, second = (tmp_path / d / name for d in "ab")
        assert first.read_bytes() == second.read_bytes()
    files = json.loads((published / "manifest.json").read_text("utf-8"))["files"]
    restricted = {e["path"] for e in files if e["restricted"] and e["path"].endswith(".json")}
    free = {e["path"] for e in files if not e["restricted"] and e["path"].endswith(".json")}
    with zipfile.ZipFile(tmp_path / "a" / SITE_ZIP) as archive:
        names = archive.namelist()
        assert names == sorted(names)
        assert set(names) == free | {"manifest.json"}
        assert "series/NON.json" in names
    with zipfile.ZipFile(tmp_path / "a" / RESTRICTED_ZIP) as archive:
        names = archive.namelist()
        assert set(names) == restricted | {TERMS_FILE} and "series/BIG.json" in names
        assert archive.read("countries.json") == (published / "countries.json").read_bytes()


def test_the_restricted_zip_carries_its_own_terms(published: Path, tmp_path: Path) -> None:
    release(published, runner=FakeGh(), work_dir=tmp_path)
    manifest = json.loads((published / "manifest.json").read_text("utf-8"))
    files = manifest["files"]
    held = [e for e in files if e["restricted"] and e["path"].endswith(".json")]
    free = [e for e in files if not e["restricted"] and e["path"].endswith(".json")]
    with zipfile.ZipFile(tmp_path / RESTRICTED_ZIP) as archive:
        text = archive.read(TERMS_FILE).decode("utf-8")
    with zipfile.ZipFile(tmp_path / SITE_ZIP) as archive:
        assert TERMS_FILE not in archive.namelist()
    assert f"Climate Diary data version {manifest['data_version']}" in text
    assert RESTRICTED_NOTE in text
    licence_of = {licence["id"]: licence for licence in manifest["licences"]}
    listed = {i for entry in held for i in entry["licences"]}
    for licence_id in sorted(listed):
        licence = licence_of[licence_id]
        assert f"- {licence['name']} ({licence['url']}): {licence['conditions']}" in text, (
            licence_id
        )
    for licence_id in sorted({i for e in free for i in e["licences"]} - listed):
        assert licence_of[licence_id]["url"] not in text, licence_id
    for source in manifest["sources"]:
        if any(source["id"] in entry["restricted"] for entry in held):
            assert f"- {source['name']}" in text, source["id"]
            if source["citation"]:
                assert source["citation"] in text, source["id"]
            for supplier in source["suppliers"]:
                assert f"  - {supplier['name']} (" in text, supplier["name"]
                assert supplier["terms"] in text, supplier["name"]


def test_dry_run_creates_nothing(published: Path, tmp_path: Path) -> None:
    gh = FakeGh()
    done = release(published, dry_run=True, runner=gh, work_dir=tmp_path)
    assert done.status == "dry run" and gh.created() is None
    assert done.command[done.command.index("--notes-file") + 1] == str(tmp_path / NOTES_FILE)
    assert (tmp_path / NOTES_FILE).read_text("utf-8") == done.notes


def test_an_existing_release_with_the_same_data_is_left_alone(
    published: Path, tmp_path: Path
) -> None:
    manifest = json.loads((published / "manifest.json").read_text("utf-8"))
    gh = FakeGh(existing={**manifest, "generated_at": "2026-12-04T00:00:00Z"})
    assert release(published, runner=gh, work_dir=tmp_path).status == "exists"
    assert gh.created() is None


def test_an_existing_release_with_other_data_asks_for_a_new_version(
    published: Path, tmp_path: Path
) -> None:
    manifest = json.loads((published / "manifest.json").read_text("utf-8"))
    manifest["files"][0]["sha256"] = "0" * 64
    with pytest.raises(PublishError, match=r"--version 2026\.11\.28\.<n>"):
        release(published, runner=FakeGh(existing=manifest), work_dir=tmp_path)


def test_a_changed_file_is_not_released(published: Path, tmp_path: Path) -> None:
    folder = copy_of(published, tmp_path)
    (folder / "countries.json").write_text("{}", encoding="utf-8")
    gh = FakeGh()
    with pytest.raises(PublishError, match="countries.json"):
        release(folder, runner=gh, work_dir=tmp_path / "work")
    assert gh.commands == []


def test_an_extra_file_is_not_released(published: Path, tmp_path: Path) -> None:
    folder = copy_of(published, tmp_path)
    (folder / "series" / "XXX.json").write_text("{}", encoding="utf-8")
    with pytest.raises(PublishError, match="not in the manifest"):
        release(folder, runner=FakeGh(), work_dir=tmp_path / "work")


def test_a_failed_upload_is_reported(published: Path, tmp_path: Path) -> None:
    with pytest.raises(PublishError, match="HTTP 403"):
        release(published, runner=FakeGh(create_fails=True), work_dir=tmp_path)


def test_cli_dry_run(published: Path, capsys: pytest.CaptureFixture[str], monkeypatch) -> None:
    monkeypatch.setattr("climate_diary.publish.release.run_command", FakeGh())
    assert main(["release", str(published), "--dry-run"]) == 0
    printed = capsys.readouterr().out
    assert "would create release data-2026.11.28" in printed
    assert SITE_ZIP in printed and "Global Summary of the Year" in printed
    shutil.rmtree(published.parent / f".{VERSION}.release")


def test_a_gh_error_is_not_taken_for_a_missing_release(published: Path, tmp_path: Path) -> None:
    gh = FakeGh(view_error="HTTP 401: Bad credentials")
    with pytest.raises(PublishError, match="Bad credentials"):
        release(published, dry_run=True, runner=gh, work_dir=tmp_path)
    assert gh.created() is None


def test_a_set_from_uncommitted_changes_is_not_released(published: Path, tmp_path: Path) -> None:
    folder = copy_of(published, tmp_path)
    manifest = json.loads((folder / "manifest.json").read_text("utf-8"))
    manifest["pipeline"]["dirty"] = True
    (folder / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    gh = FakeGh()
    assert release(folder, dry_run=True, runner=gh, work_dir=tmp_path / "w").status == "dry run"
    with pytest.raises(PublishError, match="uncommitted"):
        release(folder, runner=gh, work_dir=tmp_path / "w")
    assert gh.created() is None
