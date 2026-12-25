"""The JSON files the site reads, built from the rounded tables.

Shapes are in docs/design/published-outputs.md and pipeline/schema/.
"""

import json
from collections.abc import Iterable, Mapping
from dataclasses import dataclass

import polars as pl

from climate_diary import regions as m49
from climate_diary.aggregate.method import load_method
from climate_diary.aggregate.run import SHOWN_YEARS_FOR_A_PAGE
from climate_diary.aggregate.series import (
    MOSTLY_AT_LIMIT,
    NEARLY_EVERY_DAY,
    NO_BASELINE,
    NO_STATION,
)
from climate_diary.aggregate.series import NOT_APPLICABLE as NEVER_REACHED
from climate_diary.country_series import ANTARCTIC, ARCTIC, WORLD
from climate_diary.headline import series_source, station_order
from climate_diary.measurements import load_measurements
from climate_diary.publish.inputs import PublishError
from climate_diary.publish.tables import load_precision
from climate_diary.sources.cckp_era5 import SOURCE as ERA5
from climate_diary.sources.cckp_era5.variables import stands_in
from climate_diary.sources.gpcc import SOURCE as GPCC
from climate_diary.trends.gridded import GRIDDED_SOURCES

SCHEMA_VERSION = 1
PAGE_MIN_SHOWN_YEARS = SHOWN_YEARS_FOR_A_PAGE  # fewer shown years: no country page series
AREA_NAMES = {WORLD: "World", ARCTIC: "Arctic", ANTARCTIC: "Antarctic"}
SHOWN, NOT_ENOUGH_DATA, NOT_APPLICABLE = "shown", "not_enough_data", "not_applicable"
LAND_SHARE_DECIMALS = 3


def region_names() -> dict[str, str]:
    """Every code of the country series that is not a country: the world, the polar regions
    and the M49 regions."""
    return AREA_NAMES | {code: region.name for code, region in m49.load_regions().items()}


def dumps(document: object, *, indent: int | None = None) -> bytes:
    """Sorted keys, no extra spaces, UTF-8: the same document always gives the same bytes."""
    separators = (",", ": ") if indent else (",", ":")
    text = json.dumps(
        document,
        ensure_ascii=False,
        sort_keys=True,
        indent=indent,
        separators=separators,
        allow_nan=False,
    )
    return (text + "\n").encode("utf-8")


def _number(value: float | int | None, decimals: int) -> float | int | None:
    if value is None:
        return None
    return int(value) if decimals == 0 else float(value)


@dataclass(frozen=True)
class MeasurementInfo:
    id: str
    name: str
    unit: str
    anomaly_unit: str | None
    decimals: int
    anomaly_decimals: int | None
    trend_decimals: int
    sources: tuple[str, ...]
    kind: str
    map: bool


def _derived(rows: pl.DataFrame) -> bool:
    """Whether rows are a station-derived series (they count stations)."""
    return bool(rows["stations"].is_not_null().any())


def _station_series(series: pl.DataFrame) -> dict[tuple[str, str], dict[str, pl.DataFrame]]:
    """The station-derived rows per code and measurement, per source."""
    derived = series.filter(pl.col("stations").is_not_null())
    grouped: dict[tuple[str, str], dict[str, pl.DataFrame]] = {}
    for (code, measurement, source), rows in derived.group_by(
        "country", "measurement", "source", maintain_order=True
    ):
        grouped.setdefault((code, measurement), {})[source] = rows
    return grouped


def _headline(measurement: str, by_source: dict[str, pl.DataFrame]) -> pl.DataFrame:
    """The station series that stands for a country, as `series_source` picks it."""
    order = station_order(measurement)
    unlisted = sorted(set(by_source) - set(order))
    if unlisted:
        raise PublishError(
            f"{unlisted[0]} gives {measurement}, which station_choice.json does not list it for"
        )
    shown = {source: _status(rows, derived=True)[1] for source, rows in by_source.items()}
    return by_source[series_source(measurement, shown)]


def station_sources(series: pl.DataFrame) -> dict[tuple[str, str], str]:
    """The station source that stands for each code and measurement (`_headline`)."""
    return {
        key: _headline(key[1], by_source)["source"][0]
        for key, by_source in _station_series(series).items()
    }


