"""One function per tool, from the files of one data version to an answer
(docs/design/mcp.md, "The tools"). No network, no clock, no MCP.

Every number is copied as published. Nothing is fitted, averaged or filled in here; the
highest and lowest year are picked from published values.
"""

import difflib
import json
import unicodedata

from climate_diary_mcp.data import Files, NoData

MAX_CHARACTERS = 20_000
SITE_PAGE = "https://climatediary.org/country/{}/"
RELEASE = "https://github.com/deandalianis/climate-diary/releases/tag/data-{}"
DEFAULT_MEASUREMENT = "temperature.mean"
PRECIPITATION = "precipitation.total"
FROST_FREE = "days.frost_free_season"
ERA5 = "cckp_era5"
GPCC = "gpcc"
CMIP6 = "cckp_cmip6"
NOT_NAMED = "naturalearth"  # public domain boundaries, named by get_sources only
RATIO_UNIT = "% of normal"
WORLD = "WLD"
POLAR = ("XAR", "XAN")

SHOWN_SCENARIOS = {
    "ssp126": "Low emissions (SSP1-2.6)",
    "ssp245": "Intermediate emissions (SSP2-4.5)",
    "ssp370": "High emissions (SSP3-7.0)",
}
ALL_SCENARIOS = {
    "ssp119": "Very low emissions (SSP1-1.9)",
    **SHOWN_SCENARIOS,
    "ssp585": "Very high emissions (SSP5-8.5)",
}

# The words of the site's pages where it has them (web/src/messages/en/).
NOT_COMMERCIAL = (
    "Not for commercial use: some records behind these numbers may be used for non-commercial "
    "purposes only. Say so when you pass the numbers on."
)
GAUGES = (
    "This is from GPCC's grid of rain gauges, averaged over the place's land, not from the "
    "weather station series of a country's page, so it can differ from them. The world leaves out "
    "Antarctica. The series ends before the station series do. The margin of a trend leaves out "
    "changes of the gauges, and part of a rise in snowy regions can come from gauges catching "
    "rain better than snow."
)
REANALYSIS = (
    "This is the ERA5 reanalysis, a model reconstruction of the weather from observations, not "
    "weather station records."
)
RATIO = (
    "Precipitation anomalies are percentages of the 1991–2020 normal: 100 % is normal, so "
    "107.2 % is 7.2 % more than normal."
)
TRENDS_DIFFER = (
    "The weather stations and the ERA5 reanalysis differ on the trend since 1971: the gap is "
    "larger than their two 95 % margins of error added together."
)
FIRES = "fires."
BURNED_SHARE = "fires.burned_share"
MAPPED_LAND = (
    "The share is of the country's land south of 70° N, all that the satellite product maps. That "
    "leaves out two thirds of Greenland and up to a tenth of Canada, Russia, Norway and the "
    "United States."
)
SMALL_FIRES = (
    "Satellites miss many small fires, and the areas take in fires of every kind, burning on "
    "farmland included."
)
FIRE_PARTS = {
    "SRB": "Serbia includes Kosovo here.",
    "CYP": "Cyprus includes Northern Cyprus and the British bases of Akrotiri and Dhekelia here.",
    "SYR": "Syria includes the Golan here.",
    "ISR": "Israel is counted without the Golan here.",
}
NO_TREND_PUBLISHED = "No trend is published for this series."
EMPTY_CELL = "An empty value means that place has no shown value that year."
NO_VALUES = (
    "This answer holds no data values, so its terms say nothing about them. Terms come with the "
    "values, and many records may not be used commercially."
)
ONLY_ERA5 = (
    "Mean temperature here is from the ERA5 reanalysis for every place, so a rate can differ from "
    "the one get_trends gives, which may rest on weather stations."
)
NOT_TESTED = (
    "No test of the difference is published for these pairs. Overlapping or separate intervals do "
    "not settle which place changed faster."
)
GAUGED_COUNTRIES = (
    " Precipitation is compared from GPCC's rain gauges, and a country has such a series only "
    "where its own weather station series is shown."
)
ALONE = "The country is all of the data of that region, so there is nothing to compare."
NOT_FORECASTS = (
    "These are not forecasts: they are what CMIP6 climate models show if emissions follow a path."
)
UPPER_END = (
    "The upper end of each range comes partly from models that warm faster than other evidence "
    "supports, so it is less likely than the lower end (IPCC, 2021)."
)
STATUS_WORDS = {
    "not_enough_data": "Not enough data: fewer than 30 years can be shown, so there is no series.",
    "not_applicable": (
        "Not applicable here: the threshold is never reached, or is reached nearly every day."
    ),
}
FROST_FREE_NOT_APPLICABLE = (
    "Not applicable here: most years have no freeze before or after summer, or the frost-free "
    "season lasts nearly the whole year."
)
TOO_FEW_GAUGES = (
    "Not enough data: the series from GPCC's rain gauges is not shown here, as too few of the "
    "years 1991–2020 have gauges on enough of the land."
)


