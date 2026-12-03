"""The trend statistics, checked against cases worked out by hand."""

import math

import numpy as np
import pytest

from climate_diary.trends.stats import lag1_autocorrelation, ols_trend, student_t, theil_sen


@pytest.mark.parametrize(
    ("df", "expected"),
    [
        # Closed forms: df 1 is the Cauchy distribution, tan(pi (p - 1/2)); for df 2,
        # t = (2p - 1) sqrt(2 / (4 p (1 - p))).
        (1, math.tan(math.pi * 0.475)),
        (2, 0.95 * math.sqrt(2 / (4 * 0.975 * 0.025))),
        # Printed tables of Student's t, two-sided 95 %.
        (3, 3.182446),
        (10, 2.228139),
        (30, 2.042272),
        (120, 1.979930),
    ],
)
def test_student_t_quantile(df: float, expected: float) -> None:
    assert student_t(0.975, df) == pytest.approx(expected, abs=1e-5)


def test_student_t_takes_fractional_degrees_of_freedom() -> None:
    # Effective sample sizes are not whole numbers; the quantile falls between neighbours.
    assert student_t(0.975, 3) > student_t(0.975, 3.5) > student_t(0.975, 4)
    assert student_t(0.5, 7.3) == pytest.approx(0.0, abs=1e-9)


def test_small_case_by_hand() -> None:
    # x = 2001..2005, y = 1, 3, 2, 5, 4. Mean x 2003, mean y 3.
    # Sxy = (-2)(-2) + (-1)(0) + 0 + (1)(2) + (2)(1) = 8, Sxx = 10: slope 0.8 a year.
    # Residuals -0.4, 0.8, -1.0, 1.2, -0.6; sum of squares 3.6.
    # Lag-1 products -0.32, -0.8, -1.2, -0.72: sum -3.04, r1 = -3.04 / 3.6 = -0.8444,
    # taken as 0, so n_eff = 5. s^2 = 3.6 / 3 = 1.2; SE = sqrt(1.2 / 10) = 0.346410.
    # t(0.975, 3) = 3.182446: half-width 1.102432 a year.
    fit = ols_trend([2001, 2002, 2003, 2004, 2005], [1, 3, 2, 5, 4])

    assert fit.slope == pytest.approx(0.8)
    assert fit.r1 == pytest.approx(-3.04 / 3.6)
    assert fit.n_eff == pytest.approx(5)
    assert fit.low == pytest.approx(0.8 - 1.102432, abs=1e-6)
    assert fit.high == pytest.approx(0.8 + 1.102432, abs=1e-6)


def test_persistence_widens_the_interval_by_hand() -> None:
    # x = 1..6, y = 0, 0, 0, 1, 1, 1 (a step). Mean x 3.5, mean y 0.5, Sxx = 17.5,
    # Sxy = (-2.5 - 1.5 - 0.5)(-0.5) + (0.5 + 1.5 + 2.5)(0.5) = 4.5: slope 9/35.
    # Fitted values 0.5 + (9/35)(x - 3.5) are -5, 4, 13, 22, 31, 40 over 35, so the
    # residuals over 35 are 5, -4, -13, 13, 4, -5; sum of squares 420 / 35^2.
    # Lag-1 products (over 35^2): -20, 52, -169, 52, -20: sum -105.
    # r1 = -105 / 420 = -0.25, so n_eff = 6 (a negative r1 counts as none).
    fit = ols_trend([1, 2, 3, 4, 5, 6], [0, 0, 0, 1, 1, 1])
    assert fit.slope == pytest.approx(9 / 35)
    assert fit.r1 == pytest.approx(-0.25)
    assert fit.n_eff == pytest.approx(6)

    # Red noise (AR(1), phi 0.6) has persistence: n_eff = n (1 - r1) / (1 + r1) is below n,
    # and the variance is divided by n_eff - 2 rather than n - 2.
    years = np.arange(1971, 2021)
    shocks = np.random.default_rng(3).normal(0.0, 0.2, years.size)
    red = np.zeros(years.size)
    for i in range(1, years.size):
        red[i] = 0.6 * red[i - 1] + shocks[i]
    persistent = ols_trend(years, red)
    r1 = persistent.r1
    assert r1 > 0.3
    assert persistent.n_eff == pytest.approx(50 * (1 - r1) / (1 + r1))
    residuals = red - np.polyval(np.polyfit(years, red, 1), years)
    sxx = float(((years - years.mean()) ** 2).sum())
    half = student_t(0.975, persistent.n_eff - 2) * math.sqrt(
        float((residuals**2).sum()) / (persistent.n_eff - 2) / sxx
    )
    assert persistent.high - persistent.slope == pytest.approx(half)
    naive = student_t(0.975, 48) * math.sqrt(float((residuals**2).sum()) / 48 / sxx)
    assert half > naive


