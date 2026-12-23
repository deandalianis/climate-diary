"""The station files the site reads: docs/design/stations.md.

One list of stations per country, their values per measurement cut into runs of years, and
one file per measurement counting the stations with a value in each country and year.
"""

from collections.abc import Collection, Iterator, Mapping
from dataclasses import dataclass, field

import polars as pl

from climate_diary.headline import station_order
from climate_diary.publish import restricted
from climate_diary.publish.inputs import Inputs
from climate_diary.publish.site import MeasurementInfo
from climate_diary.publish.tables import round_by_unit
from climate_diary.quality.rules import USED

VALUES_PER_FILE = 60_000  # more are cut into decades, then into runs of five years
RUNS = (10, 5)
KEY = ["country", "measurement"]


@dataclass(frozen=True)
class StationFile:
    path: str
    document: dict[str, object]
    sources: set[str]  # the station sources it is made from
    restricted: set[str] = field(default_factory=set)


def list_path(code: str) -> str:
    return f"stations/{code}.json"


def values_path(code: str, measurement: str, first_year: int) -> str:
    return f"stations/{code}/{measurement}/{first_year}.json"


def counts_path(measurement: str) -> str:
    return f"station-counts/{measurement}.json"


def _source_rank() -> pl.Expr:
    """GSOY first: the source of a station's name and place where several have it."""
    return (pl.col("source") != "gsoy").cast(pl.Int8)


def _inventory(inputs: Inputs) -> pl.DataFrame:
    """Every station with a country, per source."""
    return (
        pl.read_parquet(inputs.files["inventory"])
        .rename({"country_iso3": "country"})
        .filter(pl.col("country").is_not_null())
        .select("source", "station", "name", "latitude", "longitude", "elevation", "country")
    )


def _used(inputs: Inputs, inventory: pl.DataFrame) -> pl.DataFrame:
    """The used values of every station with a country."""
    return (
        restricted.station_years(inputs)
        .filter(pl.col("quality") == USED)
        .select("source", "station", "year", "measurement", "value", "unit", "restricted")
        .join(
            inventory.lazy().select("source", "station", "country"),
            on=["source", "station"],
            how="inner",
        )
        .collect()
    )


def _of_chosen_source(
    used: pl.DataFrame, chosen: Mapping[tuple[str, str], str], measurements: Collection[str]
) -> pl.DataFrame:
    """The values of the source each country and measurement takes: `chosen`, else the first
    in `station_order` that has any."""
    used = used.filter(pl.col("measurement").is_in(list(measurements)))
    present: dict[tuple[str, str], set[str]] = {}
    for code, measurement, source in used.select(*KEY, "source").unique().iter_rows():
        present.setdefault((code, measurement), set()).add(source)
    rows = []
    for (code, measurement), sources in sorted(present.items()):
        order = (chosen.get((code, measurement)), *station_order(measurement))
        source = next((s for s in order if s in sources), None)
        if source is not None:
            rows.append((code, measurement, source))
    schema = {"country": pl.String, "measurement": pl.String, "source": pl.String}
    return used.join(pl.DataFrame(rows, schema=schema, orient="row"), on=[*KEY, "source"])


def run_start(year: pl.Expr, width: int) -> pl.Expr:
    """First year of the run a year lies in: 1991 of 1991–2000, 1996 of 1996–2000."""
    return (year - 1) // width * width + 1


def cut(values: pl.DataFrame, limit: int = VALUES_PER_FILE) -> Iterator[pl.DataFrame]:
    """The rows of one country and measurement, in runs of years of at most `limit` values
    where runs of five years allow it."""
    if values.height <= limit:
        yield values
        return
    parts: list[pl.DataFrame] = []
    for width in RUNS:
        parts = [
            part
            for _, part in values.with_columns(run=run_start(pl.col("year"), width))
            .sort("run", maintain_order=True)
            .group_by("run", maintain_order=True)
        ]
        if max(part.height for part in parts) <= limit:
            break
    yield from (part.drop("run") for part in parts)


