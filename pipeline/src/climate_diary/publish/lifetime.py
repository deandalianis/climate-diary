"""Hot days, frost days and rain in the first ten years of a life against the latest ten,
for every birth year and country (docs/design/lifetime.md)."""

import json
import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from functools import cache, lru_cache
from importlib.resources import files

import numpy as np
from numpy.polynomial import chebyshev

from climate_diary.publish import licences, site
from climate_diary.publish.tables import load_precision
from climate_diary.trends import stats

TREND_WINDOW = "since_1971"  # its last year is the last of the latest side
DAYS = "days"  # the unit of the day counts, the only ones that can be rare

MORE, FEWER, UNCLEAR, RARE = "more", "fewer", "unclear", "rare"
FEW_FIRST_YEARS, FEW_LATEST_YEARS = "few_first_years", "few_latest_years"


@dataclass(frozen=True)
class Rules:
    measurements: tuple[str, ...]
    side_years: int  # years on each side
    min_years: int  # of those, how many need a value
    first_birth_year: int
    interval: float
    rare_under_days: float


@cache
def load_rules() -> Rules:
    raw = json.loads(files(__package__).joinpath("lifetime.json").read_text("utf-8"))
    return Rules(**{**raw, "measurements": tuple(raw["measurements"])})


def _rounded(value: float, decimals: int) -> float | int:
    """Half to even, a whole number where the unit has no decimals, and never minus zero."""
    rounded = round(value, decimals)
    return int(rounded) if decimals == 0 else rounded + 0.0


@dataclass(frozen=True)
class Side:
    """The shown years of one side and their values."""

    years: tuple[int, ...]
    values: tuple[float, ...]

    @property
    def mean(self) -> float:
        return math.fsum(self.values) / len(self.values)


def side(record: Mapping[int, float], first: int, last: int) -> Side:
    years = tuple(year for year in range(first, last + 1) if year in record)
    return Side(years, tuple(record[year] for year in years))


def persistence(record: Mapping[int, float]) -> float:
    """How alike neighbouring years of a record are (`stats.persistence`)."""
    years = sorted(record)
    return stats.persistence(years, [record[year] for year in years])


@lru_cache(maxsize=4096)
def _inflation(offsets: tuple[int, ...], r1: float) -> float:
    """How much persistence inflates the variance of the mean of years so far apart."""
    years = np.asarray(offsets, dtype=np.float64)
    return float((r1 ** np.abs(years[:, None] - years[None, :])).sum()) / len(offsets)


@lru_cache(maxsize=4096)
def _variance_of_mean(part: Side, r1: float) -> tuple[float, float]:
    """The variance of a side's mean and the number of independent years it is worth.

    The sum of squares about the mean, divided by n - `_inflation`, is an unbiased variance
    of a year."""
    n = len(part.years)
    factor = _inflation(tuple(year - part.years[0] for year in part.years), r1)
    if min(part.values) == max(part.values):
        return 0.0, n / factor
    mean = part.mean
    squares = math.fsum((value - mean) ** 2 for value in part.values)
    return squares / (n - factor) * factor / n, n / factor


QUANTILE_NODES = 24  # leaves an error under 1e-13 at 95 %
MOST_DF = 18.0  # of two sides of ten years


@cache
def _quantile_curve(probability: float) -> tuple[float, ...]:
    """Student's t quantile as a polynomial of 1/df, from MOST_DF degrees of freedom to 1:
    the exact one takes milliseconds, and the stations need a million."""
    low, high = 1 / MOST_DF, 1.0
    nodes = np.cos(np.pi * (np.arange(QUANTILE_NODES) + 0.5) / QUANTILE_NODES)
    exact = [
        stats.student_t(probability, 1 / x)
        for x in ((low + high) / 2 + (high - low) / 2 * nodes).tolist()
    ]
    return tuple(chebyshev.chebfit(nodes, exact, QUANTILE_NODES - 1).tolist())


def _quantile(probability: float, df: float) -> float:
    if not 1.0 <= df <= MOST_DF:
        return stats.student_t(probability, df)
    x = (2 / df - 1 / MOST_DF - 1.0) / (1.0 - 1 / MOST_DF)
    after = beyond = 0.0  # Clenshaw's sum
    first, *rest = _quantile_curve(probability)
    for coefficient in reversed(rest):
        after, beyond = coefficient + 2 * x * after - beyond, after
    return first + x * after - beyond


def change_interval(
    first: Side, latest: Side, r1: float, interval: float = 0.95
) -> tuple[float, float]:
    """The interval of the change in the mean from `first` to `latest`: Welch's, with each
    side's variance and degrees of freedom allowing for persistence. With no spread on
    either side it has no width."""
    change = latest.mean - first.mean
    sides = [_variance_of_mean(part, r1) for part in (first, latest)]
    variance = sum(v for v, _ in sides)
    if variance == 0.0:
        return change, change
    below = sum(v * v / max(count - 1, 0.5) for v, count in sides)
    df = max(variance * variance / below, 1.0)
    half = _quantile(0.5 + interval / 2, df) * math.sqrt(variance)
    return change - half, change + half


