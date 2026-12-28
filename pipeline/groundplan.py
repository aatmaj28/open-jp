"""Extract surveyed ground plan layers from the City DXF tiles into data/work/groundplan.parquet.

Entities are split on their group-code-0 marker, which is far quicker than a full DXF parser and
enough for the LINE and LWPOLYLINE records these layers use. Contours are skipped: the 2021 lidar
terrain is newer. Output is in local metres."""
import json, re, sys, zipfile
from multiprocessing import Pool
import geopandas as gpd, numpy as np, pandas as pd, shapely
from shapely.geometry import LineString, Polygon, box
from shapely import make_valid
from common import *

LAYERS = {"Sidewalk": 1, "road_poly": 1, "Driveway": 1, "Parking": 1, "Pave_Mrk_Line": 0, "Pave_Mrk_Poly": 1,
          "hydro": 0, "docks": 1, "rail": 0}
OX, OY = json.loads((ROOT / "config.json").read_text())["origin_ft"]


def tile(path):
    z = zipfile.ZipFile(path); name = next(n for n in z.namelist() if n.lower().endswith(".dxf"))
    data = z.read(name).replace(b"\r\n", b"\n")
    data = data[data.find(b"\nENTITIES\n"):]
    out, verts, cur = [], [], None
    def add(layer, pts, closed, w=0.0):
        p = np.asarray(pts, float)
        if len(p) < 2: return
        if np.median(p[:, 0]) < 200000:                      # Metro Boston 3D offset
            p = p + (731100, 2902900)
        p = (p - (OX, OY)) * FT
        if LAYERS[layer] and len(p) >= 3:
            g = make_valid(Polygon(p))
        else:
            g = LineString(np.vstack([p, p[:1]]) if closed else p)
        out.append((layer, w, g))
    for e in re.split(rb"\n +0\n", data):
        k = e[:12].split(b"\n", 1)[0].strip()
        if k == b"VERTEX":
            if cur:
                a = e.split(b"\n"); v = {a[i].strip(): a[i + 1] for i in range(1, len(a) - 1, 2)}
                verts.append((float(v[b"10"]), float(v[b"20"])))
            continue
        if k == b"SEQEND":
            if cur: add(cur, verts, False)
            cur = None; continue
        if k not in (b"LWPOLYLINE", b"LINE", b"POLYLINE"):
            continue
        m = re.search(rb"\n +8\n([^\n]*)", e); layer = m.group(1).decode().strip() if m else ""
        if layer not in LAYERS: cur = None; continue
        if k == b"POLYLINE": cur, verts = layer, []; continue
        a = e.split(b"\n")
        pairs = [(a[i].strip(), a[i + 1].strip()) for i in range(1, len(a) - 1, 2)]
        if k == b"LINE":
            d = dict(pairs); add(layer, [(float(d[b"10"]), float(d[b"20"])), (float(d[b"11"]), float(d[b"21"]))], False)
        else:
            xs = [float(v) for c, v in pairs if c == b"10"]; ys = [float(v) for c, v in pairs if c == b"20"]
            fl = next((int(v) for c, v in pairs if c == b"70"), 0); w = next((float(v) for c, v in pairs if c == b"43"), 0.0)
            add(layer, list(zip(xs, ys)), bool(fl & 1), w)
    t = path.stem
    return [(t, *r) for r in out]


def holes(g):
    """The plan draws a ring, such as the path round a pond, as two outlines, one inside the other. Areas inside an odd number of outlines of their layer are holes."""
    keep = []
    for k, d in g.groupby("layer"):
        if not LAYERS[k] or k == "Pave_Mrk_Poly": keep.append(d); continue                 # painted crosswalks are stripes inside an outline, not holes
        d = d.reset_index(drop=True); v = d.geometry.values; t = shapely.STRtree(v); j, i = t.query(shapely.point_on_surface(v), predicate="within"); inner = np.zeros(len(v), int); a = shapely.area(v)
        # An outline counts as outside another only if it holds nearly all of it and is clearly larger.
        ok = (i != j) & (a[i] > a[j] * 1.02); i, j = i[ok], j[ok]; ok = shapely.area(shapely.intersection(v[i], v[j])) > .97 * a[j]; i, j = i[ok], j[ok]; np.add.at(inner, j, 1); odd = inner % 2 == 1; out = v.copy()
        cut = {}
        for a_, b_ in zip(i, j):
            if odd[b_] and not odd[a_] and inner[b_] == inner[a_] + 1: cut.setdefault(a_, []).append(v[b_])
        for a_, h in cut.items(): out[a_] = shapely.make_valid(shapely.difference(v[a_], shapely.union_all(h)))
        d = d.assign(geometry=out)[~odd]; print(f"{k}: {odd.sum()} outlines were holes, {sum(shapely.area(v[odd])):,.0f} m2"); keep.append(d)
    return gpd.GeoDataFrame(pd.concat(keep, ignore_index=True), geometry="geometry")


if __name__ == "__main__":
    files = sorted((RAW / "groundplan").glob("*.zip"), key=lambda p: -p.stat().st_size)
    with Pool(5) as p:
        rows = [r for part in p.imap_unordered(tile, files) for r in part]
    g = gpd.GeoDataFrame(pd.DataFrame(rows, columns=["tile", "layer", "width", "geometry"]), geometry="geometry")
    g = g[~g.geometry.is_empty]
    g["key"] = g.geometry.normalize().to_wkb()               # shared edges appear in both tiles
    n = len(g); g = holes(g.drop_duplicates(["layer", "key"]).drop(columns="key"))
    g.to_parquet(WORK / "groundplan.parquet")
    print(n, "entities,", len(g), "after removing duplicates"); print(g.groupby("layer").size().to_string())
    print("bounds", g.total_bounds.round(1))