def _values_document(
    code: str, m: MeasurementInfo, source: str, rows: pl.DataFrame
) -> dict[str, object]:
    """`rows`: index, year, value and restricted, sorted by index and year."""
    stations, first_years, values, held = [], [], [], []
    # One row per station first: a group of its own for each of a million is slow
    lines = rows.group_by("index", maintain_order=True).agg(
        "year", "value", pl.col("restricted").first()
    )
    for index, years, own, is_held in lines.iter_rows():
        line: list[float | int | None] = [None] * (years[-1] - years[0] + 1)
        for year, value in zip(years, own, strict=True):
            line[year - years[0]] = int(value) if m.decimals == 0 else value
        stations.append(index)
        first_years.append(years[0])
        values.append(line)
        if is_held:
            held.append(index)
    return {
        "schema_version": 1,
        "code": code,
        "measurement": m.id,
        "unit": m.unit,
        "source": source,
        "first_year": int(rows["year"].min()),
        "last_year": int(rows["year"].max()),
        "stations": stations,
        "first_years": first_years,
        "values": values,
        "restricted": held,
    }


def _counts_document(m: MeasurementInfo, rows: pl.DataFrame) -> dict[str, object]:
    first, last = int(rows["year"].min()), int(rows["year"].max())
    countries = {}
    for (code,), own in rows.group_by("country", maintain_order=True):
        reported = dict(own.group_by("year").len().iter_rows())
        countries[code] = {
            "stations": own["station"].n_unique(),
            "reported": [reported.get(year, 0) for year in range(first, last + 1)],
        }
    return {
        "schema_version": 1,
        "measurement": m.id,
        "first_year": first,
        "last_year": last,
        "countries": countries,
    }


def station_files(
    inputs: Inputs,
    info: Mapping[str, MeasurementInfo],
    chosen: Mapping[tuple[str, str], str],
) -> Iterator[StationFile]:
    """Every station file of the set. `chosen` is the station source of each country and
    measurement (site.station_sources)."""
    mapped = {id: m for id, m in info.items() if m.map}
    inventory = _inventory(inputs)
    used = _used(inputs, inventory)
    all_sources = set(inputs.stations)
    years = used.group_by("country", "station").agg(
        first_year=pl.col("year").min(),
        last_year=pl.col("year").max(),
        years=pl.col("year").n_unique(),
    )
    stations = (
        inventory.sort("country", "station", _source_rank())
        .unique(["country", "station"], keep="first", maintain_order=True)
        .join(years, on=["country", "station"], how="left", maintain_order="left")
        .with_columns(index=pl.int_range(pl.len()).over("country"))
    )
    values = round_by_unit(_of_chosen_source(used, chosen, mapped), ["value"], "unit")
    del used
    values = values.join(
        stations.select("country", "station", "index"), on=["country", "station"]
    ).sort(*KEY, "index", "year")

    for (measurement,), rows in values.group_by("measurement", maintain_order=True):
        yield StationFile(
            counts_path(measurement), _counts_document(mapped[measurement], rows), all_sources
        )

    by_country: dict[str, list[tuple[str, pl.DataFrame]]] = {}
    for (code, measurement), rows in values.group_by(KEY, maintain_order=True):
        by_country.setdefault(code, []).append((measurement, rows))
    for (code,), own in stations.group_by("country", maintain_order=True):
        measured = [0] * own.height  # one bit per entry of `measurements`, the first lowest
        listed = []
        for bit, (measurement, rows) in enumerate(by_country.get(code, [])):
            source, files = rows["source"][0], []
            for part in cut(rows):
                document = _values_document(code, mapped[measurement], source, part)
                files.append([document["first_year"], document["last_year"]])
                yield StationFile(
                    values_path(code, measurement, document["first_year"]),
                    document,
                    {source},
                    {source} if document["restricted"] else set(),
                )
            for index in rows["index"].unique():
                measured[index] |= 1 << bit
            listed.append({"id": measurement, "source": source, "files": files})
        yield StationFile(
            list_path(code),
            {
                "schema_version": 1,
                "code": code,
                "measurements": listed,
                "stations": {
                    "id": own["station"].to_list(),
                    "name": own["name"].to_list(),
                    "latitude": own["latitude"].to_list(),
                    "longitude": own["longitude"].to_list(),
                    "elevation": own["elevation"].to_list(),
                    "first_year": own["first_year"].to_list(),
                    "last_year": own["last_year"].to_list(),
                    "years": own["years"].fill_null(0).to_list(),
                    "measured": measured,
                },
            },
            all_sources,
        )
