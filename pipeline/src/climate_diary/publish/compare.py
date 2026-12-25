"""One series per place and measurement that can be set beside another's, and every country's
trend against its region's and the world's (docs/design/compare.md)."""

from collections.abc import Mapping
from dataclasses import dataclass, field
from functools import cached_property
from statistics import median

import polars as pl

from climate_diary import regions as m49
from climate_diary.country_series import WORLD
from climate_diary.headline import station_order
from climate_diary.publish import licences, site
from climate_diary.publish.restricted import Keys
from climate_diary.sources.gpcc import SOURCE as GPCC
from climate_diary.sources.gpcc import load_definition as load_gpcc
from climate_diary.trends.gridded import world_source
from climate_diary.trends.method import load_method
from climate_diary.trends.series import PER_DECADE, SINCE, window_trend
from climate_diary.trends.stats import ols_trend

HIGHER, LOWER, UNCLEAR = "higher", "lower", "unclear"
ALONE = "alone"  # the region's mean is that country's series alone in every year
NO_SERIES = "no_series"  # the region or the world has no shown series
NO_TREND = "no_trend"  # too few common years; `reason` says which rule failed
SHARE_DECIMALS = 3
DIFFERENCE_DECIMALS = 6  # clears what subtracting two rounded values leaves


def since() -> str:
    """The period every comparison and the ranking are over."""
    return SINCE.format(year=load_method().since)


def source_of(measurement: str) -> str:
    """The one source all comparisons of a measurement use."""
    return world_source(measurement) or station_order(measurement)[0]


def compared(info: Mapping[str, site.MeasurementInfo]) -> list[str]:
    """The measurements that can be compared: on the map and with anomalies."""
    return [m.id for m in info.values() if m.map and m.anomaly_unit is not None]


@dataclass(frozen=True)
class Line:
    """The like-for-like series of one place and measurement."""

    rows: pl.DataFrame  # by year
    status: str
    trend: Mapping[str, object] | None  # its trend since 1971, given or not

    @cached_property
    def shown(self) -> dict[int, dict[str, object]]:
        """The rows of the shown years; none unless the whole series is shown."""
        if self.status != site.SHOWN:
            return {}
        rows = self.rows.filter(pl.col("shown") & pl.col("anomaly").is_not_null())
        return {row["year"]: row for row in rows.iter_rows(named=True)}


Lines = dict[str, dict[str, Line]]  # by measurement and code


def lines(
    all_series: pl.DataFrame, trends: pl.DataFrame, info: Mapping[str, site.MeasurementInfo]
) -> Lines:
    """Every place's like-for-like series of every measurement that has them."""
    period = trends.filter(pl.col("period") == since())
    trend_of = {
        (row["source"], row["country"], row["measurement"]): row
        for row in period.iter_rows(named=True)
    }
    found: Lines = {}
    for measurement in compared(info):
        source = source_of(measurement)
        rows = all_series.filter(
            (pl.col("measurement") == measurement) & (pl.col("source") == source)
        )
        of_measurement = {
            code: Line(
                own.sort("year"),
                site.series_status(own),
                trend_of.get((source, code, measurement)),
            )
            for (code,), own in rows.group_by("country", maintain_order=True)
        }
        if of_measurement:
            found[measurement] = of_measurement
    return found


@dataclass(frozen=True)
class Areas:
    """The places countries are compared with, and the land that weights them."""

    land_km2: Mapping[str, float]
    regions: Mapping[str, m49.Region] = field(default_factory=lambda: m49.load_regions())

    def region_of(self, country: str) -> str | None:
        """The finest region a country is in."""
        for code, region in self.regions.items():
            if region.level == m49.SUBREGION and country in region.countries:
                return code
        return None

    def members(self, code: str) -> frozenset[str]:
        """The countries of a region or of the world."""
        return frozenset(self.land_km2) if code == WORLD else self.regions[code].countries

    def of(self, country: str) -> list[str]:
        """What a country is compared with: its region, where it has one, and the world."""
        region = self.region_of(country)
        return [WORLD] if region is None else [region, WORLD]


def regions_document(areas: Areas, data_version: str) -> dict[str, object] | None:
    """Every region with a country of the boundary file, its land and each country's share."""
    found = {}
    for code, region in areas.regions.items():
        land = {c: areas.land_km2[c] for c in sorted(region.countries) if c in areas.land_km2}
        total = sum(land.values())
        if not land:
            continue
        found[code] = {
            "name": region.name,
            "m49": region.m49,
            "level": region.level,
            "continent": region.continent,
            "land_km2": round(total),
            "countries": {c: round(km2 / total, SHARE_DECIMALS) for c, km2 in land.items()},
        }
    if not found:
        return None
    return {
        "schema_version": site.SCHEMA_VERSION,
        "data_version": data_version,
        "regions": found,
    }


def rounded(value: float | None, decimals: int) -> float | None:
    """Rounded, and never minus zero."""
    return None if value is None else round(value, decimals) + 0.0


def difference(
    here: Mapping[int, float], there: Mapping[int, float], last: int, decimals: int
) -> dict[str, object]:
    """The trend of `here` less `there`, yearly anomalies, over the years since 1971 both
    have: both rates, their difference per decade and its interval, or why there is none."""
    method = load_method()
    years = [year for year in sorted(here) if year in there and method.since <= year <= last]
    gap = [round(here[year] - there[year], DIFFERENCE_DECIMALS) for year in years]
    table = pl.DataFrame(
        {"year": years, "anomaly": gap}, schema={"year": pl.Int16, "anomaly": pl.Float64}
    )
    fit = window_trend(table, since(), method.since, last, method)
    result: dict[str, object] = {
        "first_year": years[0] if years else None,
        "last_year": years[-1] if years else None,
        "years": len(years),
        **dict.fromkeys(("rate", "other_rate", "difference", "low", "high")),
        "result": NO_TREND,
        "reason": fit["reason"],
    }
    if fit["given"]:
        low, high = rounded(fit["rate_low"], decimals), rounded(fit["rate_high"], decimals)
        rate, other = (
            rounded(ols_trend(years, [own[year] for year in years]).slope * PER_DECADE, decimals)
            for own in (here, there)
        )
        result.update(
            rate=rate,
            other_rate=other,
            # Of the rounded rates, so that the three numbers add up
            difference=rounded(rate - other, decimals),
            low=low,
            high=high,
            result=HIGHER if low > 0 else LOWER if high < 0 else UNCLEAR,
        )
    return result


