"""A tiny binary container: uint32 header length, JSON header, then aligned arrays."""
import gzip, json, numpy as np


def blob(arrays, meta=None):
    head, blobs, off = {}, [], 0
    for k, a in arrays.items():
        a = np.ascontiguousarray(a); b = a.tobytes(); pad = -len(b) % 4
        head[k] = [a.dtype.str[1:], off, int(a.size)]; blobs.append(b + b"\0" * pad); off += len(b) + pad
    h = json.dumps(dict(arrays=head, meta=meta or {}), separators=(",", ":")).encode(); h += b" " * (-len(h) % 4)
    return np.uint32(len(h)).tobytes() + h + b"".join(blobs)


def write(path, arrays, meta=None):
    path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(blob(arrays, meta)); return path.stat().st_size


def read(path):
    """The same container back as arrays and meta."""
    b = path.read_bytes(); b = gzip.decompress(b) if path.suffix == ".gz" else b; n = int(np.frombuffer(b, "<u4", 1)[0]); h = json.loads(b[4:4 + n]); return {k: np.frombuffer(b, "<" + t if t[-1] != "1" else t, c, 4 + n + o) for k, (t, o, c) in h["arrays"].items()}, h["meta"]
