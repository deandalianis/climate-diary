import hashlib
import json
import shutil
from pathlib import Path

import polars as pl
import pytest
from shapely.geometry import box

from climate_diary.__main__ import main
from climate_diary.assign.boundaries import Country, write_boundaries
from climate_diary.sources.download import CachedFile, DownloadError
from climate_diary.sources.gcb_fossil_co2 import CREDIT, PER_PERSON, RECORD_URL, TOTAL
from climate_diary.sources.gcb_fossil_co2 import run as gcb_run
from climate_diary.sources.gcb_fossil_co2.parse import (
    EMISSIONS_HEADER,
    FileError,
    parse_emissions,
    parse_population,
    parse_record,
)
from climate_diary.sources.gcb_fossil_co2.run import RunFailed, run

FIXTURES = Path(__file__).parent / "fixtures" / "gcb_fossil_co2"
EMISSIONS = "GCB2026v11_MtCO2_flat.csv"
POPULATION = "GCB2026v11_population_flat.csv"
HEADER = ",".join(f'"{name}"' for name in EMISSIONS_HEADER) + "\n"
SERIES = "gcb_fossil_co2-country-series.parquet"


def fixture(name: str) -> bytes:
    return (FIXTURES / name).read_bytes()


def row(name: str, code: str, year: int | str, total: str, per_person: str = "") -> str:
    return f'"{name}","{code}",1,{year},{total},,,,,,,{per_person}\n'


@pytest.fixture
def files(tmp_path: Path) -> Path:
    """A folder holding copies of the fixtures, which a test may change."""
    folder = tmp_path / "files"
    shutil.copytree(FIXTURES, folder, ignore=shutil.ignore_patterns("*.md"))
    return folder


@pytest.fixture
def data_dir(tmp_path: Path) -> Path:
    """The outputs of `assign`: five countries, one of them (Guam) not in the fixtures."""
    folder = tmp_path / "out"
    folder.mkdir()
    countries = [
        Country(code, None, name, None, box(i * 10, 0, i * 10 + 5, 5))
        for i, (code, name) in enumerate(
            {
                "ATA": "Antarctica",
                "CIV": "Ivory Coast",
                "GRC": "Greece",
                "GUM": "Guam",
                "NLD": "Netherlands",
            }.items()
        )
    ]
    path = write_boundaries(countries, folder / "boundaries.geojson")
    report = {"outputs": {path.name: hashlib.sha256(path.read_bytes()).hexdigest()}}
    (folder / "stations-report.json").write_text(json.dumps(report), encoding="utf-8")
    return folder


def replace(files: Path, name: str, data: bytes) -> None:
    """Puts other bytes in a file and its MD5 in the record, as a new edition would."""
    (files / name).write_bytes(data)
    record = json.loads((files / "record.json").read_text("utf-8"))
    for file in record["files"]:
        if file["key"] == name:
            file["checksum"] = f"md5:{hashlib.md5(data).hexdigest()}"
    (files / "record.json").write_text(json.dumps(record), encoding="utf-8")


def test_reads_the_real_record() -> None:
    edition = parse_record(fixture("record.json"))
    assert edition.version == "2026v11"
    assert edition.emissions.name == EMISSIONS
    assert edition.population.name == POPULATION
    assert edition.citation() == (
        "Andrew, R. M. & Peters, G. P. (2026). The Global Carbon Project's fossil CO2 emissions "
        "dataset (2026v11) [Data set]. Zenodo. doi:10.5281/zenodo.23667912"
    )


def _change(record: dict, name: str) -> None:
    metadata, files = record["metadata"], record["files"]
    match name:
        case "licence":
            metadata["license"]["id"] = "cc-by-nc-4.0"
        case "no licence":
            del metadata["license"]
        case "edition":
            metadata["version"] = "2027v1"
        case "no file":
            record["files"] = [file for file in files if file["key"] != EMISSIONS]
        case "two files":
            files.append({**files[0], "key": "GCB2026v12_MtCO2_flat.csv"})
        case "checksum":
            for file in files:
                file["checksum"] = "sha1:1"


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ("licence", "cc-by-nc-4.0"),
        ("no licence", "layout"),
        ("edition", "not of the edition 2027v1"),
        ("no file", "0 emissions files"),
        ("two files", "2 emissions files"),
        ("checksum", "MD5"),
    ],
)
def test_refuses_a_record_that_does_not_fit(change: str, message: str) -> None:
    record = json.loads(fixture("record.json"))
    _change(record, change)
    with pytest.raises(FileError, match=message):
        parse_record(json.dumps(record).encode())