class ToolFailure(NoData):
    """A question that has no answer. The message goes to the model, which can correct itself."""


# Places


def fold(text: str) -> str:
    """Text as the search compares it (web/src/lib/search.ts, `fold`)."""
    stripped = "".join(
        c for c in unicodedata.normalize("NFD", text) if not unicodedata.category(c).startswith("M")
    )
    lowered = stripped.lower()
    for marks, plain in (("’‘ʼ`", "'"), ("‐‑–—", "-"), ("ς", "σ")):
        for mark in marks:
            lowered = lowered.replace(mark, plain)
    return lowered


def _places(files: Files) -> dict[str, dict]:
    """Every place by code: the countries and regions of countries.json and regions.json."""
    countries = files.read("countries.json")
    regions = files.read("regions.json")["regions"] if files.has("regions.json") else {}
    places = {}
    for code, entry in countries.items():
        kind = "country" if entry["kind"] == "country" else "region"
        places[code] = {"code": code, "name": entry["name"], "kind": kind}
    for code, entry in regions.items():
        places.setdefault(code, {"code": code, "name": entry["name"], "kind": "region"})
    for code, place in places.items():
        if code == WORLD:
            place["kind"] = "world"
        elif code in POLAR:
            place["kind"] = "polar"
    return places


def _rank(place: dict, wanted: str) -> int | None:
    code, name = fold(place["code"]), fold(place["name"])
    if code == wanted:
        return 0
    if name.startswith(wanted):
        return 1
    words = "".join(c if c.isalnum() else " " for c in name).split()
    if any(word.startswith(wanted) for word in words):
        return 2
    if wanted in name:
        return 3
    return None


def _search(places: dict[str, dict], query: str, limit: int) -> list[dict]:
    wanted = fold(query.strip())
    if not wanted:
        return []
    ranked = [(r, p) for p in places.values() if (r := _rank(p, wanted)) is not None]
    found = [place for _, place in sorted(ranked, key=lambda item: item[0])]
    names = {fold(p["name"]): p for p in places.values()}
    for name in difflib.get_close_matches(wanted, names, n=limit, cutoff=0.8):
        if names[name] not in found:
            found.append(names[name])
    return found[:limit]


def _resolve(places: dict[str, dict], text: str) -> dict:
    """The place with this code or exact name. A near miss is an error: nothing is guessed."""
    wanted = fold(text.strip())
    for place in places.values():
        if wanted in (fold(place["code"]), fold(place["name"])):
            return place
    close = _search(places, text, 5)
    named = ", ".join(f"{p['name']} ({p['code']})" for p in close)
    suggestion = f" Did you mean: {named}?" if named else ""
    raise ToolFailure(
        f"Unknown place {text!r}.{suggestion} Places are ISO 3166-1 alpha-3 codes or the exact "
        "name the site uses; find_place searches them."
    )


