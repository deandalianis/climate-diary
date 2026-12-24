"""The weather station that answers for a town, by measurement and birth year: the files
behind the towns of "Weather in your lifetime" (docs/design/lifetime.md, "Towns").

A station can answer for a town within a distance and a height difference, for the birth
years whose first ten years its record holds. The nearest such station is taken.
"""

import io
import json
import lzma
import math
from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass
from functools import cache
from importlib.resources import files

import numpy as np
import polars as pl

from climate_diary.aggregate.series import split_records
from climate_diary.assign.boundaries import GEOD, Country, read_boundaries
from climate_diary.assign.stations import Locator
from climate_diary.publish import licences, lifetime, restricted, site
from climate_diary.publish.inputs import Inputs
from climate_diary.publish.site import MeasurementInfo
from climate_diary.publish.tables import round_by_unit
from climate_diary.quality.rules import USED
from climate_diary.sources.geonames import SNAPSHOT, SOURCE
from climate_diary.sources.geonames.run import LANGUAGE_SEPARATOR, NAME_SEPARATOR

STATION_SOURCE = "gsoy"  # the only one with day counts and rain
EARTH_KM = 6371.0
SCHEMA_VERSION = 1
TOWN_SCHEMA = {
    "id": pl.Int64,
    "name": pl.String,
    "other_names": pl.String,
    "latitude": pl.Float64,
    "longitude": pl.Float64,
    "height": pl.Float64,
    "country": pl.String,
    "region": pl.String,
    "population": pl.Int64,
}

# By town and measurement: station, km, metres higher
Answers = dict[int, dict[str, list[tuple[int, int, int]]]]


@dataclass(frozen=True)
class Rules:
    max_km: float
    max_height_difference_m: float
    min_values: int  # years with a value in the part of a record that is used
    gap_years: int  # so many missing years start a new record
    part_bytes: int  # a country's file above this is cut in two
    min_part_towns: int  # but never into parts of fewer towns


@cache
def load_rules() -> Rules:
    return Rules(**json.loads(files(__package__).joinpath("town-rules.json").read_text("utf-8")))


@dataclass(frozen=True)
class TownFile:
    path: str
    document: dict[str, object]
    sources: set[str]
    restricted: set[str]


@dataclass(frozen=True)
class Record:
    """The part of a station's values of one measurement that can answer for a town."""

    values: dict[int, float]
    restricted: bool
    births: int  # one bit per birth year whose first ten years have enough values


def read_snapshot() -> pl.DataFrame:
    """The town list of the repository (`climate-diary towns`)."""
    data = files(__package__).joinpath(SNAPSHOT).read_bytes()
    return pl.read_csv(
        io.BytesIO(lzma.decompress(data)),
        separator="\t",
        quote_char=None,
        schema=TOWN_SCHEMA,
    )


def _points(latitudes: np.ndarray, longitudes: np.ndarray) -> np.ndarray:
    """Points on the unit sphere, so that nearness needs no care at the 180th meridian."""
    latitude, longitude = np.radians(latitudes), np.radians(longitudes)
    return np.column_stack(
        [
            np.cos(latitude) * np.cos(longitude),
            np.cos(latitude) * np.sin(longitude),
            np.sin(latitude),
        ]
    )