def _only_beside(source: str, measurement: str) -> bool:
    """Whether a source's own series is only a line beside a country's station series, never
    the one shown: ERA5's precipitation (docs/design/era5-measurements.md)."""
    return source == ERA5 and not stands_in(measurement)


def _own_series(series: pl.DataFrame) -> pl.DataFrame:
    """The rows of the sources' own series that a page or map may show. GPCC's of countries
    are only for the comparisons with their region and the world (compare.md)."""
    compared_only = (pl.col("source") == GPCC) & ~pl.col("country").is_in(list(region_names()))
    return series.filter(pl.col("stations").is_null() & ~compared_only)


def site_series(series: pl.DataFrame) -> pl.DataFrame:
    """The one series the site shows per code and measurement (methodology, "Which series
    the site shows"): of the station-derived ones the headline source's; that one where its
    status is `shown`, else a source's own series where there is one that may be shown, else
    the station one (whose page then says why it is not shown). Every series stays in the
    Parquet table."""
    keys = ["country", "measurement"]
    headlines = {
        key: _headline(key[1], by_source) for key, by_source in _station_series(series).items()
    }
    own = _own_series(series)
    alone = own.select(*keys, "source").unique()
    beside = [
        (source, measurement)
        for source, measurement in alone.select("source", "measurement").unique().iter_rows()
        if _only_beside(source, measurement)
    ]
    for source, measurement in beside:
        other = (pl.col("source") != source) | (pl.col("measurement") != measurement)
        own, alone = own.filter(other), alone.filter(other)
    if alone.select(keys).is_duplicated().any():
        row = alone.filter(alone.select(keys).is_duplicated()).row(0, named=True)
        raise PublishError(
            f"two sources give {row['measurement']} for {row['country']} besides the station "
            "series; the methodology must say which one the site shows"
        )
    standing = {key: _status(rows, derived=True)[0] == SHOWN for key, rows in headlines.items()}
    with_own = {tuple(key) for key in alone.select(keys).iter_rows()}
    chosen = [rows for key, rows in headlines.items() if standing[key] or key not in with_own] + [
        rows
        for key, rows in own.group_by(*keys, maintain_order=True)
        if not standing.get(key, False)
    ]
    if not chosen:
        return series.clear()
    return pl.concat(chosen).sort("country", "measurement", "source", "year")


def measurement_info(series: pl.DataFrame) -> dict[str, MeasurementInfo]:
    """Every measurement in the country series, with how it is shown and rounded."""
    known = load_measurements()
    kinds = load_method().measurements
    precision = load_precision()
    info = {}
    for row in (
        series.group_by("measurement")
        .agg(
            units=pl.col("unit").unique().sort(),
            anomaly_units=pl.col("anomaly_unit").drop_nulls().unique().sort(),
            sources=pl.col("source").unique().sort(),
            stations=pl.col("stations").is_not_null().any(),
            countries=(~pl.col("country").is_in(list(region_names()))).any(),
        )
        .sort("measurement")
        .iter_rows(named=True)
    ):
        if len(row["units"]) != 1 or len(row["anomaly_units"]) > 1:
            raise PublishError(f"{row['measurement']} comes in more than one unit")
        row["unit"] = row["units"][0]
        derived = bool(row["stations"])
        anomaly_unit = row["anomaly_units"][0] if row["anomaly_units"] else None
        info[row["measurement"]] = MeasurementInfo(
            id=row["measurement"],
            name=known[row["measurement"]].name,
            unit=row["unit"],
            anomaly_unit=anomaly_unit,
            decimals=precision.decimals(row["unit"]),
            anomaly_decimals=precision.decimals(anomaly_unit) if anomaly_unit else None,
            trend_decimals=precision.decimals(anomaly_unit or row["unit"]) + precision.trend_extra,
            sources=tuple(row["sources"]),
            kind=kinds.get(row["measurement"], "series") if derived else "series",
            # An own series of the world or a polar region only (CO2 in the air) has no map, nor
            # has a measurement whose definition says so (burned area)
            map=known[row["measurement"]].map and (derived or bool(row["countries"])),
        )
    return info


