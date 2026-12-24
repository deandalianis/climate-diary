"""The ERA5 variables read from CCKP and what each may be used for (`variables.json`).

See docs/design/era5-measurements.md.
"""

import json
from dataclasses import dataclass
from functools import cache
from importlib.resources import files

STANDS_IN = "stands_in"  # shown where the stations make no series; has decades and trends
COMPARED = "compared"  # only a line beside a country's station series; no trend of its own
ROLES = (STANDS_IN, COMPARED)


@dataclass(frozen=True)
class Variable:
    measurement: str
    name: str  # as CCKP names it, such as "tasmax"
    unit: str
    file_units: tuple[str, ...]
    plausible: tuple[float, float]  # of a cell's yearly value, in `unit`
    role: str
    calculation: str | None = None  # how the file must say a year is made from its days

    @property
    def in_file(self) -> str:
        return grid_variable(self.name)


def grid_variable(name: str) -> str:
    """The name of a variable's yearly grid inside CCKP's file."""
    return f"timeseries-{name}-annual-mean"


@dataclass(frozen=True)
class SeaAir:
    """Where ERA5's daily maximum and minimum are those of the air over the sea: the normal of
    `above` less that of `below` is under `min_range`."""

    above: str
    below: str
    min_range: float


@cache
def _definitions() -> dict:
    return json.loads(files(__package__).joinpath("variables.json").read_text("utf-8"))


@cache
def load_sea_air() -> SeaAir:
    return SeaAir(**_definitions()["sea_air"])


@cache
def load_variables() -> dict[str, Variable]:
    """Every variable read, by the ID of the measurement it gives."""
    raw = _definitions()["variables"]
    variables = {
        measurement: Variable(
            measurement=measurement,
            name=entry["variable"],
            unit=entry["unit"],
            file_units=tuple(entry["file_units"]),
            plausible=tuple(entry["plausible"]),
            role=entry["role"],
            calculation=entry.get("calculation"),
        )
        for measurement, entry in raw.items()
    }
    unknown = sorted(v.role for v in variables.values() if v.role not in ROLES)
    if unknown:
        raise ValueError(f"variables.json: unknown role {unknown[0]!r}")
    return variables


def stands_in(measurement: str) -> bool:
    """Whether ERA5 may be the series shown for a measurement and have trends."""
    variable = load_variables().get(measurement)
    return variable is not None and variable.role == STANDS_IN
