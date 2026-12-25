import hashlib
import json
from pathlib import Path

import polars as pl
import pytest
from shapely.geometry import box

from climate_diary.__main__ import main
from climate_diary.aggregate.method import AggregateError
from climate_diary.aggregate.run import TABLE_SCHEMA, run
from climate_diary.assign.boundaries import Country, write_boundaries

# A small country (one box at the equator, about 76,000 km²) and a large one.
COUNTRIES = [
    Country("SML", "SM", "Small", None, box(0, 0, 2.5, 2.5)),
    Country("BIG", "BG", "Big", None, box(10, 40, 20, 50)),
]
YEARS = range(1991, 2021)


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def observation(station: str, year: int, measurement: str, value: float, quality: str = "used"):
    return {
        "source": "gsoy",
        "station": station,
        "year": year,
        "measurement": measurement,
        "value": value,
        "measurement_flag": None,
        "quality": quality,
    }


def write_inputs(out: Path, *, observations_sha: str = "abc") -> None:
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    for year in YEARS:
        rows.append(observation("S1", year, "temperature.mean", 25.0 + (year == 2000)))
        rows.append(observation("S1", year, "snowfall.total", 0.0))  # not combined
        rows.append(observation("NOWHERE", year, "temperature.mean", 5.0))  # no country
        for i, station in enumerate(("B1", "B2", "B3")):
            rows.append(observation(station, year, "temperature.mean", 10.0 + i))
            rows.append(observation(station, year, "precipitation.wettest_day", 500.0 * (i + 1)))
    rows.append(observation("S1", 2021, "temperature.mean", 99.0, quality="out_of_bounds"))
    quality = pl.DataFrame(rows)
    quality.write_parquet(out / "gsoy-quality.parquet")
    pl.DataFrame(
        {
            "source": ["gsoy"] * 5,
            "station": ["S1", "B1", "B2", "B3", "NOWHERE"],
            "latitude": [1.0, 41.0, 46.0, 49.0, 60.0],
            "longitude": [1.0, 11.0, 16.0, 19.0, 60.0],
            "country_iso3": ["SML", "BIG", "BIG", "BIG", None],
        }
    ).write_parquet(out / "stations.parquet")
    write_boundaries(COUNTRIES, out / "boundaries.geojson")
    quality_report = {
        "input": {"file": "gsoy-observations.parquet", "sha256": "abc", "status": "complete"},
        "outputs": {"gsoy-quality.parquet": _sha256(out / "gsoy-quality.parquet")},
    }
    (out / "gsoy-quality-report.json").write_text(json.dumps(quality_report), encoding="utf-8")
    stations_report = {
        "inputs": {"gsoy": {"files": {"gsoy-observations.parquet": observations_sha}}},
        "outputs": {
            name: _sha256(out / name) for name in ("stations.parquet", "boundaries.geojson")
        },
    }
    (out / "stations-report.json").write_text(json.dumps(stations_report), encoding="utf-8")


@pytest.fixture
def data(tmp_path: Path) -> Path:
    out = tmp_path / "out"
    write_inputs(out)
    return out


