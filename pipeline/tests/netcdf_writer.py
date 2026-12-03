"""Write small classic NetCDF files for the tests (format versions 1 and 2).

Variables are (name, dimensions, values, attributes); the first dimension may be the
unlimited one, which makes the variable a record variable.
"""

from pathlib import Path

import numpy as np

TYPE_CODES = {
    np.dtype("int8"): 1,
    np.dtype("int16"): 3,
    np.dtype("int32"): 4,
    np.dtype("float32"): 5,
    np.dtype("float64"): 6,
}


def _int(value: int) -> bytes:
    return int(value).to_bytes(4, "big", signed=True)


def _pad(data: bytes) -> bytes:
    return data + b"\0" * (-len(data) % 4)


def _name(text: str) -> bytes:
    raw = text.encode("utf-8")
    return _int(len(raw)) + _pad(raw)


def _attributes(attributes: dict[str, object]) -> bytes:
    if not attributes:
        return _int(0) + _int(0)
    out = _int(0x0C) + _int(len(attributes))
    for name, value in attributes.items():
        out += _name(name)
        if isinstance(value, str):
            raw = value.encode("utf-8")
            out += _int(2) + _int(len(raw)) + _pad(raw)
        else:
            array = np.atleast_1d(np.asarray(value))
            if array.dtype == np.int64:
                array = array.astype(np.int32)
            out += _int(TYPE_CODES[array.dtype]) + _int(array.size)
            out += _pad(array.astype(array.dtype.newbyteorder(">")).tobytes())
    return out


def write_netcdf(
    path: Path,
    dimensions: dict[str, int],
    variables: list[tuple[str, tuple[str, ...], np.ndarray, dict[str, object]]],
    *,
    unlimited: str | None = None,
    attributes: dict[str, object] | None = None,
    version: int = 1,
) -> Path:
    names = list(dimensions)
    records = dimensions[unlimited] if unlimited else 0
    offset_size = 8 if version == 2 else 4

    def is_record(dims: tuple[str, ...]) -> bool:
        return bool(dims) and dims[0] == unlimited

    def raw_size(values: np.ndarray, dims: tuple[str, ...]) -> int:
        per = values[0] if is_record(dims) else values
        return np.asarray(per).nbytes

    record_vars = [v for v in variables if is_record(v[1])]

    def vsize(values: np.ndarray, dims: tuple[str, ...]) -> int:
        size = raw_size(values, dims)
        if is_record(dims) and len(record_vars) == 1:
            return size
        return size + (-size % 4)

    def header(begins: list[int]) -> bytes:
        out = b"CDF" + bytes([version]) + _int(records)
        out += _int(0x0A) + _int(len(names))
        for name in names:
            out += _name(name) + _int(0 if name == unlimited else dimensions[name])
        out += _attributes(attributes or {})
        out += _int(0x0B) + _int(len(variables))
        for (name, dims, values, attrs), begin in zip(variables, begins, strict=True):
            out += _name(name) + _int(len(dims)) + b"".join(_int(names.index(d)) for d in dims)
            out += _attributes(attrs)
            out += _int(TYPE_CODES[values.dtype]) + _int(vsize(values, dims))
            out += begin.to_bytes(offset_size, "big", signed=True)
        return out

    length = len(header([0] * len(variables)))
    begins, position = [], length
    for _, dims, values, _ in variables:  # non-record variables first, in order
        if not is_record(dims):
            begins.append(position)
            position += vsize(values, dims)
        else:
            begins.append(-1)
    record_size = sum(vsize(v, d) for _, d, v, _ in record_vars)
    record_start = position
    for i, (_, dims, values, _) in enumerate(variables):
        if is_record(dims):
            begins[i] = position
            position += vsize(values, dims)

    body = bytearray(header(begins))
    for (_, dims, values, _), begin in zip(variables, begins, strict=True):
        if not is_record(dims):
            raw = values.astype(values.dtype.newbyteorder(">")).tobytes()
            body[len(body) :] = b"\0" * (begin + vsize(values, dims) - len(body))
            body[begin : begin + len(raw)] = raw
    total = record_start + record_size * records
    body[len(body) :] = b"\0" * (total - len(body))
    for (_, dims, values, _), begin in zip(variables, begins, strict=True):
        if is_record(dims):
            for record in range(records):
                raw = np.asarray(values[record]).astype(values.dtype.newbyteorder(">")).tobytes()
                start = begin + record * record_size
                body[start : start + len(raw)] = raw
    Path(path).write_bytes(bytes(body))
    return Path(path)
