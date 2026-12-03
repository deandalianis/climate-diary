"""The numbers of the method, from `method.json`."""

import json
from dataclasses import dataclass
from functools import cache
from importlib.resources import files


class TrendsError(Exception):
    """The decadal values and trends cannot be computed."""


@dataclass(frozen=True)
class Method:
    decade_years: int
    decade_min_shown: int
    normals: tuple[tuple[int, int], ...]
    normal_min_shown: int
    since: int
    min_share: float
    min_years: int
    interval: float
    smooth_span: int
    smooth_max_gap: int
    smooth_min_shown: int


@cache
def load_method() -> Method:
    raw = json.loads(files("climate_diary.trends").joinpath("method.json").read_text("utf-8"))
    return Method(
        decade_years=raw["decade"]["years"],
        decade_min_shown=raw["decade"]["min_shown"],
        normals=tuple((period["first"], period["last"]) for period in raw["normals"]),
        normal_min_shown=raw["normal_min_shown"],
        since=raw["trend"]["since"],
        min_share=raw["trend"]["min_share"],
        min_years=raw["trend"]["min_years"],
        interval=raw["trend"]["interval"],
        smooth_span=raw["smooth"]["span"],
        smooth_max_gap=raw["smooth"]["max_gap"],
        smooth_min_shown=raw["smooth"]["min_shown"],
    )