def comparison(
    country: str, other: str, places: Mapping[str, Line], areas: Areas, decimals: int
) -> dict[str, object]:
    """A shown country series against that of `other`, its region or the world."""
    line, area = places[country], places.get(other)
    if area is None or not area.shown:
        return {"with": other, "result": NO_SERIES}
    last = area.trend["last_year"] if area.trend else max(area.shown)
    first = load_method().since
    here = {year: row["anomaly"] for year, row in line.shown.items()}
    there = {year: row["anomaly"] for year, row in area.shown.items()}
    members = {code: set(places[code].shown) for code in areas.members(other) if code in places}
    # GPCC's area is all its land, also where a country has no series of its own to compare
    whole = []
    if area.rows["source"][0] == GPCC:
        left_out = load_gpcc().without_data
        whole = [c for c in areas.members(other) if c in areas.land_km2 and c not in left_out]
    shares, alone = [], 0
    for year in sorted(here.keys() & there.keys()):
        if not first <= year <= last:
            continue
        behind = whole or [code for code, years in members.items() if year in years]
        if behind == [country]:
            alone += 1
            del there[year]  # the difference is zero by construction
        else:
            land = sum(areas.land_km2[code] for code in behind)
            shares.append(areas.land_km2[country] / land)
    if alone and not shares:
        return {"with": other, "result": ALONE}
    return {
        "with": other,
        "share": round(median(shares), SHARE_DECIMALS) if shares else None,
        "years_alone": alone,
        **difference(here, there, last, decimals),
    }


def documents(
    places: Lines,
    smoothed: pl.DataFrame,
    info: Mapping[str, site.MeasurementInfo],
    countries_doc: Mapping[str, Mapping[str, object]],
    areas: Areas,
    data_version: str,
) -> dict[str, dict[str, object]]:
    """One document per country, region and the world with a like-for-like series."""
    keys = ("source", "country", "measurement")
    smooth_of = {key: rows for key, rows in smoothed.group_by(*keys)}
    found: dict[str, dict[str, object]] = {}
    for measurement, of_measurement in places.items():
        m = info[measurement]
        for code, line in of_measurement.items():
            country = code in areas.land_km2
            entry: dict[str, object] = {"source": source_of(measurement), "status": line.status}
            if line.shown:
                smooth = smooth_of.get((entry["source"], code, measurement))
                entry.update(_series(line, smooth, m, area=not country))
                if country:
                    entry["comparisons"] = [
                        comparison(code, other, of_measurement, areas, m.trend_decimals)
                        for other in areas.of(code)
                    ]
            document = found.setdefault(
                code,
                {
                    "schema_version": site.SCHEMA_VERSION,
                    "data_version": data_version,
                    "code": code,
                    "name": countries_doc[code]["name"],
                    "kind": "country" if country else "world" if code == WORLD else "region",
                    "measurements": {},
                },
            )
            document["measurements"][measurement] = entry
    return found


def _series(
    line: Line, smooth: pl.DataFrame | None, m: site.MeasurementInfo, *, area: bool
) -> dict[str, object]:
    years = range(min(line.shown), max(line.shown) + 1)
    of_year = {} if smooth is None else {row["year"]: row for row in smooth.to_dicts()}
    smooth_of = [of_year.get(year, {}) for year in years]
    entry: dict[str, object] = {
        "anomaly_unit": m.anomaly_unit,
        "first_year": years[0],
        "anomaly": [line.shown[y]["anomaly"] if y in line.shown else None for y in years],
        "anomaly_smooth": [row.get("anomaly_smooth") for row in smooth_of],
        "smooth_line": [row.get("line") for row in smooth_of],
    }
    if area and line.shown[years[0]]["stations"] is not None:  # a mean of countries
        entry["land_share"] = [
            line.shown[y]["coverage"] if y in line.shown else None for y in years
        ]
    if line.rows["source"][0] == GPCC:
        entry["gauged_share"] = [
            line.shown[y]["coverage"] if y in line.shown else None for y in years
        ]
    if line.trend is not None:
        columns = ("first_year", "last_year", "years", "rate", "rate_low", "rate_high", "reason")
        entry["trend"] = {name: line.trend[name] for name in columns}
    return entry


def file_sources(document: Mapping[str, object]) -> set[str]:
    sources = {entry["source"] for entry in document["measurements"].values()}
    return {*sources, licences.BOUNDARIES}


def _compared_with(entry: Mapping[str, object]) -> list[str]:
    """The areas a comparison of the entry holds something of."""
    return [
        c["with"] for c in entry.get("comparisons", []) if c["result"] not in (ALONE, NO_SERIES)
    ]


def restricted_sources(document: Mapping[str, object], is_restricted: Keys) -> set[str]:
    """The sources whose restricted series the file holds: the place's own, and those of the
    region and world whose values a comparison holds."""
    return {
        entry["source"]
        for measurement, entry in document["measurements"].items()
        for code in (document["code"], *_compared_with(entry))
        if is_restricted(entry["source"], code, measurement)
    }
