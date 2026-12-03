"""The licence of every output file, derived from the sources it is made from.

The rules are in docs/design/published-outputs.md, "Licences"; the licences themselves are
in licences.json, and sources.json says which of them each source's values carry.
"""

import json
from collections.abc import Collection, Iterable, Mapping
from functools import cache
from importlib.resources import files

from climate_diary.publish.inputs import PublishError

BOUNDARIES = "naturalearth"  # country shapes and names
GRIDDED = "cckp_era5"  # averaged over the country shapes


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
    sources: Collection[str], source_licences: Mapping[str, list[str]], path: str = "a file"
) -> dict[str, object]:
    """What the manifest says about one file's terms: its sources, every licence they carry,
    and whether all of those allow commercial use."""
    if not sources:
        raise PublishError(f"{path} has no source to take its licence from")
    unknown = sorted(set(sources) - source_licences.keys())
    if unknown:
        raise PublishError(f"{path} is made from {', '.join(unknown)}, not in the sources")
    carried = listed(i for source in sources for i in source_licences[source])
    return {
        "sources": sorted(sources),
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


def stale(manifest: Mapping[str, object]) -> str | None:
    """Why a manifest's licences are not what this pipeline states now, or None: a source's
    licences or the texts `sources.json` gives for it, a licence's terms, or a file's licences
    that do not follow from its sources. Raises KeyError or TypeError on a manifest without
    the licence fields."""
    current, texts = source_licences(), source_texts()
    stated = {source["id"]: source["licences"] for source in manifest["sources"]}
    if len(stated) != len(manifest["sources"]):
        return "it lists a source twice"
    for source in manifest["sources"]:
        name = source["id"]
        if current.get(name) != source["licences"]:
            return f"the licences of the source {name} are not those of publish/sources.json"
        for field in ("name", "licence", "credit", "citation"):
            text = texts[name].get(field)
            if text and source[field] != text:
                return f"the {field} of the source {name} is not that of publish/sources.json"
    try:
        if manifest["licences"] != listed(i for ids in stated.values() for i in ids):
            return "its licence terms are not those of publish/licences.json"
        for entry in manifest["files"]:
            expected = file_terms(entry["sources"], stated, entry["path"])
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
        if "primary_missing" in entry:
            sources.add(entry["primary_missing"]["source"])
    if document["kind"] == "country" or GRIDDED in sources or any("stations" in e for e in entries):
        sources.add(BOUNDARIES)
    return sources


def map_file_sources(document: Mapping[str, object], station_sources: Collection[str]) -> set[str]:
    """The sources of the countries on a map; of an empty map, the station sources whose
    series left it empty."""
    shown = {country["source"] for country in document["countries"].values()}
    return (shown or set(station_sources)) | {BOUNDARIES}
