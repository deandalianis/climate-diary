import hashlib
import json
from pathlib import Path

import polars as pl
import pytest
from shapely.geometry import box

import climate_diary.assign.run as assign_run
from climate_diary.__main__ import main
from climate_diary.assign.boundaries import BuildError, Country, read_boundaries
from climate_diary.assign.naturalearth import DownloadError
from climate_diary.sources.gsoy.countries import _extra

# Two squares with GSOY's FIPS codes, and somewhere for every ISO code fips.json names.
COUNTRIES = [
    Country("ESP", "ES", "Spain", "SP", box(-5, 38, 0, 42)),
    Country("FRA", "FR", "France", "FR", box(0, 42, 5, 48)),
    *[
        Country(iso3, iso3[:2], iso3, None, box(100 + i, 0, 100.5 + i, 0.5))
        for i, iso3 in enumerate(sorted(set(_extra().values())))
    ],
]


def write_gsoy_tables(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    pl.DataFrame(
        {
            "source": ["gsoy"] * 3,
            "station": ["SP000008416", "FR000007150", "SPXXXXXXXXX"],
            "name": ["VALENCIA, SP", "PARIS, FR", "SOMEWHERE, SP"],
            "latitude": [39.5, 45.0, None],
            "longitude": [0.3664, 2.0, None],
            "elevation": [11.0, None, None],
        }
    ).write_parquet(out / "gsoy-stations.parquet")
    pl.DataFrame(
        {"station": ["SP000008416", "SP000008416", "FR000007150"], "year": [1938, 2026, 1900]},
        schema={"station": pl.String, "year": pl.Int16},
    ).write_parquet(out / "gsoy-observations.parquet")
    write_gsoy_report(out)


def write_gsoy_report(out: Path) -> None:
    outputs = {
        name: hashlib.sha256((out / name).read_bytes()).hexdigest()
        for name in ("gsoy-stations.parquet", "gsoy-observations.parquet")
    }
    report = {"status": "complete", "outputs": outputs}
    (out / "gsoy-report.json").write_text(json.dumps(report), encoding="utf-8")


@pytest.fixture
def out(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setattr(
        assign_run,
        "load_countries",
        lambda cache_dir, offline=False: (
            COUNTRIES,
            [{"feature": "X", "owner": None, "km2": 1}],
            {},
        ),
    )
    out = tmp_path / "out"
    write_gsoy_tables(out)
    return out


def test_run_writes_the_inventory_boundaries_and_report(out: Path, tmp_path: Path) -> None:
    report = assign_run.run(out_dir=out, cache_dir=tmp_path / "cache")

    inventory = pl.read_parquet(out / "stations.parquet")
    assert inventory.columns == list(assign_run.INVENTORY_COLUMNS)
    assert inventory.select("station", "first_year", "last_year", "country_iso3").rows() == [
        ("FR000007150", 1900, 1900, "FRA"),
        ("SP000008416", 1938, 2026, "ESP"),
        ("SPXXXXXXXXX", None, None, None),
    ]
    valencia = inventory.row(1, named=True)
    assert (valencia["longitude"], valencia["coordinates_corrected"]) == (-0.3664, "longitude")
    assert (valencia["source_country_code"], valencia["source_country_iso3"]) == ("SP", "ESP")

    assert [c.iso3 for c in read_boundaries(out / "boundaries.geojson")] == [
        c.iso3 for c in COUNTRIES
    ]
    written = json.loads((out / "stations-report.json").read_text("utf-8"))
    assert written["counts"]["unassigned"] == 1
    assert written["unassigned"][0]["station"] == "SPXXXXXXXXX"
    assert [entry["source"] for entry in written["coordinates_corrected"]] == ["gsoy"]
    assert written["boundary_pieces"] == [{"feature": "X", "owner": None, "km2": 1}]
    assert set(written["outputs"]) == {"stations.parquet", "boundaries.geojson"}
    assert written["inputs"]["gsoy"]["status"] == "complete"
    assert set(written["inputs"]["gsoy"]["files"]) == {
        "gsoy-stations.parquet",
        "gsoy-observations.parquet",
    }
    assert written == report


def test_station_tables_that_do_not_match_their_report_fail(out: Path, tmp_path: Path) -> None:
    pl.read_parquet(out / "gsoy-stations.parquet").head(2).write_parquet(
        out / "gsoy-stations.parquet"
    )
    with pytest.raises(assign_run.RunFailed, match="does not match"):
        assign_run.run(out_dir=out, cache_dir=tmp_path / "cache")
    (out / "gsoy-report.json").unlink()
    with pytest.raises(assign_run.RunFailed, match="gsoy-report.json is missing"):
        assign_run.run(out_dir=out, cache_dir=tmp_path / "cache")
    assert not (out / "stations.parquet").exists()


def test_an_unknown_fips_prefix_fails_and_writes_nothing(out: Path, tmp_path: Path) -> None:
    stations = pl.read_parquet(out / "gsoy-stations.parquet")
    stations.with_columns(pl.col("station").str.replace("^FR", "QQ")).write_parquet(
        out / "gsoy-stations.parquet"
    )
    write_gsoy_report(out)
    with pytest.raises(assign_run.RunFailed, match="QQ"):
        assign_run.run(out_dir=out, cache_dir=tmp_path / "cache")
    assert not (out / "stations.parquet").exists()


def test_without_station_tables_the_run_fails(tmp_path: Path) -> None:
    with pytest.raises(assign_run.RunFailed, match="climate-diary gsoy"):
        assign_run.run(out_dir=tmp_path, cache_dir=tmp_path / "cache")


def test_the_command_prints_the_unassigned_count_last(
    out: Path, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    code = main(["assign", "--out", str(out), "--cache-dir", str(tmp_path / "cache")])
    printed = capsys.readouterr().out.strip().splitlines()
    assert code == 0
    assert printed[0].startswith("Stations: 3 stations, 2 inside a country")
    assert "1 coordinates corrected" in printed[0]
    assert printed[1] == "  unassigned SPXXXXXXXXX (SOMEWHERE, SP): no coordinates"
    assert printed[-1].startswith("Unassigned: 1 stations; see ")


def test_the_command_reports_a_failed_download(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def fail(cache_dir: Path, offline: bool = False) -> None:
        raise DownloadError("no network")

    monkeypatch.setattr(assign_run, "load_countries", fail)
    write_gsoy_tables(tmp_path)
    assert main(["assign", "--out", str(tmp_path), "--cache-dir", str(tmp_path)]) == 1
    assert "FAILED: download: no network" in capsys.readouterr().err


def test_the_command_reports_a_failed_build(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def fail(cache_dir: Path, offline: bool = False) -> None:
        raise BuildError("XYZ leaves 5 km² blank")

    monkeypatch.setattr(assign_run, "load_countries", fail)
    write_gsoy_tables(tmp_path)
    assert main(["assign", "--out", str(tmp_path), "--cache-dir", str(tmp_path)]) == 1
    assert "FAILED: XYZ leaves 5 km² blank. Nothing was written." in capsys.readouterr().err
