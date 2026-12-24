"""The checks of the scheduled refresh: `check-sources` and `check-drop`."""

import json
from pathlib import Path

import pytest

from climate_diary.__main__ import EXIT_FAILED, EXIT_UNCHANGED, main
from climate_diary.refresh import CHECKED_SOURCES, drop_problems, summary


def _file(name: str, sha: str) -> dict:
    return {"file": name, "url": f"https://example.org/{name}", "sha256": sha}


def _reports(folder: Path, checksums: dict[str, list[str]]) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    for source, shas in checksums.items():
        files = [_file(f"{source}-{i}", sha) for i, sha in enumerate(shas)]
        if source in ("gsoy", "ghcnm"):
            # Station sources: the archive section, beside outputs that name checksums too.
            report = {"archive": files[0], "outputs": {"x.parquet": "f" * 64}}
        else:
            report = {"series": {"files": files}, "outputs": {"y.parquet": "e" * 64}}
        (folder / f"{source}-report.json").write_text(json.dumps(report), "utf-8")


def _manifest(path: Path, checksums: dict[str, list[str]]) -> Path:
    sources = [
        {"id": source, "files": [{"name": "n", "sha256": sha} for sha in shas]}
        for source, shas in checksums.items()
    ]
    # Sources the check does not read are left alone.
    sources.append({"id": "cckp_era5", "files": [{"name": "era5", "sha256": "9" * 64}]})
    path.write_text(json.dumps({"sources": sources}), "utf-8")
    return path


LIVE = {
    "gsoy": ["a" * 64],
    "ghcnm": ["b" * 64],
    "noaa_gml": ["c" * 64, "d" * 64],
    "nsidc_sea_ice": ["1" * 64],
}


def test_check_sources_ends_the_run_when_nothing_changed(tmp_path: Path) -> None:
    _reports(tmp_path / "out", LIVE)
    manifest = _manifest(tmp_path / "manifest.json", LIVE)
    args = ["check-sources", "--data-dir", str(tmp_path / "out"), "--previous", str(manifest)]
    assert main(args) == EXIT_UNCHANGED


@pytest.mark.parametrize("source", CHECKED_SOURCES)
def test_check_sources_finds_a_changed_source(tmp_path: Path, source: str) -> None:
    now = {**LIVE, source: ["0" * 64] + LIVE[source][1:]}
    _reports(tmp_path / "out", now)
    manifest = _manifest(tmp_path / "manifest.json", LIVE)
    args = ["check-sources", "--data-dir", str(tmp_path / "out"), "--previous", str(manifest)]
    assert main(args) == 0


def test_check_sources_counts_a_source_new_to_the_release_as_changed(tmp_path: Path) -> None:
    _reports(tmp_path / "out", LIVE)
    manifest = _manifest(tmp_path / "manifest.json", {**LIVE, "nsidc_sea_ice": []})
    data = json.loads(manifest.read_text("utf-8"))
    data["sources"] = [s for s in data["sources"] if s["id"] != "nsidc_sea_ice"]
    manifest.write_text(json.dumps(data), "utf-8")
    args = ["check-sources", "--data-dir", str(tmp_path / "out"), "--previous", str(manifest)]
    assert main(args) == 0


def test_check_sources_fails_without_a_run_report(tmp_path: Path) -> None:
    _reports(tmp_path / "out", {k: v for k, v in LIVE.items() if k != "ghcnm"})
    manifest = _manifest(tmp_path / "manifest.json", LIVE)
    args = ["check-sources", "--data-dir", str(tmp_path / "out"), "--previous", str(manifest)]
    assert main(args) == EXIT_FAILED


def _set(folder: Path, countries: dict, *, sources=("gsoy", "ghcnm"), files=None) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "countries.json").write_text(json.dumps(countries), "utf-8")
    paths = (
        files if files is not None else ["countries.json", *(f"series/{c}.json" for c in countries)]
    )
    manifest = {
        "sources": [{"id": source, "files": []} for source in sources],
        "files": [{"path": path} for path in paths],
    }
    (folder / "manifest.json").write_text(json.dumps(manifest), "utf-8")
    return folder


def _countries(n: int, *, stations: int = 10, last_year: int = 2025, drop_last: int = 0) -> dict:
    """`n` countries with a shown mean temperature series; the last `drop_last` of them end
    a year earlier. A region with CO2 and a country without data are always there."""
    countries: dict = {
        f"C{i:02d}": {
            "stations": stations,
            "measurements": {
                "temperature.mean": {
                    "status": "shown",
                    "last_year": last_year - (1 if i >= n - drop_last else 0),
                },
                "precipitation.total": {"status": "not_enough_data", "last_year": None},
            },
        }
        for i in range(n)
    }
    countries["WLD"] = {
        "stations": 0,
        "measurements": {"co2.global": {"status": "shown", "last_year": last_year}},
    }
    countries["ZZZ"] = {"stations": 0, "measurements": {}}
    return countries


def test_check_drop_passes_a_set_like_the_live_one(tmp_path: Path) -> None:
    old = _set(tmp_path / "old", _countries(100))
    new = _set(tmp_path / "new", _countries(97, stations=10))
    assert main(["check-drop", str(new), "--previous", str(old)]) == 0