def test_no_interval_when_persistence_leaves_too_few_values() -> None:
    # Three slow waves over 50 years: r1 near 1, n_eff - 2 under 1.
    years = np.arange(1971, 2021)
    fit = ols_trend(years, np.sin((years - 1971) / 50 * 2 * np.pi * 3))

    assert fit.n_eff < 3
    assert fit.low is None and fit.high is None


def test_lag1_pairs_only_years_one_apart() -> None:
    # Dean, 2026-12-03: years either side of a gap are not paired. Products are summed
    # over the pairs one year apart and divided by the sum of squares of the years in a
    # pair, so a complete series gives the usual estimate.
    residuals = np.array([1.0, -1.0, 2.0, 2.0, -2.0])
    complete = lag1_autocorrelation(np.array([1, 2, 3, 4, 5]), residuals)
    # products -1, -2, 4, -4: sum -3; sum of squares 14.
    assert complete == pytest.approx(-3 / 14)

    gappy = lag1_autocorrelation(np.array([1, 2, 3, 6, 7]), residuals)
    # pairs (1,2), (2,3), (6,7): products -1, -2, -4 = -7; 3 and 6 are not paired.
    assert gappy == pytest.approx(-7 / 14)

    # Year 5 has no neighbour: its residual stays out of the sum of squares.
    lonely = lag1_autocorrelation(np.array([1, 2, 5, 7, 8]), np.array([1.0, 1.0, 9.0, 2.0, 2.0]))
    # products 1 and 4 = 5; squares of years 1, 2, 7, 8: 1 + 1 + 4 + 4 = 10.
    assert lonely == pytest.approx(0.5)

    # A wave on paired years and small residuals on isolated ones cannot push r1 past 1.
    years = np.array(list(range(1971, 1994)) + list(range(1995, 2026, 2)))
    wave = np.where(years < 1994, 0.8 * np.sin((years - 1971) / 4), 1e-3)
    assert -1 <= lag1_autocorrelation(years, wave) <= 1

    assert lag1_autocorrelation(np.array([1, 3, 5]), np.array([1.0, -1.0, 1.0])) == 0.0
    assert lag1_autocorrelation(np.array([1, 2, 3]), np.zeros(3)) == 0.0


@pytest.mark.parametrize("n", [30, 55, 64])
@pytest.mark.parametrize(
    ("slope", "intercept"), [(0.0, 0.1), (0.0, 103.2), (0.01, 0.123), (1 / 3, 2.7)]
)
def test_exact_line_has_no_width(n: int, slope: float, intercept: float) -> None:
    # Rounding leaves residuals near 1e-17 of one sign; they must not read as persistence.
    years = list(range(1971, 1971 + n))
    fit = ols_trend(years, [intercept + slope * (y - 1971) for y in years])

    assert fit.slope == pytest.approx(slope, abs=1e-12)
    assert fit.low == pytest.approx(fit.slope)
    assert fit.high == pytest.approx(fit.slope)
    assert (fit.r1, fit.n_eff) == (0.0, n)


def test_theil_sen_by_hand() -> None:
    # Pairwise slopes of (1,1), (2,3), (3,2), (4,5), (5,4):
    # 2, 0.5, 4/3, 0.75, -1, 1, 1/3, 3, 1, -1 -> sorted -1, -1, 1/3, 0.5, 0.75, 1, 1, 4/3, 2, 3;
    # median (0.75 + 1) / 2.
    assert theil_sen([1, 2, 3, 4, 5], [1, 3, 2, 5, 4]) == pytest.approx(0.875)
    # One wild value does not move it.
    assert theil_sen([1, 2, 3, 4, 5], [0, 1, 2, 3, 40]) == pytest.approx(1.0)
