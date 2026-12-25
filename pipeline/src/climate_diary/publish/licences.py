"""The licence of every output file, derived from the sources it is made from.

The rules are in docs/design/published-outputs.md, "Licences"; the licences themselves are
in licences.json, and sources.json says which of them each source's values carry.
"""

import json
from collections.abc import Collection, Iterable, Mapping
from functools import cache
from importlib.resources import files

from climate_diary.publish.inputs import PublishError
from climate_diary.publish.restricted import listed_suppliers
from climate_diary.trends.gridded import GRIDDED_SOURCES

BOUNDARIES = "naturalearth"  # country shapes and names
RESTRICTED_TABLE = "-restricted.parquet"  # the tables that hold restricted rows
TABLE_FORMATS = (".parquet", ".csv")  # a table and its CSV version (data-downloads.md)


def is_free_table(path: str) -> bool:
    """A table, Parquet or CSV, that may hold no restricted row."""
    return any(
        path.endswith(suffix) and not path.endswith(f"-restricted{suffix}")
        for suffix in TABLE_FORMATS
    )


@cache
def definitions() -> dict[str, dict[str, object]]:
    return json.loads(files(__package__).joinpath("licences.json").read_text("utf-8"))


def listed(ids: Iterable[str]) -> list[dict[str, object]]:
    """The manifest's `licences`: each licence named by `ids`, once."""
    known, wanted = definitions(), set(ids)
    unknown = sorted(wanted - known.keys())
    if unknown:
        raise PublishError(f"licences.json does not define the licence {', '.join(unknown)}")
    return [{"id": i, **known[i]} for i in sorted(wanted)]


def file_terms(
    sources: Collection[str],
    source_licences: Mapping[str, list[str]],
    path: str = "a file",
    *,
    restricted: Collection[str] = (),
    restricted_licences: Mapping[str, list[str]] | None = None,
) -> dict[str, object]:
    """What the manifest says about one file's terms: its sources, the sources whose
    restricted values it holds, every licence those carry, and whether all of them allow
    commercial use."""
    if not sources:
        raise PublishError(f"{path} has no source to take its licence from")
    unknown = sorted(set(sources) - source_licences.keys())
    if unknown:
        raise PublishError(f"{path} is made from {', '.join(unknown)}, not in the sources")
    outside = sorted(set(restricted) - set(sources))
    if outside:
        raise PublishError(
            f"{path} holds restricted values of {', '.join(outside)}, not its sources"
        )
    held = restricted_licences or {}
    without = sorted(source for source in restricted if not held.get(source))
    if without:
        raise PublishError(
            f"{path} holds restricted values of {', '.join(without)}, which has no licence for them"
        )
    carried = listed(
        [
            *(i for source in sources for i in source_licences[source]),
            *(i for source in restricted for i in held[source]),
        ]
    )
    return {
        "sources": sorted(sources),
        "restricted": sorted(restricted),
        "licences": [licence["id"] for licence in carried],
        "commercial_use": all(licence["commercial_use"] for licence in carried),
    }


@cache
def source_texts() -> dict[str, dict[str, object]]:
    """Each source's name, licence text, licence IDs, credit and citation where
    `sources.json` gives them."""
    return json.loads(files(__package__).joinpath("sources.json").read_text("utf-8"))


def source_licences() -> dict[str, list[str]]:
    """The licences each source's values carry, as `sources.json` states them now."""
    return {source: sorted(text.get("licences", [])) for source, text in source_texts().items()}


def restricted_licences() -> dict[str, list[str]]:
    """The licences only a source's restricted values carry, as `sources.json` states them."""
    return {
        source: sorted(text.get("restricted_licences", []))
        for source, text in source_texts().items()
    }


def stale(manifest: Mapping[str, object]) -> str | None:
    """Why a manifest's licences are not what this pipeline states now, or None: a source's
    licences or the texts `sources.json` gives for it, a licence's terms, or a file's licences
    that do not follow from its sources. Raises KeyError or TypeError on a manifest without
    the licence fields."""
    current, texts = source_licences(), source_texts()
    current_held = restricted_licences()
    stated = {source["id"]: source["licences"] for source in manifest["sources"]}
    held = {source["id"]: source["restricted_licences"] for source in manifest["sources"]}
    if len(stated) != len(manifest["sources"]):
        return "it lists a source twice"
    for source in manifest["sources"]:
        name = source["id"]
        if current.get(name) != source["licences"]:
            return f"the licences of the source {name} are not those of publish/sources.json"
        if current_held.get(name) != source["restricted_licences"]:
            return (
                f"the restricted licences of the source {name} are not those of "
                "publish/sources.json"
            )
        if source["suppliers"] != listed_suppliers(name):
            return f"the suppliers of the source {name} are not those of publish/suppliers.json"
        for field in ("name", "licence", "credit", "citation"):
            text = texts[name].get(field)
            if text and source[field] != text:
                return f"the {field} of the source {name} is not that of publish/sources.json"
    try:
        every = [i for ids in (*stated.values(), *held.values()) for i in ids]
        if manifest["licences"] != listed(every):
            return "its licence terms are not those of publish/licences.json"
        for entry in manifest["files"]:
            expected = file_terms(
                entry["sources"],
                stated,
                entry["path"],
                restricted=entry["restricted"],
                restricted_licences=held,
            )
            path = entry["path"]
            if is_free_table(path) and entry["restricted"]:
                return f"{path} holds restricted values but is not a restricted table"
            if any(
                entry[key] != value or type(entry[key]) is not type(value)
                for key, value in expected.items()
            ):
                return (
                    f"the licences or commercial_use of {entry['path']} do not follow its sources"
                )
    except PublishError as error:
        return str(error)
    return None


def series_file_sources(document: Mapping[str, object]) -> set[str]:
    """Every source a series file holds values, counts or facts of."""
    entries = list(document["measurements"].values())
    sources = {entry["source"] for entry in entries}
    for entry in entries:
        sources.update(line["source"] for line in entry.get("comparison", []))
        for part in ("primary_missing", "station_series"):
            if part in entry:
                sources.add(entry[part]["source"])
    if (
        document["kind"] == "country"
        or sources & set(GRIDDED_SOURCES)
        or any("stations" in e for e in entries)
    ):
        sources.add(BOUNDARIES)
    return sources


def map_file_sources(document: Mapping[str, object], station_sources: Collection[str]) -> set[str]:
    """The sources of the countries on a map; of an empty map, the station sources whose
    series left it empty."""
    shown = {country["source"] for country in document["countries"].values()}
    return (shown or set(station_sources)) | {BOUNDARIES}
