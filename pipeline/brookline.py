"""Simple buildings on the Brookline side of Jamaica Pond and the Riverway: MassGIS roof outlines with heights read from the 2021 lidar.
Covers Brookline beyond the map box, and outlines inside it that the main build left out. Lower detail: one height and one plain roof shape each.
usage: brookline.py --fetch, then brookline.py (writes data/work/brookline.parquet, which outside.py draws)"""
import concurrent.futures as cf, io, json, sys
import geopandas as gpd, laspy, numpy as np, pandas as pd, shapely
from pyproj import Transformer
from shapely.geometry import Polygon, box
import common, lidar
from geo import *
from viz import cloud

X0, Y0, X1, Y1 = -4300, -1500, 1000, 4600; DEPTH = 9; D = RAW / "outside"; TOWN = 46
W0, S0 = map(float, ll(WEST, SOUTH)); E0, N0 = map(float, ll(EAST, NORTH)); BOX = box(W0, S0, E0, N0)
LAYER = "https://services1.arcgis.com/hGdibHYSPO59RG1h/arcgis/rest/services/Building_Structures/FeatureServer/0"


def region(): return box(X0, Y0, X1, Y1).difference(BOX)


def outlines(url):
    S = lidar.S; N = 5; ids = set()
    def cell(k):
        i, j = k; a = X0 + (X1 - X0) * i / N, Y0 + (Y1 - Y0) * j / N, X0 + (X1 - X0) * (i + 1) / N, Y0 + (Y1 - Y0) * (j + 1) / N
        if BOX.buffer(-5).contains(box(*a)): return []
        q = dict(where=f"TOWN_ID={TOWN}", geometry=f"{a[0] / FT + OX:.0f},{a[1] / FT + OY:.0f},{a[2] / FT + OX:.0f},{a[3] / FT + OY:.0f}", geometryType="esriGeometryEnvelope", inSR=2249, spatialRel="esriSpatialRelIntersects", returnIdsOnly="true", f="json")
        for _ in range(4):
            r = S.get(url + "/query", params=q, headers=UA, timeout=90).json()
            if "error" not in r: return r.get("objectIds") or []
        raise RuntimeError(r["error"])
    with cf.ThreadPoolExecutor(4) as ex: ids = sorted({v for l in ex.map(cell, [(i, j) for i in range(N) for j in range(N)]) for v in l})
    print("outlines", len(ids), flush=True)
    def part(k):
        r = S.post(url + "/query", data=dict(objectIds=",".join(map(str, ids[k:k + 400])), outFields="STRUCT_ID,SOURCEDATE,TOWN_ID", outSR=2249, returnGeometry="true", f="json"), headers=UA, timeout=120).json(); return r["features"]
    with cf.ThreadPoolExecutor(4) as ex: F = [f for p in ex.map(part, range(0, len(ids), 400)) for f in p]
    assert len(F) == len(ids), (len(F), len(ids)); p = D / "brookline_structures.json"; p.write_text(json.dumps(dict(crs=2249, features=F))); record("brookline_buildings", p, url, "MassGIS open data", len(F), "Roof outlines in Brookline, west and north of the map box", "MassGIS")


