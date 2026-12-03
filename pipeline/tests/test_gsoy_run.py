import json
from collections.abc import Callable
from pathlib import Path

import polars as pl
import pytest
from conftest import GSOY_STATIONS, gsoy_fixture, tar_entry

from climate_diary.__main__ import main
from climate_diary.sources.gsoy.run import RunFailed, build_tables, run

MakeArchive = Callable[..., Path]


def test_tables_from_the_fixture_archive(make_archive: MakeArchive) -> None:
    result = build_tables(make_archive())
    observations, stations = result.observations, result.stations

    assert stations["station"].to_list() == GSOY_STATIONS
    assert observations["station"].unique().sort().to_list() == GSOY_STATIONS
    assert observations.schema == {
        "source": pl.String,
        "station": pl.String,
        "year": pl.Int16,
        "measurement": pl.String,
        "source_measurement": pl.String,
        "value": pl.Float64,
        "unit": pl.String,
        "measurement_flag": pl.String,
        "source_flag": pl.String,
        "extreme_month": pl.Int8,
        "extreme_day": pl.Int8,
        "extreme_repeated": pl.Boolean,
        "attributes": pl.String,
    }
    assert observations["source"].unique().to_list() == ["gsoy"]
    assert observations["value"].null_count() == 0
    # One row per station, year and measurement: nothing overwritten or merged.
    assert observations.select("station", "year", "measurement").is_duplicated().sum() == 0
    assert result.report["status"] == "complete"
    assert result.report["files"] == {"entries": 6, "read": 6, "rejected": 0}
    assert result.report["observations"] == observations.height


def test_two_stations_of_one_country_stay_two_rows(make_archive: MakeArchive) -> None:
    observations = build_tables(make_archive()).observations
    tavg_2019 = observations.filter(
        (pl.col("year") == 2019)
        & (pl.col("source_measurement") == "TAVG")
        & pl.col("station").str.starts_with("US")
    ).sort("station")
    assert tavg_2019.select("station", "value").rows() == [
        ("USW00012953", 20.95),
        ("USW00012979", 20.69),
    ]


def test_every_year_is_kept(make_archive: MakeArchive) -> None:
    result = build_tables(make_archive())
    years = result.observations["year"]
    assert years.min() == 1895
    assert years.max() == 2026
    assert result.report["years"] == {"first": 1895, "last": 2026}
    assert result.observations.filter(pl.col("year") < 1970).height > 0


def test_station_table(make_archive: MakeArchive) -> None:
    stations = build_tables(make_archive()).stations
    nushagak = stations.filter(pl.col("station") == "USC00506672").row(0, named=True)
    assert nushagak == {
        "source": "gsoy",
        "station": "USC00506672",
        "name": "NUSHAGAK, AK US",
        "latitude": 58.98388,
        "longitude": -158.48444,
        "elevation": None,
    }


def test_skipped_measurements_are_counted(make_archive: MakeArchive) -> None:
    report = build_tables(make_archive()).report
    assert report["skipped_values"]["DYTS"] > 0
    assert "TAVG" not in report["skipped_values"]


def broken_station() -> tuple:
    content = gsoy_fixture("USW00012979").split(b"\n")
    content[3] = content[3][: content[3].rfind(b",", 0, 200)]  # cut short at a field boundary
    return tar_entry("USW00099999.csv", b"\n".join(content).replace(b"USW00012979", b"USW00099999"))


def test_rejected_files_are_reported_and_drop_no_other_station(make_archive: MakeArchive) -> None:
    extra = [tar_entry("readme.txt", b"hello"), broken_station()]
    result = build_tables(make_archive(extra=extra), max_failed_share=0.5)
    assert result.report["status"] == "partial"
    assert result.report["files"] == {"entries": 8, "read": 6, "rejected": 2}
    errors = {error["entry"]: error for error in result.report["errors"]}
    assert errors["readme.txt"]["line"] is None
    assert errors["USW00099999.csv"]["line"] == 4
    assert "fields" in errors["USW00099999.csv"]["message"]
    # The broken file contributes nothing, not even its good rows.
    assert "USW00099999" not in result.observations["station"].to_list()
    assert "USW00099999" not in result.stations["station"].to_list()
    assert result.observations["station"].n_unique() == 6