def measurements_document(info: dict[str, MeasurementInfo]) -> dict[str, object]:
    return {
        m.id: {
            "name": m.name,
            "unit": m.unit,
            "anomaly_unit": m.anomaly_unit,
            "decimals": m.decimals,
            "anomaly_decimals": m.anomaly_decimals,
            "trend_decimals": m.trend_decimals,
            "sources": list(m.sources),
            "kind": m.kind,
            "map": m.map,
        }
        for m in info.values()
    }


def _status(rows: pl.DataFrame, derived: bool) -> tuple[str, int]:
    shown = int(rows["shown"].sum())
    if not derived:  # shown whenever it has values to show (ERA5: with a 1991–2020 baseline)
        return (SHOWN if shown else NOT_ENOUGH_DATA), shown
    for whole_series in (NEVER_REACHED, NEARLY_EVERY_DAY, MOSTLY_AT_LIMIT):
        if rows["reason"].eq(whole_series).fill_null(False).all():
            return NOT_APPLICABLE, shown
    return (SHOWN if shown >= PAGE_MIN_SHOWN_YEARS else NOT_ENOUGH_DATA), shown


def series_status(rows: pl.DataFrame) -> str:
    """Whether one source's series for a place and measurement is shown."""
    return _status(rows, _derived(rows))[0]


def trend_decimals(anomaly_unit: str) -> int:
    precision = load_precision()
    return precision.decimals(anomaly_unit) + precision.trend_extra


def _summaries(
    series: pl.DataFrame, info: dict[str, MeasurementInfo]
) -> dict[tuple[str, str], dict[str, object]]:
    """Status and shown years per code and measurement."""
    summaries = {}
    for (code, measurement), rows in series.group_by("country", "measurement", maintain_order=True):
        status, shown = _status(rows, _derived(rows))
        shown_years = rows.filter(pl.col("shown"))["year"]
        summaries[code, measurement] = {
            "source": rows["source"][0],
            "status": status,
            "shown_years": shown,
            "first_year": int(shown_years.min()) if shown else None,
            "last_year": int(shown_years.max()) if shown else None,
        }
    return summaries


def _own_lines(series: pl.DataFrame) -> dict[tuple[str, str], pl.DataFrame]:
    """The rows of a source's own series with anomalies (ERA5), per code and measurement:
    what can run beside a station series as a comparison line. One that is only such a line
    has none for the world and its regions, where the station series is of other land."""
    own = _own_series(series).filter(pl.col("anomaly").is_not_null())
    areas = region_names()
    return {
        (code, measurement): rows
        for (code, measurement), rows in own.group_by("country", "measurement", maintain_order=True)
        if code not in areas or not _only_beside(rows["source"][0], measurement)
    }


def countries_document(
    series: pl.DataFrame,
    info: dict[str, MeasurementInfo],
    countries: dict[str, str],
    stations: dict[str, int],
    *,
    all_series: pl.DataFrame | None = None,
    trends_differ: Mapping[tuple[str, str, str], bool | None] | None = None,
) -> dict[str, object]:
    """Every country of the boundary file and every region with a series. A shown station
    series with a comparison line whose trend since 1971 differs from it
    (`trends_differ`, by code, measurement and station source) is marked."""
    summaries = _summaries(series, info)
    beside = {} if all_series is None else _own_lines(all_series)
    for (code, measurement), summary in summaries.items():
        key = (code, measurement, summary["source"])
        if (
            summary["status"] == SHOWN
            and (code, measurement) in beside
            and (trends_differ or {}).get(key)
        ):
            summary["trends_differ"] = True
    codes = sorted(set(countries) | {code for code, _ in summaries})
    names = region_names()
    document = {}
    for code in codes:
        region = code not in countries
        document[code] = {
            "name": names.get(code, code) if region else countries[code],
            "kind": "region" if region else "country",
            "stations": 0 if region else stations.get(code, 0),
            "measurements": {
                measurement: summary for (c, measurement), summary in summaries.items() if c == code
            },
        }
    return document