def points():
    """Ground and roof points only, thinned by reading the coarser levels of the point cloud."""
    ept = lidar.load("ept.json").json(); b = ept["bounds"]; size = b[3] - b[0]; t = Transformer.from_crs(2249, 3857, always_xy=True); R = region(); back = Transformer.from_crs(3857, 2249, always_xy=True)
    c = [t.transform(x / FT + OX, y / FT + OY) for x in (X0, X1) for y in (Y0, Y1)]; x0, x1 = min(p[0] for p in c), max(p[0] for p in c); y0, y1 = min(p[1] for p in c), max(p[1] for p in c); bx = [t.transform(x / FT + OX, y / FT + OY) for x in (W0 + 60, E0) for y in (S0, N0 - 60)]; ix0, iy1 = max(p[0] for p in bx[:2]), min(p[1] for p in (bx[1], bx[3]))
    def hit(k):
        d, x, y, z = map(int, k.split("-")); s = size / 2 ** d; a, e = b[0] + x * s, b[1] + y * s; return a < x1 and a + s > x0 and e < y1 and e + s > y0 and not (a > ix0 and e + s < iy1)
    out, todo = {}, ["0-0-0-0"]
    while todo:
        with cf.ThreadPoolExecutor(16) as ex: pages = list(ex.map(lambda k: lidar.load(f"ept-hierarchy/{k}.json").json(), todo))
        todo = []
        for p in pages:
            for k, n in p.items():
                if hit(k) and int(k.split("-")[0]) <= DEPTH: todo.append(k) if n == -1 else out.__setitem__(k, n)
    out = {k: n for k, n in out.items() if n > 0}; by = {}
    for k, n in out.items(): by.setdefault(int(k.split("-")[0]), [0, 0]); by[int(k.split("-")[0])][0] += 1; by[int(k.split("-")[0])][1] += n
    print({d: (v[0], f"{v[1]:,}") for d, v in sorted(by.items())}, flush=True)
    if "--plan" in sys.argv: return
    def one(k):
        las = laspy.read(io.BytesIO(lidar.load(f"ept-data/{k}.laz").content)); cl = np.asarray(las.classification); m = (cl == 2) | (cl == 6)
        if not m.any(): return np.zeros((0, 4), "f4")
        x, y = back.transform(np.asarray(las.x)[m], np.asarray(las.y)[m]); x = (x - OX) * FT; y = (y - OY) * FT; q = np.c_[x, y, np.asarray(las.z)[m], cl[m]].astype("f4"); return q[(x > X0) & (x < X1) & (y > Y0) & (y < Y1) & ~((x > W0 + 40) & (y < N0 - 40))]
    with cf.ThreadPoolExecutor(14) as ex: P = np.concatenate(list(ex.map(one, out)))
    np.save(D / "brookline_lidar.npy", P); record("brookline_lidar", D / "brookline_lidar.npy", lidar.BASE, "Public domain (USGS)", len(P), "2021 point cloud, ground and building points for the Brookline strip", "USGS 3DEP"); print("points", f"{len(P):,}")


def main():
    """One row per building: outline, ground, eave and ridge height, all from measured points."""
    g = esri(D / "brookline_structures.json", ["STRUCT_ID", "TOWN_ID"]); g = g[g.TOWN_ID == TOWN].explode(index_parts=False).reset_index(drop=True); g["geometry"] = g.geometry.map(lambda q: polys(shapely.make_valid(q))); g = g[(g.geom_type == "Polygon") & (g.area > 40)].reset_index(drop=True)
    b = gpd.read_parquet(WORK / "buildings.parquet"); q, k = b.sindex.query(g.geometry.values, predicate="intersects"); ov = np.zeros(len(g)); np.add.at(ov, q, shapely.area(shapely.intersection(g.geometry.values[q], b.geometry.values[k]))); g = g[ov / g.area.values < .15].reset_index(drop=True); c = g.geometry.centroid; inside = shapely.contains(BOX.buffer(-3), c.values)
    P = np.load(D / "brookline_lidar.npy"); pts = gpd.GeoSeries(gpd.points_from_xy(P[:, 0], P[:, 1])); T = pts.sindex; rows = []; few = low = 0
    for q, ins in zip(g.geometry, inside):
        near = q.buffer(6)
        if ins: x, a = cloud(*near.bounds); w = np.c_[x, a[:, 0]]; w = w[(w[:, 3] == 2) | (w[:, 3] == 6)]
        else: w = P[T.query(box(*near.bounds))]
        if len(w) < 8: few += 1; continue
        s = shapely.points(w[:, 0], w[:, 1]); roof = w[(w[:, 3] == 6) & shapely.contains(q.buffer(-.4), s), 2]; gr = w[(w[:, 3] == 2) & shapely.contains(near, s), 2]
        if len(roof) < 8 or len(gr) < 3: few += 1; continue
        z0 = float(np.percentile(gr, 20)); hi, lo, md = np.percentile(roof, [97, 12, 50])
        if md - z0 < 2.2: low += 1; continue      # no longer standing in 2021, or only a deck
        rows.append(dict(geometry=q, ground=z0, eave=float(lo), ridge=float(hi), mid=float(md), pitched=bool(hi - lo > 1.6 and q.area < 450), inside=bool(ins), points=len(roof)))
    o = gpd.GeoDataFrame(rows, geometry="geometry"); o.to_parquet(WORK / "brookline.parquet"); print(len(g), "outlines not built yet;", len(o), "kept,", int(o.inside.sum()), "of them inside the map box;", few, "with too few points,", low, "not standing; pitched", int(o.pitched.sum()), "median height", round(float((o.ridge - o.ground).median()), 1), "m")


if __name__ == "__main__":
    if "--plan" in sys.argv: points()
    elif "--fetch" in sys.argv: (outlines(LAYER) if "--lidar" not in sys.argv else None), (points() if "--outlines" not in sys.argv else None)
    else: main()
