from pathlib import Path

import polars as pl
import pytest

from climate_diary.country_series import SCHEMA, write_country_series

ROW = ("test", "WLD", 2025, "co2.concentration.mauna_loa", 427.35, None, "ppm")


def table(*rows: tuple[object, ...]) -> pl.DataFrame:
    return pl.DataFrame(list(rows), schema=SCHEMA, orient="row")


@pytest.mark.parametrize(
    ("frame", "message"),
    [
        (table(ROW).drop("uncertainty"), "columns"),
        (table(), "no rows"),
        (table(ROW, ROW), "twice"),
        (table((*ROW[:4], None, None, "ppm")), "null"),
        (table((*ROW[:4], float("nan"), None, "ppm")), "finite"),
        (table(("other", *ROW[1:])), "source"),
    ],
    ids=["schema", "empty", "duplicate", "null", "nan", "source"],
)
def test_a_table_that_breaks_the_rules_is_not_written(
    frame: pl.DataFrame, message: str, tmp_path: Path
) -> None:
    with pytest.raises(ValueError, match=message):
        write_country_series(tmp_path / "out", "test", frame, {})
    assert not (tmp_path / "out").exists()
