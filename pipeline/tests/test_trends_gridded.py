import hashlib
import json
from pathlib import Path

import polars as pl
import pytest

from climate_diary.__main__ import main
from climate_diary.country_series import SCHEMA, write_country_series
from climate_diary.sources.cckp_era5.compare import gridded_trend
from climate_diary.trends.gridded import YEARLY_SCHEMA, anomalies
from climate_diary.trends.method import TrendsError, load_method
from climate_diary.trends.run import DECADAL_SCHEMA, SMOOTHED_SCHEMA, TRENDS_SCHEMA, run

OUTPUTS = (
    "cckp_era5-country-yearly.parquet",
    "cckp_era5-country-decadal.parquet",
    "cckp_era5-country-trends.parquet",
    "cckp_era5-country-smoothed.parquet",
)
REPORT = "cckp_era5-country-trends-report.json"


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def series(rows: list[tuple[str, int, float]]) -> pl.DataFrame:
    """An ERA5 country-series table from (country, year, value) rows."""
    return pl.DataFrame(
        [("cckp_era5", c, y, "temperature.mean", v, None, "°C") for c, y, v in rows],
        schema=SCHEMA,
        orient="row",
    )


def warming(country: str, years: range, per_year: float = 0.03) -> list[tuple[str, int, float]]:
    return [(country, year, 10.0 + per_year * (year - 1950)) for year in years]


def write_station_trends(out: Path, end_year: int | None = 2025, source: str = "ghcnm") -> None:
    """What the ERA5 run reads of the station trends: the table and the window's end."""
    table = out / f"{source}-country-trends.parquet"
    pl.DataFrame(schema=TRENDS_SCHEMA).write_parquet(table)
    report = {
        "measurements": {"temperature.mean": {"end_year": end_year}},
        "outputs": {table.name: _sha256(table)},
    }
    (out / f"{source}-country-trends-report.json").write_text(json.dumps(report), encoding="utf-8")


@pytest.fixture
def data(tmp_path: Path) -> Path:
    # AAA warms 0.03 °C a year, 1950-2026: one year past the station window.
    # BBB has 20 of the 30 base years, so no baseline.
    rows = warming("AAA", range(1950, 2027)) + warming("BBB", range(1950, 2011))
    write_country_series(tmp_path, "cckp_era5", series(rows), {})
    write_station_trends(tmp_path)
    return tmp_path


def test_anomalies_are_against_the_series_own_1991_to_2020_mean() -> None:
    table = anomalies(series(warming("AAA", range(1950, 2026))))

    assert table.schema == YEARLY_SCHEMA
    # The mean of 1991-2020 is the value of 2005.5.
    normal = 10.0 + 0.03 * 55.5
    assert table["normal"].to_list() == pytest.approx([normal] * 76)
    first = table.row(0, named=True)
    assert first["anomaly"] == pytest.approx(first["value"] - normal)
    assert table.filter(pl.col("year").is_between(1991, 2020))["anomaly"].mean() == pytest.approx(0)
    assert first["anomaly_unit"] == "°C"
    assert table["shown"].all() and table["reason"].null_count() == 76


def test_a_series_needs_21_years_of_the_base_period() -> None:
    table = anomalies(series(warming("AAA", range(1950, 2012)) + warming("BBB", range(1950, 2011))))

    aaa = table.filter(pl.col("country") == "AAA")
    assert aaa["shown"].all()
    # 1991-2011 are 21 years: enough, and their mean is the normal.
    assert aaa["normal"][0] == pytest.approx(10.0 + 0.03 * (2001 - 1950))
    bbb = table.filter(pl.col("country") == "BBB")
    assert not bbb["shown"].any()
    assert bbb["reason"].unique().to_list() == ["no 1991–2020 baseline"]
    assert bbb["anomaly"].null_count() == bbb["normal"].null_count() == bbb.height
    assert bbb["value"].null_count() == 0


def rainfall(country: str, years: range, depth: float = 500.0) -> pl.DataFrame:
    """`depth` mm a year, and half as much again in 1950."""
    values = [(country, year, depth * (1.5 if year == 1950 else 1.0)) for year in years]
    return series(values).with_columns(measurement=pl.lit("precipitation.total"), unit=pl.lit("mm"))


