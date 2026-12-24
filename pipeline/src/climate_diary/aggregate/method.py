"""The numbers of the method, from `method.json`."""

import json
from dataclasses import dataclass
from functools import cache
from importlib.resources import files
from typing import Literal

from climate_diary.measurements import load_measurements

Kind = Literal["difference", "ratio", "count"]
KINDS = ("difference", "ratio", "count")


class AggregateError(Exception):
    """The country series cannot be computed completely."""


@dataclass(frozen=True)
class Method:
    base_first: int
    base_last: int
    baseline_min_years: int
    box_degrees: float
    record_min_years: int
    gap_split_years: int
    coverage_min_share: float
    min_stations: int
    min_stations_small_country: int
    small_country_km2: float
    count_max_normal: float
    count_max_limit_share: float
    fit_tolerance: float
    fit_max_rounds: int
    resamples: int
    seed: int
    interval: float
    measurements: dict[str, Kind]
    never_below_zero: tuple[str, ...]
    world_min_land_share: float
    world_from_gridded: tuple[str, ...]
    region_min_land_share: float


@cache
def load_method() -> Method:
    raw = json.loads(files("climate_diary.aggregate").joinpath("method.json").read_text("utf-8"))
    known = load_measurements()
    for measurement, kind in raw["measurements"].items():
        if measurement not in known or kind not in KINDS:
            raise AggregateError(f"method.json: unknown measurement or kind: {measurement} {kind}")
    never_below_zero = tuple(raw["never_below_zero"])
    if not set(never_below_zero) <= set(raw["measurements"]):
        raise AggregateError("method.json: never_below_zero names a measurement not combined")
    return Method(
        base_first=raw["base_period"]["first"],
        base_last=raw["base_period"]["last"],
        baseline_min_years=raw["baseline_min_years"],
        box_degrees=raw["box_degrees"],
        record_min_years=raw["record_min_years"],
        gap_split_years=raw["gap_split_years"],
        coverage_min_share=raw["coverage_min_share"],
        min_stations=raw["min_stations"],
        min_stations_small_country=raw["min_stations_small_country"],
        small_country_km2=raw["small_country_km2"],
        count_max_normal=raw["count_max_normal"],
        count_max_limit_share=raw["count_max_limit_share"],
        fit_tolerance=raw["fit"]["tolerance"],
        fit_max_rounds=raw["fit"]["max_rounds"],
        resamples=raw["bootstrap"]["resamples"],
        seed=raw["bootstrap"]["seed"],
        interval=raw["bootstrap"]["interval"],
        measurements=dict(raw["measurements"]),
        never_below_zero=never_below_zero,
        world_min_land_share=raw["world"]["min_land_share"],
        world_from_gridded=tuple(raw["world"]["from_gridded"]),
        region_min_land_share=raw["region"]["min_land_share"],
    )
