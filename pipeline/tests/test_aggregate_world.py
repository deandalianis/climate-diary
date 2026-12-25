import dataclasses

import polars as pl
import pytest

from climate_diary.aggregate.method import load_method
from climate_diary.aggregate.run import TABLE_SCHEMA
from climate_diary.aggregate.series import NO_BASELINE, NOT_APPLICABLE
from climate_diary.aggregate.world import TOO_LITTLE_LAND, world_series

YEARS = range(1981, 2021)  # 40 years, 1991–2020 among them
# Land of every boundary: AAA and BBB are a third and a sixth of it
LAND = {"AAA": 200.0, "BBB": 100.0, "CCC": 100.0, "DDD": 100.0, "EEE": 100.0}


def rows(country: str, measurement: str, anomaly, *, shown=True, reason=None, years=YEARS):
    """A country's series with the given anomaly (a number or a function of the year)."""
    at = anomaly if callable(anomaly) else (lambda year: anomaly)
    return [
        {
            "source": "gsoy",
            "country": country,
            "measurement": measurement,
            "year": year,
            "value": 10.0,
            "unit": "°C",
            "anomaly": at(year),
            "anomaly_unit": "°C",
            "anomaly_low": None,
            "anomaly_high": None,
            "normal": 10.0,
            "stations": 3,
            "boxes": 2,
            "boxes_ever": 4,
            "coverage": 0.5,
            "shown": shown(year) if callable(shown) else shown,
            "reason": reason,
        }
        for year in years
    ]


def table(*parts: list[dict]) -> pl.DataFrame:
    return pl.DataFrame([row for part in parts for row in part], schema=TABLE_SCHEMA)


def world(*parts: list[dict], **changes) -> pl.DataFrame:
    method = dataclasses.replace(load_method(), **changes)
    return world_series(table(*parts), LAND, method)


def by_year(frame: pl.DataFrame, column: str) -> dict[int, object]:
    return dict(frame.select("year", column).iter_rows())


def test_a_land_weighted_mean_of_the_countries_re_zeroed_to_1991_2020() -> None:
    out = world(
        rows("AAA", "temperature.highest", lambda year: 1.0 if year == 2000 else 0.0),
        rows("BBB", "temperature.highest", 3.0),
    )
    assert out.schema == TABLE_SCHEMA
    assert out["country"].unique().to_list() == ["WLD"]
    assert out["year"].to_list() == list(YEARS)
    # (2 × 1 + 1 × 3) ÷ 3 in 2000, 1 in the other years; their 1991–2020 mean is 1 + 2/90
    offset = 1 + (5 / 3 - 1) / 30
    assert by_year(out, "anomaly")[2000] == pytest.approx(5 / 3 - offset)
    assert by_year(out, "anomaly")[1985] == pytest.approx(1 - offset)
    assert by_year(out, "coverage")[2000] == pytest.approx(0.5)
    assert out["shown"].all() and out["reason"].null_count() == out.height
    assert out["stations"].unique().to_list() == [6]
    assert out["boxes"].unique().to_list() == [4]
    assert out["boxes_ever"].unique().to_list() == [8]
    for column in ("value", "normal", "anomaly_low", "anomaly_high"):
        assert out[column].null_count() == out.height, column
    assert (out["unit"].unique().to_list(), out["anomaly_unit"].unique().to_list()) == (
        ["°C"],
        ["°C"],
    )


def test_only_the_shown_years_of_the_series_the_map_shows() -> None:
    out = world(
        rows("AAA", "temperature.highest", 1.0),
        # Shown only before 1991 (30 years): its years count until then
        rows(
            "BBB",
            "temperature.highest",
            4.0,
            shown=lambda year: year < 1991,
            years=range(1961, 2021),
        ),
        # Too few shown years for a country page: not on the map, not in the world
        rows("CCC", "temperature.highest", 9.0, years=range(1991, 2011)),
        # A threshold the country never reaches: not on the map either
        rows("DDD", "temperature.highest", 0.0, reason=NOT_APPLICABLE),
    )
    coverage = by_year(out, "coverage")
    assert coverage[1985] == pytest.approx(0.5) and coverage[1995] == pytest.approx(1 / 3)
    # 2 for 1981–1990 (AAA and BBB), 1 after; zeroed on 1991–2020, where it is 1
    assert by_year(out, "anomaly")[1985] == pytest.approx(1.0)
    assert by_year(out, "anomaly")[2000] == pytest.approx(0.0)


def test_years_covering_too_little_land_are_not_shown() -> None:
    out = world(
        rows("AAA", "temperature.highest", 1.0),
        rows("BBB", "temperature.highest", 1.0, shown=lambda year: year >= 1991),
        world_min_land_share=0.4,
    )
    shown = by_year(out, "shown")
    assert not shown[1985] and shown[1995]
    assert by_year(out, "reason")[1985] == TOO_LITTLE_LAND
    assert by_year(out, "coverage")[1985] == pytest.approx(1 / 3)


def test_no_baseline_no_anomaly() -> None:
    # Covered in only 10 of 1991–2020's years, under the 21 needed
    later = range(1981, 2041)
    out = world(
        rows("AAA", "temperature.highest", 1.0, years=later),
        rows("BBB", "temperature.highest", 1.0, shown=lambda year: year > 2010, years=later),
        world_min_land_share=0.4,
    )
    with_both = out.filter(pl.col("year") == 2015).row(0, named=True)
    assert with_both["anomaly"] is None and not with_both["shown"]
    assert with_both["reason"] == NO_BASELINE
    assert by_year(out, "reason")[2000] == TOO_LITTLE_LAND


def test_measurements_a_gridded_source_gives_are_left_to_it() -> None:
    out = world(rows("AAA", "temperature.mean", 1.0), rows("AAA", "temperature.highest", 1.0))
    assert out["measurement"].unique().to_list() == ["temperature.highest"]
    assert world(rows("AAA", "temperature.mean", 1.0)).is_empty()


def test_a_ratio_is_averaged_as_a_percent_of_normal() -> None:
    def rain(country: str, percent: float, years=YEARS) -> list[dict]:
        return [
            {**row, "unit": "mm", "anomaly_unit": "% of normal"}
            for row in rows(country, "precipitation.wettest_day", percent, years=years)
        ]

    out = world(
        rain("AAA", 90.0),
        rain("BBB", 120.0),
        [
            {**row, "shown": row["year"] < 1991}
            for row in rain("CCC", 130.0, years=range(1961, 2021))
        ],
    )
    # 100 % in 1991–2020; before, CCC's 130 % joins: (2 × 90 + 120 + 130) ÷ 4 against 100
    assert by_year(out, "anomaly")[2000] == pytest.approx(100.0)
    assert by_year(out, "anomaly")[1985] == pytest.approx(107.5)
    assert out["anomaly_unit"].unique().to_list() == ["% of normal"]


def test_a_country_without_a_land_area_is_an_error() -> None:
    with pytest.raises(ValueError, match="XXX"):
        world(rows("XXX", "temperature.highest", 1.0))
