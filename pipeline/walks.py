"""The network that the simulated walkers, runners and cyclists follow: recorded sidewalks, crosswalks and paths from OpenStreetMap,
shifted a little so that nobody walks through a tree, a pole or a wall. usage: walks.py   writes public/data/walks.bin.gz"""
import gzip, json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
import geopandas as gpd, numpy as np, shapely
from scipy.spatial import cKDTree
from shapely.ops import substring
from area import SITE, TILES, WORK, grid
from geo import osm, streets
from pack import blob, read

STEP, OFF = 2.0, np.arange(-2.0, 2.01, .2)      # metres along the path, and the shifts to the side that are tried
G = {}


def obstacles():
    P = []
    for f in TILES.glob("p_*.json"):
        p = json.loads(f.read_text()); P += [(t[0], t[1], max(.12, t[6] / 200)) for t in p["trees"] if t[3] > 2]
        for k, r in dict(light=.12, pole=.16, hydrant=.2, bench=.7, bin=.35, post=.4, bike=.6, dock=1.2).items(): P += [(q[0], q[1], r) for q in p.get(k, [])]
    A = read(SITE / "roads.bin.gz")[0]; P += [(x, y, .15) for x, y, _ in A["sp"].reshape(-1, 3)] + [(x, y, .1) for x, y, *_ in A["stop"].reshape(-1, 5)]      # traffic lights and stop signs
    return np.array(P)


def load():
    A = obstacles(); G.update(o=A, tree=cKDTree(A[:, :2])); G["b"] = gpd.read_parquet(WORK / "buildings.parquet", columns=["geometry"]).geometry.values; G["bt"] = shapely.STRtree(G["b"])
    w = gpd.read_parquet(WORK / "groundplan.parquet"); w = w[w.layer == "Sidewalk"].geometry.values; G["s"] = w; G["st"] = shapely.STRtree(w); G["se"] = shapely.boundary(w)


def shift(a):
    """Move the inner points of one line sideways to where there is most room. The ends stay, so that lines still meet."""
    if not G: load()
    P, side = a; L = shapely.LineString(P); n = max(2, int(np.ceil(L.length / STEP)) + 1); Q = shapely.get_coordinates(shapely.line_interpolate_point(L, np.linspace(0, L.length, n)))
    if n < 4: return P, 9.
    T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9; N = np.c_[-T[:, 1], T[:, 0]]; X = (Q[:, None] + N[:, None] * OFF[None, :, None]).reshape(-1, 2); pt = shapely.points(X)
    d, i = G["tree"].query(X, k=4); room = (d - G["o"][i, 2]).min(1); (a_, b_), db = G["bt"].query_nearest(pt, max_distance=1.2, return_distance=True, all_matches=False); room[a_] = np.minimum(room[a_], db)
    cost = 6 * np.maximum(0, .6 - room) ** 2 + 8 * (room < .28) + (.06 if side else .5) * np.tile(OFF, n) ** 2
    if side:      # inside the City's sidewalk outline, away from its edges
        (a_, b_), ds = G["st"].query_nearest(pt, max_distance=2.5, return_distance=True, all_matches=False); inn = np.zeros(len(pt), bool); edge = np.full(len(pt), 2.5); inn[a_] = ds == 0; edge[a_] = shapely.distance(pt[a_], G["se"][b_]); cost += np.where(inn, 1.5 * np.maximum(0, .8 - edge) ** 2, 1.2 + .5 * edge)
    C = cost.reshape(n, -1); C[0] = C[-1] = 1e3 * np.abs(OFF); D = .9 * ((OFF[:, None] - OFF[None]) / .2) ** 2 * .04 + 1e3 * (np.abs(OFF[:, None] - OFF[None]) > .61); V = C[0].copy(); back = np.zeros(C.shape, int)
    for k in range(1, n): M = V[None] + D; back[k] = M.argmin(1); V = M.min(1) + C[k]
    j = int(V.argmin()); J = np.empty(n, int)
    for k in range(n - 1, -1, -1): J[k] = j; j = back[k, j]
    return shapely.get_coordinates(shapely.simplify(shapely.LineString(Q + N * OFF[J][:, None]), .1)), float(room.reshape(n, -1)[np.arange(n), J][1:-1].min())


def steps(L, isle, tree):
    """A crossing that passes over a traffic island goes up onto it and down again: its parts, and which of them lie on the road."""
    c = []; q = tree.query(L, predicate="intersects")
    for p in shapely.get_parts(shapely.intersection(L, shapely.union_all(isle[q]))) if len(q) else []:
        if p.geom_type == "LineString" and p.length > 1.2: c.append(sorted(L.project(shapely.Point(p.coords[k])) for k in (0, -1)))
    at = [0.]; out = []
    for a, b in sorted(c): out += [(at[-1], a, True), (a, b, False)]; at.append(b)
    return [(shapely.get_coordinates(substring(L, a, b)), x) for a, b, x in out + [(at[-1], L.length, True)] if b - a > .05]