def _page(place: dict) -> dict:
    return {**place, "page": SITE_PAGE.format(place["code"].lower())}


# Measurements


def _measurement(files: Files, measurement: str) -> dict:
    measurements = files.read("measurements.json")
    if measurement not in measurements:
        raise ToolFailure(
            f"Unknown measurement {measurement!r}. The measurements are: "
            f"{', '.join(sorted(measurements))}."
        )
    return measurements[measurement]


def _status_note(series: dict, measurement: str) -> str:
    """Why a series is not shown."""
    status = series["status"]
    if status == "not_applicable" and measurement == FROST_FREE:
        return FROST_FREE_NOT_APPLICABLE
    if status == "not_enough_data" and series["source"] == GPCC:
        return TOO_FEW_GAUGES
    return STATUS_WORDS[status]


def _no_series(files: Files, place: dict, measurement: dict) -> ToolFailure:
    entry = files.read("countries.json").get(place["code"], {})
    has = sorted(entry.get("measurements", {}))
    others = f"It has: {', '.join(has)}." if has else "It has no series at all."
    return ToolFailure(
        f"{place['name']} ({place['code']}) has no {measurement['name'].lower()} series. {others}"
    )


def _series(files: Files, place: dict, measurement: str) -> tuple[dict, str]:
    """The place's series of the measurement and the file it is in."""
    info = _measurement(files, measurement)
    path = f"series/{place['code']}.json"
    series = files.read(path)["measurements"].get(measurement) if files.has(path) else None
    if series is None:
        raise _no_series(files, place, {**info, "id": measurement})
    return series, path


def _described(measurement: str, info: dict) -> dict:
    return {
        "id": measurement,
        "name": info["name"],
        "unit": info["unit"],
        "anomaly_unit": info["anomaly_unit"],
    }


def _check_years(first_year: int | None, last_year: int | None) -> None:
    if first_year is not None and last_year is not None and first_year > last_year:
        raise ToolFailure("first_year is after last_year.")


def _trend_unit(info: dict) -> str:
    if info["anomaly_unit"] == RATIO_UNIT:
        return "percentage points of normal per decade"
    return f"{info['anomaly_unit'] or info['unit']} per decade"


# Terms


def _licence_ids(files: Files, values: list[tuple[str, str | None]]) -> set[str]:
    """The licences of values given as (source, file they are from)."""
    sources = {s["id"]: s for s in files.index["sources"]}
    ids = set()
    for source_id, path in values:
        source = sources[source_id]
        ids.update(source["licences"])
        if path is not None and source_id in files.restricted(path):
            ids.update(source["restricted_licences"])
    return ids


def _terms(files: Files, ids: set[str]) -> dict:
    forbidding = [
        licence
        for licence in files.index["licences"]
        if licence["id"] in ids and not licence["commercial_use"]
    ]
    terms = {"commercial_use": not forbidding}
    if forbidding:
        terms["notice"] = NOT_COMMERCIAL
    terms["non_commercial_licences"] = [{"name": x["name"], "url": x["url"]} for x in forbidding]
    terms["licences"] = sorted(ids)
    return terms


def _credits(files: Files, values: list[tuple[str, str | None]]) -> list[dict]:
    used = {source for source, _ in values}
    return [
        {"id": s["id"], "name": s["name"], "credit": s["credit"]}
        for s in files.index["sources"]
        if s["id"] in used
    ]


def _answer(files: Files, values: list[tuple[str, str | None]], notes: list[str], **fields) -> dict:
    """An answer: the common part first, so that a cut answer still has its terms."""
    values = [(source, path) for source, path in values if source != NOT_NAMED]
    return {
        "data": {"version": files.version, "release": RELEASE.format(files.version)},
        "terms": _terms(files, _licence_ids(files, values)),
        "sources": _credits(files, values),
        "reference_period": files.index["reference_period"],
        "notes": list(dict.fromkeys(notes)),
        **fields,
    }


