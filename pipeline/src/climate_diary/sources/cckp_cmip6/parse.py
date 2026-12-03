"""The CCKP API calls for the CMIP6 anomalies, and their answers."""

import json
import math

PERIODS = ((2020, 2039), (2040, 2059), (2060, 2079), (2080, 2099))
SCENARIOS = ("ssp119", "ssp126", "ssp245", "ssp370", "ssp585")
PERCENTILES = ("median", "p10", "p90")
CODES = {"KSV": "XKX"}  # Kosovo has no ISO code; CCKP's is its own
PLAUSIBLE_C = (-10.0, 25.0)  # a 20-year mean temperature anomaly against 1995-2014

# country -> (scenario, percentile) -> anomaly in °C
Values = dict[str, dict[tuple[str, str], float]]


class FileError(Exception):
    """An answer is not the complete, plausible data asked for."""


def cckp_path(period: tuple[int, int]) -> str:
    """The CCKP dataset path of one period's anomalies, for every country."""
    first, last = period
    return (
        f"cmip6-x0.25_climatology_tas_anomaly_annual_{first}-{last}_{','.join(PERCENTILES)}_"
        f"{','.join(SCENARIOS)}_ensemble_all_mean/all_countries"
    )


def _mapping(value: object, what: str) -> dict:
    # CCKP answers an unknown variable or area with HTTP 200, "success" and empty data.
    if not value:
        raise FileError(f"{what} is empty")
    if not isinstance(value, dict):
        raise FileError(f"{what} is not an object")
    return value


def _number(cell: object, key: str, where: str) -> float:
    if not isinstance(cell, dict) or list(cell) != [key]:
        raise FileError(f"{where}: expected one value under {key!r}, got {cell!r}")
    value = cell[key]
    if isinstance(value, bool) or not isinstance(value, float | int) or not math.isfinite(value):
        raise FileError(f"{where}: {value!r} is not a number")
    if not PLAUSIBLE_C[0] <= value <= PLAUSIBLE_C[1]:
        raise FileError(f"{where}: an anomaly of {value} °C is implausible")
    return float(value)


def parse_response(data: bytes, period: tuple[int, int]) -> Values:
    """Every country's values of one answer, which must hold every scenario and percentile
    for the same countries."""
    try:
        content = json.loads(data)
        status = content["metadata"]["status"]
    except (ValueError, KeyError, TypeError) as error:
        raise FileError(f"not a CCKP JSON answer: {error}") from error
    if status != "success":
        raise FileError(f"CCKP answered with status {status!r}")

    percentiles = _mapping(content.get("data"), "data")
    key = f"{period[0]}-07"
    values: Values = {}
    countries: set[str] | None = None
    for percentile in PERCENTILES:
        scenarios = _mapping(percentiles.get(percentile), f"data.{percentile}")
        for scenario in SCENARIOS:
            where = f"data.{percentile}.{scenario}"
            cells = _mapping(scenarios.get(scenario), where)
            if countries is None:
                countries = set(cells)
            elif set(cells) != countries:
                differing = ", ".join(sorted(countries ^ set(cells)))
                raise FileError(f"{where}: not the same countries as elsewhere ({differing})")
            for code, cell in cells.items():
                country = CODES.get(code, code)
                values.setdefault(country, {})[scenario, percentile] = _number(
                    cell, key, f"{where}.{code}"
                )
    for country, cells in values.items():
        for scenario in SCENARIOS:
            low, median, high = (cells[scenario, p] for p in ("p10", "median", "p90"))
            if not low <= median <= high:
                raise FileError(
                    f"{country} {scenario}: percentiles out of order ({low}, {median}, {high})"
                )
    return values
