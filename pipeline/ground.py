"""The ground as one gap-free surface per 250 m tile, cut from the City ground plan and draped on the lidar terrain.

Every square metre belongs to exactly one material, so nothing overlaps and nothing flickers. Roads sit 14 cm below
the sidewalk, with a real granite curb between them. usage: ground.py all | detail | hero | i j ..."""
import json, pickle, sys
from concurrent.futures import ProcessPoolExecutor
import geopandas as gpd, mapbox_earcut as earcut, numpy as np, shapely
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union
from geo import *
from area import HERO, TILES, targets
from terrain import Dem
from pack import write
import imagery as im
from rails import Cut

M = dict(lawn=0, road=1, concrete=2, brick=3, drive=4, gravel=5, parking=6, path=7, rubber=8, court=9, water=10, woods=11, granite=12, yard=13, field=14, ballast=16)
UP = 0.07; DOWN = -0.07
OUT = TILES
G = {}


def load():
    g = gpd.read_parquet(WORK / "groundplan.parquet"); G["plan"] = {k: v.reset_index(drop=True) for k, v in g.groupby("layer")}
    G["roads"], G["isle"] = streets(); G["osm"] = osm(); G["dem"] = Dem()
    G["swk"] = esri(RAW / "city/sidewalk_inventory.json", ["material", "curb_type"]); G["ramps"] = esri(RAW / "city/ramps.json", ["ramp_id"])
    G["img"] = np.load(WORK / "imagery.npy", mmap_mode="r"); b = gpd.read_parquet(WORK / "buildings.parquet"); G["bld"] = b[["geometry", "style", "main"]]
    G["isle"] = G["isle"][[green(p) < .18 for p in G["isle"].geometry]].reset_index(drop=True); G["cut"] = pickle.load(open(WORK / "cut.pkl", "rb")); shapely.prepare(G["cut"].floor)
    a = esri(RAW / "arboretum/paths.json", ["PathName", "ClassificationName"]) if CFG["arboretum"] else gpd.GeoDataFrame(dict(PathName=[], ClassificationName=[]), geometry=[]); G["mulch"] = a
    G["lots"] = parcels()[["lu", "geometry"]].drop_duplicates(subset="geometry")


def pick(df, b): return df.iloc[df.sindex.query(b)] if len(df) else df
def U(gs): gs = [g for g in gs if not g.is_empty]; return polys(shapely.make_valid(unary_union(gs))) if gs else Polygon()


def osm_area(o, test, b): return U([polys(g) for g, t in zip(o.geometry, o.tags) if test(t) and g.geom_type in ("Polygon", "MultiPolygon")])


def green(p):
    """How green a traffic island is in the aerial picture, from 0 to 1. Below .18 it is paved: with that limit the planted circle in Hyde Square (.29) is a garden and the paved islands beside it (.08) are not."""
    x0, y0, x1, y1 = p.bounds; X, Y = np.meshgrid(np.arange(x0 + .25, x1, .5), np.arange(y0 + .25, y1, .5)); k = shapely.contains_xy(p, X, Y); X, Y = (X[k], Y[k]) if k.any() else (np.array([p.centroid.x]), np.array([p.centroid.y]))
    I = G["img"]; c, r = ((X - im.X0) / .5).astype(int).clip(0, I.shape[2] - 1), ((Y - im.Y0) / .5).astype(int).clip(0, I.shape[1] - 1); a, b = I[0, r, c].astype(float), I[3, r, c].astype(float); return float(np.clip(((b - a) / (a + b + 1) + .05) / .45, 0, 1).mean())


