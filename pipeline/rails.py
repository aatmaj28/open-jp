"""Railway tracks, the walled cut they run in, platforms, tunnel mouths, wire frames and the bridges over them.

Tracks and platforms come from OpenStreetMap. Every height, the position of each wall and the place of each wire frame come
from the 2021 lidar. Rails, ties, the third rail and the shape of the frames are drawn from what such lines look like and are illustrative.
Writes data/work/cut.pkl for ground.py and public/data/rails.json for the site. usage: rails.py"""
import json, pickle
import numpy as np, shapely
from scipy.ndimage import gaussian_filter, gaussian_filter1d, maximum_filter1d, median_filter
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, substring, unary_union
from geo import *
from area import SITE, grid
from terrain import Dem, X0 as TX, Y0 as TY
from viz import cloud

COVER = ("yes", "building_passage")


class Cut:
    """What ground.py needs: the floor of the cut, its height, and the height of the ground behind each stretch of wall."""
    def __init__(s, floor, bed, edge, decks): s.floor, s.bed, s.edge, s.decks = floor, bed, edge, decks; s.t = cKDTree(bed[:, :2]); s.line = None; s.e = cKDTree(edge[:, :2])
    def level(s, x, y):
        d, i = s.t.query(np.c_[x, y], k=6); w = 1 / (d + .3) ** 2; return (s.bed[i, 2] * w).sum(1) / w.sum(1)
    def near(s, x, y, reach=3.2):
        """For points within reach of a wall: how close (1 at the wall), and the nearest wall record."""
        d, i = s.e.query(np.c_[x, y]); f = np.clip(1 - d / reach, 0, 1); return f * f * (3 - 2 * f) * s.edge[i, 6], s.edge[i]
    def outside(s, x, y, z):
        """Level ground right up to the head of a wall, where the 1 m terrain grid has it sloping into the cut."""
        f, e = s.near(x, y); return z * (1 - f) + np.maximum(z, e[:, 4]) * f
    def inside(s, x, y, z):
        d, i = s.e.query(np.c_[x, y], k=3); w = s.edge[i, 6].max(1); z = np.where(w > 0, np.minimum(z, s.level(x, y) - .02), z)
        if s.line is None: return z
        d, i = s.lt.query(np.c_[x, y]); return np.minimum(z, s.line[i, 2] - .03 + np.maximum(0, d - 1.8) * .7)      # nothing lies over a track