def test_a_station_appearing_twice_is_not_used_at_all(make_archive: MakeArchive) -> None:
    copy = tar_entry("USW00012979.csv", gsoy_fixture("USW00012979"))
    result = build_tables(make_archive(extra=[copy]), max_failed_share=0.5)
    assert "USW00012979" not in result.observations["station"].to_list()
    assert "USW00012979" not in result.stations["station"].to_list()
    assert result.report["files"] == {"entries": 7, "read": 5, "rejected": 2}
    assert [error["entry"] for error in result.report["errors"]] == ["USW00012979.csv"] * 2
    assert result.report["station_years"] == sum(
        gsoy_fixture(station).count(b"\n") - 1
        for station in GSOY_STATIONS
        if station != "USW00012979"
    )


def test_too_many_rejected_files_fail_the_run(make_archive: MakeArchive) -> None:
    with pytest.raises(RunFailed, match="1 of 7"):
        build_tables(make_archive(extra=[tar_entry("readme.txt", b"hello")]), max_failed_share=0.1)


def test_default_share_fails_on_one_bad_file_in_a_small_archive(make_archive: MakeArchive) -> None:
    with pytest.raises(RunFailed):
        build_tables(make_archive(extra=[broken_station()]))


def test_archive_without_station_files_fails(make_archive: MakeArchive) -> None:
    with pytest.raises(RunFailed, match="no station"):
        build_tables(make_archive(stations=[]))


def test_run_writes_outputs_and_report(make_archive: MakeArchive, tmp_path: Path) -> None:
    out = tmp_path / "out"
    report = run(out_dir=out, archive=make_archive())
    observations = pl.read_parquet(out / "gsoy-observations.parquet")
    stations = pl.read_parquet(out / "gsoy-stations.parquet")
    written = json.loads((out / "gsoy-report.json").read_text(encoding="utf-8"))
    assert written == report
    assert observations.height == report["observations"]
    assert stations.height == 6
    assert written["archive"]["sha256"]
    assert set(written["outputs"]) == {"gsoy-observations.parquet", "gsoy-stations.parquet"}
    assert sorted(path.name for path in out.iterdir()) == [
        "gsoy-observations.parquet",
        "gsoy-report.json",
        "gsoy-stations.parquet",
    ]


def test_failed_run_leaves_previous_outputs(make_archive: MakeArchive, tmp_path: Path) -> None:
    out = tmp_path / "out"
    run(out_dir=out, archive=make_archive())
    before = {path.name: path.read_bytes() for path in out.iterdir()}
    bad = make_archive(
        stations=GSOY_STATIONS[:1], extra=[tar_entry("readme.txt", b"x")], name="bad.tar.gz"
    )
    with pytest.raises(RunFailed):
        run(out_dir=out, archive=bad)
    assert {path.name: path.read_bytes() for path in out.iterdir()} == before


def test_cli_runs_on_a_local_archive(make_archive: MakeArchive, tmp_path: Path, capsys) -> None:
    out = tmp_path / "out"
    code = main(["gsoy", "--archive", str(make_archive()), "--out", str(out)])
    assert code == 0
    assert (out / "gsoy-observations.parquet").exists()
    assert "6 station files" in capsys.readouterr().out


def test_cli_partial_run_says_so(make_archive: MakeArchive, tmp_path: Path, capsys) -> None:
    archive = make_archive(extra=[tar_entry("readme.txt", b"x")])
    code = main(
        [
            "gsoy",
            "--archive",
            str(archive),
            "--out",
            str(tmp_path / "o"),
            "--max-failed-share",
            "0.5",
        ]
    )
    output = capsys.readouterr()
    assert code == 2
    assert "PARTIAL" in output.out
    assert "readme.txt" in output.err


def test_cli_failed_run_exits_non_zero(make_archive: MakeArchive, tmp_path: Path, capsys) -> None:
    archive = make_archive(extra=[tar_entry("readme.txt", b"x")])
    code = main(["gsoy", "--archive", str(archive), "--out", str(tmp_path / "o")])
    assert code == 1
    assert "FAILED" in capsys.readouterr().err
    assert not (tmp_path / "o" / "gsoy-observations.parquet").exists()
