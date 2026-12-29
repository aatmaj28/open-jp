"""Pack each full-detail tile into one compressed file for the site: ground, buildings, trees and street. usage: tiles.py"""
import gzip, json
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from area import SITE, TILES, grid


def one(ij):
    i, j = ij; p = [(TILES / f"{k}_{i}_{j}.{e}").read_bytes() for k, e in (("g", "bin"), ("b", "json"), ("p", "json"), ("s", "json"))]; p = [b + b" " * (-len(b) % 4) for b in p]
    x = TILES / f"x_{i}_{j}.json"
    if x.exists(): e = json.loads(x.read_text()); p[2] = json.dumps(json.loads(p[2]) | e.pop("move", {}) | dict(x=e), separators=(",", ":")).encode(); p[2] += b" " * (-len(p[2]) % 4)      # small things on the sidewalks (extras.py)
    b = gzip.compress(np.array([len(q) for q in p], "<u4").tobytes() + b"".join(p), 9); (SITE / "full" / f"{i}_{j}.bin.gz").write_bytes(b); return len(b)


if __name__ == "__main__":
    (SITE / "full").mkdir(parents=True, exist_ok=True); T = [t for t, d in grid().items() if d]; keep = {f"{i}_{j}.bin.gz" for i, j in T} | {"ARBORETUM.txt"}
    for f in (SITE / "full").iterdir():
        if f.name not in keep: f.unlink()
    with ProcessPoolExecutor(6) as ex: s = list(ex.map(one, T))
    print(len(s), "tiles", f"{sum(s)/1e6:.0f} MB, largest {max(s)/1e3:.0f} KB, median {np.median(s)/1e3:.0f} KB")