def test_refuses_a_record_that_is_not_json() -> None:
    with pytest.raises(FileError, match="layout"):
        parse_record(b"<html></html>")


def test_parses_the_real_files() -> None:
    entities = {entity.name: entity for entity in parse_emissions(fixture(EMISSIONS))}
    assert entities["Greece"].values[2025] == 53.84358
    assert entities["Greece"].per_person[2025] == 5.417489
    assert entities["Côte d'Ivoire"].code == "CIV"
    assert entities["Ryukyu Islands"].code is None
    assert 1750 not in entities["Greece"].values  # blank: a year without data, not a 0
    # A total of 0 beside blank fuels is the source's filling, not a measured 0
    assert max(entities["Antarctica"].values) == 2007
    assert min(entities["Kosovo"].values) == 2000
    people = {entity.code: entity for entity in parse_population(fixture(POPULATION))}
    assert people["GRC"].values[2025] == 9938844
    assert "ATA" not in people


def test_crlf_line_endings_are_read() -> None:
    data = fixture(EMISSIONS)
    assert parse_emissions(data.replace(b"\n", b"\r\n")) == parse_emissions(data)


@pytest.mark.parametrize(
    ("text", "message"),
    [
        ("", "no newline"),
        ("<html>\n", "header"),
        (HEADER, "no data"),
        (HEADER + row("A", "AAA", 1950, ""), "no data"),
        (HEADER + '"A","AAA",1,1950,1\n', "line 2: expected 12 fields"),
        (HEADER + row("A", "AAA", "50", "1"), "line 2: year"),
        (HEADER + row("A", "AAA", 1950, "-1"), "line 2: Total"),
        (HEADER + row("A", "AAA", 1950, "nan"), "line 2: Total"),
        (HEADER + row("A", "AAA", 1950, "9999999"), "line 2: Total"),
        (HEADER + row("A", "AAA", 1950, "1", "x"), "line 2: Per Capita"),
        (HEADER + row("A", "AA", 1950, "1"), "three-letter"),
        (HEADER + row("A", "AAA", 1950, "1") * 2, "line 3: year 1950 does not follow"),
        (HEADER + row("A", "AAA", 1950, "1") + row("A", "AAA", 1952, "1"), "line 3: year 1952"),
        (HEADER + row("A", "AAA", 1950, "1") + row("B", "AAA", 1950, "1"), "line 3: B appears"),
        (
            HEADER + row("A", "", 1950, "1") + row("B", "", 1950, "1") + row("A", "", 1951, "1"),
            "line 4: A appears twice",
        ),
        (HEADER + row("A", "AAA", 1950, "1").rstrip("\n"), "cut off"),
        (HEADER + '"A,"AAA"\n', "line"),
    ],
)
def test_rejects_what_does_not_fit(text: str, message: str) -> None:
    with pytest.raises(FileError, match=message):
        parse_emissions(text.encode())


@pytest.mark.parametrize(
    ("parts", "expected"),
    [
        ("0,,,,0,0,,", {}),
        ("0,,,,,0,,0", {}),
        ("0,0,,,,,,", {1900: 0.0}),
        ("0,,0,,0,0,,", {1900: 0.0}),
        ("1.5,,,,1.5,,,", {1900: 1.5}),
    ],
)
def test_a_total_of_0_counts_only_beside_a_fuel(parts: str, expected: dict) -> None:
    text = HEADER + f'"Greece","GRC",300,1900,{parts}\n"Greece","GRC",300,1901,2,2,,,,,,\n'
    (greece,) = parse_emissions(text.encode())
    assert greece.values == {**expected, 1901: 2.0}


