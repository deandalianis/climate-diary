"""Countries by how fast their mean temperature has risen, with how sure each place is and the
station records behind it (docs/design/compare.md, "The ranking")."""

from collections.abc import Mapping
from dataclasses import dataclass
from itertools import combinations
from statistics import median

import polars as pl

from climate_diary.publish import licences, site
from climate_diary.publish.compare import (
    SHARE_DECIMALS,
    Areas,
    Line,
    difference,
    since,
    source_of,
)
from climate_diary.publish.restricted import Keys
from climate_diary.trends.method import load_method
from climate_diary.trends.stats import trend_p_value

FILE = "ranking.json"
MEASUREMENT = "temperature.mean"
NO_STATIONS = "no_stations"


@dataclass(frozen=True)
class Place:
    place: int
    best: int
    worst: int


def places(
    rates: Mapping[str, float], anomalies: Mapping[str, Mapping[int, float]], interval: float
) -> dict[str, Place]:
    """Each country's place by rate, one more than the countries with a higher one, and the
    range its true place is in.

    The trend of the difference of every two countries is tested over the years both have.
    Each country's tests are corrected together (Bonferroni), so that with about the
    probability `interval` none of them names a faster country wrongly.
    """
    above = dict.fromkeys(rates, 0)
    below = dict.fromkeys(rates, 0)
    limit = (1 - interval) / max(len(rates) - 1, 1)
    for one, two in combinations(rates, 2):
        if rates[one] == rates[two]:
            continue
        a, b = anomalies[one], anomalies[two]
        years = [year for year in a if year in b]
        _, p = trend_p_value(years, [a[year] - b[year] for year in years])
        if p >= limit:
            continue
        faster, slower = (one, two) if rates[one] > rates[two] else (two, one)
        above[slower] += 1
        below[faster] += 1
    return {
        code: Place(
            place=1 + sum(other > rate for other in rates.values()),
            best=1 + above[code],
            worst=len(rates) - below[code],
        )
        for code, rate in rates.items()
    }


def _in_window(rows: pl.DataFrame, column: str, first: int, last: int) -> list[float]:
    """A yearly column over every year of the window, 0 in a year without a row."""
    of_year = dict(rows.select("year", column).drop_nulls().iter_rows())
    return [of_year.get(year, 0) for year in range(first, last + 1)]


def _station(
    code: str, rows: pl.DataFrame | None, trend: Mapping[str, object] | None, era5: Line, last: int
) -> dict[str, object]:
    """The station record behind a country's mean temperature: how much there is, its trend
    and how far that is from ERA5's over the same years."""
    first = load_method().since
    if rows is None:
        return {"status": NO_STATIONS, "stations": 0, "land_share": 0.0, "years": 0}
    shown = rows.filter(pl.col("shown") & pl.col("year").is_between(first, last))
    status = site.series_status(rows)
    found: dict[str, object] = {
        "source": rows["source"][0],
        "status": status,
        "stations": round(median(_in_window(rows, "stations", first, last))),
        "land_share": round(
            median(_in_window(rows, "station_land_share", first, last)), SHARE_DECIMALS
        ),
        "years": shown.height,
    }
    if status == site.SHOWN and trend is not None:
        found["trend"] = {
            name: trend[name]
            for name in ("first_year", "last_year", "rate", "rate_low", "rate_high", "reason")
        }
        if trend["given"]:
            here = dict(shown.select("year", "anomaly").iter_rows())
            there = {year: row["anomaly"] for year, row in era5.shown.items()}
            decimals = site.trend_decimals(rows["anomaly_unit"][0])
            found["less_era5"] = difference(here, there, trend["last_year"], decimals)
    return found


def document(
    lines: Mapping[str, Line],
    all_series: pl.DataFrame,
    trends: pl.DataFrame,
    station_sources: Mapping[tuple[str, str], str],
    countries_doc: Mapping[str, Mapping[str, object]],
    areas: Areas,
    data_version: str,
) -> dict[str, object] | None:
    """The ranking, by place and then name; None without an ERA5 trend for two countries.
    `lines` holds the ERA5 series of every place (`compare.lines`)."""
    method = load_method()
    ranked = {
        code: line
        for code, line in lines.items()
        if code in areas.land_km2 and line.shown and line.trend and line.trend["given"]
    }
    if len(ranked) < 2:
        return None
    last = max(line.trend["last_year"] for line in ranked.values())
    anomalies = {
        code: {
            year: row["anomaly"] for year, row in line.shown.items() if method.since <= year <= last
        }
        for code, line in ranked.items()
    }
    rates = {code: line.trend["rate"] for code, line in ranked.items()}
    place_of = places(rates, anomalies, method.interval)

    keys = ("source", "country")
    station_rows = {
        key: rows.sort("year")
        for key, rows in all_series.filter(
            (pl.col("measurement") == MEASUREMENT) & pl.col("stations").is_not_null()
        ).group_by(*keys)
    }
    station_trends = {
        (row["source"], row["country"]): row
        for row in trends.filter(
            (pl.col("measurement") == MEASUREMENT) & (pl.col("period") == since())
        ).iter_rows(named=True)
    }
    rows = []
    for code, line in ranked.items():
        key = (station_sources.get((code, MEASUREMENT)), code)
        rows.append(
            {
                "code": code,
                "name": countries_doc[code]["name"],
                "region": areas.region_of(code),
                "place": place_of[code].place,
                "best": place_of[code].best,
                "worst": place_of[code].worst,
                "rate": line.trend["rate"],
                "rate_low": line.trend["rate_low"],
                "rate_high": line.trend["rate_high"],
                "station": _station(
                    code, station_rows.get(key), station_trends.get(key), line, last
                ),
            }
        )
    rows.sort(key=lambda row: (row["place"], row["name"], row["code"]))
    half = len(rows) / 2
    return {
        "schema_version": site.SCHEMA_VERSION,
        "data_version": data_version,
        "measurement": MEASUREMENT,
        "source": source_of(MEASUREMENT),
        "anomaly_unit": next(iter(ranked.values())).rows["anomaly_unit"].drop_nulls()[0],
        "first_year": method.since,
        "last_year": last,
        "interval": method.interval,
        # How little the ranges settle, for the text above the table
        "upper_half": sum(row["worst"] <= half for row in rows),
        "lower_half": sum(row["best"] > half for row in rows),
        "median_range": round(median(row["worst"] - row["best"] + 1 for row in rows)),
        "rows": rows,
    }


def file_sources(built: Mapping[str, object]) -> set[str]:
    stations = {row["station"]["source"] for row in built["rows"] if "source" in row["station"]}
    return {built["source"], licences.BOUNDARIES, *stations}


def restricted_sources(built: Mapping[str, object], is_restricted: Keys) -> set[str]:
    """The station sources whose restricted series give a row its station figures."""
    return {
        row["station"]["source"]
        for row in built["rows"]
        if "source" in row["station"]
        and is_restricted(row["station"]["source"], row["code"], built["measurement"])
    }