def regions(b):
    """Material -> polygon for one tile, highest priority first."""
    big = b.buffer(3); P = {k: pick(v, big) for k, v in G["plan"].items()}; o = pick(G["osm"], big)
    road = U(pick(G["roads"], big).geometry.tolist()).intersection(big)
    road = polys(road.buffer(.06, join_style=2).buffer(-.06, join_style=2)) if not road.is_empty else road      # the City draws a crossing as several pieces. Hairline gaps between them are not curbs.
    floor = G["cut"].floor.intersection(big); road = polys(road.difference(floor)) if not floor.is_empty and not road.is_empty else road      # the railway cut goes under the street
    swk_all = [g for g in P["Sidewalk"].geometry if g.geom_type in ("Polygon", "MultiPolygon")]
    inv = pick(G["swk"], big); brick_zone = U([g.buffer(.3) for g, m in zip(inv.geometry, inv.material) if m and "BR" in str(m).upper()])
    for g, t in zip(o.geometry, o.tags):                    # paved in brick according to OpenStreetMap
        if t.get("highway") in ("footway", "pedestrian") and t.get("surface") in ("paving_stones", "bricks", "brick"):
            brick_zone = U([brick_zone, g.buffer(1.8)])
    swk = U(swk_all).difference(road); drive = U(P["Driveway"].geometry.tolist()).difference(road); park = U(P["Parking"].geometry.tolist()).difference(road)
    is_ = lambda k, *v: lambda t: t.get(k) in v
    water = osm_area(o, lambda t: t.get("natural") == "water" or t.get("water") in ("pond", "lake", "river"), b)
    court = osm_area(o, lambda t: t.get("leisure") == "pitch" and any(s in t.get("sport", "") for s in ("tennis", "basketball")), b)
    field = osm_area(o, lambda t: t.get("leisure") == "pitch" and not any(s in t.get("sport", "") for s in ("tennis", "basketball")), b)
    rubber = osm_area(o, is_("leisure", "playground"), b); woods = osm_area(o, lambda t: t.get("natural") == "wood" or t.get("landuse") == "forest", b)
    paths = U([g.buffer(float(str(t.get("width", "2.4")).split()[0]) / 2 if str(t.get("width", "2.4")).split()[0].replace(".", "").isdigit() else 1.2) for g, t in zip(o.geometry, o.tags)
               if t.get("highway") in ("footway", "path", "cycleway", "pedestrian", "steps") and t.get("footway") not in ("sidewalk", "crossing") and g.geom_type == "LineString"])
    # The Arboretum's own mulch paths, in its own position. Widths are estimated: 1.6 m, or 1.2 m for the smallest class.
    m = pick(G["mulch"], big); mulch = U([g.buffer(.6 if c == "Tertiary" else .8) for g, c in zip(m.geometry, m.ClassificationName)]); paths = polys(paths.difference(U([g.buffer(3) for g in m.geometry]))) if len(m) and not paths.is_empty else paths
    bld = U([g.buffer(-.25) for g in pick(G["bld"], big).geometry])
    # Granite curb stone along every road edge except where a driveway meets the street.
    curb = road.buffer(.16, join_style=2).difference(road).difference(drive.buffer(.02)).difference(park)
    hard = pick(G["lots"], big); hard = U([g for g, l in zip(hard.geometry, hard.lu) if str(l)[:2] in ("C", "RC", "CC", "CP", "CL", "I")])
    layers = [("ballast", floor), ("water", water), ("road", road), ("granite", curb), ("drive", drive), ("parking", park), ("brick", swk.intersection(brick_zone)), ("concrete", U([swk, *pick(G["isle"], big).geometry]).difference(road)),
              ("court", court), ("path", paths.difference(swk)), ("rubber", U([rubber, mulch])), ("field", field), ("woods", woods), ("yard", hard)]
    left = b.difference(bld); out = {}
    for k, g in layers:
        g = g.intersection(left)
        g = polys(shapely.make_valid(g)) if not g.is_empty else g
        if not g.is_empty and g.area > .02: out[k] = g; left = polys(shapely.make_valid(left.difference(g)))
    out["lawn"] = left
    return out, road, drive, o, P


def tri(p):
    """Triangles of one polygon as a vertex list and index."""
    rings = [np.asarray(r.coords)[:-1, :2] for r in (p.exterior, *p.interiors)]; v = np.concatenate(rings)
    return v, earcut.triangulate_float64(v, np.cumsum([len(r) for r in rings]).astype("u4")).reshape(-1, 3)