def compared_sources(countries_doc: Mapping[str, Mapping[str, object]]) -> set[str]:
    """The sources countries.json holds facts of beyond the series it shows: ERA5 where it
    marks a trend as differing from ERA5's."""
    marked = any(
        "trends_differ" in summary
        for entry in countries_doc.values()
        for summary in entry["measurements"].values()
    )
    return {ERA5} if marked else set()


def _column(rows: dict[int, dict], years: Iterable[int], name: str, decimals: int | None):
    return [
        _number(rows[year][name], decimals or 0) if year in rows and decimals is not None else None
        for year in years
    ]


def _counts(rows: dict[int, dict], years: Iterable[int], name: str) -> list[int | None]:
    return [rows[year][name] if year in rows else None for year in years]


def _periods(table: pl.DataFrame | None, kind: str, m: MeasurementInfo) -> list[dict]:
    """The given decades or normal periods of one series."""
    if table is None:
        return []
    anomaly_decimals = m.anomaly_decimals
    rows = table.filter(pl.col("given") & (pl.col("kind") == kind)).sort("first_year")
    return [
        {
            "first_year": row["first_year"],
            "last_year": row["last_year"],
            "years": row["years"],
            "value": _number(row["value"], m.decimals),
            "anomaly": _number(row["anomaly"], anomaly_decimals)
            if anomaly_decimals is not None
            else None,
            "change": _number(row["change"], anomaly_decimals)
            if anomaly_decimals is not None
            else None,
        }
        for row in rows.iter_rows(named=True)
    ]


def _missing_reason(rows: pl.DataFrame | None) -> str | None:
    """Why the primary station source has no country series; None where it has some shown
    years, only too few of them."""
    if rows is None:
        return NO_STATION
    if rows["reason"].eq(NO_BASELINE).fill_null(False).any():
        return NO_BASELINE
    if rows["shown"].any():
        return None
    reasons = rows["reason"].drop_nulls()
    return reasons.mode().sort()[0] if len(reasons) else None


def _trends(table: pl.DataFrame | None, m: MeasurementInfo) -> list[dict]:
    """Every trend of one series, given or not."""
    if table is None:
        return []
    decimals = m.trend_decimals
    return [
        {
            "period": row["period"],
            "first_year": row["first_year"],
            "last_year": row["last_year"],
            "years": row["years"],
            "rate": _number(row["rate"], decimals),
            "rate_low": _number(row["rate_low"], decimals),
            "rate_high": _number(row["rate_high"], decimals),
            "mean_year": row["mean_year"],
            "mean_anomaly": _number(row["mean_anomaly"], decimals),
            "reason": row["reason"],
        }
        for row in table.sort("period").iter_rows(named=True)
    ]


def _line(rows: pl.DataFrame, decimals: int) -> dict[str, object]:
    """One series' shown anomalies as a comparison line."""
    shown = {row["year"]: row for row in rows.filter(pl.col("shown")).iter_rows(named=True)}
    years = range(min(shown), max(shown) + 1)
    return {
        "source": rows["source"][0],
        "first_year": min(shown),
        "anomaly": _column(shown, years, "anomaly", decimals),
    }


def _station_facts(measurement: str, by_source: dict[str, pl.DataFrame]) -> dict[str, object]:
    """The station series another source stands in for: which years it has, the stations
    and boxes behind them and why they are not shown."""
    rows = _headline(measurement, by_source)
    status, shown = _status(rows, derived=True)
    by_year = {row["year"]: row for row in rows.iter_rows(named=True)}
    years = range(min(by_year), max(by_year) + 1)
    return {
        "source": rows["source"][0],
        "status": status,
        "shown_years": shown,
        "first_year": min(by_year),
        "stations": _counts(by_year, years, "stations"),
        "boxes": _counts(by_year, years, "boxes"),
        "reason": _counts(by_year, years, "reason"),
    }


def _comparisons(
    measurement: str, headline: str, by_source: dict[str, pl.DataFrame], decimals: int
) -> list[dict[str, object]]:
    """The other station sources' series that stand up on their own, as anomaly lines."""
    lines = []
    for source in station_order(measurement):
        rows = by_source.get(source)
        if source == headline or rows is None or _status(rows, derived=True)[0] != SHOWN:
            continue
        lines.append(_line(rows, decimals))
    return lines


