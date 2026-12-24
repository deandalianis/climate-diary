"""The name a glacier is shown by (docs/design/glaciers.md, "Names, countries and positions")."""

import re
import unicodedata
from collections import Counter
from collections.abc import Mapping

from climate_diary.sources.wgms_fog.parse import Glacier

# How the source writes these letters in a short name; it drops all other accents
TRANSLITERATED = str.maketrans(
    {"Å": "AA", "Æ": "AE", "Ä": "AE", "Ð": "D", "Ø": "OE", "Œ": "OE", "Ö": "OE", "ẞ": "SS"}
    | {"Þ": "TH", "Ü": "UE"}
)


def _words(name: str) -> list[str]:
    upper = unicodedata.normalize("NFC", name).upper().translate(TRANSLITERATED)
    plain = "".join(c for c in unicodedata.normalize("NFD", upper) if not unicodedata.combining(c))
    return re.findall(r"[A-Z0-9]+", plain)


def _is_latin(name: str) -> bool:
    return all(not c.isalpha() or "LATIN" in unicodedata.name(c, "") for c in name)


def _fits(short: list[str], full: str) -> bool:
    words = _words(full)
    return all(any(word.startswith(part) for word in words) for part in short)


def latin_names(glacier: Glacier) -> list[str]:
    return [name for name in glacier.full_names if _is_latin(name)]


def own_name(glacier: Glacier) -> str:
    """The first full name in Latin letters that has the words of the short name, else the
    first in Latin letters, else the short name."""
    names = latin_names(glacier)
    short = _words(re.sub(r"\([^)]*\)", " ", glacier.short_name).split("/")[0])
    fitting = [name for name in names if short and _fits(short, name)]
    return (fitting or names or [glacier.short_name])[0]


def display_names(glaciers: Mapping[int, Glacier]) -> dict[int, str]:
    """The name of each glacier; those of one country that share one get their number too."""
    names = {number: own_name(glacier) for number, glacier in glaciers.items()}
    used = Counter((glaciers[number].iso2, name) for number, name in names.items())
    return {
        number: f"{name} (WGMS {number})" if used[glaciers[number].iso2, name] > 1 else name
        for number, name in names.items()
    }
