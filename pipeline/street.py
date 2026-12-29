"""Things that need the street's shape: which way lamps face, estimated wires, simulated parked cars.

Recorded: lamp and pole positions. Estimated: which poles a wire joins. Simulated: every parked car.
usage: street.py all | detail | hero | i j ..."""
import json, pickle, sys, zlib
import geopandas as gpd, numpy as np, shapely
from concurrent.futures import ProcessPoolExecutor
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import nearest_points, unary_union
from geo import *
from area import TILES as OUT, targets
from terrain import Dem
from props import stops
from rails import Cut
R = lambda s: zlib.crc32(s.encode()) / 2**32


def main(T):
    dem = Dem(); Z = lambda x, y: round(float(dem([x], [y])[0]), 2); roads, isle = streets(); plan = gpd.read_parquet(WORK / "groundplan.parquet")
    L = {k: esri(RAW / f"city/{f}.json", ["objectid"]).geometry for k, f in dict(light="streetlights", pole="utility_poles", hydrant="hydrants", signal="signals").items()}
    cut = pickle.load(open(WORK / "cut.pkl", "rb")).floor.buffer(1.6); L["pole"] = L["pole"][~shapely.contains(cut, L["pole"].values)]      # posts in the railway cut carry the train wires, see rails.py
    C = Curb(polys(unary_union(roads.geometry.values)))      # a few lamps and poles are recorded in the roadway
    for k in ("light", "pole"): L[k] = gpd.GeoSeries([Point(*(C.beside(p.x, p.y, near=0) or (p.x, p.y))) for p in L[k]])
    drive = plan[plan.layer.isin(["Driveway", "Parking"])].reset_index(drop=True); mark = plan[plan.layer == "Pave_Mrk_Poly"].reset_index(drop=True); bld = gpd.read_parquet(WORK / "buildings.parquet")[["geometry"]]; st = stops()
    for i, j in T:
        x0, y0 = i * 250, j * 250; b = box(x0, y0, x0 + 250, y0 + 250); big = b.buffer(70); inn = lambda x, y: x0 <= x < x0 + 250 and y0 <= y < y0 + 250
        near = lambda s, g=big: s.iloc[s.sindex.query(g, predicate="intersects")]
        road = polys(unary_union(near(roads).geometry.tolist())); shapely.prepare(road); poles = near(L["pole"]); P = np.array([(p.x, p.y) for p in poles]).reshape(-1, 2); body = unary_union(near(bld).geometry.tolist()); shapely.prepare(body); out = {}
        def toward(p):
            q = nearest_points(road, p)[0]; v = np.array([q.x - p.x, q.y - p.y]); d = np.hypot(*v)
            if d < .05: v = np.array([p.x - road.boundary.interpolate(road.boundary.project(p)).x, p.y - road.boundary.interpolate(road.boundary.project(p)).y]); d = np.hypot(*v)
            return v / max(d, 1e-6), d
        out["lights"] = []
        for p in near(L["light"], b):
            if not inn(p.x, p.y): continue
            v, d = toward(p); k = np.hypot(*(P - [p.x, p.y]).T).argmin() if len(P) else -1; on = k >= 0 and np.hypot(*(P[k] - [p.x, p.y])) < 1.8; x, y = P[k] if on else (p.x, p.y)
            # Lamps more than 9 m from any road stand in parks and paths: those are short posts.
            out["lights"].append([round(x, 2), round(y, 2), Z(x, y), *np.round(v, 3).tolist(), 1 if on else 2 if d > 9 else 0])
        # Wires: the shortest links between poles along a street, at most one each way, never through a building.
        link = [[] for _ in P]; W = []
        if len(P) > 1:
            D = np.hypot(P[:, None, 0] - P[None, :, 0], P[:, None, 1] - P[None, :, 1]); a, c = np.nonzero(np.triu((D > 12) & (D < 58)))
            for q in np.argsort(D[a, c]):
                u, v = a[q], c[q]; d = (P[v] - P[u]) / D[u, v]
                if any(d @ e > -.5 for e in link[u]) or any(-d @ e > -.5 for e in link[v]): continue
                s = LineString([P[u], P[v]])
                if s.intersection(road.buffer(3.5)).length < .8 * s.length or body.intersects(s): continue
                link[u].append(d); link[v].append(-d); W.append((u, v))
        out["wires"] = [[*P[u].round(2).tolist(), Z(*P[u]), *P[v].round(2).tolist(), Z(*P[v])] for u, v in W if inn(*P[u])]
        out["poles"] = [[*p.round(2).tolist(), Z(*p), *((link[k][0] if link[k] else np.array([-toward(Point(p))[0][1], toward(Point(p))[0][0]])).round(3).tolist())] for k, p in enumerate(P) if inn(*p)]
        # Parked cars: a plausible share of the legal kerb. Simulated, never recorded.
        # A street narrower than 8.2 m has room for them on one side only, the same side all along it; one narrower than 5.6 m has none.
        dr = unary_union([g.buffer(2.6) for g in near(drive).geometry]); no = unary_union([dr, *[g.buffer(5) for g in near(mark).geometry if .4 < g.area < 9], *[p.buffer(5) for p in near(L["hydrant"])], *[p.buffer(7) for p in near(L["signal"])], *[p.buffer(1.5) for p in near(isle.geometry)], *[Point(s[0], s[1]).buffer(17) for s in st if big.contains(Point(s[0], s[1]))]]); shapely.prepare(no); cars = []; at = []
        for g in getattr(road, "geoms", [road]):
            for r in (g.exterior, *g.interiors):
                c = r.simplify(.15); c = c if c.is_ccw == (r is g.exterior) else c.reverse()
                if c.length < 40: continue
                for s in np.arange(0, c.length, 6.1):
                    p, q, m = c.interpolate(s - 3.2 if s > 3.2 else c.length + s - 3.2), c.interpolate((s + 3.2) % c.length), c.interpolate(s); t = np.array([q.x - p.x, q.y - p.y]); l = np.hypot(*t)
                    if l < 6.3: continue
                    t /= l; n = np.array([-t[1], t[0]]); x, y = np.array([m.x, m.y]) + n * 1.18
                    if not inn(x, y) or no.contains(Point(m)) or not road.contains(LineString([np.array([m.x, m.y]) + n * .4, np.array([m.x, m.y]) + n * (8.2 if n @ [.94, .34] < 0 else 5.6)])) or not road.contains(LineString([[x - t[0] * 9, y - t[1] * 9], [x + t[0] * 9, y + t[1] * 9]])): continue
                    k = f"{x:.0f},{y:.0f}"
                    if R(k) > .62 or (at and min(np.hypot(a - x, e - y) for a, e in at) < 5.4): continue
                    at.append((x, y)); cars.append([round(x, 2), round(y, 2), round(Z(x, y) - .07, 2), *t.round(3).tolist(), round(R(k + "c"), 3), round((Z(x + t[0] * 1.35, y + t[1] * 1.35) - Z(x - t[0] * 1.35, y - t[1] * 1.35)) / 2.7, 3)])
        out["cars"] = cars; (OUT / f"s_{i}_{j}.json").write_text(json.dumps(out, separators=(",", ":"))); print(f"tile {i},{j}", {k: len(v) for k, v in out.items()}, flush=True)


if __name__ == "__main__":
    T = targets(sys.argv[1:])
    with ProcessPoolExecutor(5) as ex: list(ex.map(main, [T[k::5] for k in range(5)]))
