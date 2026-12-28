"""Trees, shrubs, street furniture and surveyed walls for each tile. usage: props.py all | detail | hero | i j ... [part/parts]"""
import csv, io, json, pickle, sys, zipfile, zlib
import geopandas as gpd, numpy as np, pandas as pd, shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, box
from geo import *
from area import TILES as OUT, targets
from terrain import Dem
from viz import cloud
import imagery as im
from rails import Cut

SHAPE = ["oak", "maple", "locust", "linden", "elm", "ginkgo", "plane", "blossom", "lilac", "pine", "spruce", "birch", "beech", "willow", "yew", "column", "bush", "bushE",
 "hemlock", "larch", "dawn", "cedar", "magnolia", "dogwood", "crab", "hickory", "rhododendron", "white shrub", "gold shrub", "pink shrub"]      # the same order as KINDS in src/world/treegen.ts
RULE = [("column", "fastigiata|columnar|armstrong|populus nigra"), ("oak", "quercus|castanea"), ("hickory", "carya|juglans|liriodendron|pterocarya|platycarya"), ("maple", "acer|liquidambar|platanoides|aesculus|nyssa|sassafras|catalpa|paulownia|kalopanax|toona"),
 ("locust", "gleditsia|robinia|sophora|styphnolobium|gymnocladus|cladrastis|albizia|koelreuteria|maackia|phellodendron|ailanthus|tetradium|xanthoceras|picrasma"),
 ("crab", "malus|crataegus|pyrus|sorbus|aronia|mespilus|cydonia|photinia|pourthiaea"), ("magnolia", "magnolia"), ("dogwood", "cornus (florida|kousa|nuttallii|controversa|alternifolia|rutgers|.*rutban|.*rutgan)|stewartia|styrax|halesia|chionanthus|oxydendrum|davidia|franklinia|pterostyrax"),
 ("gold shrub", "forsythia|hamamelis|corylopsis|lindera|cornus (mas|officinalis)|fothergilla|abeliophyllum|kerria|genista|cytisus|potentilla|berberis|mahonia|hypericum"),
 ("pink shrub", "rosa|weigela|kolkwitzia|diervilla|indigofera|callicarpa|lespedeza|rhododendron.*(vaseyi|schlippenbachii|calendulaceum|viscosum|arborescens|periclymenoides|prinophyllum|mucronulatum|kaempferi|molle|japonicum|atlanticum|cumberlandense|canadense|gandavense|luteum|prunifolium|yedoense|azalea|weyrichii|reticulatum)|chaenomeles|paeonia|tamarix|buddleja"),
 ("rhododendron", "rhododendron|kalmia|pieris|leucothoe"), ("lilac", "syringa(?! reticulata| pekinensis)"),
 ("white shrub", "viburnum|hydrangea|philadelphus|spiraea|deutzia|clethra|cornus|euonymus|lonicera|ligustrum|cotoneaster|itea|exochorda|physocarpus|rubus|ribes|sambucus|staphylea|aralia|stephanandra|neillia|symphoricarpos|elaeagnus|ilex (verticillata|decidua|serrata|laevigata)|vaccinium|rhus|callicarpa|corylus (?!colurna)|amelanchier.*(stolonifera|spicata)|zenobia|enkianthus|lyonia|sorbaria|holodiscus|ceanothus|rhamnus|frangula|zanthoxylum"),
 ("blossom", "prunus|cercis|amelanchier|syringa"), ("linden", "tilia|carpinus|ostrya|corylus|alnus|cercidiphyllum|euptelea|tetracentron|idesia|morus|hovenia"), ("elm", "ulmus|zelkova|celtis|fraxinus|eucommia|hemiptelea|planera"), ("ginkgo", "ginkgo"), ("plane", "platanus"),
 ("hemlock", "tsuga|pseudotsuga"), ("larch", "larix|pseudolarix"), ("dawn", "metasequoia|taxodium|glyptostrobus"), ("cedar", "chamaecyparis|thuja|juniperus|cryptomeria|sciadopitys|platycladus|calocedrus|cupressus|xanthocyparis|thujopsis|microbiota"), ("pine", "pinus|cedrus"), ("spruce", "picea|abies"),
 ("birch", "betula|populus"), ("beech", "fagus"), ("willow", "salix|pendula"), ("yew", "taxus|ilex|buxus|cephalotaxus|torreya")]