def test_run_writes_the_table_and_report(data: Path) -> None:
    report = run(data)

    table = pl.read_parquet(data / "gsoy-country-yearly.parquet")
    assert table.schema == TABLE_SCHEMA
    assert table.select("country", "measurement").unique().sort(
        "country", "measurement"
    ).rows() == [
        ("BIG", "precipitation.wettest_day"),
        ("BIG", "temperature.mean"),
        ("SML", "temperature.mean"),
        ("WLD", "precipitation.wettest_day"),  # mean temperature's world series is ERA5's
    ]
    small = table.filter(pl.col("country") == "SML")
    assert small["year"].to_list() == list(YEARS)  # 2021 was out of bounds
    assert small["shown"].all()
    peak = small.filter(pl.col("year") == 2000).row(0, named=True)
    assert peak["value"] == pytest.approx(26.0)
    assert peak["anomaly"] == pytest.approx(1 - 1 / 30)
    assert (peak["unit"], peak["anomaly_unit"], peak["source"]) == ("°C", "°C", "gsoy")

    rain = table.filter(
        (pl.col("measurement") == "precipitation.wettest_day") & (pl.col("country") == "BIG")
    )
    assert rain["anomaly_unit"].unique().to_list() == ["% of normal"]
    assert rain["anomaly"].to_list() == pytest.approx([100.0] * 30)
    # 500, 1000 and 1500 mm at 41, 46 and 49 °N: the southern box is largest, so the
    # area-weighted normal is under the plain mean of 1000 mm.
    (normal,) = rain["normal"].unique().to_list()
    assert 900 < normal < 1000
    assert rain["value"].to_list() == pytest.approx([normal] * 30)
    assert rain["shown"].all()  # three stations in three of three boxes

    assert report["outputs"] == {
        "gsoy-country-yearly.parquet": _sha256(data / "gsoy-country-yearly.parquet")
    }
    world = table.filter(pl.col("country") == "WLD")
    assert world["anomaly"].to_list() == pytest.approx([100.0] * 30)  # percent of normal
    assert world["shown"].all()
    assert report["measurements"]["precipitation.wettest_day"]["world_shown_years"] == 30
    assert report["rows"] == table.height == 120
    assert report["countries"] == 2
    assert report["measurements"]["temperature.mean"]["countries"] == 2
    assert report["measurements"]["temperature.mean"]["countries_with_30_shown_years"] == 2
    assert report["measurements"]["degree_days.cooling"]["countries"] == 0
    assert report["method"]["small_country_km2"] == 150000
    written = json.loads((data / "gsoy-country-yearly-report.json").read_text("utf-8"))
    assert written == report


def test_inputs_must_match_their_reports(data: Path) -> None:
    with (data / "stations.parquet").open("ab") as file:
        file.write(b"changed")
    with pytest.raises(AggregateError, match="does not match"):
        run(data)
    assert not (data / "gsoy-country-yearly.parquet").exists()


def test_inputs_must_come_from_one_source_run(tmp_path: Path) -> None:
    write_inputs(tmp_path, observations_sha="another run")
    with pytest.raises(AggregateError, match="different"):
        run(tmp_path)


def test_a_source_the_inventory_does_not_have_asks_for_assign(data: Path) -> None:
    report = json.loads((data / "stations-report.json").read_text("utf-8"))
    report["inputs"] = {"other": report["inputs"]["gsoy"]}
    (data / "stations-report.json").write_text(json.dumps(report), encoding="utf-8")
    with pytest.raises(AggregateError, match="has no gsoy stations; run `climate-diary assign`"):
        run(data)


def test_missing_report(data: Path) -> None:
    (data / "stations-report.json").unlink()
    with pytest.raises(AggregateError, match="climate-diary assign"):
        run(data)


def test_command(data: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["aggregate", "--data-dir", str(data)]) == 0
    printed = capsys.readouterr().out
    assert "120 rows of 2 countries, the world and its regions, 120 shown" in printed
    assert "temperature.mean: 2 countries, 60 of 60 years shown" in printed
    assert "precipitation.wettest_day: 1 countries, 30 of 30 years shown" in printed
    assert "the world: 30 years shown" in printed
    assert "the world: from a gridded source" in printed  # mean temperature

    (data / "gsoy-quality.parquet").unlink()
    assert main(["aggregate", "--data-dir", str(data)]) == 1
    assert "FAILED" in capsys.readouterr().err


def test_failed_run_leaves_the_previous_outputs(data: Path) -> None:
    run(data)
    table = (data / "gsoy-country-yearly.parquet").read_bytes()
    report = (data / "gsoy-country-yearly-report.json").read_bytes()
    with (data / "gsoy-quality.parquet").open("ab") as file:
        file.write(b"changed")

    with pytest.raises(AggregateError):
        run(data)
    assert (data / "gsoy-country-yearly.parquet").read_bytes() == table
    assert (data / "gsoy-country-yearly-report.json").read_bytes() == report
