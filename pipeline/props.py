"""Trees, shrubs, street furniture and surveyed walls for each tile. usage: props.py all | detail | hero | i j ..."""
import csv, io, json, pickle, sys, zipfile, zlib
import geopandas as gpd, numpy as np, pandas as pd, shapely
from shapely.geometry import LineString, Point, box
from geo import *
from area import TILES as OUT, targets
from terrain import Dem
from viz import cloud
import imagery as im

SHAPE = ["oak", "maple", "locust", "linden", "elm", "ginkgo", "plane", "blossom", "lilac", "pine", "spruce", "birch", "beech", "willow", "yew", "column"]
RULE = [("oak", "quercus|carya|castanea|juglans"), ("column", "fastigiata|columnar|armstrong|populus nigra"), ("maple", "acer|liquidambar|liriodendron|platanoides|aesculus|nyssa|sassafras|catalpa"), ("locust", "gleditsia|robinia|sophora|styphnolobium|gymnocladus|cladrastis|albizia|koelreuteria|maackia|phellodendron|ailanthus"),
 ("linden", "tilia|carpinus|ostrya|corylus|alnus|cercidiphyllum"), ("elm", "ulmus|zelkova|celtis|fraxinus|eucommia"), ("ginkgo", "ginkgo"), ("plane", "platanus"), ("lilac", "syringa(?! reticulata)|viburnum|rhododendron|hydrangea|forsythia|rosa|philadelphus|spiraea|euonymus|lonicera|hamamelis|ilex verticillata|weigela"),
 ("blossom", "prunus|malus|pyrus|cornus|magnolia|crataegus|cercis|amelanchier|syringa|stewartia|styrax|halesia|sorbus|oxydendrum"), ("pine", "pinus|cedrus"), ("spruce", "picea|abies|tsuga|pseudotsuga|metasequoia|taxodium|larix|chamaecyparis|thuja|juniperus|cryptomeria|sciadopitys"),
 ("birch", "betula|populus"), ("beech", "fagus"), ("willow", "salix|pendula"), ("yew", "taxus|ilex|buxus|kalmia|pieris")]
import re
def shape_of(s):
    s = (s or "").lower()
    for n, r in RULE:
        if re.search(r, s): return SHAPE.index(n)
    return SHAPE.index("maple")


def stops():
    z = zipfile.ZipFile(RAW / "transit/gtfs.zip"); r = csv.DictReader(io.StringIO(z.read("stops.txt").decode("utf-8-sig"))); rows = []
    for s in r:
        try: lo, la = float(s["stop_lon"]), float(s["stop_lat"])
        except ValueError: continue
        if WEST < lo < EAST and SOUTH < la < NORTH and s.get("vehicle_type") == "3" and s.get("location_type", "0") in ("0", ""): x, y = ll(lo, la); rows.append((float(x), float(y), s["stop_name"], s["stop_id"], s.get("stop_desc", "")))
    return rows


def stations(dem):
    """Every rapid transit station in the box, at its GTFS position, with the platforms that belong to it."""
    r = list(csv.DictReader(io.StringIO(zipfile.ZipFile(RAW / "transit/gtfs.zip").read("stops.txt").decode("utf-8-sig")))); kids = {}
    for s in r:
        if s.get("vehicle_type") in ("0", "1", "2") and s["location_type"] in ("0", ""): kids.setdefault(s["parent_station"] or s["stop_id"], set()).add(int(s["vehicle_type"]))
    out = []
    for s in r:
        if s["stop_id"] in kids and s["stop_lon"] and WEST < float(s["stop_lon"]) < EAST and SOUTH < float(s["stop_lat"]) < NORTH: x, y = map(float, ll(float(s["stop_lon"]), float(s["stop_lat"]))); out.append(dict(id=s["stop_id"], name=s["stop_name"], x=round(x, 2), y=round(y, 2), z=round(float(dem([x], [y])[0]), 2), modes=sorted(kids[s["stop_id"]])))
    (ROOT / "public/data/stations.json").write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False)); print(len(out), "stations:", ", ".join(s["name"] for s in out)); return out


