"""Read classic NetCDF files (format versions 1 and 2), the format CCKP's grids come in.

Only what the adapter needs: the header (dimensions, attributes, variables) and the
values of one variable. The format is NetCDF's "classic" and "64-bit offset" layout,
big-endian, as specified in the NetCDF User Guide ("File Format Specifications").
NetCDF-4 (HDF5) files are refused.
"""

from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

MAGIC = b"CDF"
ABSENT = 0
NC_DIMENSION = 0x0A
NC_VARIABLE = 0x0B
NC_ATTRIBUTE = 0x0C
TYPES = {
    1: np.dtype(">i1"),  # byte
    2: np.dtype("S1"),  # char
    3: np.dtype(">i2"),  # short
    4: np.dtype(">i4"),  # int
    5: np.dtype(">f4"),  # float
    6: np.dtype(">f8"),  # double
}


class NetCDFError(Exception):
    """The file is not a classic NetCDF file this reader understands."""


@dataclass(frozen=True)
class Variable:
    name: str
    dimensions: tuple[str, ...]
    shape: tuple[int, ...]
    dtype: np.dtype
    attributes: dict[str, object]
    begin: int
    size: int  # bytes of one record, or of the whole variable when not a record variable
    is_record: bool


@dataclass(frozen=True)
class Header:
    version: int
    records: int
    dimensions: dict[str, int]
    attributes: dict[str, object]
    variables: dict[str, Variable] = field(default_factory=dict)
    record_size: int = 0  # bytes of one record across all record variables


class _Reader:
    def __init__(self, data: bytes, version: int) -> None:
        self.data, self.version, self.at = data, version, 4

    def take(self, count: int) -> bytes:
        if self.at + count > len(self.data):
            raise NetCDFError("the header ends early")
        chunk = self.data[self.at : self.at + count]
        self.at += count
        return chunk

    def int32(self) -> int:
        return int.from_bytes(self.take(4), "big", signed=True)

    def offset(self) -> int:
        return int.from_bytes(self.take(8 if self.version == 2 else 4), "big", signed=True)

    def padded(self, count: int) -> bytes:
        chunk = self.take(count)
        self.take(-count % 4)
        return chunk

    def name(self) -> str:
        length = self.int32()
        if length < 0:
            raise NetCDFError("a name has a negative length")
        return self.padded(length).decode("utf-8")

    def list_header(self, tag: int) -> int:
        found, count = self.int32(), self.int32()
        if found == ABSENT and count == 0:
            return 0
        if found != tag or count < 0:
            raise NetCDFError(f"expected list tag {tag:#x}, found {found:#x}")
        return count

    def attributes(self) -> dict[str, object]:
        result: dict[str, object] = {}
        for _ in range(self.list_header(NC_ATTRIBUTE)):
            name = self.name()
            kind, count = self.int32(), self.int32()
            if kind not in TYPES or count < 0:
                raise NetCDFError(f"attribute {name!r} has an unknown type {kind}")
            dtype = TYPES[kind]
            raw = self.padded(count * dtype.itemsize)
            if kind == 2:
                result[name] = raw.rstrip(b"\0").decode("utf-8", errors="replace")
            else:
                values = np.frombuffer(raw, dtype=dtype).astype(dtype.newbyteorder("="))
                result[name] = values[0].item() if count == 1 else values
        return result


def read_header(path: Path, max_header_bytes: int = 16 * 1024 * 1024) -> Header:
    """Parse the header of the classic NetCDF file at `path`."""
    with open(path, "rb") as file:
        data = file.read(max_header_bytes)
    if len(data) < 8 or data[:3] != MAGIC:
        raise NetCDFError(f"{path} is not a classic NetCDF file (NetCDF-4 files are not read)")
    version = data[3]
    if version not in (1, 2):
        raise NetCDFError(f"{path}: NetCDF format version {version} is not supported")
    reader = _Reader(data, version)
    records = reader.int32()  # -1 (streaming) is refused below as a negative size
    if records < 0:
        raise NetCDFError(f"{path}: the number of records is not given")

    dimensions: dict[str, int] = {}
    unlimited: str | None = None
    names: list[str] = []
    for _ in range(reader.list_header(NC_DIMENSION)):
        name, length = reader.name(), reader.int32()
        if length == 0:
            unlimited, length = name, records
        dimensions[name] = length
        names.append(name)
    attributes = reader.attributes()

    variables: dict[str, Variable] = {}
    for _ in range(reader.list_header(NC_VARIABLE)):
        name = reader.name()
        ids = [reader.int32() for _ in range(reader.int32())]
        if any(not 0 <= i < len(names) for i in ids):
            raise NetCDFError(f"variable {name!r} names an unknown dimension")
        dims = tuple(names[i] for i in ids)
        var_attributes = reader.attributes()
        kind, size, begin = reader.int32(), reader.int32(), reader.offset()
        if kind not in TYPES:
            raise NetCDFError(f"variable {name!r} has an unknown type {kind}")
        is_record = bool(dims) and dims[0] == unlimited
        variables[name] = Variable(
            name=name,
            dimensions=dims,
            shape=tuple(dimensions[d] for d in dims),
            dtype=TYPES[kind],
            attributes=var_attributes,
            begin=begin,
            size=size,
            is_record=is_record,
        )
    record_variables = [v for v in variables.values() if v.is_record]
    # The spec: one record variable is not padded to 4 bytes; vsize is then its real size.
    record_size = (
        _unpadded_size(record_variables[0])
        if len(record_variables) == 1
        else sum(v.size for v in record_variables)
    )
    return Header(version, records, dimensions, attributes, variables, record_size)


def _unpadded_size(variable: Variable) -> int:
    return int(np.prod(variable.shape[1:], dtype=np.int64)) * variable.dtype.itemsize


def read_variable(path: Path, header: Header, name: str) -> np.ndarray:
    """All values of one variable, in native byte order, with its shape."""
    if name not in header.variables:
        raise NetCDFError(f"{path} has no variable {name!r}")
    variable = header.variables[name]
    count = int(np.prod(variable.shape, dtype=np.int64))
    expected_end = variable.begin + (
        header.record_size * (header.records - 1) + _unpadded_size(variable)
        if variable.is_record and header.records
        else count * variable.dtype.itemsize
    )
    if Path(path).stat().st_size < expected_end:
        raise NetCDFError(f"{path} is shorter than its header says (variable {name!r})")
    if not variable.is_record:
        values = np.fromfile(path, dtype=variable.dtype, count=count, offset=variable.begin)
        return values.reshape(variable.shape).astype(variable.dtype.newbyteorder("="))
    per_record = _unpadded_size(variable) // variable.dtype.itemsize
    result = np.empty(variable.shape, dtype=variable.dtype.newbyteorder("="))
    with open(path, "rb") as file:
        for record in range(header.records):
            file.seek(variable.begin + record * header.record_size)
            raw = file.read(per_record * variable.dtype.itemsize)
            result[record] = np.frombuffer(raw, dtype=variable.dtype).reshape(variable.shape[1:])
    return result
