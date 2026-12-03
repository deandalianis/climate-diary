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
    sources: Collection[str], source_licences: Mapping[str, list[str]]
) -> dict[str, object]:
    """What the manifest says about one file's terms: its sources, every licence they carry,
    and whether all of those allow commercial use."""
    if not sources:
        raise PublishError("an output file has no source to take its licence from")
    unknown = sorted(set(sources) - source_licences.keys())
    if unknown:
        raise PublishError(f"an output file is made from {', '.join(unknown)}, not in the sources")
    carried = listed(i for source in sources for i in source_licences[source])
    return {
        "sources": sorted(sources),
        "licences": [licence["id"] for licence in carried],
        "commercial_use": all(licence["commercial_use"] for licence in carried),
    }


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