def test_precipitation_is_a_percent_of_its_normal() -> None:
    both = pl.concat(
        [rainfall("AAA", range(1950, 2026)), series(warming("AAA", range(1950, 2026)))]
    )
    table = anomalies(both)
    rain = table.filter(pl.col("measurement") == "precipitation.total")
    assert rain["normal"].unique().to_list() == [500.0]
    assert rain["anomaly"].to_list() == pytest.approx([150.0] + [100.0] * 75)
    assert rain["anomaly_unit"].unique().to_list() == ["% of normal"]
    assert rain["unit"].unique().to_list() == ["mm"] and rain["shown"].all()
    assert set(table.filter(pl.col("unit") == "°C")["anomaly_unit"]) == {"°C"}


def test_no_percent_of_a_normal_of_zero() -> None:
    table = anomalies(rainfall("AAA", range(1950, 2026), depth=0.0))
    assert table["anomaly"].null_count() == table.height and not table["shown"].any()


def test_a_measurement_without_a_rule_is_refused() -> None:
    days = series(warming("AAA", range(1991, 2021))).with_columns(
        measurement=pl.lit("days.max_at_most_0c"), unit=pl.lit("days")
    )
    with pytest.raises(TrendsError, match="days.max_at_most_0c"):
        anomalies(days)


def test_precipitation_has_a_yearly_table_and_no_trend(data: Path) -> None:
    both = pl.concat(
        [rainfall("AAA", range(1950, 2026)), series(warming("AAA", range(1950, 2026)))]
    )
    write_country_series(data, "cckp_era5", both, {})
    report = run(data, source="cckp_era5")
    yearly, *others = (pl.read_parquet(data / name) for name in OUTPUTS)
    assert set(yearly["measurement"]) == {"precipitation.total", "temperature.mean"}
    for table in others:
        assert set(table["measurement"]) == {"temperature.mean"}
    # The end of a window it does not have is not asked of the stations either
    assert list(report["window_end_from"]) == ["temperature.mean"]


def test_writes_yearly_decadal_and_trend_tables(data: Path) -> None:
    report = run(data, source="cckp_era5")

    yearly, decadal, trends, smooth = (pl.read_parquet(data / name) for name in OUTPUTS)
    assert yearly.schema == YEARLY_SCHEMA
    assert decadal.schema == DECADAL_SCHEMA
    assert trends.schema == TRENDS_SCHEMA
    assert trends["source"].unique().to_list() == ["cckp_era5"]

    aaa = trends.filter(pl.col("country") == "AAA").sort("period")
    record, since = aaa.iter_rows(named=True)
    assert (record["first_year"], record["last_year"], record["years"]) == (1950, 2026, 77)
    # The window ends where the station trends end, not at this series' last year.
    assert (since["first_year"], since["last_year"], since["years"]) == (1971, 2025, 55)
    assert (since["rate"], record["rate"]) == pytest.approx((0.3, 0.3))

    decade = decadal.filter(
        (pl.col("country") == "AAA") & (pl.col("first_year") == 2011) & (pl.col("kind") == "decade")
    ).row(0, named=True)
    assert decade["anomaly"] == pytest.approx(0.3)  # 2015.5 against 2005.5
    assert decade["value"] == pytest.approx(10.0 + 0.03 * 65.5)
    assert decade["change"] == pytest.approx(0.3)
    normals = decadal.filter((pl.col("country") == "AAA") & (pl.col("kind") == "normal"))
    assert normals["anomaly"].to_list() == pytest.approx([-0.9, 0.0])
    assert normals["change"][1] == pytest.approx(0.9)

    bbb = trends.filter(pl.col("country") == "BBB")
    assert not bbb["given"].any()
    assert bbb["reason"].unique().to_list() == ["no shown years"]
    assert not decadal.filter(pl.col("country") == "BBB")["given"].any()

    # AAA is a straight line, so the smoothed line is its anomalies; BBB has none.
    assert smooth.schema == SMOOTHED_SCHEMA
    assert smooth["country"].unique().to_list() == ["AAA"]
    assert smooth["anomaly_smooth"].to_list() == pytest.approx(
        yearly.filter(pl.col("country") == "AAA")["anomaly"].to_list()
    )

    assert report["source"] == "cckp_era5"
    assert report["inputs"] == {
        name: _sha256(data / name)
        for name in ("cckp_era5-country-series.parquet", "ghcnm-country-trends.parquet")
    }
    assert report["baseline"] == {"first": 1991, "last": 2020, "min_years": 21}
    assert report["window_end_from"] == {"temperature.mean": "ghcnm"}
    assert report["yearly_rows"] == yearly.height == 138
    assert report["measurements"]["temperature.mean"]["end_year"] == 2025
    assert report["outputs"] == {name: _sha256(data / name) for name in OUTPUTS}
    assert json.loads((data / REPORT).read_text("utf-8")) == report


