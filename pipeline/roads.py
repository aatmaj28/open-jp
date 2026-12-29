"""The lanes that the simulated cars and cyclists follow.

Recorded: where the streets run, one way streets, how many lanes, traffic signals, some stop signs (OpenStreetMap), the edge of the paving and the painted
middle line (City of Boston), bike routes (City) and how busy a street is on an average day (state counts in the City's street file).
Estimated: where exactly a lane runs, which corners without a recorded sign have one, who gives way. Simulated: every car.
usage: roads.py   writes public/data/roads.bin.gz"""
import collections, gzip, json, pickle, zlib
from concurrent.futures import ProcessPoolExecutor
import geopandas as gpd, numpy as np, shapely
from scipy.ndimage import gaussian_filter1d, median_filter, minimum_filter1d
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from geo import *
from area import SITE, TILES, grid
from pack import blob
from terrain import Dem

RANK = dict(trunk=5, primary=4, secondary=3, tertiary=2, residential=1, unclassified=1, living_street=1); CAR, DOWN = .95, -.07; G = {}


def normal(q): d = np.gradient(q, axis=0); d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9; return d, np.c_[d[:, 1], -d[:, 0]]      # along, and to the right
def fill(v, d=0.): ok = np.isfinite(v); return np.interp(np.arange(len(v)), np.nonzero(ok)[0], v[ok]) if ok.any() else np.full(len(v), d)
def even(P, step): L = LineString(P); n = max(2, int(round(L.length / step)) + 1); return shapely.get_coordinates(shapely.line_interpolate_point(L, np.linspace(0, L.length, n)))


def load():
    roads = polys(unary_union(esri(RAW / "city/cad_roads.json", ["TYPE"]).geometry.values)); G["edge"] = [LineString(r.coords) for p in getattr(roads, "geoms", [roads]) for r in (p.exterior, *p.interiors)]; G["tree"] = shapely.STRtree(G["edge"]); shapely.prepare(roads); G["road"] = roads
    c = np.array([q[:2] + q[3:5] for f in TILES.glob("s_*.json") for q in json.loads(f.read_text())["cars"]], float); G["cars"], G["ct"] = c, cKDTree(c[:, :2]); m = gpd.read_parquet(WORK / "groundplan.parquet"); m = m[m.layer == "Pave_Mrk_Line"].geometry.values; m = m[shapely.length(m) < 60]; G["mark"], G["mt"] = m, shapely.STRtree(m)


def slim(c): load(); G["cars"], G["ct"] = c, cKDTree(c[:, :2])


def across(a):
    """What lies to the left and right of a street's middle line, every 3 m: the curbs, the parked cars and the painted middle line."""
    if not G: load()
    P, one = a; q = even(P, 3.); d, n = normal(q); N = len(q); lo, hi, mid = (np.full(N, np.nan) for _ in range(3)); isin = shapely.contains_xy(G["road"], q[:, 0], q[:, 1])
    for i in range(N):
        ray = LineString([q[i] - n[i] * 17, q[i] + n[i] * 17]); v = []
        for k in G["tree"].query(ray, predicate="intersects"): x = G["edge"][k].intersection(ray); v += [float((np.array([g.x, g.y]) - q[i]) @ n[i]) for g in getattr(x, "geoms", [x]) if g.geom_type == "Point"]
        l, r = [x for x in v if x < 0], [x for x in v if x > 0]
        if isin[i] and l and r and 3 < min(r) - max(l) < 24: lo[i], hi[i] = max(l), min(r)
        if not one:
            s = LineString([q[i] - n[i] * 2.4, q[i] + n[i] * 2.4]); c = []
            for k in G["mt"].query(s, predicate="intersects"):
                g = G["mark"][k]; e = shapely.get_coordinates(g); u = e[-1] - e[0]; x = g.intersection(s)
                if np.hypot(*u) > 1 and abs(u @ d[i]) > .97 * np.hypot(*u): c += [float((np.array([p.x, p.y]) - q[i]) @ n[i]) for p in getattr(x, "geoms", [x]) if p.geom_type == "Point"]
            if c: mid[i] = np.mean([v for v in c if abs(v - min(c, key=abs)) < .45])
    seen = np.isfinite(lo).mean(); W = 9. if not one else 5.; lo, hi = fill(lo, -W / 2), fill(hi, W / 2); k = min(N | 1, 9); lo, hi = median_filter(lo, k, mode="nearest"), median_filter(hi, k, mode="nearest"); a, b = lo.copy(), hi.copy()
    for i, near in enumerate(G["ct"].query_ball_point(q, 6)):      # a parked car takes away the strip it stands in
        for c in G["cars"][near]:
            u = c[:2] - q[i]; s, t = u @ d[i], u @ n[i]
            if abs(s) > 4.6 or not lo[i] - .5 < t < hi[i] + .5: continue
            if t > (lo[i] + hi[i]) / 2: b[i] = min(b[i], t - CAR - .05)
            else: a[i] = max(a[i], t + CAR + .05)
    w = min(N | 1, 7); return q, d, n, lo, hi, -minimum_filter1d(-a, w, mode="nearest"), minimum_filter1d(b, w, mode="nearest"), mid, float(seen)