def series_documents(
    series: pl.DataFrame,
    decadal: pl.DataFrame,
    trends: pl.DataFrame,
    info: dict[str, MeasurementInfo],
    countries_doc: dict[str, dict],
    data_version: str,
    *,
    all_series: pl.DataFrame,
    smoothed: pl.DataFrame,
    trends_differ: Mapping[tuple[str, str, str], bool | None] | None = None,
    closeness: Mapping[tuple[str, str, str], float | None] | None = None,
) -> dict[str, dict[str, object]]:
    """One document per code with rows: `series` is what `site_series` chose of
    `all_series`, which also gives the comparison lines and the station series another
    source stands in for. `smoothed` holds the smoothed lines of every series the trends
    stage ran on, `closeness` the correlation of ERA5 with a station series (keys as
    `trends_differ`)."""
    station_series = _station_series(all_series)
    beside = _own_lines(all_series)
    # Decades and trends of the shown series' own source only: never a mix of two series
    keys = ("country", "measurement", "source")
    decades = {key: rows for key, rows in decadal.group_by(*keys)}
    trend_rows = {key: rows for key, rows in trends.group_by(*keys)}
    smooth_rows = {key: rows for key, rows in smoothed.group_by(*keys)}
    documents: dict[str, dict[str, object]] = {}
    for (code, measurement), rows in series.group_by("country", "measurement", maintain_order=True):
        m = info[measurement]
        summary = countries_doc[code]["measurements"][measurement]

        visible = summary["status"] == SHOWN
        derived = _derived(rows)
        anomaly_unit = rows["anomaly_unit"].drop_nulls().first()
        anomaly_decimals = m.anomaly_decimals if anomaly_unit is not None else None
        by_year = {row["year"]: row for row in rows.iter_rows(named=True)}
        first, last = min(by_year), max(by_year)
        years = range(first, last + 1)
        shown = {year: row for year, row in by_year.items() if row["shown"] and visible}
        normal = rows["normal"].drop_nulls()
        entry: dict[str, object] = {
            "source": rows["source"][0],
            "status": summary["status"],
            "unit": m.unit,
            "anomaly_unit": anomaly_unit,
            "normal": _number(normal[0], m.decimals) if len(normal) and visible else None,
            "first_year": first,
            "value": _column(shown, years, "value", m.decimals),
            "anomaly": _column(shown, years, "anomaly", anomaly_decimals),
            "anomaly_low": _column(shown, years, "anomaly_low", anomaly_decimals),
            "anomaly_high": _column(shown, years, "anomaly_high", anomaly_decimals),
        }
        if derived:
            entry["stations"] = _counts(by_year, years, "stations")
            entry["boxes"] = _counts(by_year, years, "boxes")
            entry["reason"] = _counts(by_year, years, "reason")
            if countries_doc[code]["kind"] == "region":  # a mean of countries (world-series.md)
                entry["land_share"] = [
                    round(by_year[year]["coverage"], LAND_SHARE_DECIMALS)
                    if year in by_year
                    else None
                    for year in years
                ]
            by_source = station_series[code, measurement]
            primary = station_order(measurement)[0]
            if rows["source"][0] != primary:
                missing = by_source.get(primary)
                entry["primary_missing"] = {
                    "source": primary,
                    "shown_years": 0 if missing is None else _status(missing, derived=True)[1],
                    "reason": _missing_reason(missing),
                }
            if visible and anomaly_decimals is not None:
                lines = _comparisons(measurement, rows["source"][0], by_source, anomaly_decimals)
                own = beside.get((code, measurement))
                if own is not None and _only_beside(own["source"][0], measurement):
                    close = (closeness or {}).get((code, measurement, rows["source"][0]))
                    lines.append({**_line(own, anomaly_decimals), "correlation": close})
                elif own is not None:
                    key = (code, measurement, own["source"][0])
                    periods = decades.get(key)
                    own_normal = own["normal"].drop_nulls()
                    differ = (trends_differ or {}).get((code, measurement, rows["source"][0]))
                    lines.append(
                        {
                            **_line(own, anomaly_decimals),
                            "normal": _number(own_normal[0], m.decimals),
                            "decades": _periods(periods, "decade", m),
                            "normals": _periods(periods, "normal", m),
                            "trends": _trends(trend_rows.get(key), m),
                            "trends_differ": differ,
                        }
                    )
                if lines:
                    entry["comparison"] = lines
        else:
            entry["uncertainty"] = _column(shown, years, "uncertainty", m.decimals)
            if rows["source"][0] == GPCC:  # a year is shown only with enough gauged land
                entry["gauged_share"] = [
                    round(by_year[y]["coverage"], LAND_SHARE_DECIMALS) if y in by_year else None
                    for y in years
                ]
                entry["reason"] = _counts(by_year, years, "reason")
            if (code, measurement) in station_series:
                entry["station_series"] = _station_facts(
                    measurement, station_series[code, measurement]
                )
        source = rows["source"][0]
        # Series the trends stage runs on have a smoothed line; the CO2 and sea ice have none
        if derived or source in GRIDDED_SOURCES:
            line = smooth_rows.get((code, measurement, source)) if visible else None
            of_year = {} if line is None else {row["year"]: row for row in line.to_dicts()}
            entry["anomaly_smooth"] = _column(of_year, years, "anomaly_smooth", anomaly_decimals)
            entry["smooth_line"] = _counts(of_year, years, "line")
        periods = decades.get((code, measurement, source)) if visible else None
        entry["decades"] = _periods(periods, "decade", m)
        entry["normals"] = _periods(periods, "normal", m)
        entry["trends"] = _trends(trend_rows.get((code, measurement, source)), m) if visible else []
        document = documents.setdefault(
            code,
            {
                "schema_version": SCHEMA_VERSION,
                "data_version": data_version,
                "code": code,
                "name": countries_doc[code]["name"],
                "kind": countries_doc[code]["kind"],
                "measurements": {},
            },
        )
        document["measurements"][measurement] = entry
    return documents


