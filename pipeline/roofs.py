"""Rebuild real roof shapes from the 2021 lidar with roofer (TU Delft 3DBAG, GPL-3.0, run as a separate tool).

usage: roofs.py            needs ROOFER=/path/to/roofer, or tools/bin/roofer
Writes data/work/roofs.pkl: {fid: dict(surfaces=[(kind, [ring, ...])], attr={...})} in local metres."""
import json, os, pickle, shutil, subprocess, sys
from concurrent.futures import ProcessPoolExecutor
import geopandas as gpd, laspy, numpy as np
from geo import *

SX, SY = OX * FT, OY * FT                 # local metres -> EPSG:26986
OUT = WORK / "roofer"
DT = np.dtype([("x", "<u2"), ("y", "<u2"), ("z", "<u2"), ("c", "u1"), ("r", "u1"), ("n", "u1")])


def las(f):
    q = np.fromfile(f, DT); q = q[(q["c"] == 6) | (q["c"] == 2)]
    _, i, j = f.stem.split("_"); h = laspy.LasHeader(point_format=1, version="1.2"); h.scales = [.01] * 3
    h.offsets = [round(SX + int(i) * 500), round(SY + int(j) * 500), 0]
    w = laspy.LasData(h); w.x = q["x"] / 100 + int(i) * 500 + SX; w.y = q["y"] / 100 + int(j) * 500 + SY; w.z = q["z"] / 100 - 50
    w.classification = q["c"]; w.write(OUT / "las" / (f.stem + ".las")); return len(q)


def parse():
    out = {}
    for f in OUT.glob("out/**/*.jsonl"):
        head = None
        for line in open(f):
            d = json.loads(line)
            if d.get("type") == "CityJSON": head = d["transform"]; continue
            t = d.get("transform") or head
            V = np.asarray(d["vertices"], float) * t["scale"] + t["translate"] - (SX, SY, 0) if d["vertices"] else np.zeros((0, 3))
            attr, surf = {}, []
            for k, o in d["CityObjects"].items():
                if o["type"] == "Building": attr = o["attributes"]
                for g in o.get("geometry", []):
                    if str(g.get("lod")) != "2.2": continue
                    sem = g["semantics"]
                    for sh, vals in zip(g["boundaries"], sem["values"]):
                        for face, v in zip(sh, vals): surf.append((sem["surfaces"][v]["type"], [V[r] for r in face]))
            if attr: out[int(attr.get("bid", d["id"]))] = dict(surfaces=surf, attr={k: v for k, v in attr.items() if k.startswith("rf_")})
    return out


def save(n):
    """Match every reconstructed building back to its footprint by position and area, then keep it."""
    import collections
    from scipy.spatial import cKDTree
    fp = gpd.read_parquet(WORK / "footprints.parquet"); c = fp.geometry.centroid; T = cKDTree(np.c_[c.x, c.y]); res, lost = {}, 0
    for v in parse().values():
        gs = [r for t, r in v["surfaces"] if t == "GroundSurface"]
        if not gs: continue
        q = shapely.unary_union([shapely.make_valid(Polygon(r[0][:, :2], [h[:, :2] for h in r[1:]])) for r in gs])
        d, i = T.query([q.centroid.x, q.centroid.y], k=4)
        k = [j for e, j in zip(d, i) if e < 1.5 and abs(fp.geometry[j].area - q.area) < .12 * q.area + 1]
        if k: res[int(fp.fid[k[0]])] = v
        else: lost += 1
    pickle.dump(res, open(WORK / "roofs.pkl", "wb")); C = collections.Counter
    print(len(res), "roofs matched to footprints,", lost, "unmatched", C(v["attr"].get("rf_roof_type") for v in res.values()))


if __name__ == "__main__":
    if "--parse" in sys.argv: save("?"); sys.exit()
    exe = os.environ.get("ROOFER") or str(ROOT / "tools/bin/roofer")
    if not Path(exe).exists(): sys.exit("roofer not found. Download v1.0.0 from https://github.com/3DBAG/roofer/releases and set ROOFER")
    shutil.rmtree(OUT, ignore_errors=True); (OUT / "las").mkdir(parents=True)
    with ProcessPoolExecutor(6) as ex: print("points", sum(ex.map(las, sorted((RAW / "lidar").glob("c_*.bin")))))
    g = gpd.read_parquet(WORK / "footprints.parquet")[["fid", "geometry"]]
    w, e = ll([WEST, EAST], [SOUTH, NORTH])          # the lidar covers the study box only
    c = g.geometry.representative_point(); g = g[(c.x > w[0]) & (c.x < w[1]) & (c.y > e[0]) & (c.y < e[1])]
    g = g.explode(index_parts=False).drop_duplicates("fid").rename(columns={"fid": "bid"})
    g["geometry"] = g.geometry.affine_transform([1, 0, 0, 1, SX, SY]); g = g.set_crs(26986); g.to_file(OUT / "fp.gpkg")
    env = os.environ | {"PROJ_DATA": str(Path(exe).resolve().parents[1] / "share/proj"), "GDAL_DATA": str(Path(exe).resolve().parents[1] / "share/gdal")}
    r = subprocess.run([exe, "-j", "8", "--lod22", "--srs", "EPSG:26986", "--complexity-factor", "0.8", "--plane-detect-epsilon", "0.2",
        "--lod11-fallback-time", "20000", "--no-clip-terrain", str(OUT / "las"), str(OUT / "fp.gpkg"), str(OUT / "out")], env=env, capture_output=True, text=True)
    print((r.stdout + r.stderr)[-1800:]); r.check_returncode()
    save(len(g))