def test_run_writes_totals_and_values_per_person(files: Path, data_dir: Path) -> None:
    report = run(data_dir=data_dir, files_dir=files)
    table = pl.read_parquet(data_dir / SERIES)
    assert set(table["country"]) == {"ATA", "CIV", "GRC", "NLD"}

    def values(code: str, measurement: str) -> dict[int, float]:
        rows = table.filter((pl.col("country") == code) & (pl.col("measurement") == measurement))
        return dict(rows.select("year", "value").iter_rows())

    assert values("GRC", TOTAL)[2025] == 53.84358
    assert values("GRC", PER_PERSON)[2025] == pytest.approx(53.84358e6 / 9938844)
    units = dict(table.select("measurement", "unit").unique().iter_rows())
    assert units == {TOTAL: "million tonnes", PER_PERSON: "tonnes per person"}
    # The source's own column is wrong for the Netherlands before 1950, so none starts sooner
    assert min(values("NLD", TOTAL)) < 1900
    assert min(values("NLD", PER_PERSON)) == 1950
    assert values("ATA", TOTAL) and not values("ATA", PER_PERSON)

    assert report == json.loads((data_dir / "gcb_fossil_co2-report.json").read_text("utf-8"))
    assert report["credit"] == CREDIT
    assert report["edition"]["version"] == "2026v11"
    assert report["years"]["last"] == 2025
    assert [file["file"] for file in report["files"]] == [EMISSIONS, POPULATION]


def test_run_reports_the_countries_without_a_match(files: Path, data_dir: Path) -> None:
    report = run(data_dir=data_dir, files_dir=files)
    unmatched = {entry["name"]: entry for entry in report["not_in_boundaries"]}
    assert set(unmatched) == {"Kosovo", "Ryukyu Islands", "Global"}
    assert unmatched["Kosovo"] == {
        "name": "Kosovo",
        "code": "KSV",
        "years": {"first": 2000, "last": 2025},
    }
    assert unmatched["Ryukyu Islands"]["code"] is None
    assert report["without_emissions"] == [{"code": "GUM", "name": "Guam"}]
    assert report["without_population"] == ["ATA"]


def test_a_column_that_disagrees_with_the_population_stops_the_run(
    files: Path, data_dir: Path
) -> None:
    text = fixture(EMISSIONS).decode()
    replace(files, EMISSIONS, text.replace(",5.417489\n", ",5417.489\n").encode())
    with pytest.raises(RunFailed, match="Greece 2025"):
        run(data_dir=data_dir, files_dir=files)
    assert not (data_dir / SERIES).exists()


def test_a_file_with_another_md5_is_refused(files: Path, data_dir: Path) -> None:
    (files / EMISSIONS).write_bytes(fixture(EMISSIONS) + b"\n")
    with pytest.raises(RunFailed, match="MD5"):
        run(data_dir=data_dir, files_dir=files)


def test_one_bad_file_keeps_the_old_outputs(files: Path, data_dir: Path) -> None:
    run(data_dir=data_dir, files_dir=files)
    before = {path.name: path.read_bytes() for path in data_dir.iterdir()}
    replace(files, POPULATION, b"moved\n")
    with pytest.raises(RunFailed, match=f"{POPULATION}: line 1"):
        run(data_dir=data_dir, files_dir=files)
    assert {path.name: path.read_bytes() for path in data_dir.iterdir()} == before


def test_boundaries_of_another_assign_run_are_refused(files: Path, data_dir: Path) -> None:
    (data_dir / "boundaries.geojson").write_text("{}", encoding="utf-8")
    with pytest.raises(RunFailed, match="run `assign` again"):
        run(data_dir=data_dir, files_dir=files)
    (data_dir / "stations-report.json").unlink()
    with pytest.raises(RunFailed, match="climate-diary assign"):
        run(data_dir=data_dir, files_dir=files)