def test_the_window_ends_with_the_headline_station_trends(data: Path) -> None:
    write_station_trends(data, end_year=2024)  # GHCN-Monthly, the primary source
    write_station_trends(data, end_year=2026, source="gsoy")

    report = run(data, source="cckp_era5")

    since = (
        pl.read_parquet(data / "cckp_era5-country-trends.parquet")
        .filter((pl.col("country") == "AAA") & (pl.col("period") == "since_1971"))
        .row(0, named=True)
    )
    assert since["last_year"] == report["measurements"]["temperature.mean"]["end_year"] == 2024
    assert "gsoy-country-trends.parquet" not in report["inputs"]


def test_gsoy_trends_alone_do_not_set_the_window(data: Path) -> None:
    (data / "ghcnm-country-trends-report.json").unlink()
    write_station_trends(data, source="gsoy")

    with pytest.raises(TrendsError, match="trends --source ghcnm"):
        run(data, source="cckp_era5")


def test_the_comparison_gets_the_published_trend(data: Path) -> None:
    run(data, source="cckp_era5")

    published = (
        pl.read_parquet(data / "cckp_era5-country-trends.parquet")
        .filter((pl.col("country") == "AAA") & (pl.col("period") == "since_1971"))
        .row(0, named=True)
    )
    values = [(year, value) for _, year, value in warming("AAA", range(1950, 2027))]
    compared = gridded_trend(values, 2025, load_method())
    assert compared is not None
    assert compared["per_decade"] == round(published["rate"], 3)


@pytest.mark.parametrize(
    ("name", "command"),
    [
        ("cckp_era5-country-series.parquet", "climate-diary cckp-era5"),
        ("ghcnm-country-trends.parquet", "climate-diary trends --source ghcnm"),
    ],
)
def test_refuses_an_input_that_does_not_match_its_report(
    data: Path, name: str, command: str
) -> None:
    (data / name).write_bytes(b"changed")

    with pytest.raises(TrendsError, match=command):
        run(data, source="cckp_era5")
    assert not any((data / output).exists() for output in (*OUTPUTS, REPORT))


def test_refuses_station_trends_without_an_end_year(data: Path) -> None:
    write_station_trends(data, end_year=None)

    with pytest.raises(TrendsError, match="end year"):
        run(data, source="cckp_era5")


def test_other_series_sources_get_no_trends(data: Path) -> None:
    co2 = series(warming("WLD", range(1980, 2026))).with_columns(
        source=pl.lit("noaa_gml"),
        measurement=pl.lit("co2.concentration.mauna_loa"),
        unit=pl.lit("ppm"),
    )
    write_country_series(data, "noaa_gml", co2, {})

    # Only a station source's yearly table is looked for, though the series is there.
    with pytest.raises(TrendsError, match="noaa_gml-country-yearly-report.json is missing"):
        run(data, source="noaa_gml")
    assert not (data / "noaa_gml-country-trends.parquet").exists()


def test_command_line(data: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["trends", "--data-dir", str(data), "--source", "cckp_era5"]) == 0
    printed = capsys.readouterr().out
    assert "temperature.mean: 2 series, trends since 1971 for 1, over the record for 1" in printed