def main():
    raw = json.loads((RAW / "osm/osm.json").read_text())["elements"]; full = unary_union([box(i * 250, j * 250, i * 250 + 250, j * 250 + 250) for (i, j), d in grid().items() if d]); zone = full.buffer(90); shapely.prepare(zone); load()
    base = lambda t: t["highway"].replace("_link", ""); ways = [e for e in raw if e["type"] == "way" and base(e["tags"] if "highway" in e["tags"] else {"highway": ""}) in RANK and e["tags"].get("access") not in ("private", "no") and e["tags"].get("motor_vehicle") != "no" and e["tags"].get("tunnel", "no") == "no" and e["tags"].get("area") != "yes"]
    nd = {e["id"]: e for e in raw if e["type"] == "node"}; at = {}
    for w in ways:
        x, y = ll([p["lon"] for p in w["geometry"]], [p["lat"] for p in w["geometry"]])
        for n, a, b in zip(w["nodes"], x, y): at[n] = np.array([float(a), float(b)])
    use = collections.Counter(n for w in ways for n in w["nodes"]); ends = {w["nodes"][k] for w in ways for k in (0, -1)}; what = lambda n, k: nd.get(n, {}).get("tags", {}).get(k); lamp = {n for n in at if what(n, "highway") == "traffic_signals" or what(n, "crossing") == "traffic_signals" and what(n, "crossing:signals") != "no"}; hard = {n for n in at if what(n, "highway") == "traffic_signals"}
    join = {n for n in at if use[n] > 1 or n in ends}
    # A signal in the middle of a block guards a crosswalk. It becomes a place of its own, where the light can turn red.
    T = cKDTree(np.array([at[n] for n in join])); solo = {n for n in hard if n not in join and T.query(at[n])[0] > 42}; join |= solo
    E = []
    for w in ways:
        t = w["tags"]; o = 1 if t.get("oneway") in ("yes", "true", "1") or t.get("junction") in ("roundabout", "circular") else -1 if t.get("oneway") == "-1" else 0; ns = w["nodes"][::-1] if o < 0 else w["nodes"]; i = 0
        for k in range(1, len(ns)):
            if ns[k] not in join and k < len(ns) - 1: continue
            c = ns[i:k + 1]; i = k; P = np.array([at[n] for n in c]); L = LineString(P)
            if L.length < .5 or not zone.contains(L.interpolate(.5, normalized=True)): continue
            E.append(dict(n=c, P=P, one=o != 0, t=t, back=o < 0, L=L.length, r=RANK[base(t)] - (.5 if "_link" in t["highway"] else 0), ring=t.get("junction") in ("roundabout", "circular"), id=w["id"]))
    print(len(ways), "ways,", len(E), "pieces,", len(solo), "crosswalk signals", flush=True)
    # Corners that OpenStreetMap draws as several points, such as a street that crosses a divided road, become one junction.
    top = {n: n for n in join}
    def find(n):
        while top[n] != n: top[n] = top[top[n]]; n = top[n]
        return n
    # A small rotary is one junction too, whose ways through run around the island.
    ringof = {}
    for e in E:
        if e["ring"]: a, b = (ringof.setdefault(e["n"][k], {e["n"][k]}) for k in (0, -1)); a |= b; [ringof.__setitem__(n, a) for n in list(a)]
    size = collections.Counter()
    for e in E:
        if e["ring"]: size[id(ringof[e["n"][0]])] += e["L"]
    for e in E:
        e["small"] = e["ring"] and size[id(ringof[e["n"][0]])] < 130
        if e["small"] and find(e["n"][0]) != find(e["n"][-1]): top[find(e["n"][0])] = find(e["n"][-1])
    S = cKDTree(np.array([at[n] for n in lamp])); sig = {n: S.query(at[n])[0] < 26 for n in join}
    def span(a, b): m = [n for n in join if find(n) in (a, b)]; p = np.array([at[n] for n in m]); return np.linalg.norm(p[:, None] - p[None], axis=2).max()
    for e in sorted(E, key=lambda e: e["L"]):
        a, b = find(e["n"][0]), find(e["n"][-1])
        if a != b and not e["ring"] and e["L"] < (34 if sig[e["n"][0]] and sig[e["n"][-1]] and not {e["n"][0], e["n"][-1]} & solo else 15) and span(a, b) < 62: top[a] = b
    with ProcessPoolExecutor(6) as ex: X = list(ex.map(across, [(e["P"], e["one"]) for e in E], chunksize=12))
    # On a main street the drawn parked cars make way for two lanes, wherever the street between its curbs is wide enough for them. The cars are drawn by lot, the street is measured.
    bad = set(); redo = [k for k, e in enumerate(E) if not e["one"] and e["r"] >= 2]
    for k in redo:
        q, d, n, lo, hi, a, b, mid, _ = X[k]; c0 = np.clip(fill(mid) if np.isfinite(mid).mean() > .35 else (lo + hi) / 2, (lo + hi) / 2 - 1.3, (lo + hi) / 2 + 1.3)
        for i, near in enumerate(G["ct"].query_ball_point(q, 9)):
            for j in near:
                u = G["cars"][j][:2] - q[i]; t = abs(u @ n[i] - c0[i]); side_ = hi[i] - c0[i] if u @ n[i] > c0[i] else c0[i] - lo[i]
                if abs(u @ d[i]) < 1.6 and t < CAR + 2.32 and side_ > 2.3: bad.add(j)
    away_ = G["cars"][sorted(bad)][:, :2]; print("parked cars that make way for a lane:", len(bad), "of", len(G["cars"])); G["cars"] = np.delete(G["cars"], sorted(bad), 0); G["ct"] = cKDTree(G["cars"][:, :2])
    with ProcessPoolExecutor(6, initializer=slim, initargs=(G["cars"],)) as ex:
        for k, x in zip(redo, ex.map(across, [(E[k]["P"], E[k]["one"]) for k in redo], chunksize=12)): X[k] = x
    for e, x in zip(E, X): e["x"] = x; e["w"] = float(np.median(x[4] - x[3]))
    for e in E: e["e2"] = not e["one"]
    arms = collections.defaultdict(list)
    for i, e in enumerate(E): arms[e["n"][0]].append((i, 0)); arms[e["n"][-1]].append((i, 1))
    out = lambda e, k: (lambda P: (P[1] - P[0]) / np.hypot(*(P[1] - P[0])))(even(e["P"] if k == 0 else e["P"][::-1], 6.)[:2])
    def setback(i, k):
        """How far from the corner the lanes of a street end: behind the crosswalk, or clear of the street that crosses."""
        e = E[i]; d = out(e, k); s = 3.
        for j, m in arms[e["n"][-k]]:
            if j == i: continue
            f = out(E[j], m); sn = abs(d[0] * f[1] - d[1] * f[0]); cs = d @ f
            if sn > .4: s = max(s, (E[j]["w"] / 2 + e["w"] / 2 * abs(cs)) / sn + 1.2)
        L = LineString(e["P"] if k == 0 else e["P"][::-1]); cw = [L.project(Point(at[n])) for n in e["n"][1:-1] if what(n, "highway") == "crossing" or what(n, "crossing")]; near = [c for c in cw if c < min(30, s + 11)]
        return max(s, max(near) + 2.4) if near else s
    while True:      # a street too short to hold a car between two corners belongs to the corner
        hit = 0
        for i, e in enumerate(E):
            e["s"] = [setback(i, 0), setback(i, 1)]; a, b = find(e["n"][0]), find(e["n"][-1])
            if a != b and not e["ring"] and e["L"] - sum(e["s"]) < 6 and e["L"] < 45 and span(a, b) < 70: top[a] = b; hit += 1
        if not hit: break
    J = {}; K = lambda n: J.setdefault(find(n), len(J)); inner = collections.defaultdict(set); way = {}
    for e in E:
        if find(e["n"][0]) == find(e["n"][-1]):
            inner[e["n"][0]].add(e["n"][-1]); way[e["n"][0], e["n"][-1]] = e["P"]
            if not e["one"]: inner[e["n"][-1]].add(e["n"][0]); way[e["n"][-1], e["n"][0]] = e["P"][::-1]
    def reach(n):
        S, st = {n: [at[n]]}, [n]
        for u in st:
            for m in sorted(inner[u] - set(S)): S[m] = S[u] + list(way[u, m][1:]); st.append(m)
        return S
    # How busy: cars on an average day in both directions, from the nearest counted street that runs the same way.
    m = gpd.read_file(RAW / "city/streets_managed.geojson")[["AADT", "geometry"]]; m = m[m.geometry.notna()]; mg = np.array([ll_geom(g) for g in m.geometry.values]); ma = m.AADT.values.astype(float); mt = shapely.STRtree(mg); bk = gpd.read_file(RAW / "city/bike_network.geojson")[["ExisFacil", "geometry"]]; bk = bk[bk.geometry.notna()]; bg = np.array([ll_geom(g) for g in bk.geometry.values]); bf = bk.ExisFacil.fillna("").values; bt = shapely.STRtree(bg)
    def along(g, p, d):
        s = g.project(p) if g.geom_type == "LineString" else shapely.line_locate_point(shapely.line_merge(g), p) if shapely.line_merge(g).geom_type == "LineString" else None
        if s is None: return True
        g = g if g.geom_type == "LineString" else shapely.line_merge(g); a, b = g.interpolate(max(0, s - 3)), g.interpolate(min(g.length, s + 3)); v = np.array([b.x - a.x, b.y - a.y]); return abs(v @ d) > .9 * np.hypot(*v)
    dem = Dem(); decks = [(polys(unary_union([Polygon(r) for r in d["p"]])), d) for d in json.loads((SITE / "rails.json").read_text())["decks"]]
    def height(r):
        z = dem(r[:, 0], r[:, 1]) + DOWN
        for poly, k in decks:
            on = shapely.contains_xy(poly, r[:, 0], r[:, 1])
            if on.any(): s = (r[on] - k["a"]) @ np.array(k["u"]); z[on] = k["z"][0] + (k["z"][1] - k["z"][0]) * np.clip((s - k["s"][0]) / (k["s"][1] - k["s"][0]), 0, 1) - .1
        return z
    lanes, shut, away, pinched = [], collections.Counter(), [], []
    for i, e in enumerate(E):
        A, B = K(e["n"][0]), K(e["n"][-1])
        if A == B: continue
        q, d, n, lo, hi, a, b, mid, seen = e["x"]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; s0, s1 = e["s"]; s1 = s[-1] - s1
        if s1 - s0 < 5: shut["short"] += 1; continue
        c = Point(q[len(q) // 2]); u = d[len(q) // 2]; near = [k for k in mt.query(c.buffer(11), predicate="intersects") if along(mg[k], c, u)]; day = max((ma[k] for k in near), default=0) or {1: 1154, 2: 4000, 3: 9000, 4: 16000, 5: 26000}[int(np.ceil(e["r"]))]
        fac = {bf[k] for k in bt.query(c.buffer(9), predicate="intersects") if along(bg[k], c, u)}; bike = 1 if any(f.startswith(("BL", "BFBL")) for f in fac) else 2 if any(f.startswith("SLM") for f in fac) else 0
        t = e["t"]; num = lambda k: int(t[k]) if str(t.get(k, "")).isdigit() else 0; tot = num("lanes"); body = (s >= s0) & (s <= s1); f = lambda v: gaussian_filter1d(v, 2.2, mode="nearest"); v = min(35, int(t["maxspeed"].split()[0]) if str(t.get("maxspeed", "")).split()[:1] and t["maxspeed"].split()[0].isdigit() else 25)
        def add(off, nn, flip, idx, narrow, bo, k):
            r = q + n * off[:, None]; r = np.c_[gaussian_filter1d(r[:, 0], 1.6, mode="nearest"), gaussian_filter1d(r[:, 1], 1.6, mode="nearest")] if len(r) > 6 else r; L = LineString(r); r = shapely.get_coordinates(shapely.ops.substring(L, s0 / s[-1] * L.length, s1 / s[-1] * L.length)); r = r[::-1] if flip else r; r = even(r, 3.)
            for _ in range(5):      # keep a hand's width more than a car needs from every parked one
                push = np.zeros_like(r); d_, n_ = normal(r)
                for i_, near_ in enumerate(G["ct"].query_ball_point(r, 5)):
                    for c_ in G["cars"][near_]:
                        u_ = r[i_] - c_[:2]; s_ = u_ @ c_[2:4]; m_ = np.array([-c_[3], c_[2]]); t_ = u_ @ m_
                        if abs(s_) < 4.4 and abs(t_) < 2 * CAR + .12: push[i_] += m_ * np.sign(t_) * (2 * CAR + .17 - abs(t_))
                if not np.abs(push).max() > .01: break
                r = r + (np.c_[gaussian_filter1d(push[:, 0], 1.2, mode="nearest"), gaussian_filter1d(push[:, 1], 1.2, mode="nearest")] * 1.5 if len(r) > 4 else push)
            inn = shapely.contains_xy(full, r[:, 0], r[:, 1]); wild = ~shapely.contains_xy(G["road"], r[:, 0], r[:, 1]) & inn
            if wild.sum() > max(1, .06 * len(r)): shut["off the drawn paving"] += 1; away.append((round(LineString(r).length), t.get("name", "?"))); return
            end = B if not flip else A; begin = A if not flip else B; far = not full.buffer(60).contains(Point(r[-1])); lanes.append(dict(e=i, a=begin, b=end, na=e["n"][-1] if flip else e["n"][0], nb=e["n"][0] if flip else e["n"][-1], i=idx, n=nn, p=r, flip=flip, v=v, day=day / (1 if e["one"] else 2) / nn, narrow=narrow, bike=k, bo=bo, far=far, r=e["r"]))
        A_, B_ = f(a), f(b)
        if e["one"]:
            W = (B_ - A_)[body].min() if body.any() else 0; nn = max(1, min(tot or 1, int(W / 2.65)))
            if W < 2.15: shut["no room"] += 1; continue
            half = nn == 1 and any(E[j]["e2"] for z in (0, -1) for j, _ in arms[e["n"][z]] if j != i and E[j]["t"].get("name") == t.get("name"))      # one half of a street that splits around an island keeps to its right
            for j in range(nn):
                w = np.minimum((B_ - A_) / nn, 3.5); add(B_ - np.maximum(.25, ((B_ - A_) - w * nn) * (.12 if half else .5 if nn == 1 else .35)) - w * (j + .5), nn, False, j, 0, 0 if j else float(np.clip(np.median((B_ - A_) / nn / 2) - .75, .2, 1.9)), bike if j == 0 else 0)
            continue
        have = np.isfinite(mid[body]).mean() if body.any() else 0; c0 = f(np.clip(fill(mid) if have > .35 else (A_ + B_) / 2, (lo + hi) / 2 - 1.3, (lo + hi) / 2 + 1.3)); wr, wl = B_ - c0, c0 - A_; w = min(wr[body].min(), wl[body].min()) if body.any() else 0
        if body.any() and w < 2.12 and e["r"] >= 2:      # a main street does not close to one direction for one badly parked car
            tight = (B_ - A_)[body]; mid2 = (A_ + B_) / 2; k_ = np.clip(c0, A_ + 2.12, B_ - 2.12); c0 = f(np.where(B_ - A_ > 4.24, k_, mid2)); wr, wl = B_ - c0, c0 - A_; w = min(np.percentile(wr[body], 12), np.percentile(wl[body], 12)) if tight.min() > 3.6 else w
            if w < 2.05: pinched.append((t.get("name", "?"), round(float(np.percentile(tight, 12)), 1), round(float(tight.min()), 1)))
        if w < (2.05 if e["r"] >= 2 else 2.12):
            if (B_ - A_)[body].min() < 2.15 if body.any() else True: shut["no room"] += 1; continue
            shut["one at a time"] += 1; o = zlib.crc32(t.get("name", str(e["id"])).encode()) % 2
            for flip in (False, True): add((A_ + B_) / 2, 1, flip, 0, 1 if flip == bool(o) else 2, .2, bike)
            continue
        for flip, w in ((False, wr), (True, wl)):
            g = num("lanes:backward" if flip != e["back"] else "lanes:forward") or max(1, tot // 2); nn = max(1, min(g, int(w[body].min() / 2.65))); lw = np.minimum(w / nn, 3.4); sg = -1 if flip else 1
            for j in range(nn):
                o = np.clip(lw * .5, 1.12, 1.72) if nn == 1 else lw * (nn - j - .5); add(c0 + sg * o, nn, flip, j, 0, float(np.clip(np.median(w - o) - .75, .2, 2.6)) if j == 0 else 0, bike if j == 0 else 0)
    # Which lane may follow which, along curves that stay on the paving.
    by_in, by_out = collections.defaultdict(list), collections.defaultdict(list)
    for k, l in enumerate(lanes): by_in[l["b"]].append(k); by_out[l["a"]].append(k)
    road = G["road"].buffer(.15); shapely.prepare(road); turns = []; lost = 0; rings = [e for e in E if e["ring"]]
    def curve(p0, d0, p1, d1, k): L = np.hypot(*(p1 - p0)); t = np.linspace(0, 1, 14)[:, None]; a, b = p0 + d0 * k * L, p1 - d1 * k * L; return p0 * (1 - t) ** 3 + 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + p1 * t ** 3
    def wrong(c):      # share of a way through that leaves the paving or touches a parked car
        off = ~shapely.contains_xy(road, c[:, 0], c[:, 1]) & shapely.contains_xy(full, c[:, 0], c[:, 1])
        for i, near in enumerate(G["ct"].query_ball_point(c, 4)):
            for q in G["cars"][near]:
                u = c[i] - q[:2]
                if abs(u @ q[2:4]) < 3.2 and abs(u[0] * q[3] - u[1] * q[2]) < 1.98: off[i] = True
        return float(off.mean())
    def around(l, d0, mid_, o, d1):      # the way the map draws it, with its corners rounded off
        a, b = l["p"][-1], o["p"][0]; m = np.array(mid_); m = m[(np.hypot(*(m - a).T) > 4) & (np.hypot(*(m - b).T) > 4)]; c = even(np.vstack([a, a + d0 * 2, m, b - d1 * 2, b]), 1.5); k = min(6, len(c) // 3)
        for _ in range(k): c[1:-1] = (c[:-2] + 2 * c[1:-1] + c[2:]) / 4; c[1] = a + d0 * np.hypot(*(c[1] - a)); c[-2] = b - d1 * np.hypot(*(b - c[-2]))
        return c
    dirs = lambda r, k: (lambda v: v / np.hypot(*v))(r[min(2, len(r) - 1)] - r[0] if k == 0 else r[-1] - r[max(-3, -len(r))])
    for j in by_in:
        for k in by_in[j]:
            l = lanes[k]; ok = reach(l["nb"]); d0 = dirs(l["p"], 1); opt = []
            for m in by_out[j]:
                o = lanes[m]
                if o["na"] not in ok or o["e"] == l["e"]: continue
                d1 = dirs(o["p"], 0); mid_ = ok[o["na"]]; ang = np.degrees(np.arctan2(d0[0] * d1[1] - d0[1] * d1[0], d0 @ d1)); v = o["p"][0] - l["p"][-1]; opt.append((m, ang, d1, v @ d0, mid_))
            side = {s: [x for x in opt if (abs(x[1]) < 38) == (s == 0) and (s == 0 or (x[1] > 0) == (s == 1)) and abs(x[1]) < 140] for s in (0, 1, 2)}      # 0 ahead, 1 left, 2 right
            for s, li in side.items():
                for m, ang, d1, fwd, mid_ in li:
                    o = lanes[m]; last = l["n"] - 1
                    if s == 0 and o["i"] != min(l["i"], o["n"] - 1) or s == 1 and (l["i"] != last or o["i"] != o["n"] - 1) and (side[0] or side[2] or l["i"] != last) or s == 2 and (l["i"] or o["i"]): continue
                    small = any(e["small"] and find(e["n"][0]) == find(l["nb"]) for e in rings)
                    if s == 1 and o["i"] != o["n"] - 1 or fwd < .5 and not small: continue
                    c = (9., 0) if small else min(((wrong(curve(l["p"][-1], d0, o["p"][0], d1, h)), i) for i, h in enumerate((.42, .50, .36, .58, .30)))); own = None
                    if c[0] > .08:
                        w = around(l, d0, mid_, o, d1); x = wrong(w)
                        if x < c[0]: c, own = (x, 5), w
                    if c[0] > .10: lost += 1; continue
                    g = own if own is not None else curve(l["p"][-1], d0, o["p"][0], d1, (.42, .50, .36, .58, .30)[c[1]]); z = height(g[[0, len(g) // 2, -1]]); turns.append((k, m, c[1], s, own, z[1] - (z[0] + z[2]) / 2))
    # Who has to stop. Signals and recorded signs first. Elsewhere the smaller street stops, and equal streets take turns.
    kind = np.zeros(len(J), int); ang = {}; ctl = np.zeros(len(lanes), int); grp = np.zeros(len(lanes), int); rec = np.zeros(len(lanes), int); node = collections.defaultdict(list); signs = []
    for n in join: node[find(n)].append(n)
    where = {v: k for k, v in J.items()}
    for j in range(len(J)):
        ks = by_in[j]; es = {}
        for k in ks: es.setdefault((lanes[k]["e"], lanes[k]["flip"]), []).append(k)
        def close(k, tag, reach_=34):      # points of a kind on the way into this junction
            l = lanes[k]; e = E[l["e"]]; ns = e["n"][::-1] if not l["flip"] else e["n"]; r = []
            for n in ns:
                if np.hypot(*(at[n] - at[ns[0]])) > reach_: break
                if tag(n): r.append(n)
            return r
        lit = any(n in hard for n in node[where[j]]) or any(close(k, lambda n: n in hard, 30) for k in ks)
        if lit:
            kind[j] = 1; ref = max(ks, key=lambda k: (lanes[k]["r"], lanes[k]["day"]), default=None)
            for k in ks: a, b = dirs(lanes[ref]["p"], 1), dirs(lanes[k]["p"], 1); grp[k] = int(abs(a @ b) < .72); ctl[k] = 1
            continue
        allway = any(what(n, "highway") == "stop" and what(n, "stop") == "all" for n in node[where[j]]); big = max((lanes[k]["r"] for k in ks), default=0); arm = {}
        for (ei, fl), g in es.items(): arm[ei, fl] = dirs(lanes[g[0]]["p"], 1)
        outs = [dirs(lanes[k]["p"], 0) for k in by_out[j]]; same = all(lanes[k]["r"] == big for k in ks + by_out[j]); ways_ = {lanes[k]["e"] for k in ks + by_out[j]}
        for (ei, fl), g in es.items():
            fw = fl == E[ei]["back"]; st = [n for n in close(g[0], lambda n: what(n, "highway") == "stop") if what(n, "direction") in (None, "both", "forward" if fw else "backward")]; gw = close(g[0], lambda n: what(n, "highway") == "give_way"); ahead = any(o @ arm[ei, fl] > .75 for o in outs); r = lanes[g[0]]["r"]
            c = 2 if allway or st else 3 if gw or r % 1 or any(E[w]["ring"] for w in ways_) and not E[ei]["ring"] else 0
            if not c and len(ways_) > 2: c = 2 if r < big or same and (not ahead or len(ways_) > 3) else 0
            for k in g: ctl[k] = c; rec[k] = int(bool(allway or st))
    # Lanes that lead nowhere are left out, except at the edge of the map. A narrow street carries cars one way only, whichever way leads somewhere.
    def prune(use):
        while True:
            nxt = {a for a, b, *_ in turns if a in use and b in use}; bad = [k for k in use if k not in nxt and not lanes[k]["far"]]
            if not bad: return use
            use = use - set(bad)
    alls = set(range(len(lanes))); one = prune({k for k in alls if lanes[k]["narrow"] != 2}); dead = {lanes[k]["e"] for k in alls if lanes[k]["narrow"] == 1 and k not in one}; two = prune(one | {k for k in alls if lanes[k]["narrow"] == 2 and lanes[k]["e"] in dead}); 
    # Two lanes that come closer than two cars are wide cannot both be driven. The less busy one is left out.
    ids = sorted(two); pts1 = {k: even(lanes[k]["p"], 1.) for k in ids}; X = np.vstack([pts1[k] for k in ids]); I = np.concatenate([np.full(len(pts1[k]), k) for k in ids]); S_ = np.concatenate([np.arange(len(pts1[k])) for k in ids]); R_ = np.concatenate([np.arange(len(pts1[k]))[::-1] for k in ids]); H_ = height(X); clash = collections.Counter()
    for u, v in cKDTree(X).query_pairs(2.12):
        x, y = int(I[u]), int(I[v])
        if x == y or abs(H_[u] - H_[v]) > 2.5: continue
        p, q = lanes[x], lanes[y]; close = 5; ends = [S_[u] if p["a"] in (q["a"], q["b"]) else 99, R_[u] if p["b"] in (q["a"], q["b"]) else 99]
        if min(ends) > close: clash[min(x, y), max(x, y)] += 1
    gone = set()
    for (x, y), c_ in clash.most_common():
        if x in gone or y in gone: continue
        gone.add(min((x, y), key=lambda k: (lanes[k]["day"], len(pts1[k]))))
    print("lanes too close to a busier one:", len(gone), "of", len(two)); two = prune(two - gone); keep = sorted(two); new = {k: i for i, k in enumerate(keep)}; turns = [(new[a], new[b], *q) for a, b, *q in turns if a in new and b in new]
    P = [lanes[k]["p"] for k in keep]; pts, start, ln = [], [], []
    for r in P:
        z = gaussian_filter1d(height(r), .8, mode="nearest") if len(r) > 4 else height(r); q = np.c_[r, z]; keepp = np.zeros(len(q), bool); keepp[[0, -1]] = True; st = [(0, len(q) - 1)]
        while st:
            i, k = st.pop()
            if k - i < 2: continue
            v = q[k] - q[i]; w = q[i + 1:k] - q[i]; t = np.clip(w @ v / (v @ v + 1e-9), 0, 1); e = np.linalg.norm(w - t[:, None] * v, axis=1); b = int(e.argmax()) + i + 1
            if e.max() > .05: keepp[b] = True; st += [(i, b), (b, k)]
        c = np.round(q[keepp] * 100).astype(int); start.append(c[0]); pts.append(np.diff(c, axis=0)); ln.append(len(c))
    # A sign is drawn only where one is recorded. It stands at the curb beside the stop line, which is an estimate.
    for k in keep:
        l = lanes[k]
        if rec[k] and ctl[k] == 2 and l["i"] == 0 and full.contains(Point(l["p"][-1])):
            e = E[l["e"]]; q, d, n, lo, hi = e["x"][:5]; i = int(np.linalg.norm(q - l["p"][-1], axis=1).argmin()); sg = -1 if l["flip"] else 1; p = q[i] + n[i] * ((hi[i] + .55) if sg > 0 else (lo[i] - .55)); h = float(dem([p[0]], [p[1]])[0]) + .07; signs.append([*p, h, *(d[i] * sg)])
    L = lambda f, t: np.array([f(k) for k in keep], t); mid = np.array([np.mean([at[n] for n in node[where[j]]], axis=0) for j in range(len(J))])
    o = dict(a=L(lambda k: lanes[k]["a"], "u2"), b=L(lambda k: lanes[k]["b"], "u2"), e=L(lambda k: lanes[k]["e"], "u2"), i=L(lambda k: lanes[k]["i"], "u1"), v=L(lambda k: lanes[k]["v"], "u1"), c=L(lambda k: ctl[k], "u1"), g=L(lambda k: grp[k], "u1"), f=L(lambda k: (lanes[k]["narrow"] > 0) + 2 * lanes[k]["far"] + 4 * rec[k], "u1"), day=L(lambda k: min(65535, lanes[k]["day"]), "u2"), bike=L(lambda k: lanes[k]["bike"], "u1"), bo=L(lambda k: round(lanes[k]["bo"] * 10), "u1"),
             n=np.array(ln, "u2"), s=np.array(start, "f4").ravel() / 100, d=np.concatenate(pts).astype("i2").ravel(), ta=np.array([t[0] for t in turns], "u2"), tb=np.array([t[1] for t in turns], "u2"), th=np.array([t[2] for t in turns], "u1"), tk=np.array([t[3] for t in turns], "u1"), tz=np.clip([t[5] * 50 for t in turns], -127, 127).round().astype("i1"), tn=np.array([0 if t[4] is None else len(t[4]) for t in turns], "u1"), tp=np.concatenate([np.round((t[4] - t[4][0]) * 100) for t in turns if t[4] is not None]).astype("i2").ravel(), jx=mid.astype("f4").ravel(), jk=kind.astype("u1"), stop=np.array(signs, "f4").ravel(), away=away_.astype("f4").ravel())
    b = gzip.compress(blob(o), 9); (SITE / "roads.bin.gz").write_bytes(b)
    # A check of the result: every lane on the paving, and clear of every parked car.
    off = bad = tot = 0
    for r in P:
        r = r[shapely.contains_xy(full, r[:, 0], r[:, 1])]
        if not len(r): continue
        tot += len(r); off += int((~shapely.contains_xy(G["road"], r[:, 0], r[:, 1])).sum()); dd, ii = G["ct"].query(r, k=2); d = dirs(r, 0) if len(r) > 2 else None
        for p, near in zip(r, G["ct"].query_ball_point(r, 4)):
            for c in G["cars"][near]:
                u = p - c[:2]
                if abs(u @ c[2:4]) < 2.3 and abs(u[0] * c[3] - u[1] * c[2]) < CAR + .9: bad += 1; break
    print("main streets with room for one direction only:", collections.Counter(p[0] for p in pinched).most_common(12), [p for p in pinched if p[0] == "Centre Street"][:8])
    names = collections.Counter()
    for m_, k_ in away: names[k_] += m_
    print("metres of lane left out because the drawn paving does not have them:", names.most_common(14)); print("ways around an island or a corner:", sum(t[4] is not None for t in turns))
    km = sum(LineString(r).length for r in P) / 1e3; print(len(keep), "lanes of", len(lanes), f"({km:.0f} km),", len(turns), "turns,", lost, "left the paving,", len(J), "junctions,", int((kind == 1).sum()), "with signals,", len(signs), "recorded stop signs;", dict(shut), round(len(b) / 1e3), "KB")
    print("lane points off the paving:", off, "of", tot, "; closer to a parked car than a car's width allows:", bad, "; with a bike route:", int((o["bike"] > 0).sum()), "; controls", collections.Counter(ctl[keep].tolist()))


if __name__ == "__main__": main()
