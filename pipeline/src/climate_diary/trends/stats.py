"""Least-squares trend with an interval widened for persistence, Theil–Sen slope, and the
Student t quantile they need (no SciPy in the pipeline)."""

import math
from dataclasses import dataclass

import numpy as np
from numpy.typing import ArrayLike

EXACT = 1e-20  # residual sum of squares, relative to that of the values, taken as none


@dataclass(frozen=True)
class Fit:
    """An OLS slope per unit of x and its interval; r1 is the lag-1 autocorrelation of the
    residuals and n_eff the effective number of values it leaves."""

    slope: float
    low: float | None
    high: float | None
    r1: float
    n_eff: float


def _continued_fraction(a: float, b: float, x: float) -> float:
    """The continued fraction of the regularized incomplete beta function (modified
    Lentz's method, as in Numerical Recipes, 3rd ed., section 6.4)."""
    tiny = 1e-300
    c, d = 1.0, 1.0 - (a + b) * x / (a + 1.0)
    d = 1.0 / (d if abs(d) > tiny else tiny)
    result = d
    for m in range(1, 10_000):
        for numerator in (
            m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m)),
            -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1)),
        ):
            d = 1.0 + numerator * d
            d = 1.0 / (d if abs(d) > tiny else tiny)
            c = 1.0 + numerator / c
            c = c if abs(c) > tiny else tiny
            result *= d * c
        if abs(d * c - 1.0) < 1e-15:
            return result
    raise ArithmeticError("incomplete beta: continued fraction did not converge")


def _incomplete_beta(a: float, b: float, x: float) -> float:
    """The regularized incomplete beta function I_x(a, b)."""
    if x <= 0.0:
        return 0.0
    if x >= 1.0:
        return 1.0
    front = math.exp(
        math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b) + a * math.log(x) + b * math.log1p(-x)
    )
    if x < (a + 1.0) / (a + b + 2.0):
        return front * _continued_fraction(a, b, x) / a
    return 1.0 - front * _continued_fraction(b, a, 1.0 - x) / b


def _student_t_cdf(t: float, df: float) -> float:
    tail = 0.5 * _incomplete_beta(df / 2, 0.5, df / (df + t * t))
    return 1.0 - tail if t >= 0 else tail


def student_t(probability: float, df: float) -> float:
    """The quantile of Student's t with `df` degrees of freedom (any real df > 0)."""
    if not 0.0 < probability < 1.0 or df <= 0:
        raise ValueError("student_t needs 0 < probability < 1 and df > 0")
    if probability < 0.5:
        return -student_t(1.0 - probability, df)
    low, high = 0.0, 1.0
    while _student_t_cdf(high, df) < probability:
        low, high = high, high * 2
    for _ in range(200):
        middle = (low + high) / 2
        if middle in (low, high):
            break
        low, high = (middle, high) if _student_t_cdf(middle, df) < probability else (low, middle)
    return (low + high) / 2


def lag1_autocorrelation(years: np.ndarray, residuals: np.ndarray) -> float:
    """Lag-1 autocorrelation of residuals, from the pairs of years exactly one apart.

    Years either side of a gap are not paired (Dean, 2026-12-03). The sum of the products
    of the pairs is divided by the sum of squares of the years that belong to a pair, so a
    series without gaps gets the usual estimate sum(e_t e_t+1) / sum(e_t^2), a year with no
    neighbour does not dilute it, and it stays between -1 and 1. With no pair or no spread
    it is 0.
    """
    neighbours = np.diff(years) == 1
    if not neighbours.any():
        return 0.0
    paired = np.zeros(len(years), dtype=bool)
    paired[:-1] |= neighbours
    paired[1:] |= neighbours
    total = float(np.dot(residuals[paired], residuals[paired]))
    if total == 0.0:
        return 0.0
    products = float(np.dot(residuals[:-1][neighbours], residuals[1:][neighbours]))
    return products / total


@dataclass(frozen=True)
class _Line:
    slope: float
    error: float | None  # the slope's standard error; None without degrees of freedom
    r1: float
    n_eff: float


def _line(years: ArrayLike, values: ArrayLike) -> _Line:
    """The OLS slope with its standard error widened for lag-1 autocorrelation, as in Santer
    et al. (2000): n_eff = n (1 - r1) / (1 + r1), at most n (a negative r1 counts as none),
    and the residual variance is divided by n_eff - 2. No error when n_eff - 2 is under 1."""
    x = np.asarray(years, dtype=np.float64)
    y = np.asarray(values, dtype=np.float64)
    if x.size < 3 or x.size != y.size:
        raise ValueError("ols_trend needs at least 3 pairs of years and values")
    dx = x - x.mean()
    sxx = float(np.dot(dx, dx))
    slope = float(np.dot(dx, y - y.mean())) / sxx
    residuals = y - y.mean() - slope * dx
    n = float(x.size)
    total = float(np.dot(residuals, residuals))
    if total <= EXACT * float(np.dot(y, y)):
        # Rounding leaves residuals of about 1e-17, often all of one sign; their r1 means
        # nothing.
        return _Line(slope, 0.0, 0.0, n)
    r1 = lag1_autocorrelation(x, residuals)
    n_eff = n if r1 <= 0 else n * (1 - r1) / (1 + r1)
    if n_eff - 2 < 1:
        return _Line(slope, None, r1, n_eff)
    return _Line(slope, math.sqrt(total / (n_eff - 2) / sxx), r1, n_eff)


def persistence(years: ArrayLike, values: ArrayLike) -> float:
    """The lag-1 autocorrelation of values about their straight line; a negative one is 0."""
    return max(0.0, _line(years, values).r1)


def ols_trend(years: ArrayLike, values: ArrayLike, interval: float = 0.95) -> Fit:
    """OLS slope per year and its two-sided interval, widened for lag-1 autocorrelation
    (`_line`), with the quantile of Student's t with n_eff - 2 degrees of freedom. When
    n_eff - 2 is under 1 there is no interval (low and high are None). Values on a straight
    line, to rounding, give that line with an interval of no width.
    """
    line = _line(years, values)
    if line.error is None:
        return Fit(line.slope, None, None, line.r1, line.n_eff)
    if line.error == 0.0:
        return Fit(line.slope, line.slope, line.slope, line.r1, line.n_eff)
    half = student_t(0.5 + interval / 2, line.n_eff - 2) * line.error
    return Fit(line.slope, line.slope - half, line.slope + half, line.r1, line.n_eff)


def trend_p_value(years: ArrayLike, values: ArrayLike) -> tuple[float, float]:
    """The slope of `ols_trend` and the two-sided p-value of there being none: under 0.05
    where its 95 % interval leaves out zero. 1 where there is no interval."""
    line = _line(years, values)
    if line.error is None or line.slope == 0.0:
        return line.slope, 1.0
    if line.error == 0.0:
        return line.slope, 0.0
    t, df = line.slope / line.error, line.n_eff - 2
    return line.slope, _incomplete_beta(df / 2, 0.5, df / (df + t * t))


def theil_sen(years: ArrayLike, values: ArrayLike) -> float:
    """The median of the slopes between every pair of points (Sen 1968)."""
    x = np.asarray(years, dtype=np.float64)
    y = np.asarray(values, dtype=np.float64)
    first, second = np.triu_indices(x.size, k=1)
    run = x[second] - x[first]
    keep = run != 0
    return float(np.median((y[second] - y[first])[keep] / run[keep]))