@pytest.fixture
def zenodo(files: Path, monkeypatch: pytest.MonkeyPatch) -> list[str]:
    """Zenodo as the adapter sees it: the record and the files of `files`, with no ETag or
    Last-Modified. Returns the URLs asked for."""
    asked: list[str] = []

    def fetch(url: str, cache_dir: Path, name: str, **options: object) -> CachedFile:
        asked.append(url)
        assert options["allow_chunked"] is True  # Zenodo sends some answers without a length
        assert options["conditional"] is False
        if url == RECORD_URL:
            data = (files / "record.json").read_bytes()
        else:
            data = (files / url.rsplit("/", 1)[1].removesuffix("?download=1")).read_bytes()
        cache_dir.mkdir(exist_ok=True)
        (cache_dir / name).write_bytes(data)
        info = CachedFile(
            path=cache_dir / name,
            url=url,
            etag=None,
            last_modified=None,
            size=len(data),
            sha256=hashlib.sha256(data).hexdigest(),
            downloaded_at="2026-12-24T00:00:00+00:00",
            changed=True,
        )
        (cache_dir / f"{name}.json").write_text(json.dumps(info.metadata()), encoding="utf-8")
        return info

    monkeypatch.setattr(gcb_run, "fetch_file", fetch)
    return asked


def test_downloads_only_a_file_the_record_says_changed(
    files: Path, data_dir: Path, tmp_path: Path, zenodo: list[str]
) -> None:
    cache = tmp_path / "cache"
    base = "https://zenodo.org/records/23667912/files/"
    report = run(data_dir=data_dir, cache_dir=cache)
    assert zenodo == [
        RECORD_URL,
        f"{base}{EMISSIONS}?download=1",
        f"{base}{POPULATION}?download=1",
    ]
    # Zenodo dates no file, so the record does
    assert {f["last_modified"] for f in report["files"]} == {"Mon, 26 Oct 2026 14:12:43 GMT"}
    assert all(f["changed"] for f in report["files"])

    zenodo.clear()
    again = run(data_dir=data_dir, cache_dir=cache)
    assert zenodo == [RECORD_URL]
    assert not any(f["changed"] for f in again["files"])

    zenodo.clear()
    replace(files, POPULATION, fixture(POPULATION).replace(b"\n", b"\r\n"))
    run(data_dir=data_dir, cache_dir=cache)
    assert zenodo == [RECORD_URL, f"{base}{POPULATION}?download=1"]

    zenodo.clear()
    run(data_dir=data_dir, cache_dir=cache, offline=True)
    assert zenodo == []


def test_a_bad_download_is_refused_and_replaced_by_the_next_run(
    files: Path, data_dir: Path, tmp_path: Path, zenodo: list[str]
) -> None:
    cache = tmp_path / "cache"
    run(data_dir=data_dir, cache_dir=cache)
    before = {path.name: path.read_bytes() for path in data_dir.iterdir()}
    (cache / "gcb_fossil_co2-emissions.csv").unlink()
    (files / EMISSIONS).write_bytes(fixture(EMISSIONS)[:-100])
    with pytest.raises(RunFailed, match="MD5"):
        run(data_dir=data_dir, cache_dir=cache)
    assert {path.name: path.read_bytes() for path in data_dir.iterdir()} == before

    zenodo.clear()
    (files / EMISSIONS).write_bytes(fixture(EMISSIONS))
    report = run(data_dir=data_dir, cache_dir=cache)
    assert len(zenodo) == 2  # the record and the emissions, not the good population file
    assert [f["changed"] for f in report["files"]] == [True, False]


def test_offline_needs_the_files_of_the_cached_record(
    data_dir: Path, tmp_path: Path, zenodo: list[str]
) -> None:
    cache = tmp_path / "cache"
    with pytest.raises(DownloadError):
        run(data_dir=data_dir, cache_dir=cache, offline=True)
    run(data_dir=data_dir, cache_dir=cache)
    (cache / "gcb_fossil_co2-emissions.csv").unlink()
    with pytest.raises(DownloadError, match=EMISSIONS):
        run(data_dir=data_dir, cache_dir=cache, offline=True)


def test_command_writes_the_series_and_names_what_is_left_out(
    files: Path, data_dir: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    arguments = ["gcb-fossil-co2", "--files", str(files), "--data-dir", str(data_dir)]
    assert main(arguments) == 0
    printed = capsys.readouterr().out
    assert "2026v11: 4 countries" in printed
    assert "Kosovo" in printed and "Guam" in printed
    (files / EMISSIONS).unlink()
    assert main(arguments) == 1
    assert "FAILED" in capsys.readouterr().err