def _described(part: Side, decimals: int, rules: Rules) -> dict[str, object]:
    """The years with values of one side, and its mean where they are enough."""
    enough = len(part.years) >= rules.min_years
    return {
        "years": len(part.years),
        "first_shown": part.years[0] if part.years else None,
        "last_shown": part.years[-1] if part.years else None,
        "value": _rounded(part.mean, decimals) if enough else None,
    }


def _verdict(low: float, high: float) -> str:
    if low > 0:
        return MORE
    return FEWER if high < 0 else UNCLEAR


def comparison(
    record: Mapping[int, float], last_year: int, unit: str, rules: Rules
) -> dict[str, object]:
    """The latest side of one shown series and a row for each birth year that has a value in
    its first ten years. `last_year` is the last of the latest side."""
    decimals = load_precision().decimals(unit)
    span = rules.side_years
    latest = side(record, last_year - span + 1, last_year)
    latest_side = _described(latest, decimals, rules)
    r1 = persistence(record)
    births = []
    for born in range(rules.first_birth_year, last_year - 2 * span + 2):
        first = side(record, born, born + span - 1)
        if not first.years:
            continue
        row: dict[str, object] = {
            "birth_year": born,
            **_described(first, decimals, rules),
            "change": None,
            "change_low": None,
            "change_high": None,
        }
        if latest_side["value"] is None:
            row["result"] = FEW_LATEST_YEARS
        elif row["value"] is None:
            row["result"] = FEW_FIRST_YEARS
        elif unit == DAYS and max(row["value"], latest_side["value"]) < rules.rare_under_days:
            row["result"] = RARE
        else:
            low, high = (
                _rounded(bound, decimals)
                for bound in change_interval(first, latest, r1, rules.interval)
            )
            # Of the rounded means, so that the three numbers of the sentence add up
            row["change"] = _rounded(latest_side["value"] - row["value"], decimals)
            row["change_low"], row["change_high"] = low, high
            row["result"] = _verdict(low, high)
        births.append(row)
    return {
        "latest": {"first_year": last_year - span + 1, "last_year": last_year, **latest_side},
        "births": births,
    }


def _shown(entry: Mapping[str, object]) -> dict[int, float]:
    """The shown values of a series file's measurement by year."""
    years = enumerate(entry["value"], start=entry["first_year"])
    return {year: value for year, value in years if value is not None}


def _last_years(entries: Sequence[tuple[str, Mapping[str, object]]]) -> dict[str, int]:
    """The last year of each measurement: the latest end of its trends since 1971 in any
    country, so that "the latest ten years" are the same years everywhere."""
    found: dict[str, int] = {}
    for measurement, entry in entries:
        for trend in entry["trends"]:
            if trend["period"] == TREND_WINDOW:
                found[measurement] = max(trend["last_year"], found.get(measurement, 0))
    return found


def documents(
    series: Mapping[str, Mapping[str, object]], data_version: str
) -> dict[str, dict[str, object]]:
    """One document for each country whose series file shows one of the measurements, from
    those files (`site.series_documents`), so its numbers follow from published ones."""
    rules = load_rules()
    shown = {
        code: {
            measurement: document["measurements"][measurement]
            for measurement in rules.measurements
            if document["measurements"].get(measurement, {}).get("status") == site.SHOWN
        }
        for code, document in series.items()
        if document["kind"] == "country"
    }
    last_years = _last_years([pair for entries in shown.values() for pair in entries.items()])
    out = {}
    for code, entries in shown.items():
        measurements = {
            measurement: {
                "source": entry["source"],
                "unit": entry["unit"],
                **comparison(_shown(entry), last_years[measurement], entry["unit"], rules),
            }
            for measurement, entry in entries.items()
            if measurement in last_years
        }
        if measurements:
            out[code] = {
                "schema_version": site.SCHEMA_VERSION,
                "data_version": data_version,
                "code": code,
                "name": series[code]["name"],
                "measurements": measurements,
            }
    return out


def last_years(built: Mapping[str, Mapping[str, object]]) -> dict[str, int]:
    """The last of the latest years of each measurement, the same in every document."""
    return {
        measurement: entry["latest"]["last_year"]
        for document in built.values()
        for measurement, entry in document["measurements"].items()
    }


def file_sources(document: Mapping[str, object]) -> set[str]:
    sources = {entry["source"] for entry in document["measurements"].values()}
    return {*sources, licences.BOUNDARIES}


def without_latest(built: Mapping[str, Mapping[str, object]]) -> dict[str, list[str]]:
    """The countries that cannot be compared for a measurement because too few of its latest
    years have values, by measurement."""
    found: dict[str, list[str]] = {}
    for code, document in sorted(built.items()):
        for measurement, entry in document["measurements"].items():
            if entry["latest"]["value"] is None:
                found.setdefault(measurement, []).append(code)
    return found