def map_documents(
    series: pl.DataFrame,
    info: dict[str, MeasurementInfo],
    countries_doc: dict[str, dict],
    data_version: str,
) -> dict[str, dict[str, object]]:
    """One document per measurement with country series: the series the site shows, for
    every country whose status is `shown`. A measurement with anomalies has the station
    series and ERA5 that have them, and of ERA5 only the anomalies: its absolute values, means
    over a country's whole area, are not mixed with the stations' (methodology). One without
    (CO2 emissions) has its values alone."""
    documents = {}
    for measurement, m in info.items():
        if not m.map:
            continue
        codes = sorted(
            code
            for code, entry in countries_doc.items()
            if entry["kind"] == "country"
            and entry["measurements"].get(measurement, {}).get("status") == SHOWN
        )
        rows = series.filter(
            (pl.col("measurement") == measurement)
            & pl.col("shown")
            & (pl.col("anomaly_unit").is_not_null() | pl.lit(m.anomaly_unit is None))
            & pl.col("country").is_in(codes)
        )
        document: dict[str, object] = {
            "schema_version": SCHEMA_VERSION,
            "data_version": data_version,
            "measurement": measurement,
            "unit": m.unit,
            "anomaly_unit": m.anomaly_unit,
            "first_year": None,
            "last_year": None,
            "countries": {},
        }
        if not rows.is_empty():
            first, last = int(rows["year"].min()), int(rows["year"].max())
            years = range(first, last + 1)
            document["first_year"], document["last_year"] = first, last
            for (code,), country_rows in rows.group_by("country", maintain_order=True):
                by_year = {row["year"]: row for row in country_rows.iter_rows(named=True)}
                valued = _derived(country_rows) or m.anomaly_unit is None
                decimals = m.decimals if valued else None  # None: no values
                document["countries"][code] = {
                    "source": country_rows["source"][0],
                    "anomaly": _column(by_year, years, "anomaly", m.anomaly_decimals),
                    "value": _column(by_year, years, "value", decimals),
                }
        documents[measurement] = document
    return documents
