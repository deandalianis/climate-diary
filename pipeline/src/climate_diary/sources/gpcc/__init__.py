"""Precipitation over land from rain gauges: the monthly analysis of the Global Precipitation
Climatology Centre (GPCC), for the world, its regions and the comparisons with them.

See docs/design/gpcc-precipitation.md.
"""

import json
from dataclasses import dataclass
from functools import cache
from importlib.resources import files

SOURCE = "gpcc"
LICENCE = (
    "CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/; open spatial data of Deutscher Wetterdienst, "
    "https://www.dwd.de/EN/service/legal_notice/legal_notice.html)"
)
CREDIT = (
    "Based on data from Deutscher Wetterdienst (DWD), Global Precipitation Climatology Centre "
    "(GPCC), averaged over areas and years by Climate Diary. Licence: CC BY 4.0 "
    "(https://creativecommons.org/licenses/by/4.0/). Data: "
    "https://doi.org/10.5676/DWD_GPCC/MONTHLY_V2025_100"
)
CITATION = (
    "Rustemeier, E., Finger, P., Schirmeister, Z. & Ziese, M. (2025): GPCC Precipitation "
    "Analysis Monthly Version 2025 at 1.0°: Monthly Land-Surface Precipitation Analysis for "
    "every Month from Rain-Gauges built on GTS-based and Historical Data, "
    "doi:10.5676/DWD_GPCC/MONTHLY_V2025_100"
)


@dataclass(frozen=True)
class Definition:
    """How the analysis is used (`gpcc.json`)."""

    measurement: str
    unit: str
    first_year: int
    last_year: int  # the edition is wrong in China after it
    gauged_months: int  # a cell counts as gauged in a year with a gauge in so many months
    min_gauged_share: float  # of an area's land, for a year to be shown
    min_valued_share: float  # of an area's land with values, for a year to have one
    without_data: tuple[str, ...]  # countries GPCC does not cover, left out of the world
    folder: str
    file: str
    file_years: int

    def names(self) -> list[str]:
        """The files that hold the years used, oldest first."""
        firsts = range(self.first_year, self.last_year + 1, self.file_years)
        return [self.file.format(first=y, last=y + self.file_years - 1) for y in firsts]


@cache
def load_definition() -> Definition:
    raw = json.loads(files(__package__).joinpath("gpcc.json").read_text("utf-8"))
    return Definition(**{**raw, "without_data": tuple(raw["without_data"])})
