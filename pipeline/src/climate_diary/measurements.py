"""Source-independent measurements, defined in `measurements.json`."""

import json
from dataclasses import dataclass
from functools import cache
from importlib.resources import files


@dataclass(frozen=True)
class Measurement:
    id: str
    name: str
    unit: str


@cache
def load_measurements() -> dict[str, Measurement]:
    """Every measurement the pipeline knows, by ID (for example `temperature.mean`)."""
    raw = json.loads(files("climate_diary").joinpath("measurements.json").read_text("utf-8"))
    return {
        key: Measurement(id=key, name=value["name"], unit=value["unit"])
        for key, value in raw.items()
    }
