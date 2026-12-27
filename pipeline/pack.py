"""A tiny binary container: uint32 header length, JSON header, then aligned arrays."""
import json, numpy as np


def write(path, arrays, meta=None):
    head, blobs, off = {}, [], 0
    for k, a in arrays.items():
        a = np.ascontiguousarray(a); b = a.tobytes(); pad = -len(b) % 4
        head[k] = [a.dtype.str[1:], off, int(a.size)]; blobs.append(b + b"\0" * pad); off += len(b) + pad
    h = json.dumps(dict(arrays=head, meta=meta or {}), separators=(",", ":")).encode(); h += b" " * (-len(h) % 4)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "wb") as f: f.write(np.uint32(len(h)).tobytes()); f.write(h); [f.write(b) for b in blobs]
    return path.stat().st_size
