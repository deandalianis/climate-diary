"""The smoothed (LOWESS) line charts draw over one country series, as a guide for the eye.

docs/design/country-trends.md, "The smoothed line", gives the rules.
"""

import numpy as np
import polars as pl

from climate_diary.trends.method import Method, load_method

SMOOTH_SCHEMA = pl.Schema({"year": pl.Int16, "anomaly_smooth": pl.Float64, "line": pl.Int16})


def _local_lines(years: np.ndarray, values: np.ndarray, span: int) -> np.ndarray:
    """At each year, the tricube-weighted least-squares line of the years around it,
    evaluated at that year.

    The window reaches half the span either side. Nearer than that to an end it reaches
    further the other way, so that it still covers `span` calendar years: on a series
    without gaps this is LOWESS with the nearest `span` points.
    """
    result = np.empty(len(years))
    for i, year in enumerate(years):
        reach = max(span / 2, span - 1 - (year - years[0]), span - 1 - (years[-1] - year))
        offset = years - year
        weight = np.clip(1 - (np.abs(offset) / reach) ** 3, 0, None) ** 3
        total = weight.sum()
        mean_offset = (weight * offset).sum() / total
        mean_value = (weight * values).sum() / total
        centred = offset - mean_offset
        slope = (weight * centred * (values - mean_value)).sum() / (weight * centred**2).sum()
        result[i] = mean_value - slope * mean_offset
    return result


def smoothed(
    rows: pl.DataFrame, method: Method | None = None, *, floor: float | None = None
) -> pl.DataFrame:
    """One row per shown year with an anomaly: its smoothed value and the number of the
    line it belongs to.

    A gap of more than `smooth_max_gap` years ends a line, and each line is smoothed from
    its own years only. Years in a stretch of under `smooth_min_shown` shown years have
    neither value nor line. `floor` is the lowest anomaly a count or total can have.
    """
    method = method or load_method()
    shown = rows.filter(pl.col("shown") & pl.col("anomaly").is_not_null()).sort("year")
    years = shown["year"].to_numpy().astype(np.float64)
    values = shown["anomaly"].to_numpy()
    breaks = np.flatnonzero(np.diff(years) - 1 > method.smooth_max_gap) + 1
    smooth: list[float | None] = []
    lines: list[int | None] = []
    drawn = 0
    for piece in np.split(np.arange(len(years)), breaks):
        if len(piece) < method.smooth_min_shown:
            smooth += [None] * len(piece)
            lines += [None] * len(piece)
            continue
        drawn += 1
        fitted = _local_lines(years[piece], values[piece], method.smooth_span)
        if floor is not None:
            fitted = np.maximum(fitted, floor)
        smooth += fitted.tolist()
        lines += [drawn] * len(piece)
    return pl.DataFrame(
        {"year": shown["year"], "anomaly_smooth": smooth, "line": lines}, schema=SMOOTH_SCHEMA
    )
