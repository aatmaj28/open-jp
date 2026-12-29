"""Traffic lights: a post at the curb beside every approach to a junction that has them, and one across from it.

Recorded: which junctions have lights (OpenStreetMap, and the City's list, which marks the middle of each junction), the lanes that lead to them and the curbs.
Estimated: how many posts there are and where along the curb each one stands. Every light belongs to the lanes that have to obey it. Run after roads.py, which it adds to.
"""
import collections, gzip, json
import geopandas as gpd, numpy as np, shapely
from scipy.spatial import cKDTree
from shapely.geometry import Point
from shapely.ops import unary_union
from geo import *
from area import SITE, TILES
from pack import blob, read
from terrain import Dem

UP, OFF = .07, .62      # how far the sidewalk is drawn above the ground model, and how far a post stands from the curb


def main():
    src = SITE / "roads.bin.gz"
    A = {k: v.copy() for k, v in read(src)[0].items()}
    first = np.concatenate([[0], np.cumsum(A["n"].astype(int) - 1)]); J = A["jx"].reshape(-1, 2); dem = Dem(); roads, isle = streets(); R = roads.geometry; near = lambda s, g: s.iloc[s.sindex.query(g, predicate="intersects")]
    C = Curb(polys(unary_union(list(R)))); st = A["stop"].reshape(-1, 5); off = 0
    for s in st:
        w = C.beside(float(s[0]), float(s[1]), .55, .2, right=(float(s[4]), -float(s[3])))
        if w and w != (float(s[0]), float(s[1])): s[:2] = w; s[2] = float(dem(np.array([w[0]]), np.array([w[1]]))[0]) + UP; off += 1
    print("stop signs moved to the curb:", off)
    house = gpd.read_parquet(WORK / "footprints.parquet").geometry; HT = shapely.STRtree(house.values); things = []
    for t in TILES.glob("p_*.json"):
        p = json.loads(t.read_text()); x, s = (json.loads(f.read_text()) if (f := TILES / t.name.replace("p_", k, 1)).exists() else {} for k in ("x_", "s_")); p = {**p, **x.get("move", {})}
        things += [(v[0], v[1], .35) for v in p["trees"]] + [(v[0], v[1], .3) for k in ("hydrant", "bin", "post", "fountain", "bench", "bike") for v in p.get(k, [])] + [(v[0], v[1], .3) for k in ("lights", "poles") for v in s.get(k, [])]
        things += [(v[0], v[1], 1.) for k in ("shelter", "cafe", "books", "board", "fix") for v in x.get(k, [])]
    things += [(a, b, .3) for a, b in A["stop"].reshape(-1, 5)[:, :2]]; things = np.array(things, float); TT = cKDTree(things[:, :2])

    def lane(i):
        q = np.vstack([A["s"][i * 3:i * 3 + 3], A["s"][i * 3:i * 3 + 3] + np.cumsum(A["d"].reshape(-1, 3)[first[i]:first[i + 1]] / 100, axis=0)])[:, :2]; return q[np.r_[True, np.hypot(*np.diff(q, axis=0).T) > .01]]

    def end(q, last):
        a, b = (q[max(0, len(q) - 4)], q[-1]) if last else (q[0], q[min(3, len(q) - 1)]); u = b - a; return (q[-1] if last else q[0]), u / (np.hypot(*u) + 1e-9)
    posts, heads, tally = [], [], collections.Counter(); by = collections.defaultdict(list); out = collections.defaultdict(list)
    for i in range(len(A["n"])):
        if A["c"][i] == 1: by[int(A["b"][i])].append(i)
        out[int(A["a"][i])].append(i)
    for j, ks in sorted(by.items()):
        E = {k: end(lane(k), True) for k in ks}; c = np.mean([e[0] for e in E.values()], 0); area = Point(c).buffer(95); road = unary_union([g.intersection(area) for g in near(R, area)]).buffer(.02); shapely.prepare(road); mine = []

        def curb(p, side, most=13.):      # the first place off the paving, straight to one side
            for r in np.arange(.4, most, .2):
                q = p + side * r
                if not road.contains(Point(q)): return q + side * OFF
            return None

        def free(q, own=.0):
            g = Point(q)
            if road.distance(g) < .35 or len(HT.query(g.buffer(.45), predicate="intersects")): return False
            return all(np.hypot(*(things[t, :2] - q)) > things[t, 2] + .15 for t in TT.query_ball_point(q, 1.4))

        def put(q, f, g, what):      # one post carries the lights of several approaches where they come close together
            by_ = {m: float(np.hypot(*(np.array(posts[m][:2]) - q))) for m in mine}
            if any(by_.get(h[0], 99) < 9 and np.dot(h[1:3], f) > .7 and h[4] == g for h in heads): tally["seen from here already"] += 1; return
            for m in sorted(by_, key=by_.get):
                if by_[m] < 4 and all(np.dot(h[1:3], f) < .7 for h in heads if h[0] == m): heads.append([m, *f, j, g]); tally["shared"] += 1; return
            z = float(dem(np.array([q[0]]), np.array([q[1]]))[0]) + UP; mine.append(len(posts)); posts.append([*q, z]); heads.append([len(posts) - 1, *f, j, g]); tally[what] += 1
        arms = []      # lanes side by side are one approach, led by the one nearest the curb
        for k in ks:
            p, d = E[k]; right = np.array([d[1], -d[0]])
            for a in arms:
                if a["d"] @ d > .9 and abs((p - a["p"]) @ a["d"]) < 12 and abs((p - a["p"]) @ a["r"]) < 11:
                    a["g"].append(int(A["g"][k]))
                    if (p - a["p"]) @ a["r"] > 0: a["p"] = p
                    break
            else: arms.append(dict(p=p, d=d, r=right, g=[int(A["g"][k])]))
        for a in arms:
            p, d, r, g = a["p"], a["d"], a["r"], max(set(a["g"]), key=a["g"].count); ok = False
            for back in (0, 1, 2, -1, 3, 4, -2, 5, 6.5, 8, 10):
                q = curb(p - d * back, r)
                if q is not None and free(q): put(q, -d, g, "beside the stop line"); ok = True; break
            if not ok: tally["no room beside the stop line"] += 1
            # Across the junction, where drivers look: on the right of the street ahead, or where the street ends.
            best = None
            for m in out[j]:
                s, u = end(lane(m), False); w = s - p; v = u @ d
                if v > .75 and 3 < w @ d < 48 and (best is None or v > best[0]): best = (v, s, u)
            ok = False
            if best:
                s, u = best[1:]; e = np.array([u[1], -u[0]])
                for ahead in (0, 1, 2, 3, 4.5, 6, -1.5, 8):
                    q = curb(s + u * ahead, e, 16)
                    if q is not None and free(q): put(q, -d, g, "across"); ok = True; break
            else:
                for off in (0, 2.5, -2.5, 5, -5, 7.5):
                    q = curb(p + d * 3 + r * off, d, 40)
                    if q is not None and free(q): put(q, -d, g, "across"); ok = True; break
            if not ok: tally["no room across"] += 1
    P, H = np.array(posts), np.array(heads); wet = shapely.contains_xy(C.road, P[:, 0], P[:, 1]); assert not wet.any(), wet.sum()
    A["sp"] = P.astype("f4").ravel(); A["sh"] = np.c_[H[:, 0], np.round(H[:, 1:3] * 1000), H[:, 3:]].astype("i2").ravel(); src.write_bytes(gzip.compress(blob(A), 9))
    lone = set(by) - {int(h[3]) for h in heads}; print(len(by), "junctions with lights,", len(posts), "posts,", len(heads), "lights;", dict(tally), "; junctions left without a post:", len(lone), round(src.stat().st_size / 1e3), "KB")
    S = esri(RAW / "city/signals.json", ["objectid"]).geometry; S = np.array([(p.x, p.y) for p in S if p is not None and not p.is_empty]); d, _ = cKDTree(P[:, :2]).query(S); print("City records with a post within 45 m:", int((d < 45).sum()), "of", len(S))


if __name__ == "__main__": main()
