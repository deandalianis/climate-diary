import hashlib
import json
from pathlib import Path

import polars as pl
import pytest

from climate_diary.__main__ import main
from climate_diary.aggregate.run import TABLE_SCHEMA as YEARLY_SCHEMA
from climate_diary.trends.method import TrendsError
from climate_diary.trends.run import DECADAL_SCHEMA, SMOOTHED_SCHEMA, TRENDS_SCHEMA, run


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def row(country: str, measurement: str, year: int, anomaly: float, shown: bool = True) -> dict:
    ratio = measurement == "precipitation.total"
    return {
        "source": "gsoy",
        "country": country,
        "measurement": measurement,
        "year": year,
        "value": (500 * anomaly / 100) if ratio else 15.0 + anomaly,
        "unit": "mm" if ratio else "°C",
        "anomaly": anomaly,
        "anomaly_unit": "% of normal" if ratio else "°C",
        "anomaly_low": None,
        "anomaly_high": None,
        "normal": 500.0 if ratio else 15.0,
        "stations": 3,
        "boxes": 1,
        "boxes_ever": 1,
        "coverage": 1.0,
        "shown": shown,
        "reason": None if shown else "too few stations",
    }


def write_yearly(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    for year in range(1951, 2026):
        # AAA warms 0.02 °C a year; its precipitation is 100 % of normal throughout.
        rows.append(row("AAA", "temperature.mean", year, 0.02 * (year - 2005)))
        rows.append(row("AAA", "precipitation.total", year, 100.0))
        # BBB stops in 2010: no trend since 1971, but one over its whole record.
        if year <= 2010:
            rows.append(row("BBB", "temperature.mean", year, 0.01 * (year - 1990)))
    # 2026 is in the table but shown nowhere, so the window still ends in 2025.
    rows.append(row("AAA", "temperature.mean", 2026, 0.5, shown=False))
    table = pl.DataFrame(rows, schema=YEARLY_SCHEMA)
    table.write_parquet(out / "gsoy-country-yearly.parquet")
    report = {
        "outputs": {"gsoy-country-yearly.parquet": _sha256(out / "gsoy-country-yearly.parquet")}
    }
    (out / "gsoy-country-yearly-report.json").write_text(json.dumps(report), encoding="utf-8")


@pytest.fixture
def data(tmp_path: Path) -> Path:
    out = tmp_path / "out"
    write_yearly(out)
    return out


def test_writes_decadal_values_trends_and_report(data: Path) -> None:
    report = run(data)

    decadal = pl.read_parquet(data / "gsoy-country-decadal.parquet")
    trends = pl.read_parquet(data / "gsoy-country-trends.parquet")
    assert decadal.schema == DECADAL_SCHEMA
    assert trends.schema == TRENDS_SCHEMA

    aaa = trends.filter(
        (pl.col("country") == "AAA") & (pl.col("measurement") == "temperature.mean")
    )
    since = aaa.filter(pl.col("period") == "since_1971").row(0, named=True)
    assert since["given"] and since["last_year"] == 2025
    assert since["rate"] == pytest.approx(0.2)
    assert since["anomaly_unit"] == "°C"

    bbb = trends.filter(pl.col("country") == "BBB").sort("period")
    assert bbb["period"].to_list() == ["record", "since_1971"]
    assert bbb["given"].to_list() == [True, False]
    assert bbb["reason"][1] == "no shown year in the last decade"
    assert bbb["rate"][0] == pytest.approx(0.1)

    rain = trends.filter(pl.col("measurement") == "precipitation.total")
    assert rain["anomaly_unit"].unique().to_list() == ["% of normal"]
    assert rain["rate"].to_list() == pytest.approx([0.0, 0.0])

    decade = decadal.filter(
        (pl.col("country") == "AAA")
        & (pl.col("measurement") == "temperature.mean")
        & (pl.col("first_year") == 2011)
        & (pl.col("kind") == "decade")
    ).row(0, named=True)
    # 2011-2020: anomalies 0.12 to 0.30, mean 0.21; values 15 + that.
    assert decade["anomaly"] == pytest.approx(0.21)
    assert decade["value"] == pytest.approx(15.21)
    assert decade["change"] == pytest.approx(0.2)
    assert (decade["unit"], decade["anomaly_unit"]) == ("°C", "°C")
    # 2021-2030: 2021-2025 shown, 2026 not.
    last = decadal.filter(
        (pl.col("country") == "AAA")
        & (pl.col("measurement") == "temperature.mean")
        & (pl.col("first_year") == 2021)
    ).row(0, named=True)
    assert (last["years"], last["given"]) == (5, False)

    smooth = pl.read_parquet(data / "gsoy-country-smoothed.parquet")
    assert smooth.schema == SMOOTHED_SCHEMA
    # One row per shown year: 75 for each of AAA's two series, 60 for BBB, none for 2026.
    assert smooth.height == report["smoothed_rows"] == 210
    aaa_smooth = smooth.filter(
        (pl.col("country") == "AAA") & (pl.col("measurement") == "temperature.mean")
    )
    assert aaa_smooth["year"].to_list() == list(range(1951, 2026))
    assert aaa_smooth["anomaly_smooth"][-1] == pytest.approx(0.4)
    assert aaa_smooth["anomaly_unit"].unique().to_list() == ["°C"]

    assert report["outputs"] == {
        name: _sha256(data / name)
        for name in (
            "gsoy-country-decadal.parquet",
            "gsoy-country-trends.parquet",
            "gsoy-country-smoothed.parquet",
        )
    }
    mean = report["measurements"]["temperature.mean"]
    assert mean["end_year"] == 2025
    assert mean["series"] == 2
    assert (mean["years_smoothed"], mean["years_without_line"]) == (135, 0)
    assert mean["trends_given"] == {"record": 2, "since_1971": 1}
    assert mean["trends_not_given"] == {"no shown year in the last decade": 1}
    saved = json.loads((data / "gsoy-country-trends-report.json").read_text("utf-8"))
    assert saved == report


def test_flags_theil_sen_outside_the_interval(data: Path) -> None:
    # A wild first and last year (5 °C low, 5 °C high) pull OLS to +0.26 (0.13 to 0.40) °C
    # per decade; Theil-Sen keeps the +0.10 of the other years.
    table = pl.read_parquet(data / "gsoy-country-yearly.parquet")
    bbb = pl.col("country") == "BBB"
    table = table.with_columns(
        anomaly=pl.when(bbb & (pl.col("year") == 1951))
        .then(pl.col("anomaly") - 5)
        .when(bbb & (pl.col("year") == 2010))
        .then(pl.col("anomaly") + 5)
        .otherwise(pl.col("anomaly"))
    )
    table.write_parquet(data / "gsoy-country-yearly.parquet")
    report = {
        "outputs": {"gsoy-country-yearly.parquet": _sha256(data / "gsoy-country-yearly.parquet")}
    }
    (data / "gsoy-country-yearly-report.json").write_text(json.dumps(report), encoding="utf-8")

    result = run(data)

    assert result["measurements"]["temperature.mean"]["theil_sen_outside_interval"] == [
        "BBB record"
    ]


@pytest.mark.parametrize(
    ("measurement", "normal", "anomaly_unit", "floor"),
    [
        ("precipitation.total", 500.0, "% of normal", 0.0),
        ("days.min_at_most_0c", 5.0, "days", -5.0),
        ("temperature.mean", 5.0, "°C", None),
    ],
)
def test_a_smoothed_count_or_total_is_never_below_zero(
    data: Path, measurement: str, normal: float, anomaly_unit: str, floor: float | None
) -> None:
    low = floor if floor is not None else -5.0
    rows = [
        row("AAA", measurement, year, max(0.0, 100.0 - 10 * (year - 1971)) + low)
        for year in range(1971, 2001)
    ]
    table = pl.DataFrame(rows, schema=YEARLY_SCHEMA).with_columns(
        normal=pl.lit(normal), anomaly_unit=pl.lit(anomaly_unit)
    )
    table.write_parquet(data / "gsoy-country-yearly.parquet")
    report = {
        "outputs": {"gsoy-country-yearly.parquet": _sha256(data / "gsoy-country-yearly.parquet")}
    }
    (data / "gsoy-country-yearly-report.json").write_text(json.dumps(report), encoding="utf-8")

    run(data)

    smallest = pl.read_parquet(data / "gsoy-country-smoothed.parquet")["anomaly_smooth"].min()
    if floor is None:
        assert smallest < low
    else:
        assert smallest == floor


def test_refuses_an_input_that_does_not_match_its_report(data: Path) -> None:
    (data / "gsoy-country-yearly.parquet").write_bytes(b"changed")

    with pytest.raises(TrendsError, match="climate-diary aggregate"):
        run(data)
    assert not (data / "gsoy-country-trends-report.json").exists()


def test_refuses_a_missing_report(tmp_path: Path) -> None:
    with pytest.raises(TrendsError, match="climate-diary aggregate"):
        run(tmp_path)


def test_command_line(data: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["trends", "--data-dir", str(data)]) == 0
    printed = capsys.readouterr().out
    assert "temperature.mean: 2 series, trends since 1971 for 1, over the record for 2" in printed


def test_command_line_failure(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["trends", "--data-dir", str(tmp_path)]) == 1
    assert "FAILED" in capsys.readouterr().err


def test_command_line_reads_another_source(data: Path, capsys: pytest.CaptureFixture[str]) -> None:
    for name in ("gsoy-country-yearly.parquet", "gsoy-country-yearly-report.json"):
        (data / name).rename(data / name.replace("gsoy", "ghcnm"))
    table = pl.read_parquet(data / "ghcnm-country-yearly.parquet")
    table.with_columns(source=pl.lit("ghcnm")).write_parquet(data / "ghcnm-country-yearly.parquet")
    report = {
        "outputs": {"ghcnm-country-yearly.parquet": _sha256(data / "ghcnm-country-yearly.parquet")}
    }
    (data / "ghcnm-country-yearly-report.json").write_text(json.dumps(report), encoding="utf-8")

    assert main(["trends", "--data-dir", str(data), "--source", "ghcnm"]) == 0
    trends = pl.read_parquet(data / "ghcnm-country-trends.parquet")
    assert trends["source"].unique().to_list() == ["ghcnm"]
    assert (data / "ghcnm-country-decadal.parquet").is_file()
    assert not (data / "gsoy-country-trends.parquet").exists()