def grade(lines, steepest=.035, reach=45):
    """Even out the heights of the open heavy tracks. Beside a tunnel mouth the laser sees the deck above, not the track, so a track may
    climb no faster than trains can there: each point within reach of a tunnel is held to the lowest height that any point joined to it by rail allows."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    L = [l for l in lines if l["kind"] != "green"]; at = np.cumsum([0] + [len(l["c"]) for l in L]); P = np.concatenate([l["c"] for l in L]); N = len(P); z = np.concatenate([np.full(len(l["c"]), 1e4) if l["tun"] else l["c"][:, 2] for l in L]); low = z.min(); I, J, W = [np.full(N, N)], [np.arange(N)], [z - low + 1e-6]
    for l, k in zip(L, at): n = len(l["c"]); I.append(np.arange(k, k + n - 1)); J.append(np.arange(k + 1, k + n)); W.append(np.hypot(*np.diff(l["c"][:, :2], axis=0).T) * steepest + 1e-9)
    e = np.array([k for a, b in zip(at, at[1:]) for k in (a, b - 1)])                          # where two pieces meet, end to end or end to side
    for a, near in zip(e, cKDTree(P[:, :2]).query_ball_point(P[e, :2], 2.1)): j = np.array([k for k in near if k != a], int); I.append(np.full(len(j), a)); J.append(j); W.append(np.full(len(j), 1e-6))
    I, J, W = map(np.concatenate, (I, J, W)); keep = W < 5e3; top = dijkstra(coo_matrix((W[keep], (I[keep], J[keep])), (N + 1, N + 1)).tocsr(), directed=False, indices=N)[:N] + low; near = cKDTree(np.concatenate([l["c"][:, :2] for l in L if l["tun"]])).query(P[:, :2])[0] < reach; top[~near] = 1e4; print("track points held down beside tunnels", int(((z - top > .25) & (z < 1e4)).sum()), "of", int((z < 1e4).sum()), "largest", round(float((z - top)[z < 1e4].max()), 1), "m")
    for l, k in zip(L, at):
        if l["tun"]: continue
        n = len(l["c"]); q = l["c"][:, 2]; t = top[k:k + n]; q = np.where(q - t > .25, t, q); l["c"][:, 2] = gaussian_filter1d(median_filter(q, min(n, 15), mode="nearest"), 4, mode="nearest")


def main():
    o = osm(); D = Dem("dem_raw"); full = unary_union([box(i * 250, j * 250, i * 250 + 250, j * 250 + 250) for (i, j), d in grid().items() if d]).buffer(1)
    T = []
    for t, g in zip(o.tags, o.geometry):
        k = t.get("railway")
        if k not in ("rail", "subway", "light_rail") or g.geom_type != "LineString": continue
        name = t.get("name", ""); kind = {"rail": "rail", "subway": "orange", "light_rail": "green"}[k]
        for p in getattr(g.intersection(full), "geoms", [g.intersection(full)]):
            if p.geom_type == "LineString" and p.length > 1: T.append(dict(kind=kind, tun=t.get("tunnel") in COVER, g=p, name=name, bridge=t.get("bridge") == "yes"))
    # Height of the bed: the middle of the lidar ground between the rails, evened out along each unbroken open stretch.
    lines = []
    for kind in ("orange", "rail", "green"):
        for tun in (False, True):
            m = linemerge(unary_union([t["g"] for t in T if t["kind"] == kind and t["tun"] == tun])) if any(t["kind"] == kind and t["tun"] == tun for t in T) else None
            for g in ([] if m is None else getattr(m, "geoms", [m])):
                n = max(2, int(round(g.length / 4)) + 1); c = shapely.get_coordinates(shapely.line_interpolate_point(g, np.linspace(0, g.length, n))); q = np.zeros(n)
                if not tun: d = np.gradient(c, axis=0); d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9; q = np.median([D(c[:, 0] - d[:, 1] * s, c[:, 1] + d[:, 0] * s) for s in (-.8, -.3, 0, .3, .8)], 0)
                lines.append(dict(kind=kind, tun=tun, c=np.c_[c, q]))
    grade(lines)
    ends = np.array([l["c"][e] for l in lines if not l["tun"] for e in (0, -1)]); et = cKDTree(ends[:, :2])
    for l in lines:                                               # in a tunnel: a straight run between the open ends
        if not l["tun"]: continue
        c = l["c"]; z = [ends[i, 2] if d < 3 else np.nan for d, i in (et.query(c[0, :2]), et.query(c[-1, :2]))]; far = [ends[et.query(c[e, :2])[1], 2] for e in (0, -1)]
        a, b = [v if v == v else (z[1 - k] if z[1 - k] == z[1 - k] else far[k]) for k, v in enumerate(z)]; c[:, 2] = np.linspace(a, b, len(c))
    # Walls: from each open track look sideways for the place where the ground jumps up.
    parts, bed = [], []; heavy = [l for l in lines if l["kind"] != "green" and not l["tun"]]
    for l in heavy:
        c = l["c"]; bed.append(c); s2 = np.linspace(0, 1, len(c)); d = np.gradient(c[:, :2], axis=0); d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
        for side in (1, -1):
            nx, ny = -d[:, 1] * side, d[:, 0] * side; S = np.arange(1.4, 22, .25); P = D((c[:, 0][:, None] + nx[:, None] * S).ravel(), (c[:, 1][:, None] + ny[:, None] * S).ravel()).reshape(len(c), -1) - c[:, 2][:, None]; w = np.full(len(c), 3.4)
            for i, r in enumerate(P):
                up = np.nonzero(r > 1.7)[0]
                if not len(up) or S[up[0]] > 19: continue
                a = up[0]; top = r[min(a + 14, len(r) - 1)]; foot = r[max(a - 8, 0)]
                if top - foot < 1.6: continue
                h = np.nonzero(r[max(a - 8, 0):] > max(1.2, (top + max(foot, 0)) / 2))[0]; w[i] = S[min(max(a - 8, 0) + h[0], len(S) - 1)] if len(h) else S[a]
            m = median_filter(w, min(len(w), 9), mode="nearest"); w = np.where(abs(w - m) > .6, m, w); w = np.where((m > 3.5) | (w < 3.5), w, 3.4)
            A, B = c[:, :2], c[:, :2] + np.c_[nx, ny] * w[:, None]; parts += [Polygon([A[i], A[i + 1], B[i + 1], B[i]]).buffer(.02) for i in range(len(c) - 1)]
    floor = unary_union([p for p in parts if p.is_valid]).buffer(1.2, join_style=2).buffer(-1.2, join_style=2); under = unary_union([LineString(l["c"][:, :2]).buffer(2.4) for l in lines if l["tun"] and l["kind"] != "green"])
    floor = polys(floor.buffer(-.5).buffer(.5, join_style=2)).simplify(.12); floor = unary_union([Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area > 400]) for p in getattr(floor, "geoms", [floor]) if p.area > 30]); floor = polys(floor.union(floor.buffer(3.2, join_style=2).buffer(-3.2, join_style=2).intersection(unary_union([Point(p[:2]).buffer(9) for p in ends])))).buffer(0)      # no nicks in the wall between two mouths, as at the end of a platform
    bed = np.concatenate(bed); bt = cKDTree(bed[:, :2])
    # The edge of the floor, with the height on each side of it.
    cut = Cut(floor, bed, np.zeros((1, 7)) + 1e9, []); edge, runs = [], []
    for p in getattr(floor, "geoms", [floor]):
        for r in (p.exterior, *p.interiors):
            r = LineString(r.coords).segmentize(1.0); q = np.asarray(r.coords)[:-1]; a, b = np.roll(q, 1, 0), np.roll(q, -1, 0); t = b - a; t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9; n = np.c_[t[:, 1], -t[:, 0]]
            io = shapely.contains(p, shapely.points(q + n * .2)); n[io] *= -1; lo = cut.level(q[:, 0], q[:, 1]); hi = np.nanmax([np.where(shapely.contains_xy(floor, q[:, 0] + n[:, 0] * s, q[:, 1] + n[:, 1] * s), -99., D(q[:, 0] + n[:, 0] * s, q[:, 1] + n[:, 1] * s)) for s in (2.2, 3.0)], 0); bad = hi < -90      # behind a narrow corner lies another part of the cut, not the ground above it
            if bad.any() and not bad.all(): u = np.arange(len(q)); hi[bad] = np.interp(u[bad], u[~bad], hi[~bad], period=len(q))
            hi = median_filter(hi, 9, mode="wrap"); hi = np.where(et.query(q)[0] < 9, maximum_filter1d(hi, 9, mode="wrap"), hi); hi = gaussian_filter1d(hi, 1.5, mode="wrap")
            wall = median_filter((hi - lo > 1.25).astype(float), 7, mode="wrap") > .5; e = np.c_[q, lo, np.zeros(len(q)), hi, np.zeros(len(q)), wall]; e[:, 3], e[:, 5] = n[:, 0], n[:, 1]; edge.append(e)
            k = np.nonzero(~wall)[0]; e2 = np.r_[e, e] if len(k) == 0 else np.roll(e, -k[0], 0); w2 = np.zeros(len(e2), bool) if len(k) == 0 else e2[:, 6] > 0
            if len(k) == 0: runs.append(np.r_[e, e[:1]]); continue
            i = 0
            while i < len(e2):
                if not w2[i]: i += 1; continue
                j = i
                while j < len(e2) and w2[j]: j += 1
                if j - i > 3: runs.append(e2[max(0, i - 1):j + 1])
                i = j
    edge = np.concatenate(edge); cut = Cut(floor, bed, edge, [])
    # Tunnel mouths: where a track runs out of the floor at a wall.
    et2 = cKDTree(edge[:, :2]); mouths = []
    rings = [LineString(r.coords) for p in getattr(floor, "geoms", [floor]) for r in (p.exterior, *p.interiors)]
    hits = []
    for l in heavy:
        for e, k in ((0, 1), (-1, -2)):
            a = l["c"][e, :2]; d = a - l["c"][k, :2]; d = d / np.linalg.norm(d)
            if not under.buffer(3).contains(Point(a)): continue
            ray = LineString([a - d * 6, a + d * 6])
            for ri, r in enumerate(rings):
                x = r.intersection(ray)
                for p in getattr(x, "geoms", [x]) if not x.is_empty else []:
                    i = et2.query([p.x, p.y])[1]
                    if edge[i, 6] and edge[i, 4] - edge[i, 2] > 3: hits.append((ri, r.project(p), d, edge[i, 4] - edge[i, 2], l["kind"], abs(d[0] * edge[i, 3] + d[1] * edge[i, 5])))
    hits = [h for h in hits if h[5] > .3]; hits.sort(key=lambda h: (h[0], h[1])); g = []
    for h in hits:
        if g and g[-1][-1][0] == h[0] and h[1] - g[-1][-1][1] < 15: g[-1].append(h)
        else: g.append([h])
    for G in g:
        r = rings[G[0][0]]; s = substring(r, max(0, G[0][1] - 2.7), min(r.length, G[-1][1] + 2.7)).segmentize(2); q = np.asarray(s.coords); i = et2.query(q)[1]; h = min(6.2 if any(x[4] == "rail" for x in G) else 4.9, float(np.median(edge[i, 4] - edge[i, 2])) - .7)
        mouths.append([[round(float(v), 2) for v in (*p, cut.level(p[:1], p[1:2])[0], h, -edge[k, 3], -edge[k, 5])] for p, k in zip(q, i)])
    # Where the tracks run under a building, the opening is in the wall of the building.
    import geopandas as gpd
    fp = gpd.read_parquet(WORK / "footprints.parquet"); mouths = [M for M in mouths if not len(fp.sindex.query(LineString([m[:2] for m in M]).centroid.buffer(.5), predicate="intersects"))]; at = cKDTree(np.array([m[:2] for M in mouths for m in M])); lone = []
    for l in heavy:
        for e, k in ((0, 1), (-1, -2)):
            a = l["c"][e]; d = a[:2] - l["c"][k, :2]; d = d / np.linalg.norm(d)
            if at.query(a[:2])[0] < 3 or not under.buffer(3).contains(Point(a[:2])): continue
            ray = LineString([a[:2] - d * 14, a[:2] + d * 5]); x = [(ray.project(Point(p)), i) for i in fp.sindex.query(ray, predicate="intersects") for p in shapely.get_coordinates(fp.geometry.iloc[i].exterior.intersection(ray) if fp.geometry.iloc[i].geom_type == "Polygon" else fp.geometry.iloc[i].boundary.intersection(ray))]
            if x: t, i = min(x); lone.append((i, np.array(ray.interpolate(t).coords[0]), d, a[2], l["kind"]))
    for i in sorted({q[0] for q in lone}):
        g = [q for q in lone if q[0] == i]; d = np.mean([q[2] for q in g], 0); d /= np.linalg.norm(d); v = np.array([-d[1], d[0]]); g.sort(key=lambda q: q[1] @ v); rows = [[g[0]]]
        for q in g[1:]: (rows[-1].append(q) if (q[1] - rows[-1][-1][1]) @ v < 10.5 else rows.append([q]))
        for r in rows: pts = [r[0][1] - v * 2.3 - d * .12, *[q[1] - d * .12 for q in r], r[-1][1] + v * 2.3 - d * .12]; zs = [r[0][3], *[q[3] for q in r], r[-1][3]]; mouths.append([[round(float(c), 2) for c in (*p, z, 4.7, -d[0], -d[1])] for p, z in zip(pts, zs)]); print("opening under a building", [round(float(c)) for c in pts[0]], len(r), "tracks")
    # Bridges that carry a street or path over the open cut.
    br = [(t, g) for t, g in zip(o.tags, o.geometry) if "highway" in t and t.get("bridge") == "yes" and g.geom_type == "LineString" and g.intersects(floor)]; roads = polys(unary_union(esri(RAW / "city/cad_roads.json", ["TYPE"]).geometry.values)); groups = []
    for t, g2 in br:
        for G in groups:
            if min(g2.distance(h) for _, h in G) < 9: G.append((t, g2)); break
        else: groups.append([(t, g2)])
    decks = []
    for G in groups:
        hull = unary_union([g2.buffer(4.6 if t["highway"] != "footway" else 1.7, cap_style=2) for t, g2 in G]).convex_hull; dk = polys(hull.intersection(floor.buffer(.5, join_style=2))); main_ = max(G, key=lambda q: q[0]["highway"] != "footway")[1]
        a, b = np.asarray(main_.coords)[0], np.asarray(main_.coords)[-1]; u = (b - a) / np.linalg.norm(b - a); c = np.asarray(dk.exterior.coords) if dk.geom_type == "Polygon" else np.concatenate([np.asarray(p.exterior.coords) for p in dk.geoms]); s = (c - a) @ u; s0, s1 = s.min(), s.max(); v = np.array([-u[1], u[0]]); w = (c - a) @ v; mid = (w.min() + w.max()) / 2
        zs = [float(np.median([D(*(a + u * (e + k * f) + v * (mid + m)).reshape(2, 1))[0] for f in (2.5, 4) for m in (-3, 0, 3)])) for e, k in ((s0, -1), (s1, 1))]
        decks.append(dict(poly=dk, a=a, u=u, s=(s0, s1), z=zs, w=(w.min(), w.max()), road=polys(dk.intersection(roads)) if dk.intersection(roads).area > 40 else polys(dk.intersection(main_.buffer(4.2, cap_style=2)))))
    cut.decks = decks; cut.line = np.concatenate([np.c_[shapely.get_coordinates(shapely.line_interpolate_point(LineString(l['c'][:, :2]), np.linspace(0, 1, 4 * len(l['c'])), normalized=True)), np.interp(np.linspace(0, 1, 4 * len(l['c'])), np.linspace(0, 1, len(l['c'])), l['c'][:, 2])] for l in heavy]); cut.lt = cKDTree(cut.line[:, :2]); cut.beds = unary_union([LineString(l['c'][:, :2]).buffer(1.85, cap_style=2) for l in heavy])
    # Island platforms: where the two Orange Line tracks draw apart and the laser finds a level top 0.95 to 1.55 m above the bed, or a canopy over it.
    ot = [l["c"] for l in lines if l["kind"] == "orange" and not l["tun"]]; plats = []; rails_ = [LineString(l["c"][:, :2]) for l in heavy if l["kind"] == "rail"]
    for i, c in enumerate(ot):
        others = [LineString(q[:, :2]) for k, q in enumerate(ot) if k != i]
        if len(c) < 20 or not others: continue
        L = LineString(c[:, :2]); n = int(L.length / 2); s = np.arange(n) * 2 + 1.; q = shapely.get_coordinates(shapely.line_interpolate_point(L, s)); d = np.gradient(q, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; zc = np.interp(s, np.linspace(0, L.length, len(c)), c[:, 2]); P, A = cloud(q[:, 0].min() - 20, q[:, 1].min() - 20, q[:, 0].max() + 20, q[:, 1].max() + 20); t2 = cKDTree(q); dd, k = t2.query(P[:, :2], distance_upper_bound=12)
        k0 = np.isfinite(dd) & (A[:, 0] != 5); P, k = P[k0], k[k0]; side = (P[:, 1] - q[k, 1]) * d[k, 0] - (P[:, 0] - q[k, 0]) * d[k, 1]      # to the left of the track, where the other one runs
        gap = np.full(n, np.nan)
        for j in range(n):
            x = LineString([q[j], q[j] + np.array([-d[j, 1], d[j, 0]]) * 16]); m = [x.intersection(o2) for o2 in others]; m = [Point(q[j]).distance(v) for v in m if not v.is_empty]; gap[j] = min(m) if m else np.nan
        on = (side > 2.6) & (side < np.nan_to_num(gap[k], nan=0) - 2.6); h = P[:, 2] - zc[k]; flat = np.bincount(k[on & (h > .95) & (h < 1.55)], minlength=n); roof = np.bincount(k[on & (h > 3)], minlength=n); alln = np.bincount(k[on], minlength=n) + 1e-9
        ok = (gap > 8.5) & ((flat + roof) / alln > .5) & (alln > 5); ok = median_filter(ok.astype(float), 9, mode="nearest") > .5; i0 = 0
        while i0 < n:
            if not ok[i0]: i0 += 1; continue
            j0 = i0
            while j0 < n and ok[j0]: j0 += 1
            if (j0 - i0) * 2 > 24:
                w = gap[i0:j0]; r = np.c_[-d[i0:j0, 1], d[i0:j0, 0]]; ring = np.r_[q[i0:j0] + r * 1.62, (q[i0:j0] + r * (w - 1.62)[:, None])[::-1]]; poly = Polygon(ring).buffer(0).simplify(.08); top = P[on & (h > .95) & (h < 1.55) & (k >= i0) & (k < j0), 2]; z = float(np.median(top)) if len(top) > 50 else float(np.median(zc[i0:j0])) + 1.22
                if not any(polys(poly.intersection(v["p"])).area > .5 * poly.area for v in plats): plats.append(dict(p=poly, z=z, kind="orange")); print("platform", [round(v) for v in poly.bounds], (j0 - i0) * 2, "m long,", round(poly.area), "m2, above bed", round(z - float(np.median(zc[i0:j0])), 2), "open to the sky", round(flat[i0:j0].sum() / alln[i0:j0].sum(), 2))
            i0 = j0
    for t, g2 in zip(o.tags, o.geometry):
        if t.get("railway") == "platform" and g2.geom_type == "Polygon" and "Commuter Rail" in t.get("name", ""):
            q = polys(g2.intersection(floor))
            if q.area > 60: c = q.centroid; plats.append(dict(p=max(getattr(q, "geoms", [q]), key=lambda v: v.area), z=float(cut.level([c.x], [c.y])[0]) + 1.2, kind="rail"))
    # Wire frames over the electric tracks, found as sharp peaks of laser returns 5.5 to 11 m above the bed.
    ne = [l["c"] for l in heavy if l["kind"] == "rail"]; frames = []; et3 = [LineString(c[:, :2]) for c in ne]; long = max((c for c in ne), key=len); seen = np.zeros((0, 2))
    for c in sorted(ne, key=len, reverse=True):
        if len(c) < 20: continue
        L = LineString(c[:, :2]); n = int(L.length); q = shapely.get_coordinates(shapely.line_interpolate_point(L, np.arange(n) + .5)); d = np.gradient(q, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; zc = np.interp(np.arange(n) + .5, np.linspace(0, L.length, len(c)), c[:, 2]); H = np.zeros(n)
        for i0 in range(0, n, 250):
            m = q[i0:i0 + 250]; P, A = cloud(m[:, 0].min() - 9, m[:, 1].min() - 9, m[:, 0].max() + 9, m[:, 1].max() + 9)
            if not len(P): continue
            dd, i = cKDTree(m).query(P[:, :2], distance_upper_bound=7); ok = np.isfinite(dd); h = P[ok, 2] - zc[i0 + i[ok]]; k = (h > 5.5) & (h < 11.5); H[i0:i0 + 250] += np.bincount(i[ok][k], minlength=len(m))[:len(m)]
        base = median_filter(H, 41); pk = [i for i in range(2, n - 2) if H[i] == H[max(0, i - 14):i + 15].max() and H[i] > base[i] * 2.2 + 14]
        for i in pk:
            if len(seen) and np.hypot(*(seen - q[i]).T).min() < 18: continue
            across = LineString([q[i] + np.array([-d[i, 1], d[i, 0]]) * s for s in (-16, 16)]); x = [across.project(across.intersection(g2)) - 16 for g2 in et3 if across.intersects(g2) and across.intersection(g2).geom_type == "Point"]
            if not x: continue
            seen = np.r_[seen, q[i][None]]; frames.append([round(float(v), 2) for v in (*q[i], zc[i], d[i, 0], d[i, 1], min(x) - 3.0, max(x) + 3.0, *sorted(set(np.round(x, 1).tolist())))])
    gap = [min(np.hypot(f[0] - g2[0], f[1] - g2[1]) for g2 in frames if g2 is not f) for f in frames]
    # The working terrain is redrawn from the raw grid with upright walls, so everything placed beside the cut stands at the right height.
    z = gaussian_filter(D.z, 1.1).astype("f4"); reach = floor.buffer(4); x0, y0, x1, y1 = [int(v) for v in reach.bounds]; X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); X, Y = X.ravel(), Y.ravel(); shapely.prepare(reach); k = shapely.contains_xy(reach, X, Y); X, Y = X[k], Y[k]
    v = z[Y - TY, X - TX]; f = shapely.contains_xy(floor, X, Y); v = np.where(f, cut.inside(X, Y, v), cut.outside(X, Y, v)); z[Y - TY, X - TX] = v
    for d in decks: k = shapely.contains_xy(d["poly"], X, Y); s = ((np.c_[X[k], Y[k]] - d["a"]) @ d["u"] - d["s"][0]) / (d["s"][1] - d["s"][0]); z[Y[k] - TY, X[k] - TX] = d["z"][0] + (d["z"][1] - d["z"][0]) * s
    np.save(WORK / "dem.npy", z); pickle.dump(cut, open(WORK / "cut.pkl", "wb")); R = lambda a, n=2: np.round(np.asarray(a, float), n).tolist()
    side = [[R(np.c_[r[:, 0], r[:, 1], r[:, 2] - .25, r[:, 4], -r[:, 3], -r[:, 5]][np.unique(np.r_[np.arange(0, len(r), 3), len(r) - 1])]) for r in runs]][0]
    tr = [dict(k=l["kind"], u=int(l["tun"]), p=R(l["c"][np.unique(np.r_[np.arange(0, len(l["c"]), 2), len(l["c"]) - 1])])) for l in lines]
    (SITE / "rails.json").write_text(json.dumps(dict(tracks=tr, walls=side, mouths=mouths, platforms=[dict(k=p["kind"], z=round(p["z"], 2), p=R(np.asarray(p["p"].exterior.coords))) for p in plats], frames=frames,
        decks=[dict(p=[R(np.asarray(q.exterior.coords)) for q in getattr(d["poly"], "geoms", [d["poly"]])], a=R(d["a"]), u=R(d["u"], 4), s=R(d["s"]), z=R(d["z"]), w=R(d["w"])) for d in decks]), separators=(",", ":")))
    print("tracks", {k: round(sum(LineString(l["c"][:, :2]).length for l in lines if l["kind"] == k and l["tun"] == t)) for k in ("orange", "rail", "green") for t in (False,)}, "m open; floor", round(floor.area), "m2; walls", len(runs), "runs,", round(sum(LineString(r[:, :2]).length for r in runs)), "m, height median", round(float(np.median(edge[edge[:, 6] > 0][:, 4] - edge[edge[:, 6] > 0][:, 2])), 1))
    print("mouths", len(mouths), "platforms", len(plats), "bridges", len(decks), [np.round(d["z"], 1).tolist() for d in decks], "wire frames", len(frames), "median spacing", round(float(np.median(gap)), 1) if gap else None, (SITE / "rails.json").stat().st_size)


if __name__ == "__main__": import rails; rails.main()      # run as a module, so ground.py can read the saved Cut
