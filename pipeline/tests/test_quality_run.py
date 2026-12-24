import json
from collections.abc import Callable
from pathlib import Path

import polars as pl
import pytest
from conftest import tar_entry

from climate_diary.__main__ import main
from climate_diary.quality.run import run
from climate_diary.sources.gsoy.run import run as run_gsoy

MakeArchive = Callable[..., Path]


@pytest.fixture
def data(make_archive: MakeArchive, tmp_path: Path) -> Path:
    """The GSOY tables of the fixture stations."""
    out = tmp_path / "out"
    run_gsoy(out_dir=out, archive=make_archive())
    return out


def reasons(table: pl.DataFrame, station: str, year: int) -> dict[str, str]:
    chosen = table.filter((pl.col("station") == station) & (pl.col("year") == year))
    return dict(chosen.select("source_measurement", "quality").iter_rows())


def test_fixture_stations(data: Path) -> None:
    report = run(data)
    table = pl.read_parquet(data / "gsoy-quality.parquet")
    observed = pl.read_parquet(data / "gsoy-observations.parquet")

    assert table.drop("quality").equals(observed)
    # San Marcos, Texas, 2021: 0.0 mm with the trace flag at a station near 555 mm.
    texas = reasons(table, "USW00012979", 2021)
    for code in ("PRCP", "EMXP", "DP01", "DP10", "DP1X"):
        assert texas[code] == "implausible_zero"
    assert texas["TMIN"] == "used"
    assert reasons(table, "USW00012979", 2019)["PRCP"] == "used"
    # Margate, South Africa, reports synoptic summaries: temperature stays, rain goes.
    margate = table.filter(pl.col("station") == "SFM00068591")
    by_code = dict(
        margate.group_by("source_measurement").agg(pl.col("quality").unique()).iter_rows()
    )
    assert by_code["TAVG"] == ["used"]
    synoptic = table.filter(pl.col("quality") == "synoptic_source")
    assert set(synoptic["source_flag"]) <= {"S"}

    assert report["observations"] == table.height
    assert report["used"] == table.filter(pl.col("quality") == "used").height
    assert report["current_year"] == 2026
    assert list(report["dropped"]) == [
        "out_of_bounds",
        "synoptic_source",
        "partial_year",
        "known_error",
        "implausible_zero",
        "implausible_amounts",
    ]
    assert report["dropped"]["implausible_zero"] == {
        "days.precipitation_at_least_0.25mm": 1,
        "days.precipitation_at_least_2.5mm": 1,
        "days.precipitation_at_least_25.4mm": 1,
        "precipitation.total": 1,
        "precipitation.wettest_day": 1,
    }
    assert report["used"] + sum(sum(by.values()) for by in report["dropped"].values()) == (
        table.height
    )
    assert report["input"]["status"] == "complete"
    written = json.loads((data / "gsoy-quality-report.json").read_text("utf-8"))
    assert written == report


def test_command_prints_the_drops_per_rule_and_measurement(
    data: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main(["quality", "--data-dir", str(data)]) == 0
    lines = capsys.readouterr().out.splitlines()
    assert lines[0].startswith("Quality: ")
    start = lines.index("  implausible_zero: 5")
    assert "    precipitation.total: 1" in lines[start:]
    assert "  out_of_bounds: 0" in lines
    assert "  partial_year: 0" in lines


def test_out_of_bounds_value_in_an_archive(
    make_archive: MakeArchive, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    station = (
        b'"STATION","DATE","LATITUDE","LONGITUDE","ELEVATION","NAME","TAVG","TAVG_ATTRIBUTES"\n'
    )
    station += b'"AA000000001","2000","1.0","1.0","1.0","TEST, AA","     99.00","W"\n'
    out = tmp_path / "out"
    run_gsoy(out_dir=out, archive=make_archive(extra=[tar_entry("AA000000001.csv", station)]))
    assert main(["quality", "--data-dir", str(out)]) == 0
    assert "  out_of_bounds: 1\n    temperature.mean: 1" in capsys.readouterr().out


@pytest.mark.parametrize("content", ["{", "{}", "[]"])
def test_unreadable_report_fails(
    data: Path, content: str, capsys: pytest.CaptureFixture[str]
) -> None:
    (data / "gsoy-report.json").write_text(content, encoding="utf-8")
    assert main(["quality", "--data-dir", str(data)]) == 1
    assert "FAILED" in capsys.readouterr().err
    assert not (data / "gsoy-quality.parquet").exists()


@pytest.mark.parametrize("missing", ["gsoy-observations.parquet", "gsoy-report.json"])
def test_missing_input_fails(data: Path, missing: str, capsys: pytest.CaptureFixture[str]) -> None:
    (data / missing).unlink()
    assert main(["quality", "--data-dir", str(data)]) == 1
    assert "FAILED" in capsys.readouterr().err
    assert not (data / "gsoy-quality.parquet").exists()


def test_table_from_another_run_fails(data: Path, capsys: pytest.CaptureFixture[str]) -> None:
    observations = pl.read_parquet(data / "gsoy-observations.parquet")
    observations.head(10).write_parquet(data / "gsoy-observations.parquet")
    assert main(["quality", "--data-dir", str(data)]) == 1
    assert "does not match" in capsys.readouterr().err
    assert not (data / "gsoy-quality.parquet").exists()


def test_partial_input_is_said_so(
    make_archive: MakeArchive, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    out = tmp_path / "out"
    archive = make_archive(extra=[tar_entry("readme.txt", b"x")])
    run_gsoy(out_dir=out, archive=archive, max_failed_share=0.5)
    assert main(["quality", "--data-dir", str(out)]) == 2
    assert "PARTIAL" in capsys.readouterr().out
