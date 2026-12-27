"""Fetch the 2021 lidar for the study area from the USGS public point cloud bucket, by octree node.

Points are reprojected to local metres (see config.json) and stored per 500 m cell as
packed records: x, y, z, class, return number, number of returns. usage: lidar.py [--plan] [--depth N]
"""
import concurrent.futures as cf, io, json, sys
import numpy as np, requests, laspy
from pyproj import Transformer
from common import *

BASE = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/MA_CentralEastern_1_2021/"
CELL = 500.0
S = requests.Session()
S.mount("https://", requests.adapters.HTTPAdapter(pool_maxsize=32, max_retries=4))


def load(path):
    r = S.get(BASE + path, headers=UA, timeout=120); r.raise_for_status()
    return r


def nodes(depth):
    ept = load("ept.json").json(); b = ept["bounds"]; size = b[3] - b[0]
    t = Transformer.from_crs(4326, 3857, always_xy=True)
    (x0, y0), (x1, y1) = t.transform(WEST, SOUTH), t.transform(EAST, NORTH)
    def hit(k):
        d, x, y, z = map(int, k.split("-")); s = size / 2 ** d
        return b[0]+x*s < x1 and b[0]+(x+1)*s > x0 and b[1]+y*s < y1 and b[1]+(y+1)*s > y0
    out, todo = {}, ["0-0-0-0"]
    while todo:
        with cf.ThreadPoolExecutor(16) as ex:
            pages = list(ex.map(lambda k: load(f"ept-hierarchy/{k}.json").json(), todo))
        todo = []
        for p in pages:
            for k, n in p.items():
                if not hit(k) or int(k.split("-")[0]) > depth:
                    continue
                if n == -1: todo.append(k)
                elif n > 0: out[k] = n
    return out, ept


def main():
    depth = int(sys.argv[sys.argv.index("--depth") + 1]) if "--depth" in sys.argv else 99
    ns, ept = nodes(depth)
    by = {}
    for k, n in ns.items():
        d = int(k.split("-")[0]); by.setdefault(d, [0, 0]); by[d][0] += 1; by[d][1] += n
    for d in sorted(by): print("depth", d, "nodes", by[d][0], "points", f"{by[d][1]:,}")
    print("total", len(ns), f"{sum(ns.values()):,}")
    if "--plan" in sys.argv:
        return
    cfg = json.loads((ROOT / "config.json").read_text())
    ox, oy = cfg["origin_ft"]; ox *= FT; oy *= FT
    t = Transformer.from_crs(3857, 26986, always_xy=True)
    t0 = Transformer.from_crs(4326, 26986, always_xy=True)
    c = [t0.transform(x, y) for x in (WEST, EAST) for y in (SOUTH, NORTH)]
    lo = (min(p[0] for p in c) - ox, min(p[1] for p in c) - oy); hi = (max(p[0] for p in c) - ox, max(p[1] for p in c) - oy)
    def one(k):
        las = laspy.read(io.BytesIO(load(f"ept-data/{k}.laz").content))
        x, y = t.transform(np.asarray(las.x), np.asarray(las.y)); x -= ox; y -= oy
        cl = np.asarray(las.classification)
        m = (x >= lo[0]) & (x < hi[0]) & (y >= lo[1]) & (y < hi[1]) & (cl != 7) & (cl != 18)
        return np.c_[x[m], y[m], np.asarray(las.z)[m]].astype("f4"), np.c_[cl[m], np.asarray(las.return_number)[m], np.asarray(las.number_of_returns)[m]].astype("u1")
    out = RAW / "lidar"; out.mkdir(parents=True, exist_ok=True)
    for f in out.glob("c_*.bin"): f.unlink()
    dt = np.dtype([("x", "<u2"), ("y", "<u2"), ("z", "<u2"), ("c", "u1"), ("r", "u1"), ("n", "u1")])
    total, seen = 0, set()
    with cf.ThreadPoolExecutor(14) as ex:
        for i, (p, a) in enumerate(ex.map(one, ns)):     # ordered, so memory stays small
            if len(p):
                ij = np.floor(p[:, :2] / CELL).astype(int)
                key = (ij[:, 0] + 100) * 1000 + ij[:, 1] + 100
                order = np.argsort(key, kind="stable"); key = key[order]
                q = np.empty(len(p), dt)
                q["x"] = np.round((p[:, 0] - ij[:, 0] * CELL) * 100); q["y"] = np.round((p[:, 1] - ij[:, 1] * CELL) * 100)
                q["z"] = np.clip(np.round((p[:, 2] + 50) * 100), 0, 65535)
                q["c"], q["r"], q["n"] = a[:, 0], a[:, 1], a[:, 2]
                q = q[order]
                for v, s in zip(*np.unique(key, return_index=True)):
                    e = np.searchsorted(key, v, "right"); name = f"c_{v // 1000 - 100}_{v % 1000 - 100}"
                    seen.add(name)
                    with open(out / (name + ".bin"), "ab") as f: q[s:e].tofile(f)
                total += len(p)
            if i % 1000 == 0: print(i, "of", len(ns), f"{total:,}", flush=True)
    (out / "index.json").write_text(json.dumps(dict(cell=CELL, points=total, cells=sorted(seen), depth=depth, nodes=len(ns),
        format="x,y uint16 cm from cell corner; z uint16 cm above -50 m NAVD88; class, return, returns uint8")))
    record("lidar", out / "index.json", BASE, "Public domain (USGS)", total,
           "2021 point cloud, noise classes removed, local metres", "USGS 3DEP")
    print("saved", f"{total:,}", "points in", len(seen), "cells")


if __name__ == "__main__":
    main()