def drape(geom, step, x0, y0, size=250):
    """Cut a polygon on a square grid so it can follow the terrain, then triangulate each piece."""
    V, I, n = [], [], 0; shapely.prepare(geom)
    for i in range(int(size / step)):
        col = box(x0 + i * step, y0, x0 + (i + 1) * step, y0 + size)
        if not geom.intersects(col): continue
        strip = geom.intersection(col); shapely.prepare(strip)
        cells = shapely.box(x0 + i * step, y0 + np.arange(0, size, step), x0 + (i + 1) * step, y0 + np.arange(0, size, step) + step)
        for c in shapely.intersection(strip, cells[shapely.intersects(strip, cells)]):
            for p in getattr(c, "geoms", [c]):
                if p.geom_type == "Polygon" and p.area > 1e-4: v, t = tri(p); V.append(v); I.append(t + n); n += len(v)
    return (np.concatenate(V), np.concatenate(I)) if V else (np.zeros((0, 2)), np.zeros((0, 3), int))


def build(ij):
    if not G: load()
    i, j = ij; x0, y0 = i * 250, j * 250; b = box(x0, y0, x0 + 250, y0 + 250); dem = G["dem"]
    reg, road, drive, o, P = regions(b); edge = road.boundary; shapely.prepare(edge)
    cut = G["cut"]; walled = cut.floor.intersects(b.buffer(5)); decks = [d for d in cut.decks if d["poly"].intersects(b)]
    ramps = pick(G["ramps"], b.buffer(4)).geometry; ramp = unary_union([r.buffer(1.1) for r in ramps]) if len(ramps) else Polygon()
    def lift(v, k):
        z = dem(v[:, 0], v[:, 1])
        if walled: z = cut.inside(v[:, 0], v[:, 1], z) if k == "ballast" else cut.outside(v[:, 0], v[:, 1], z)
        if k == "ballast": return z
        if k == "road": return z + DOWN
        if k == "water": return np.full(len(v), np.nan)
        d = shapely.distance(shapely.points(v), edge); h = np.full(len(v), UP)
        if k in ("drive", "parking"): h = np.where(d < 1.6, DOWN + .02 + (UP - DOWN - .02) * np.clip(d / 1.6, 0, 1), UP)
        elif not ramp.is_empty:                          # dropped curb at the City's recorded ramps
            r = shapely.distance(shapely.points(v), ramp); f = np.clip(1 - r / .7, 0, 1) * np.clip(1 - d / 1.5, 0, 1); h = UP - (UP - DOWN - .015) * f
        return z + h
    pos, mat, idx, n = [], [], [], 0; angs, dist = [], []; line = shapely.line_merge(edge) if not edge.is_empty else LineString()
    if line.geom_type == 'MultiLineString': line = LineString() if line.is_empty else line
    fine = dict(granite=5, road=5, concrete=5, brick=5, drive=5, parking=5)
    def span(d, v): s = np.clip(((v - d["a"]) @ d["u"] - d["s"][0]) / (d["s"][1] - d["s"][0]), 0, 1); return d["z"][0] + (d["z"][1] - d["z"][0]) * s
    top = [(k, polys(g.intersection(b)), d) for d in decks for k, g in (("road", d["road"]), ("concrete", polys(d["poly"].difference(d["road"]))))]      # bridges: a flat run from bank to bank
    parts = []
    for k, g in reg.items():                          # the gravel is cut along every track, so no triangle spans two tracks at different heights
        bed = polys(g.intersection(cut.beds)) if k == "ballast" else Polygon()
        parts += [(k, q, None) for q in ((bed, polys(g.difference(bed))) if not bed.is_empty else (g,)) if not q.is_empty]
    for k, g, d in parts + [q for q in top if not q[1].is_empty]:
        v, t = drape(g, fine.get(k, 5), x0, y0)
        if not len(v): continue
        z = lift(v, k) if d is None else span(d, v) + (DOWN if k == "road" else UP)
        if k == "water": z = np.full(len(v), np.nanmin(dem(v[:, 0], v[:, 1])))
        # Paving follows the nearest curb: its direction per triangle, and the distance to it for wear and dirt.
        cell = np.floor(v[t].mean(1) / 5).astype(int); _, inv = np.unique(cell, axis=0, return_inverse=True); inv = inv.ravel(); e, f = v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]; w = np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]) + 1e-9
        cen = (np.c_[np.bincount(inv, v[t].mean(1)[:, 0] * w), np.bincount(inv, v[t].mean(1)[:, 1] * w)] / np.bincount(inv, w)[:, None])[inv]; ang = np.zeros(len(v)); near = shapely.line_locate_point(line, shapely.points(cen)) if line.length else None
        if near is not None:
            a = shapely.get_coordinates(shapely.line_interpolate_point(line, np.clip(near - 3, 0, line.length))); c = shapely.get_coordinates(shapely.line_interpolate_point(line, np.clip(near + 3, 0, line.length)))
            th = np.arctan2(c[:, 1] - a[:, 1], c[:, 0] - a[:, 0]) % np.pi; ang[t.ravel()] = np.repeat(np.round(th / np.pi * 180) / 180 * 255, 3)
        angs.append(ang); dist.append(np.clip(shapely.distance(shapely.points(v), edge), 0, 8) / 8 * 255 if line.length else np.full(len(v), 255.))
        pos.append(np.c_[v, z]); mat.append(np.full(len(v), M[k], "u1")); idx.append(t + n); n += len(v)
    # Curb faces: vertical strips along the road edge.
    cv, ci, m = [], [], 0; off = drive.buffer(.05); e = edge.intersection(b)
    for L in getattr(e, "geoms", [e]):
        if L.geom_type != "LineString" or L.length < .1: continue
        q = np.asarray(L.segmentize(2.5).coords)[:, :2]; mp = shapely.points((q[1:] + q[:-1]) / 2); ok = ~shapely.contains(off, mp) & (shapely.distance(cut.floor, mp) > .3)
        zr, zu = lift(q, "road"), lift(q, "concrete")
        for a in np.nonzero(ok)[0]:
            p, r = q[a], q[a + 1]
            cv += [(*p, zr[a] - .05), (*r, zr[a + 1] - .05), (*r, zu[a + 1]), (*p, zu[a])]; ci += [(m, m + 1, m + 2), (m, m + 2, m + 3)]; m += 4
    # Banks: where the land stands higher than a pond, stone goes down from its edge into the water. How the edge is built is not recorded.
    shore = reg["water"].boundary.intersection(b.buffer(-.01)) if "water" in reg and not reg["water"].is_empty else LineString()
    for L in getattr(shore, "geoms", [shore]):
        if L.geom_type != "LineString" or L.length < .1: continue
        q = np.asarray(L.segmentize(2.5).coords)[:, :2]; zu = lift(q, "concrete")
        for a in range(len(q) - 1): p, r = q[a], q[a + 1]; cv += [(*p, zu[a] - 1.5), (*r, zu[a + 1] - 1.5), (*r, zu[a + 1]), (*p, zu[a])]; ci += [(m, m + 1, m + 2), (m, m + 2, m + 3)]; m += 4
    # Paint, as surveyed. Thin lines get their standard width.
    centre = unary_union([g for g, t in zip(o.geometry, o.tags) if t.get("highway") in ("primary", "secondary", "tertiary", "residential") and t.get("oneway") != "yes" and g.geom_type == "LineString"])
    white, yellow, iron, rim = [], [], [], []
    for g in P.get("Pave_Mrk_Poly", gpd.GeoDataFrame(geometry=[])).geometry:
        for p in getattr(g, "geoms", [g]):
            if p.geom_type == "Polygon" and .05 < p.area < 9 and p.intersects(b): white.append(p)
    for g in P["Pave_Mrk_Line"].geometry:
        if not g.intersects(b): continue
        # Small closed circles of cover size in this layer are read as utility covers, not paint.
        if g.geom_type == "LineString" and g.length < 4 and len(g.coords) > 5 and shapely.distance(shapely.get_point(g, 0), shapely.get_point(g, -1)) < .1:
            q = Polygon(g); r = float(np.sqrt(q.area / np.pi)) if q.is_valid else 0
            if .15 < r < .6 and 4 * np.pi * q.area / g.length ** 2 > .8: iron.append(q.centroid.buffer(r - .035)); rim.append(q.centroid.buffer(r + .03).difference(q.centroid.buffer(r - .035))); continue
        mid = g.interpolate(.5, normalized=True); y = not centre.is_empty and mid.distance(centre) < 1.1 and road.contains(mid) and g.length < 40
        (yellow if y else white).append(g.buffer(.055, cap_style=2))
    pv, pc, pi, k = [], [], [], 0; pave = U([road, reg.get("parking", Polygon()), reg.get("drive", Polygon())])
    for c, gs in ((0, white), (1, yellow), (2, iron), (3, rim)):
        g = U(gs).intersection(b) if gs else Polygon(); g = polys(shapely.make_valid(g.intersection(pave))) if not g.is_empty else g
        if g.is_empty: continue
        v, t = drape(g, 5, x0, y0)
        z = np.where(shapely.distance(shapely.points(v), road) < .01, lift(v, "road"), lift(v, "parking")) + .006
        pv.append(np.c_[v, z]); pc.append(np.full(len(v), c, "u1")); pi.append(t + k); k += len(v)
    p = np.concatenate(pos); base = float(np.floor(p[:, 2].min() - 4))
    q = lambda a: np.c_[np.clip((a[:, 0] - x0) * 256, 0, 65535), np.clip((a[:, 1] - y0) * 256, 0, 65535), np.clip((a[:, 2] - base) * 256, 0, 65535)].round().astype("<u2")
    e1 = 1.0; nx = (dem(p[:, 0] - e1, p[:, 1]) - dem(p[:, 0] + e1, p[:, 1])) / 2; ny = (dem(p[:, 0], p[:, 1] - e1) - dem(p[:, 0], p[:, 1] + e1)) / 2
    if walled: f = 1 - cut.near(p[:, 0], p[:, 1], 3.6)[0]; nx, ny = nx * f, ny * f      # level ground at the head and foot of a wall
    # How green the ground is, from the infrared band, averaged over about 2 m.
    I = G["img"]; c = ((p[:, 0] - im.X0) / .5).astype(int).clip(2, I.shape[2] - 3); r = ((p[:, 1] - im.Y0) / .5).astype(int).clip(2, I.shape[1] - 3)
    red = nir = 0
    for a in (-2, 0, 2):
        for d in (-2, 0, 2): red = red + I[0, r + a, c + d].astype(float); nir = nir + I[3, r + a, c + d].astype(float)
    nd = np.clip(((nir - red) / (nir + red + 1) + .05) / .45, 0, 1); off = (p[:, 0] < im.X0 + 2) | (p[:, 0] > im.X0 + im.W - 2) | (p[:, 1] < im.Y0 + 2) | (p[:, 1] > im.Y0 + im.H - 2); nd = np.where(off, .45, nd)      # beyond the photographs: plain grass
    arrays = dict(pos=q(p), mat=np.concatenate(mat), green=(nd * 255).astype("u1"), ang=np.concatenate(angs).astype("u1"), dist=np.concatenate(dist).astype("u1"), nrm=np.clip(np.c_[nx, ny] * 100, -127, 127).astype("i1"), idx=np.concatenate(idx).astype("<u4"))
    if cv: arrays |= dict(curb=q(np.array(cv)), curbIdx=np.array(ci).astype("<u4"))
    if pv: arrays |= dict(paint=q(np.concatenate(pv)), paintCol=np.concatenate(pc), paintIdx=np.concatenate(pi).astype("<u4"))
    # A 2 m height grid for walking and placing things.
    gx, gy = np.meshgrid(x0 + np.arange(126) * 2, y0 + np.arange(126) * 2); gz = dem(gx, gy)
    for d in decks: k = shapely.contains_xy(d["poly"], gx, gy); gz[k] = span(d, np.c_[gx[k], gy[k]])
    arrays["dem"] = np.clip((gz - base) * 256, 0, 65535).round().astype("<u2").ravel()
    s = write(OUT / f"g_{i}_{j}.bin", arrays, dict(x0=x0, y0=y0, base=base, area={k: round(g.area) for k, g in reg.items()}))
    return i, j, len(p), sum(len(t) for t in idx), s


if __name__ == "__main__":
    T = targets(sys.argv[1:])
    with ProcessPoolExecutor(5) as ex:
        for i, j, v, t, s in ex.map(build, T): print(f"tile {i},{j}: {v:,} vertices {t:,} triangles {s/1e3:.0f} KB", flush=True)