def test_check_drop_passes_the_first_set_with_a_new_source(tmp_path: Path) -> None:
    old = _set(tmp_path / "old", _countries(100))
    countries = _countries(100)
    for country in countries.values():
        country["measurements"]["co2.emissions.fossil"] = {"status": "shown", "last_year": 2025}
    new = _set(tmp_path / "new", countries, sources=("gsoy", "ghcnm", "gcb_fossil_co2"))
    assert main(["check-drop", str(new), "--previous", str(old)]) == 0


def test_check_drop_refuses_fewer_shown_series(tmp_path: Path) -> None:
    old = _set(tmp_path / "old", _countries(100))
    new = _set(tmp_path / "new", _countries(90))
    problems = drop_problems(new, old)
    assert any("temperature.mean: shown series dropped from 100 to 90" in p for p in problems)
    assert main(["check-drop", str(new), "--previous", str(old)]) == EXIT_FAILED
    # A wider tolerance lets it through.
    assert main(["check-drop", str(new), "--previous", str(old), "--tolerance", "0.2"]) == 0


def test_check_drop_refuses_fewer_stations(tmp_path: Path) -> None:
    old = _set(tmp_path / "old", _countries(100, stations=10))
    new = _set(tmp_path / "new", _countries(100, stations=9))
    assert drop_problems(new, old) == ["stations dropped from 1000 to 900"]


def test_check_drop_refuses_series_that_end_earlier(tmp_path: Path) -> None:
    old = _set(tmp_path / "old", _countries(100))
    assert drop_problems(_set(tmp_path / "a", _countries(100, drop_last=5)), old) == []
    problems = drop_problems(_set(tmp_path / "b", _countries(100, drop_last=6)), old)
    assert len(problems) == 1 and "moved back in 6 of 100 series" in problems[0]


def test_check_drop_refuses_a_single_series_that_ends_earlier(tmp_path: Path) -> None:
    old = _set(tmp_path / "old", _countries(10))
    countries = _countries(10)
    countries["WLD"]["measurements"]["co2.global"]["last_year"] = 2024
    problems = drop_problems(_set(tmp_path / "new", countries), old)
    assert problems == ["co2.global: the last year moved back in 1 of 1 series (WLD)"]


def test_check_drop_refuses_a_measurement_that_is_gone(tmp_path: Path) -> None:
    old = _set(tmp_path / "old", _countries(10))
    countries = _countries(10)
    countries["WLD"]["measurements"] = {}
    problems = drop_problems(_set(tmp_path / "new", countries), old)
    assert problems == ["co2.global: shown series dropped from 1 to 0"]


def test_check_drop_refuses_a_source_that_is_gone(tmp_path: Path) -> None:
    old = _set(tmp_path / "old", _countries(10), sources=("gsoy", "cckp_cmip6"))
    new = _set(tmp_path / "new", _countries(10), sources=("gsoy", "noaa_gml"))
    assert drop_problems(new, old) == ["the source cckp_cmip6 is gone"]


def test_check_drop_refuses_files_that_are_gone(tmp_path: Path) -> None:
    paths = [f"series/C{i:02d}.json" for i in range(40)]
    old = _set(tmp_path / "old", _countries(10), files=paths)
    assert drop_problems(_set(tmp_path / "a", _countries(10), files=paths[2:]), old) == []
    problems = drop_problems(_set(tmp_path / "b", _countries(10), files=paths[3:]), old)
    assert problems == [
        "3 of 40 files are gone (series/C00.json, series/C01.json, series/C02.json)"
    ]


def test_check_drop_names_the_countries_whose_towns_lost_their_stations(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    """Records end, so this stops nothing (docs/design/lifetime.md, "How many towns")."""
    same = [f"series/{i}.json" for i in range(100)]
    new = _set(tmp_path / "new", _countries(3), files=[*same, "towns/DEU.json"])
    old = _set(tmp_path / "old", _countries(3), files=[*same, "towns/DEU.json", "towns/GRC.json"])
    assert main(["check-drop", str(new), "--previous", str(old)]) == 0
    printed = capsys.readouterr().out
    assert "countries with towns that have a station: 2 -> 1" in printed
    assert "no town has a station any more in GRC" in printed


def test_check_drop_fails_without_countries(tmp_path: Path) -> None:
    old = _set(tmp_path / "old", _countries(10))
    (tmp_path / "new").mkdir()
    assert main(["check-drop", str(tmp_path / "new"), "--previous", str(old)]) == EXIT_FAILED


def _with_glaciers(folder: Path, counts: list[int]) -> Path:
    (folder / "glaciers").mkdir()
    for i, count in enumerate(counts):
        document = {"glaciers": [{"id": n} for n in range(count)]}
        (folder / "glaciers" / f"C{i}.json").write_text(json.dumps(document), "utf-8")
    return folder


def test_check_drop_refuses_fewer_glaciers(tmp_path: Path) -> None:
    old = _with_glaciers(_set(tmp_path / "old", _countries(10)), [60, 40])
    fewer = _with_glaciers(_set(tmp_path / "fewer", _countries(10)), [60, 34])
    assert drop_problems(fewer, old) == ["glaciers dropped from 100 to 94"]
    enough = _with_glaciers(_set(tmp_path / "enough", _countries(10)), [60, 35])
    assert drop_problems(enough, old) == []
    none = _set(tmp_path / "none", _countries(10))
    assert drop_problems(none, old) == ["glaciers dropped from 100 to 0"]
    assert drop_problems(old, none) == []  # the first set with glaciers
    assert summary(enough, old)[-1] == "glaciers: 100 -> 95"
    assert not any("glaciers" in line for line in summary(none, none))