def _whole_file(files: Files, path: str) -> list[tuple[str, str]]:
    return [(source, path) for source in files.sources_of(path)]


def size(answer: dict) -> int:
    return len(json.dumps(answer, ensure_ascii=False, separators=(",", ":")))


def _fit(answer: dict) -> dict:
    """Drop the oldest rows until the answer is small enough, and say which."""
    rows = answer.get("rows")
    if not rows or size(answer) <= MAX_CHARACTERS:
        return answer
    dropped = []
    while rows and size(answer) > MAX_CHARACTERS - 300:
        cut = max(1, len(rows) // 20)
        dropped += rows[:cut]
        del rows[:cut]
    answer["notes"].append(
        f"Rows of {dropped[0][0]} to {dropped[-1][0]} are left out to keep the answer short. Ask "
        "with first_year and last_year for them."
    )
    return answer


# Tools


def find_place(files: Files, query: str, limit: int = 10) -> dict:
    places = _places(files)
    regions = files.read("regions.json")["regions"] if files.has("regions.json") else {}
    matches = []
    for place in _search(places, query, limit):
        match = dict(place)
        if place["kind"] == "country":
            inside = [(code, r) for code, r in regions.items() if place["code"] in r["countries"]]
            inside.sort(key=lambda item: item[1]["level"] != "subregion")
            if inside:
                code, region = inside[0]
                match["region"] = {"code": code, "name": region["name"]}
        matches.append(match)
    notes = [NO_VALUES]
    if not matches:
        notes.append(
            "No place matches. Try the country's ISO 3166-1 alpha-3 code, which finds a country "
            "known under another name."
        )
    return _answer(files, [], notes, matches=matches)


def list_measurements(files: Files, place: str | None = None) -> dict:
    measurements = files.read("measurements.json")
    if place is None:
        rows = [
            {**_described(mid, info), "sources": info["sources"]}
            for mid, info in measurements.items()
        ]
        notes = [NO_VALUES, "get_sources says who the sources are and on what terms."]
        return _answer(files, [], notes, measurements=rows)

    found = _resolve(_places(files), place)
    entry = files.read("countries.json").get(found["code"], {})
    path = f"series/{found['code']}.json"
    rows, values = [], []
    for mid, series in entry.get("measurements", {}).items():
        used = [(series["source"], path if files.has(path) else None)]
        values += used
        rows.append(
            {
                **_described(mid, measurements[mid]),
                "status": series["status"],
                "first_year": series["first_year"],
                "last_year": series["last_year"],
                "source": series["source"],
                "commercial_use": _terms(files, _licence_ids(files, used))["commercial_use"],
            }
        )
    notes = [] if rows else [f"{found['name']} has no series at all."]
    return _answer(files, values, notes, place=_page(found), measurements=rows)


def _runs(missing: list[tuple[int, str]]) -> list[dict]:
    runs: list[dict] = []
    for year, reason in missing:
        last = runs[-1] if runs else None
        if last and last["last_year"] == year - 1 and last["reason"] == reason:
            last["last_year"] = year
        else:
            runs.append({"first_year": year, "last_year": year, "reason": reason})
    return runs


YEAR_COLUMNS = (
    "value",
    "anomaly",
    "anomaly_low",
    "anomaly_high",
    "uncertainty",
    "land_share",
    "gauged_share",
)


def get_yearly_series(
    files: Files,
    place: str,
    measurement: str = DEFAULT_MEASUREMENT,
    first_year: int | None = None,
    last_year: int | None = None,
) -> dict:
    found = _resolve(_places(files), place)
    series, path = _series(files, found, measurement)
    info = files.read("measurements.json")[measurement]
    _check_years(first_year, last_year)

    start = series["first_year"]
    end = start + len(series["value"]) - 1
    asked = range(max(start, first_year or start), min(end, last_year or end) + 1)
    columns = {name: series[name] for name in YEAR_COLUMNS if name in series}
    reasons = series.get("reason")
    rows, missing = [], []
    for year in asked:
        row = {name: values[year - start] for name, values in columns.items()}
        if row["value"] is None and row["anomaly"] is None:
            reason = reasons[year - start] if reasons else None
            missing.append((year, reason or "no value published"))
        else:
            rows.append({"year": year, **row})

    names = ["year"] + [n for n in columns if any(r[n] is not None for r in rows)]
    notes = []
    if series["source"] == ERA5:
        notes.append(REANALYSIS)
    if series["source"] == GPCC and series["status"] == "shown":
        notes.append(GAUGES)
    if series["anomaly_unit"] == RATIO_UNIT:
        notes.append(RATIO)
    if measurement.startswith(FIRES) and series["status"] == "shown":
        notes.append(SMALL_FIRES)
        if measurement == BURNED_SHARE:
            notes.append(MAPPED_LAND)
        if found["code"] in FIRE_PARTS:
            notes.append(FIRE_PARTS[found["code"]])
    if series["status"] != "shown":
        notes.append(_status_note(series, measurement))
    elif not rows:
        shown = [start + i for i, value in enumerate(series["value"]) if value is not None]
        notes.append(
            f"No value in the years asked for. The series has values from {shown[0]} to "
            f"{shown[-1]}."
            if shown
            else "The series has no values."
        )

    extremes = {}
    by = "anomaly" if any(r.get("anomaly") is not None for r in rows) else "value"
    ranked = [r for r in rows if r.get(by) is not None]
    for name, pick in (("highest", max), ("lowest", min)):
        if ranked:
            best = pick(r[by] for r in ranked)
            extremes[name] = {"years": [r["year"] for r in ranked if r[by] == best], by: best}

    return _fit(
        _answer(
            files,
            [(series["source"], path)],
            notes,
            place=_page(found),
            measurement=_described(measurement, info),
            status=series["status"],
            normal=series["normal"],
            **extremes,
            years_without_a_value=_runs(missing),
            columns=names,
            rows=[[r[n] for n in names] for r in rows],
        )
    )


def get_trends(files: Files, place: str, measurement: str = DEFAULT_MEASUREMENT) -> dict:
    found = _resolve(_places(files), place)
    series, path = _series(files, found, measurement)
    info = files.read("measurements.json")[measurement]
    values = [(series["source"], path)]
    notes = []
    if series["source"] == ERA5:
        notes.append(REANALYSIS)
    if series["source"] == GPCC and series["status"] == "shown":
        notes.append(GAUGES)
    if series["anomaly_unit"] == RATIO_UNIT:
        notes.append(RATIO)
    if series["status"] != "shown":
        notes.append(_status_note(series, measurement))
    elif not series["trends"]:
        notes.append(NO_TREND_PUBLISHED)

    extra = {}
    for line in series.get("comparison", []):
        if line["source"] == ERA5 and "trends" in line:
            values.append((ERA5, path))
            extra["beside"] = {
                "source": ERA5,
                "trends": line["trends"],
                "trends_differ": line["trends_differ"],
            }
            if line["trends_differ"]:
                notes.append(TRENDS_DIFFER)

    return _answer(
        files,
        values,
        notes,
        place=_page(found),
        measurement=_described(measurement, info),
        status=series["status"],
        source=series["source"],
        trend_unit=_trend_unit(info),
        trends=series["trends"],
        decades=series["decades"],
        normals=series["normals"],
        **extra,
    )


def compare_places(
    files: Files,
    places: list[str],
    measurement: str = DEFAULT_MEASUREMENT,
    include_years: bool = False,
    first_year: int | None = None,
    last_year: int | None = None,
) -> dict:
    everywhere = _places(files)
    found = [_resolve(everywhere, p) for p in places]
    if len({p["code"] for p in found}) != len(found):
        raise ToolFailure("Name each place once.")
    info = _measurement(files, measurement)
    _check_years(first_year, last_year)
    if not any(path.startswith("compare/") for path in files.index["files"]):
        raise ToolFailure(f"Data version {files.version} has no comparisons.")

    compared, values, series_of = [], [], {}
    for place in found:
        code = place["code"]
        path = f"compare/{code}.json"
        series = files.read(path)["measurements"].get(measurement) if files.has(path) else None
        if series is None:
            if measurement in files.read("countries.json").get(code, {}).get("measurements", {}):
                gauged = (
                    measurement == PRECIPITATION
                    and place["kind"] == "country"
                    and any(source["id"] == GPCC for source in files.index["sources"])
                )
                raise ToolFailure(
                    f"No comparison of {info['name']!r} is published for {place['name']} "
                    f"({code}).{GAUGED_COUNTRIES if gauged else ''} "
                    "get_yearly_series says what each place's own series holds."
                )
            raise _no_series(files, place, info)
        series_of[code] = series
        own = f"series/{code}.json"
        values.append((series["source"], own if files.has(own) else path))
        compared.append(
            {
                **_page(place),
                "source": series["source"],
                "status": series["status"],
                "trend": series.get("trend"),
            }
        )

    tested, not_tested, notes = [], [], []
    codes = [p["code"] for p in found]
    for i, a in enumerate(codes):
        for b in codes[i + 1 :]:
            for place, other in ((a, b), (b, a)):
                test = next(
                    (c for c in series_of[place].get("comparisons", []) if c["with"] == other), None
                )
                if test:
                    break
            else:
                not_tested.append([a, b])
                continue
            path = f"compare/{place}.json"
            values += [(series_of[place]["source"], path), (series_of[other]["source"], path)]
            entry = {"place": place, "with": other, "result": test["result"]}
            for name, key in (
                ("rate", "rate"),
                ("other_rate", "other_rate"),
                ("difference", "difference"),
                ("difference_low", "low"),
                ("difference_high", "high"),
                ("first_year", "first_year"),
                ("last_year", "last_year"),
                ("reason", "reason"),
            ):
                if test.get(key) is not None:
                    entry[name] = test[key]
            if test["result"] == "alone":
                notes.append(ALONE)
            tested.append(entry)

    if not_tested:
        notes.append(NOT_TESTED)
    sources = {s["source"] for s in series_of.values()}
    if ERA5 in sources:
        notes.append(ONLY_ERA5 if measurement == DEFAULT_MEASUREMENT else REANALYSIS)
    if any(s["source"] == GPCC and s["status"] == "shown" for s in series_of.values()):
        notes.append(GAUGES)
    if info["anomaly_unit"] == RATIO_UNIT:
        notes.append(RATIO)
    for place in found:
        status = series_of[place["code"]]["status"]
        if status != "shown":
            notes.append(f"{place['name']}: {_status_note(series_of[place['code']], measurement)}")

    years = {}
    if include_years:
        by_year: dict[int, dict] = {}
        for code, series in series_of.items():
            for offset, anomaly in enumerate(series.get("anomaly", [])):
                year = series["first_year"] + offset
                if anomaly is None:
                    continue
                if (first_year and year < first_year) or (last_year and year > last_year):
                    continue
                by_year.setdefault(year, {})[code] = anomaly
        rows = [[y, *(by_year[y].get(c) for c in codes)] for y in sorted(by_year)]
        if any(None in row for row in rows):
            notes.append(EMPTY_CELL)
        if not rows:
            notes.append("No value in the years asked for.")
        years = {"columns": ["year", *codes], "rows": rows}

    return _fit(
        _answer(
            files,
            values,
            notes,
            measurement=_described(measurement, info),
            trend_unit=_trend_unit(info),
            places=compared,
            tested=tested,
            not_tested=not_tested,
            **years,
        )
    )


RANKING_COLUMNS = [
    "place",
    "best",
    "worst",
    "code",
    "name",
    "rate",
    "rate_low",
    "rate_high",
    "station_rate",
    "station_rate_low",
    "station_rate_high",
    "no_station_trend",
]


def _ranking_row(row: dict) -> list:
    station = row.get("station") or {}
    trend = station.get("trend") or {}
    reason = None
    if trend.get("rate") is None:
        reason = trend.get("reason") or (station.get("status") or "no station series").replace(
            "_", " "
        )
    return [
        *(row[name] for name in RANKING_COLUMNS[:8]),
        trend.get("rate"),
        trend.get("rate_low"),
        trend.get("rate_high"),
        reason,
    ]


def rank_countries(
    files: Files,
    order: str = "fastest",
    limit: int = 10,
    region: str | None = None,
    place: str | None = None,
) -> dict:
    if not files.has("ranking.json"):
        raise ToolFailure(f"Data version {files.version} has no ranking of countries.")
    ranking = files.read("ranking.json")
    rows = ranking["rows"]
    notes = []
    if region is not None:
        everywhere = _places(files)
        found = _resolve(everywhere, region)
        regions = files.read("regions.json")["regions"] if files.has("regions.json") else {}
        if found["code"] not in regions:
            raise ToolFailure(f"{found['name']} is not a region. find_place gives region codes.")
        members = regions[found["code"]]["countries"]
        rows = [r for r in rows if r["code"] in members]
        notes.append(f"Only the countries of {found['name']}; places are among all countries.")
    if place is not None:
        found = _resolve(_places(files), place)
        rows = [r for r in rows if r["code"] == found["code"]]
        if not rows:
            raise ToolFailure(
                f"{found['name']} ({found['code']}) is not in the ranking"
                + (" of that region." if region is not None else ": only countries are ranked.")
            )
    elif order == "slowest":
        rows = rows[::-1]
    rows = [_ranking_row(r) for r in rows[:limit]]

    notes.append(
        "The ranges of places are wide, so the place of one country says little on its own: half "
        f"of the ranges span more than {ranking['median_range']} places."
    )
    notes.append("A rate without a station trend rests on the ERA5 reanalysis alone.")
    values = _whole_file(files, "ranking.json")
    return _answer(
        files,
        values,
        notes,
        measurement=_described(ranking["measurement"], _measurement(files, ranking["measurement"])),
        trend_unit=f"{ranking['anomaly_unit']} per decade",
        first_year=ranking["first_year"],
        last_year=ranking["last_year"],
        interval=ranking["interval"],
        rate_source=ranking["source"],
        order=order,
        countries=len(ranking["rows"]),
        columns=RANKING_COLUMNS,
        rows=rows,
    )


def get_projections(
    files: Files, place: str, all_scenarios: bool = False, warming_levels: bool = False
) -> dict:
    if not any(path.startswith("projections/") for path in files.index["files"]):
        raise ToolFailure(
            f"Data version {files.version} has no projections. There are none for any country."
        )
    found = _resolve(_places(files), place)
    path = f"projections/{found['code']}.json"
    if not files.has(path):
        why = "" if found["kind"] == "country" else " Projections are for countries only."
        raise ToolFailure(f"There are no projections for {found['name']} ({found['code']}).{why}")
    projections = files.read(path)
    scenarios = ALL_SCENARIOS if all_scenarios else SHOWN_SCENARIOS
    rows = []
    for i, period in enumerate(projections["periods"]):
        for scenario, name in scenarios.items():
            spread = projections["scenarios"][scenario]
            rows.append(
                [
                    period["first_year"],
                    period["last_year"],
                    name,
                    spread["median"][i],
                    spread["p10"][i],
                    spread["p90"][i],
                ]
            )
    offset = projections["offset"]
    base = "{}–{}".format(*projections["baseline"])
    notes = [
        NOT_FORECASTS,
        UPPER_END,
        f"median, p10 and p90 are across climate models. To compare with {base}, Climate Diary "
        f"adds {offset['value']} {projections['unit']}: the mean anomaly of the model baseline "
        f"years in the series of source {offset['source']}, from {offset['years']} years.",
    ]
    extra = {}
    if warming_levels:
        levels = projections.get("warming_levels")
        if levels:
            names = ["level", "median", "p10", "p90", "model_count"]
            extra["warming_levels"] = {
                "columns": names,
                "rows": [[level[n] for n in names] for level in levels],
            }
            notes.append(
                f"warming_levels: the country's mean temperature against {base} when the world "
                "is `level` °C warmer than 1850-1900."
            )
        else:
            notes.append("No values at levels of global warming are published for this place.")
    # The offset's series is named too: its terms apply to these values.
    return _answer(
        files,
        _whole_file(files, path),
        notes,
        place=_page(found),
        unit=projections["unit"],
        columns=["first_year", "last_year", "scenario", "median", "p10", "p90"],
        rows=rows,
        **extra,
    )


def _licence(licence: dict) -> dict:
    keys = ("id", "name", "url", "commercial_use", "conditions")
    return {key: licence[key] for key in keys}


def _detail(files: Files, source: dict, restricted: bool) -> dict:
    """A source's date and licences, those of its restricted values apart."""
    licences = {x["id"]: x for x in files.index["licences"]}
    apart = source["restricted_licences"] if restricted else []
    return {
        "id": source["id"],
        "citation": source["citation"],
        "date": source["date"],
        "licences": [_licence(licences[i]) for i in source["licences"]],
        "restricted_licences": [_licence(licences[i]) for i in apart],
    }


def get_sources(
    files: Files,
    source: str | None = None,
    place: str | None = None,
    measurement: str | None = None,
) -> dict:
    sources = {s["id"]: s for s in files.index["sources"]}
    licences = {x["id"]: x for x in files.index["licences"]}

    if source is not None:
        if place is not None or measurement is not None:
            raise ToolFailure("Give a source, or a place with a measurement, not both.")
        if source not in sources:
            raise ToolFailure(
                f"Unknown source {source!r}. The sources are: {', '.join(sorted(sources))}."
            )
        listed, restricted = [sources[source]], True
        details = [_detail(files, sources[source], restricted)]
        ids = {*sources[source]["licences"], *sources[source]["restricted_licences"]}
    elif place is not None:
        found = _resolve(_places(files), place)
        measurement = measurement or DEFAULT_MEASUREMENT
        info = _measurement(files, measurement)
        series = files.read("countries.json").get(found["code"], {}).get("measurements", {})
        if measurement not in series:
            raise _no_series(files, found, info)
        used = sources[series[measurement]["source"]]
        path = f"series/{found['code']}.json"
        restricted = files.has(path) and used["id"] in files.restricted(path)
        listed = [used]
        details = [_detail(files, used, restricted)]
        ids = _licence_ids(files, [(used["id"], path if files.has(path) else None)])
    elif measurement is not None:
        raise ToolFailure("Give the place as well as the measurement.")
    else:
        listed = files.index["sources"]
        ids = set()
        details = []
        for entry in listed:
            own = [*entry["licences"], *entry["restricted_licences"]]
            ids.update(own)
            details.append(
                {
                    "id": entry["id"],
                    "date": entry["date"],
                    "licence_ids": entry["licences"],
                    "restricted_licence_ids": entry["restricted_licences"],
                    "has_non_commercial_values": any(
                        not licences[i]["commercial_use"] for i in own
                    ),
                }
            )

    return {
        "data": {"version": files.version, "release": RELEASE.format(files.version)},
        "terms": _terms(files, ids),
        "sources": [{"id": s["id"], "name": s["name"], "credit": s["credit"]} for s in listed],
        "reference_period": files.index["reference_period"],
        "notes": [],
        "details": details,
    }