LOW = {"Shrub", "Vine", "Herbaceous", "Geophyte", "Intermediate (shrub/tree)"}
import re
def shape_of(s):
    s = (s or "").lower()
    for n, r in RULE:
        if re.search(r, s): return SHAPE.index(n)
    return SHAPE.index("maple")


def sizes(t):
    """Height and crown radius for plants the laser survey could not tell apart. From the plant's own record where it has a height, else from its trunk, its age or its kind."""
    a = (t.src == "arboretum").values; h, r = t.height.values.copy(), t.crown.values.copy(); no = np.isnan(h); low = t.habit.isin(LOW).values; age = (2026 - t.planted).clip(1, 150).fillna(20)
    base = t.habit.map({"Shrub": 1.6, "Intermediate (shrub/tree)": 3.0, "Vine": 1.0, "Herbaceous": .5, "Geophyte": .25}); med = t[low].groupby("genus").rec_h.median()
    fit = (t.dbh.fillna(10) * .28 + 3).clip(3, 22); fresh = t.rec_h.where(low | (t.seen >= 2016)); tree = fresh.fillna(t.dbh.where(t.dbh > 0) * .28 + 2).fillna((age * .33 + .6).clip(1, 9)).clip(.5, 22)
    shrub = t.rec_h.fillna(t.genus.map(med)).fillna(base).fillna(2).clip(.15, 8); hh = np.where(~a, fit, np.where(low, shrub, tree)); wide = np.where(t.many, 1.7, 1.0)
    rr = np.where(~a, (t.dbh.fillna(10) * .085 + .9).clip(.8, 6.5), np.where(low, (t.rec_w / 2).where(t.rec_w < 14).fillna(pd.Series(.32 + .42 * hh, t.index)).clip(.3, 3.2) * wide, (t.dbh.where(t.dbh > 0) * .085 + .7).fillna(pd.Series(hh * .27, t.index)).clip(.4, 6.5)))
    how = np.where(~no, 1, np.where(a & np.where(low, t.rec_h.notna(), fresh.notna()), 2, 0)); h[no], r[no] = hh[no], rr[no]; assert np.isfinite(h).all() and np.isfinite(r).all(); return h, r, how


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
    def plain(rid, n, h):
        """A guess for a tree of unknown kind: evergreen or not from the infrared picture, the rest by lot."""
        q = rng(rid)
        if n > .3 and h > 6: return SHAPE.index("pine" if q < .45 else "spruce")
        if h < 6: return SHAPE.index("blossom" if q < .55 else "maple")
        return SHAPE.index(["maple", "oak", "maple", "elm", "linden", "locust", "birch", "beech"][int(q * 7.99)])
    for s, src, rid, n, h, hab in zip(t.species, t.src, t.rid, t.nd, t.height.fillna(8), t.habit):
        if hab in ("Vine", "Herbaceous", "Geophyte"): cls.append(SHAPE.index("bush")); continue
        cls.append(shape_of(s) if isinstance(s, str) and s else plain(rid, n, h))
    t["cls"] = cls; t["plain"] = [plain(a, b, c) if s == "arboretum" else -1 for a, b, c, s in zip(t.rid, t.nd, t.height.fillna(8), t.src)]
    L = {k: esri(RAW / f"city/{f}.json", ["objectid"]).geometry for k, f in dict(light="streetlights", pole="utility_poles", hydrant="hydrants", signal="signals").items()}
    walls = pickle.load(open(WORK / "walls.pkl", "rb")); wc = np.array([m["v"][:, :2].mean(0) for m in walls])
    # The railway cut has its own walls, wire frames and ballast (rails.py), so the City's wall pieces, wire posts and brush inside it are not drawn twice.
    C = pickle.load(open(WORK / "cut.pkl", "rb")); cut = C.floor.buffer(1.6); shapely.prepare(cut); keep = np.array([shapely.contains_xy(cut, m["v"][:, 0], m["v"][:, 1]).mean() < .6 for m in walls]); print("wall pieces and posts replaced by the railway cut", int((~keep).sum()), int(shapely.contains(cut, L["pole"].values).sum())); walls = [m for m, k in zip(walls, keep) if k]; wc = wc[keep]; L["pole"] = L["pole"][~shapely.contains(cut, L["pole"].values)]
    st = stops(); tag = lambda f: nodes[nodes.tags.map(f)]; sets = dict(bench=tag(lambda q: q.get("amenity") == "bench"), bike=tag(lambda q: q.get("amenity") == "bicycle_parking"), bin=tag(lambda q: q.get("amenity") == "waste_basket"),
        post=tag(lambda q: q.get("amenity") == "post_box"), dock=tag(lambda q: q.get("amenity") == "bicycle_rental"))
    fences = o[(o.geom_type == "LineString") & o.tags.map(lambda q: q.get("barrier") in ("fence", "hedge", "wall", "retaining_wall", "guard_rail"))]
    bld = gpd.read_parquet(WORK / "buildings.parquet")
    # A lidar "tree" on a wall line and as tall as that building is the building's own edge. Those are dropped and counted.
    li = np.nonzero((t.src == "lidar").values)[0]; a, k = bld.sindex.query(shapely.buffer(shapely.points(t.x.values[li], t.y.values[li]), .9), predicate="intersects"); tip = (t.ground + t.height).values[li[a]]; edge = np.unique(li[a[(tip > bld.low.values[k] - 1.5) & (tip < bld.top.values[k] + 1.5) & (t.crown.fillna(1).values[li[a]] < 3.2)]])
    # The Soldiers' Monument also reads as a tall thin peak. No recorded tree stands within its base.
    mon = np.nonzero((t.src == "lidar").values & (np.hypot(t.x + 276.2, t.y + 605.1) < 3.4).values)[0]; edge = np.union1d(edge, mon)
    # Open towers modelled by hand, and the wires and frames over the railway, fool the laser survey in the same way.
    for q in json.loads((ROOT / "src/world/landmarks.json").read_text()).values():
        for x, y, r in q.get("clear", []): edge = np.union1d(edge, np.nonzero((t.src == "lidar").values & (np.hypot(t.x - x, t.y - y) < r).values)[0])
    rail = o[(o.geom_type == "LineString") & o.tags.map(lambda q: q.get("railway") in ("subway", "rail") and not q.get("tunnel"))]; bed = shapely.unary_union(rail.geometry.buffer(2.6).values); shapely.prepare(bed); wires = np.nonzero((t.src == "lidar").values & (shapely.contains_xy(bed, t.x, t.y) | shapely.contains_xy(cut.buffer(-1.6), t.x, t.y)))[0]; print("lidar trees standing on railway tracks, left out", len(wires)); edge = np.union1d(edge, wires)
    t = t.drop(t.index[edge]).reset_index(drop=True); t["hh"], t["cr"], t["how"] = sizes(t)
    # The switch for the Arboretum's records. Off, their measured trees stay as plain trees of unknown kind and everything else from the records is left out.
    if not CFG["arboretum"]:
        a = t.src == "arboretum"; t = t[~a | t.measured].reset_index(drop=True); a = t.src == "arboretum"; t.loc[a, "cls"] = t.plain[a]; t.loc[a, ["species", "common", "family"]] = None; t.loc[a, ["dbh", "planted"]] = np.nan; t.loc[a, "src"] = "lidar"
    dwarf = t[(t.src == "arboretum") & t.habit.isin(LOW)]; dwarfs = cKDTree(dwarf[["x", "y"]].values) if len(dwarf) else None; (WORK / "tree_edges.json").write_text(json.dumps(dict(dropped=len(edge), kept=len(t)))); print("lidar trees that were building edges", len(edge), "trees kept", len(t))
    roads = esri(RAW / "city/cad_roads.json", ["TYPE"]); swk = gpd.read_parquet(WORK / "groundplan.parquet"); swk = swk[swk.layer.isin(["Sidewalk", "Driveway", "Parking"])].reset_index(drop=True)
    memorials = [shapely.Point(-276.2, -605.1).buffer(5.5), *[(g if g.geom_type in ('Polygon', 'MultiPolygon') else g.centroid).buffer(2.5) for g, t in zip(o.geometry, o.tags) if t.get('historic') in ('monument', 'memorial')]]
    for i, j in T:
        x0, y0 = i * 250, j * 250; b = box(x0, y0, x0 + 250, y0 + 250); inn = lambda x, y: (x >= x0) & (x < x0 + 250) & (y >= y0) & (y < y0 + 250); out = {}
        q = t[inn(t.x, t.y)]; txt = lambda v: v.strip() if isinstance(v, str) else ""; who = [(txt(a), txt(b), txt(c)) for a, b, c in zip(q.common, q.species, q.family)]; names = sorted({w for w in who if w[0] or w[1]}); ix = {n: k for k, n in enumerate(names)}
        # Each row: place, ground, height, crown radius, shape, trunk in cm, source, how the height is known (1 laser survey, 2 the plant's own record, 0 estimated), name. Arboretum rows add the accession number, the year planted and a plain shape.
        out["trees"] = [[round(a, 2), round(d, 2), round(g, 2), round(h, 1 if h > 2 else 2), round(k, 1 if k > 1 else 2), int(c), round(w) if w == w else 0, {"city": 0, "arboretum": 1, "osm": 2, "lidar": 3}[s], int(m), ix.get(n, -1), *([acc, int(y) if y == y else 0, int(pl)] if s == "arboretum" else [])]
            for a, d, g, h, k, c, w, s, m, n, acc, y, pl in zip(q.x, q.y, q.ground, q.hh, q.cr, q.cls, q.dbh, q.src, q.how, who, q.rid, q.planted, q.plain)]; out["species"] = names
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
                if p.geom_type != "LineString" or p.length < .5: continue
                if "wall" in a["barrier"] and p.intersection(cut).length > .5 * p.length: continue      # this is the wall of the railway cut
                p = p.segmentize(3); v = np.asarray(p.coords)[:, :2]; fe.append([a["barrier"], a.get("fence_type") or a.get("material") or "", np.c_[v, C.outside(v[:, 0], v[:, 1], dem(v[:, 0], v[:, 1]))].round(2).ravel().tolist()])
        out["fences"] = fe
        # Shrubs and hedges: patches of low vegetation in the lidar, away from paving and from monuments, whose stone returns look the same.
        P, A = cloud(x0, y0, x0 + 250, y0 + 250); m = (A[:, 0] == 3); P = P[m]; h = P[:, 2] - dem(P[:, 0], P[:, 1]); P, h = P[(h > .5) & (h < 2.4)], h[(h > .5) & (h < 2.4)]
        s = 1.1; n = int(250 / s) + 1; k = ((P[:, 1] - y0) / s).astype(int) * n + ((P[:, 0] - x0) / s).astype(int); cnt = np.bincount(k, minlength=n * n); top = np.zeros(n * n); np.maximum.at(top, k, h); sx = np.bincount(k, P[:, 0], n * n); sy = np.bincount(k, P[:, 1], n * n)
        g = np.nonzero(cnt >= 5)[0]; X, Y = sx[g] / cnt[g], sy[g] / cnt[g]; pts = shapely.points(X, Y); no = shapely.unary_union([*bld.geometry.iloc[bld.sindex.query(b)].buffer(.25), *roads.geometry.iloc[roads.sindex.query(b)].buffer(.3), *swk.geometry.iloc[swk.sindex.query(b)].buffer(.1), *memorials, cut.intersection(b)]); shapely.prepare(no); ok = ~shapely.contains(no, pts)
        if dwarfs is not None and len(X): d, k = dwarfs.query(np.c_[X, Y]); ok &= d > dwarf.cr.values[k] + .5      # already drawn from the Arboretum's records
        out["shrubs"] = np.c_[X[ok], Y[ok], dem(X[ok], Y[ok]), top[g][ok]].round(2).tolist()
        p = OUT / f"p_{i}_{j}.json"; p.write_text(json.dumps(out, separators=(",", ":"), allow_nan=False)); print(f"tile {i},{j}", {k: len(v) for k, v in out.items() if k != "species"}, f"{p.stat().st_size/1e3:.0f} KB")


if __name__ == "__main__":
    # "props.py all 0/4" does every fourth square, so four of these can run side by side.
    part = next((a for a in sys.argv[1:] if "/" in a), "0/1"); k, n = map(int, part.split("/")); main(targets([a for a in sys.argv[1:] if a != part])[k::n])