def main(T):
    dem = Dem(); stations(dem); t = pd.read_parquet(WORK / "trees.parquet"); I = np.load(WORK / "imagery.npy", mmap_mode="r"); o = osm(); nodes = o[o.kind == "node"]
    c = ((t.x - im.X0) / .5).astype(int).clip(3, I.shape[2] - 4).values; r = ((t.y - im.Y0) / .5).astype(int).clip(3, I.shape[1] - 4).values
    nd = np.mean([(I[3, r + a, c + b].astype(float) - I[0, r + a, c + b]) / (I[3, r + a, c + b].astype(float) + I[0, r + a, c + b] + 1) for a in (-2, 0, 2) for b in (-2, 0, 2)], 0); t["nd"] = nd
    rng = lambda s: zlib.crc32(s.encode()) / 2**32
    cls = []
    for s, src, rid, n, h in zip(t.species, t.src, t.rid, t.nd, t.height.fillna(8)):
        if isinstance(s, str) and s: cls.append(shape_of(s)); continue
        q = rng(rid)
        if n > .3 and h > 6: cls.append(SHAPE.index("pine" if q < .45 else "spruce"))
        elif h < 6: cls.append(SHAPE.index("blossom" if q < .55 else "maple"))
        else: cls.append(SHAPE.index(["maple", "oak", "maple", "elm", "linden", "locust", "birch", "beech"][int(q * 7.99)]))
    t["cls"] = cls
    L = {k: esri(RAW / f"city/{f}.json", ["objectid"]).geometry for k, f in dict(light="streetlights", pole="utility_poles", hydrant="hydrants", signal="signals").items()}
    walls = [m for m in pickle.load(open(WORK / "models.pkl", "rb")) if m["type"] == "Wall"]; wc = np.array([m["v"][:, :2].mean(0) for m in walls])
    st = stops(); tag = lambda f: nodes[nodes.tags.map(f)]; sets = dict(bench=tag(lambda q: q.get("amenity") == "bench"), bike=tag(lambda q: q.get("amenity") == "bicycle_parking"), bin=tag(lambda q: q.get("amenity") == "waste_basket"),
        post=tag(lambda q: q.get("amenity") == "post_box"), dock=tag(lambda q: q.get("amenity") == "bicycle_rental"))
    fences = o[(o.geom_type == "LineString") & o.tags.map(lambda q: q.get("barrier") in ("fence", "hedge", "wall", "retaining_wall", "guard_rail"))]
    bld = gpd.read_parquet(WORK / "buildings.parquet")
    # A lidar "tree" on a wall line and as tall as that building is the building's own edge. Those are dropped and counted.
    li = np.nonzero((t.src == "lidar").values)[0]; a, k = bld.sindex.query(shapely.buffer(shapely.points(t.x.values[li], t.y.values[li]), .9), predicate="intersects"); tip = (t.ground + t.height).values[li[a]]; edge = np.unique(li[a[(tip > bld.low.values[k] - 1.5) & (tip < bld.top.values[k] + 1.5) & (t.crown.fillna(1).values[li[a]] < 3.2)]])
    # The Soldiers' Monument also reads as a tall thin peak. No recorded tree stands within its base.
    mon = np.nonzero((t.src == "lidar").values & (np.hypot(t.x + 276.2, t.y + 605.1) < 3.4).values)[0]; edge = np.union1d(edge, mon)
    t = t.drop(t.index[edge]).reset_index(drop=True); (WORK / "tree_edges.json").write_text(json.dumps(dict(dropped=len(edge), kept=len(t)))); print("lidar trees that were building edges", len(edge), "trees kept", len(t))
    roads = esri(RAW / "city/cad_roads.json", ["TYPE"]); swk = gpd.read_parquet(WORK / "groundplan.parquet"); swk = swk[swk.layer.isin(["Sidewalk", "Driveway", "Parking"])].reset_index(drop=True)
    memorials = [shapely.Point(-276.2, -605.1).buffer(5.5), *[(g if g.geom_type in ('Polygon', 'MultiPolygon') else g.centroid).buffer(2.5) for g, t in zip(o.geometry, o.tags) if t.get('historic') in ('monument', 'memorial')]]
    for i, j in T:
        x0, y0 = i * 250, j * 250; b = box(x0, y0, x0 + 250, y0 + 250); inn = lambda x, y: (x >= x0) & (x < x0 + 250) & (y >= y0) & (y < y0 + 250); out = {}
        q = t[inn(t.x, t.y)]; names = sorted({s for s in q.common.dropna()}) ; ix = {n: k for k, n in enumerate(names)}
        # Unmeasured recorded trees get a height from trunk size, marked by a zero in the measured column.
        hh = q.height.fillna((q.dbh.fillna(10) * .28 + 3).clip(3, 22)); cr = q.crown.fillna((q.dbh.fillna(10) * .085 + .9).clip(.8, 6.5))
        out["trees"] = [[round(a, 2), round(d, 2), round(g, 2), round(h, 1), round(k, 1), int(c), round(w) if w == w else 0, {"city": 0, "arboretum": 1, "osm": 2, "lidar": 3}[s], int(m), ix.get(n, -1)] for a, d, g, h, k, c, w, s, m, n in zip(q.x, q.y, q.ground, hh, cr, q.cls, q.dbh, q.src, q.measured, q.common)]; out["species"] = names
        for k, g in L.items():
            m = g[inn(g.x, g.y)]; out[k] = [[round(p.x, 2), round(p.y, 2), round(float(dem([p.x], [p.y])[0]), 2)] for p in m]
        for k, g in sets.items():
            m = g[inn(g.geometry.x, g.geometry.y)]; out[k] = [[round(p.x, 2), round(p.y, 2), round(float(dem([p.x], [p.y])[0]), 2), int(str(a.get("capacity", 0)).split(";")[0] or 0) if str(a.get("capacity", 0)).isdigit() else 0] for p, a in zip(m.geometry, m.tags)]
        out["stops"] = [[round(x, 2), round(y, 2), round(float(dem([x], [y])[0]), 2), n, s] for x, y, n, s, d in st if inn(x, y)]
        out["walls"] = [dict(v=np.round(walls[k]["v"], 2).ravel().tolist(), f=walls[k]["f"].ravel().tolist()) for k in np.nonzero(inn(wc[:, 0], wc[:, 1]))[0]] if len(wc) else []
        fe = []
        for g, a in zip(fences.geometry, fences.tags):
            h = g.intersection(b)
            for p in getattr(h, "geoms", [h]):
                if p.geom_type == "LineString" and p.length > .5: p = p.segmentize(3); v = np.asarray(p.coords)[:, :2]; fe.append([a["barrier"], a.get("fence_type") or a.get("material") or "", np.c_[v, dem(v[:, 0], v[:, 1])].round(2).ravel().tolist()])
        out["fences"] = fe
        # Shrubs and hedges: patches of low vegetation in the lidar, away from paving and from monuments, whose stone returns look the same.
        P, A = cloud(x0, y0, x0 + 250, y0 + 250); m = (A[:, 0] == 3); P = P[m]; h = P[:, 2] - dem(P[:, 0], P[:, 1]); P, h = P[(h > .5) & (h < 2.4)], h[(h > .5) & (h < 2.4)]
        s = 1.1; n = int(250 / s) + 1; k = ((P[:, 1] - y0) / s).astype(int) * n + ((P[:, 0] - x0) / s).astype(int); cnt = np.bincount(k, minlength=n * n); top = np.zeros(n * n); np.maximum.at(top, k, h); sx = np.bincount(k, P[:, 0], n * n); sy = np.bincount(k, P[:, 1], n * n)
        g = np.nonzero(cnt >= 5)[0]; X, Y = sx[g] / cnt[g], sy[g] / cnt[g]; pts = shapely.points(X, Y); no = shapely.unary_union([*bld.geometry.iloc[bld.sindex.query(b)].buffer(.25), *roads.geometry.iloc[roads.sindex.query(b)].buffer(.3), *swk.geometry.iloc[swk.sindex.query(b)].buffer(.1), *memorials]); shapely.prepare(no); ok = ~shapely.contains(no, pts)
        out["shrubs"] = np.c_[X[ok], Y[ok], dem(X[ok], Y[ok]), top[g][ok]].round(2).tolist()
        p = OUT / f"p_{i}_{j}.json"; p.write_text(json.dumps(out, separators=(",", ":"))); print(f"tile {i},{j}", {k: len(v) for k, v in out.items() if k != "species"}, f"{p.stat().st_size/1e3:.0f} KB")


if __name__ == "__main__":
    main(targets(sys.argv[1:]))