def pairs_within(
    towns: pl.DataFrame, others: pl.DataFrame, km: float, block: int = 2000
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """The rows of `towns` and `others` within `km` of each other on the ellipsoid, and
    their distance, by town, then distance."""
    here = [towns[name].to_numpy() for name in ("latitude", "longitude")]
    there = [others[name].to_numpy() for name in ("latitude", "longitude")]
    a, b = _points(*here), _points(*there)
    nearest_cosine = math.cos(min(km * 1.01 / EARTH_KM, math.pi))  # the ellipsoid: under 1 %
    found = []
    for start in range(0, len(a), block):
        i, j = np.nonzero(a[start : start + block] @ b.T >= nearest_cosine)
        found.append((i + start, j))
    i = np.concatenate([pair[0] for pair in found]) if found else np.empty(0, np.int64)
    j = np.concatenate([pair[1] for pair in found]) if found else np.empty(0, np.int64)
    metres = GEOD.inv(here[1][i], here[0][i], there[1][j], there[0][j])[2]
    distance = np.asarray(metres, dtype=np.float64) / 1000
    near = distance <= km
    i, j, distance = i[near], j[near], distance[near]
    order = np.lexsort((j, distance, i))
    return i[order], j[order], distance[order]


def with_countries(towns: pl.DataFrame, countries: Sequence[Country]) -> pl.DataFrame:
    """The towns of the site's countries, with `iso3`: the country GeoNames gives where the
    site has it, else the one whose shape holds the town."""
    by_iso2 = {country.iso2: country.iso3 for country in countries}
    codes = [by_iso2.get(code) for code in towns["country"]]
    unknown = [row for row, code in enumerate(codes) if code is None]
    if unknown and countries:
        rest = towns[unknown]
        held = Locator(countries).containing(
            rest["longitude"].to_numpy(), rest["latitude"].to_numpy()
        )
        for row, index in zip(unknown, held.tolist(), strict=True):
            codes[row] = countries[index].iso3 if index >= 0 else None
    return towns.with_columns(iso3=pl.Series(codes, dtype=pl.String)).filter(
        pl.col("iso3").is_not_null()
    )


def _births(years: Collection[int], last_year: int, rules: lifetime.Rules) -> int:
    """The birth years a record can answer for, one bit each from the first."""
    span, found = rules.side_years, 0
    for bit, born in enumerate(range(rules.first_birth_year, last_year - 2 * span + 2)):
        if sum(year in years for year in range(born, born + span)) >= rules.min_years:
            found |= 1 << bit
    return found


def usable_records(
    values: pl.DataFrame, last_years: Mapping[str, int], rules: Rules, sides: lifetime.Rules
) -> dict[str, dict[str, Record]]:
    """By measurement and station, the record after its last long gap, where it is long
    enough, has enough of the latest years and can answer for a birth year. `values`:
    measurement, station, year, value and restricted."""
    found: dict[str, dict[str, Record]] = {}
    for measurement, last_year in last_years.items():
        rows = values.filter(
            (pl.col("measurement") == measurement) & (pl.col("year") <= last_year)
        ).sort("station", "year")
        if rows.is_empty():
            continue
        number = split_records(rows["station"].to_numpy(), rows["year"].to_numpy(), rules.gap_years)
        records = (
            rows.with_columns(record=number)
            .group_by("station", "record", maintain_order=True)
            .agg("year", "value", pl.col("restricted").any())
            .group_by("station", maintain_order=True)
            .last()
            .filter(pl.col("year").list.len() >= rules.min_values)
        )
        own = found.setdefault(measurement, {})
        latest = range(last_year - sides.side_years + 1, last_year + 1)
        for station, years, amounts, held in records.select(
            "station", "year", "value", "restricted"
        ).iter_rows():
            record = dict(zip(years, amounts, strict=True))
            if sum(year in record for year in latest) < sides.min_years:
                continue
            if births := _births(record.keys(), last_year, sides):
                own[station] = Record(record, held, births)
    return found


def choices(candidates: Sequence[tuple[int, int]]) -> list[int]:
    """Of candidates (an index and the birth years it answers for), nearest first, those
    that answer for a birth year no nearer one does."""
    answered, kept = 0, []
    for index, births in candidates:
        if births & ~answered:
            answered |= births
            kept.append(index)
    return kept


def _columns(rows: Sequence[Mapping[str, object]]) -> dict[str, list[object]]:
    return {name: [row[name] for row in rows] for name in rows[0]}


def _record_document(
    record: Record, info: MeasurementInfo, last_year: int, rules: lifetime.Rules
) -> dict[str, object]:
    """A record, its latest side, and a row per birth year it can answer for."""
    compared = lifetime.comparison(record.values, last_year, info.unit, rules)
    latest = compared["latest"]
    first, last = min(record.values), max(record.values)
    values = [record.values.get(year) for year in range(first, last + 1)]
    if info.decimals == 0:
        values = [None if value is None else int(value) for value in values]
    return {
        "restricted": record.restricted,
        "first_year": first,
        "values": values,
        "latest": {key: latest[key] for key in ("years", "first_shown", "last_shown", "value")},
        "births": _columns([row for row in compared["births"] if row["value"] is not None]),
    }


def _halves(towns: pl.DataFrame) -> tuple[pl.DataFrame, pl.DataFrame]:
    """The towns cut at the middle one, across the longer side of the area they cover."""
    latitude, longitude = towns["latitude"], towns["longitude"]
    wide = (longitude.max() - longitude.min()) * math.cos(math.radians(latitude.mean()))
    along = "longitude" if wide > latitude.max() - latitude.min() else "latitude"
    ordered = towns.sort(along, "id")
    middle = ordered.height // 2
    return ordered[:middle], ordered[middle:]


class _Parts:
    """The station files of one country."""

    def __init__(
        self,
        code: str,
        measurements: Mapping[str, dict[str, object]],
        answers: Answers,
        described: Mapping[int, dict[str, object]],
        rules: Rules,
    ) -> None:
        self.code, self.measurements, self.answers = code, measurements, answers
        self.described, self.rules = described, rules

    def document(self, towns: pl.DataFrame, part: int) -> dict[str, object]:
        ids = sorted(id for id in towns["id"].to_list() if id in self.answers)
        used = sorted(
            {entry[0] for id in ids for listed in self.answers[id].values() for entry in listed}
        )
        place = {station: index for index, station in enumerate(used)}
        return {
            "schema_version": SCHEMA_VERSION,
            "code": self.code,
            "part": part,
            "measurements": dict(self.measurements),
            "towns": {
                str(id): {
                    measurement: [[place[entry[0]], *entry[1:]] for entry in listed]
                    for measurement, listed in self.answers[id].items()
                }
                for id in ids
            },
            "stations": [self.described[station] for station in used],
        }

    def cut(self, towns: pl.DataFrame) -> list[pl.DataFrame]:
        """Every town goes to a part, one without a station too: which part a page asks for
        must not tell more than that a town is one of so many (lifetime.md, "Privacy")."""
        if (
            towns.height < 2 * self.rules.min_part_towns
            or len(site.dumps(self.document(towns, 1))) <= self.rules.part_bytes
        ):
            return [towns]
        return [part for half in _halves(towns) for part in self.cut(half)]


def list_path(code: str) -> str:
    return f"towns/{code}.json"


def stations_path(code: str, part: int) -> str:
    return f"town-stations/{code}/{part}.json"


def _near(towns: pl.DataFrame) -> dict[str, str]:
    """For the towns of one name and region, which nothing else tells apart, the nearest
    larger town of another name."""
    shared = towns.filter(pl.struct("name", "region").is_duplicated())
    latitude, longitude, population = (
        towns[name].to_numpy() for name in ("latitude", "longitude", "population")
    )
    names, found = towns["name"].to_numpy(), {}
    for town in shared.iter_rows(named=True):
        larger = np.flatnonzero((population > town["population"]) & (names != town["name"]))
        if larger.size:
            east = (longitude[larger] - town["longitude"] + 180) % 360 - 180
            east *= math.cos(math.radians(town["latitude"]))
            distance = np.hypot(latitude[larger] - town["latitude"], east)
            found[str(town["id"])] = str(names[larger[distance.argmin()]])
    return found


def _town_list(code: str, towns: pl.DataFrame, part_of: Mapping[int, int]) -> dict[str, object]:
    ordered = towns.sort(["population", "id"], descending=[True, False])
    regions = ordered["region"].drop_nulls().unique().sort().to_list()
    place = {region: index for index, region in enumerate(regions)}
    return {
        "schema_version": SCHEMA_VERSION,
        "code": code,
        "regions": regions,
        "near": _near(towns),
        "towns": {
            "id": ordered["id"].to_list(),
            "name": ordered["name"].to_list(),
            "other_names": [
                [name.partition(LANGUAGE_SEPARATOR)[2] for name in names.split(NAME_SEPARATOR)]
                if names
                else []
                for names in ordered["other_names"].to_list()
            ],
            "region": [place.get(region) for region in ordered["region"].to_list()],
            "part": [part_of[id] for id in ordered["id"].to_list()],
        },
    }


def _station_values(inputs: Inputs, measurements: Collection[str]) -> pl.DataFrame:
    """The used values of the measurements, rounded as published."""
    used = (
        restricted.station_years(inputs, STATION_SOURCE)
        .filter(pl.col("quality") == USED, pl.col("measurement").is_in(list(measurements)))
        .select("station", "year", "measurement", "value", "unit", "restricted")
        .collect()
    )
    return round_by_unit(used, ["value"], "unit")


def _answers(
    towns: pl.DataFrame,
    stations: pl.DataFrame,
    records: Mapping[str, Mapping[str, Record]],
    rules: Rules,
) -> Answers:
    """By town and measurement, the stations that answer, nearest first: the row of the
    station, the distance in km and how much higher it lies in metres."""
    ids = stations["station"].to_list()
    births = {
        measurement: [own[id].births if id in own else 0 for id in ids]
        for measurement, own in records.items()
    }
    i, j, km = pairs_within(towns, stations, rules.max_km)
    higher = stations["elevation"].to_numpy()[j] - towns["height"].to_numpy()[i]
    close = np.abs(higher) <= rules.max_height_difference_m
    near: dict[int, list[tuple[int, float, float]]] = {}
    for town, *candidate in zip(
        towns["id"].to_numpy()[i[close]].tolist(),
        j[close].tolist(),
        km[close].tolist(),
        higher[close].tolist(),
        strict=True,
    ):
        near.setdefault(town, []).append(tuple(candidate))
    found: Answers = {}
    for town, candidates in near.items():
        for measurement, own in births.items():
            kept = set(choices([(index, own[index]) for index, _, _ in candidates]))
            if kept:
                found.setdefault(town, {})[measurement] = [
                    (index, round(distance), round(up))
                    for index, distance, up in candidates
                    if index in kept
                ]
    return found


def _described(
    stations: pl.DataFrame,
    records: Mapping[str, Mapping[str, Record]],
    answers: Answers,
    info: Mapping[str, MeasurementInfo],
    last_years: Mapping[str, int],
) -> dict[int, dict[str, object]]:
    """Each station that answers for a town, by its row, with the records it answers from."""
    sides = lifetime.load_rules()
    needed: dict[int, set[str]] = {}
    for listed in answers.values():
        for measurement, entries in listed.items():
            for index, *_ in entries:
                needed.setdefault(index, set()).add(measurement)
    return {
        index: {
            "id": row["station"],
            "name": row["name"],
            "country": row["country_iso3"],
            "elevation": row["elevation"],
            "records": {
                measurement: _record_document(
                    records[measurement][row["station"]],
                    info[measurement],
                    last_years[measurement],
                    sides,
                )
                for measurement in sorted(needed[index])
            },
        }
        for index, row in enumerate(stations.iter_rows(named=True))
        if index in needed
    }


def _is_restricted(document: Mapping[str, object]) -> bool:
    return any(
        record["restricted"]
        for station in document["stations"]
        for record in station["records"].values()
    )


def town_files(
    inputs: Inputs,
    info: Mapping[str, MeasurementInfo],
    last_years: Mapping[str, int],
    snapshot: pl.DataFrame | None = None,
) -> list[TownFile]:
    """The files of every country that has a town with a station. `last_years` is the last
    of the latest years of each measurement, as in the countries' documents."""
    if STATION_SOURCE not in inputs.stations or not last_years:
        return []
    rules, sides = load_rules(), lifetime.load_rules()
    records = usable_records(_station_values(inputs, last_years), last_years, rules, sides)
    stations = (
        pl.read_parquet(inputs.files["inventory"])
        .filter(
            pl.col("source") == STATION_SOURCE,
            pl.col("station").is_in({station for own in records.values() for station in own}),
            pl.all_horizontal(
                pl.col(name).is_finite() for name in ("latitude", "longitude", "elevation")
            ),
        )
        .sort("station")
    )
    towns = with_countries(
        read_snapshot() if snapshot is None else snapshot,
        read_boundaries(inputs.files["boundaries"]),
    )
    answers = _answers(towns, stations, records, rules)
    described = _described(stations, records, answers, info, last_years)
    measurements = {
        measurement: {
            "source": STATION_SOURCE,
            "unit": info[measurement].unit,
            "first_year": last_year - sides.side_years + 1,
            "last_year": last_year,
        }
        for measurement, last_year in last_years.items()
    }
    made_from = {STATION_SOURCE, SOURCE, licences.BOUNDARIES}
    found = []
    for (code,), own in towns.sort("iso3", "id").group_by("iso3", maintain_order=True):
        if not any(id in answers for id in own["id"].to_list()):
            continue
        maker = _Parts(code, measurements, answers, described, rules)
        part_of = {}
        for part, part_towns in enumerate(maker.cut(own), start=1):
            document = maker.document(part_towns, part)
            part_of.update(dict.fromkeys(part_towns["id"].to_list(), part))
            held = {STATION_SOURCE} if _is_restricted(document) else set()
            found.append(TownFile(stations_path(code, part), document, made_from, held))
        # No climate values, but which towns have a station follows from the records
        found.append(TownFile(list_path(code), _town_list(code, own, part_of), made_from, set()))
    return found