def main():
    o = osm(); full = {t for t, d in grid().items() if d}; inside = lambda P: all((int(np.floor(x / 250)), int(np.floor(y / 250))) in full for x, y in P)
    way = lambda t: t.get("highway") in ("footway", "path", "cycleway", "pedestrian") and t.get("tunnel", "no") == "no" and t.get("indoor", "no") == "no" and not str(t.get("level", "0")).startswith("-") and not str(t.get("layer", "0")).startswith("-") and t.get("footway") not in ("access_aisle", "platform") and t.get("access") not in ("private", "no")
    W = [(t, shapely.get_coordinates(g)) for t, g in zip(o.tags, o.geometry) if g.geom_type == "LineString" and way(t)]; key = lambda p: (round(p[0], 2), round(p[1], 2)); use = Counter(key(p) for _, P in W for p in P); ends = {key(P[k]) for _, P in W for k in (0, -1)}
    pond = next(g for g, t in zip(o.geometry, o.tags) if t.get("name") == "Jamaica Pond" and t.get("natural") == "water"); shops = np.array([shapely.get_coordinates(g.centroid)[0] for g, t in zip(o.geometry, o.tags) if "shop" in t or t.get("amenity") in ("restaurant", "cafe", "bar", "pub", "fast_food", "bank", "pharmacy", "library", "ice_cream")])
    sta = np.array([[s["x"], s["y"]] for s in json.loads((SITE / "stations.json").read_text())]); near = cKDTree(shops); stn = cKDTree(sta); E = []
    cut = __import__("pickle").load(open(WORK / "cut.pkl", "rb")).floor.buffer(-.5); shapely.prepare(cut); isle = streets()[1].geometry.values; tree = shapely.STRtree(isle)
    for t, P in W:
        i = 0
        for k in range(1, len(P)):
            if k < len(P) - 1 and use[key(P[k])] < 2 and key(P[k]) not in ends: continue
            Q = P[i:k + 1]; i = k; L = shapely.LineString(Q)
            if L.length < .3 or not inside(Q) or cut.intersection(L).length > 3 and t.get("bridge", "no") == "no" and t.get("footway") != "crossing": continue
            m = shapely.get_coordinates(L.interpolate(.5, normalized=True))[0]; cross = t.get("footway") in ("crossing", "traffic_island"); side = t.get("footway") == "sidewalk"; cyc = t["highway"] == "cycleway" or t.get("bicycle") in ("yes", "designated")
            loop = not side and not cross and pond.distance(L) < 28 and pond.boundary.distance(shapely.Point(m)) < 32; s = len(near.query_ball_point(m, 45)); d = stn.query(m)[0]
            busy = 1 + min(9, .9 * s) + 7 * max(0, 1 - d / 280) + (5 if loop else 0) + (1.5 if not side and not cross else 0); E += [(key(a[0]), key(a[-1]), a, side, x, cyc, loop, busy, t.get("foot") == "no") for a, x in (steps(L, isle, tree) if cross else [(Q, False)])]
    with ProcessPoolExecutor(6) as ex: R = list(ex.map(shift, [(e[2], e[3]) for e in E], chunksize=60))
    node = {}; ab, pts, ln, flag, busy = [], [], [], [], []
    for e, (P, _) in zip(E, R):
        ab.append([node.setdefault(e[k], len(node)) for k in (0, 1)]); q = np.round(np.asarray(P) * 10).astype(int); pts.append(q); ln.append(len(q)); flag.append(e[4] * 1 + e[5] * 2 + e[6] * 4 + e[8] * 8 + e[3] * 16); busy.append(int(round(e[7] * 10)))
    km = sum(shapely.LineString(P).length for P, _ in R) / 1e3; tight = sum(r < .28 for _, r in R); assert len(node) < 65536
    b = gzip.compress(blob(dict(ab=np.array(ab, "u2").ravel(), n=np.array(ln, "u2"), f=np.array(flag, "u1"), w=np.array(busy, "u1"), p=np.concatenate(pts).astype("i2").ravel())), 9); (SITE / "walks.bin.gz").write_bytes(b)
    print(len(E), "pieces,", len(node), "nodes,", round(km), "km,", round(len(b) / 1e3), "KB; pieces with less than 28 cm of room somewhere:", tight, "; around the pond", round(sum(shapely.LineString(P).length for e, (P, _) in zip(E, R) if e[6])), "m")


if __name__ == "__main__": main()
