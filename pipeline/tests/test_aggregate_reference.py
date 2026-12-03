"""The three reference countries of docs/design/methodology.md, on a saved GSOY sample.

The sample (fixtures/reference/, see its README) is real GSOY mean temperature with the
boxes and weights a real run gave. Berkeley Earth's trends are those the methodology
records ("How the test came out"); its data is not kept here (CC BY-NC).
"""

import math
from pathlib import Path

import polars as pl
import pytest

from climate_diary.aggregate.method import load_method
from climate_diary.aggregate.series import country_series

SAMPLE = Path(__file__).parent / "fixtures" / "reference"
METHOD = load_method()
# Berkeley Earth trend 1971-2020 and its 95 % interval, °C per decade.
BERKELEY = {"GRC": (0.36, 0.07), "ARG": (0.15, 0.06), "TCD": (0.24, 0.06)}


def student_t(probability: float, df: float) -> float:
    """Quantile of Student's t (Cornish-Fisher expansion; error under 0.001 for df >= 5)."""
    z = 2**0.5 * _inverse_erf(2 * probability - 1)
    g1 = (z**3 + z) / 4
    g2 = (5 * z**5 + 16 * z**3 + 3 * z) / 96
    g3 = (3 * z**7 + 19 * z**5 + 17 * z**3 - 15 * z) / 384
    return z + g1 / df + g2 / df**2 + g3 / df**3


def _inverse_erf(y: float) -> float:
    low, high = -6.0, 6.0
    for _ in range(100):
        middle = (low + high) / 2
        low, high = (middle, high) if math.erf(middle) < y else (low, middle)
    return (low + high) / 2


def trend_per_decade(years: list[int], values: list[float]) -> tuple[float, float]:
    """OLS slope and its 95 % half-interval, widened for lag-1 autocorrelation
    (effective sample size, Santer et al. 2000), as the methodology's trends are."""
    n = len(years)
    mean_x, mean_y = sum(years) / n, sum(values) / n
    sxx = sum((x - mean_x) ** 2 for x in years)
    slope = sum((x - mean_x) * (y - mean_y) for x, y in zip(years, values, strict=True)) / sxx
    residuals = [y - mean_y - slope * (x - mean_x) for x, y in zip(years, values, strict=True)]
    r1 = sum(a * b for a, b in zip(residuals, residuals[1:], strict=False)) / sum(
        a * a for a in residuals
    )
    n_eff = min(n * (1 - r1) / (1 + r1), n)
    variance = sum(r * r for r in residuals) / (n_eff - 2)
    half = student_t(0.975, n_eff - 2) * math.sqrt(variance / sxx)
    return slope * 10, half * 10


def series(country: str) -> pl.DataFrame:
    values = pl.read_csv(SAMPLE / "values.csv", schema_overrides={"year": pl.Int16})
    boxes = pl.read_csv(SAMPLE / "boxes.csv").filter(pl.col("country") == country)
    area = pl.read_csv(SAMPLE / "countries.csv").filter(pl.col("country") == country)
    rows, _ = country_series(
        values.filter(pl.col("country") == country).select(
            "station", "year", "value", pl.col("box").cast(pl.Int32)
        ),
        kind="difference",
        box_weights=dict(boxes.select("box", "weight_km2").iter_rows()),
        small=area["area_km2"].item() <= METHOD.small_country_km2,
        method=METHOD,
    )
    return rows


def test_student_t() -> None:
    assert student_t(0.975, 10) == pytest.approx(2.228, abs=2e-3)
    assert student_t(0.975, 48) == pytest.approx(2.011, abs=1e-3)


def test_greece_agrees_with_berkeley_earth() -> None:
    # Small and well observed: every year from 1971 to 2020 is shown, and the trend is
    # within the sum of the two intervals (on 2026-12-03: +0.35 ± 0.07 against +0.36 ± 0.07).
    rows = series("GRC").filter(pl.col("shown") & pl.col("year").is_between(1971, 2020))
    ours, our_half = trend_per_decade(rows["year"].to_list(), rows["anomaly"].to_list())
    theirs, their_half = BERKELEY["GRC"]

    assert rows.height == 50
    assert abs(ours - theirs) <= our_half + their_half
    # Pinned to the first run: a plain mean of raw values (+0.30) would pass the check above.
    assert ours == pytest.approx(0.348, abs=0.005)


@pytest.mark.parametrize("country", ["ARG", "TCD"])
def test_argentina_and_chad_are_not_shown(country: str) -> None:
    # GSOY has no mean temperature for Argentina in 2004-2024 and none for Chad after 1977,
    # so neither has 21 covered years in 1991-2020: every row is kept but not shown.
    rows = series(country)

    assert not rows["shown"].any()
    assert "no 1991–2020 baseline" in set(rows["reason"])
