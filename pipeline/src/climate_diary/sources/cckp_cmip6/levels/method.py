"""The warming-level method: when a model reaches a level, how much a country has warmed
by then, and the range across models (docs/design/warming-levels.md, "Warming levels")."""

import warnings
from dataclasses import dataclass

import numpy as np

from climate_diary.sources.cckp_cmip6.levels import (
    BASELINE,
    MIN_MODELS,
    OBSERVED_WARMING,
    WINDOW_YEARS,
)

PERCENTILES = {"p10": 10.0, "median": 50.0, "p90": 90.0}


@dataclass(frozen=True)
class Summary:
    """One yearly file reduced to what the method needs: per year the global mean and
    each country's mean (NaN where a country has a missing cell)."""

    years: np.ndarray  # consecutive years
    global_mean: np.ndarray  # (years,)
    countries: tuple[str, ...]
    country_means: np.ndarray  # (countries, years)


@dataclass(frozen=True)
class Crossing:
    level: float
    first_year: int
    last_year: int
    global_change: float  # mean over the window, against the model's 1995–2014


def baseline_index(years: np.ndarray) -> np.ndarray:
    """Positions of 1995–2014 in `years`, which must hold all of them."""
    wanted = np.arange(BASELINE[0], BASELINE[1] + 1)
    positions = np.searchsorted(years, wanted)
    if positions[-1] >= len(years) or not np.array_equal(years[positions], wanted):
        raise ValueError(f"the years do not include all of {BASELINE[0]}–{BASELINE[1]}")
    return positions


def joined(historical: Summary, scenario: Summary) -> Summary:
    """The historical run followed by a scenario, which must start the year after it."""
    if historical.countries != scenario.countries:
        raise ValueError("the historical and scenario files have different countries")
    if scenario.years[0] != historical.years[-1] + 1:
        raise ValueError(
            f"the scenario starts in {scenario.years[0]}, not the year after the "
            f"historical run ends ({historical.years[-1]})"
        )
    return Summary(
        years=np.concatenate([historical.years, scenario.years]),
        global_mean=np.concatenate([historical.global_mean, scenario.global_mean]),
        countries=historical.countries,
        country_means=np.concatenate([historical.country_means, scenario.country_means], axis=1),
    )


def crossing(years: np.ndarray, global_change: np.ndarray, level: float) -> Crossing | None:
    """The first `WINDOW_YEARS` consecutive years whose mean global change (against the
    model's 1995–2014) is at least `level` − the observed warming to 1995–2014; None if
    no window reaches it."""
    if len(years) < WINDOW_YEARS:
        return None
    sums = np.cumsum(np.concatenate([[0.0], global_change]))
    means = (sums[WINDOW_YEARS:] - sums[:-WINDOW_YEARS]) / WINDOW_YEARS
    reached = np.flatnonzero(means >= level - OBSERVED_WARMING)
    if reached.size == 0:
        return None
    start = int(reached[0])
    return Crossing(
        level=level,
        first_year=int(years[start]),
        last_year=int(years[start + WINDOW_YEARS - 1]),
        global_change=float(means[start]),
    )


def model_run(
    series: Summary, levels: tuple[float, ...]
) -> tuple[list[Crossing], dict[float, np.ndarray]]:
    """For one model and scenario (historical and scenario joined): the crossings, and per
    level reached each country's change (its window mean minus its 1995–2014 mean; NaN
    where a year of either is missing)."""
    base = baseline_index(series.years)
    global_change = series.global_mean - series.global_mean[base].mean()
    country_base = series.country_means[:, base].mean(axis=1)
    crossings: list[Crossing] = []
    changes: dict[float, np.ndarray] = {}
    for level in levels:
        found = crossing(series.years, global_change, level)
        if found is None:
            continue
        start = int(np.flatnonzero(series.years == found.first_year)[0])
        window = series.country_means[:, start : start + WINDOW_YEARS].mean(axis=1)
        crossings.append(found)
        changes[level] = window - country_base
    return crossings, changes


def pooled(changes: list[np.ndarray]) -> np.ndarray:
    """A model's change per country: the mean over the scenarios that reach the level and
    have the country (NaN where none has it)."""
    stacked = np.vstack(changes)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # all-NaN columns stay NaN
        return np.nanmean(stacked, axis=0)


def across_models(values: np.ndarray) -> tuple[dict[str, float], int] | None:
    """The 10th percentile, median and 90th percentile of one country's model values (the
    NaN of models without it left out), and how many models are behind them; None with
    fewer than `MIN_MODELS`."""
    present = values[np.isfinite(values)]
    if present.size < MIN_MODELS:
        return None
    return (
        {name: float(np.percentile(present, q)) for name, q in PERCENTILES.items()},
        int(present.size),
    )
