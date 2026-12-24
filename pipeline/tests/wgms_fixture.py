"""The WGMS fixture as a zip, whole or with changes."""

import io
import zipfile
from collections.abc import Callable
from pathlib import Path

FOLDER = Path(__file__).parent / "fixtures" / "wgms_fog"
MEMBERS = {
    "datapackage.json": "datapackage.json",
    "data/mass_balance.csv": "mass_balance.csv",
    "data/glacier.csv": "glacier.csv",
    "data/state.csv": "state.csv",
}


def database_zip(**changes: Callable[[str], str] | None) -> bytes:
    """The zip with the text of a member (`package`, `mass_balance`, `glacier`, `state`)
    changed by the function given for it, or without it where None is given."""
    file = io.BytesIO()
    with zipfile.ZipFile(file, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("data/change.csv", "not read")
        for name, source in MEMBERS.items():
            text = (FOLDER / source).read_text("utf-8")
            key = "package" if name == "datapackage.json" else source.removesuffix(".csv")
            if key in changes:
                change = changes[key]
                if change is None:
                    continue
                new = change(text)
                assert new != text, f"the change of {name} did nothing"
                text = new
            archive.writestr(name, text)
    return file.getvalue()
