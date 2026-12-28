"""Turn rebuilt roofs into building shells the browser can dress with windows, porches and trim.

What is recorded: footprint, wall planes, roof planes, chimneys and rooftop equipment (lidar), porch and bay outlines.
What is interpreted: whether a front projection is an open porch or a bay. usage: shells.py all | detail | hero | i j ..."""
import json, pickle, sys, zlib
from concurrent.futures import ProcessPoolExecutor
import geopandas as gpd, numpy as np, pandas as pd, shapely
from scipy import ndimage
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from geo import *
from area import TILES as OUT, targets
from terrain import Dem
from viz import cloud
G = {}
LAND = {int(k): v for k, v in json.load(open(ROOT / "src/world/landmarks.json")).items()}
Z = lambda a: np.round(np.asarray(a, float), 3).tolist()


def load():
    G["b"] = gpd.read_parquet(WORK / "buildings.parquet"); G["roofs"] = pickle.load(open(WORK / "roofs.pkl", "rb")); G["dem"] = Dem(); G["raw"] = Dem("dem_raw")
    o = osm(); poi = o[(o.kind == "node") & o.tags.map(lambda t: "name" in t and any(k in t for k in ("shop", "amenity", "office", "craft", "healthcare")) and t.get("amenity") not in ("bicycle_rental", "car_sharing", "charging_station", "parking", "public_bookcase"))]
    G["poi"] = poi.reset_index(drop=True); G["osmb"] = o[o.tags.map(lambda t: "building" in t and "name" in t) & (o.geom_type != "Point")].reset_index(drop=True)
    G["roads"] = esri(RAW / "city/cad_roads.json", ["TYPE"])


def newell(r):
    n = np.zeros(3); q = r - r[0]
    for i in range(1, len(q) - 1): n += np.cross(q[i], q[i + 1])
    return n


def safe(op, a, b):
    """An overlay on a 1 mm grid. A few roof plans have edges that nearly cross, which stops the overlay: those are first cleaned to 1 cm."""
    try: return op(a, b, grid_size=.001)
    except shapely.errors.GEOSException: f = lambda g: polys(shapely.make_valid(shapely.set_precision(shapely.make_valid(g).buffer(0), .01))); return op(f(a), f(b), grid_size=.01)


def tidy(surf, shell, inset):
    """Hand thin strips of roof to the roof beside them.

    The roof tool leaves strips a hand wide where an upper roof meets the outline above a lower one. No wall can stand under them,
    so a strip joins the neighbour it shares its longest side with, when the two are at clearly different heights."""
    R = [[shapely.make_valid(Polygon(r[0][:, :2], [i[:, :2] for i in r[1:]])), r[0]] for k, r in surf if k == "RoofSurface" and abs(newell(r[0])[2]) > 1e-6]; moved = False
    for turn in range(3):
        for i, (P, q) in enumerate(R):
            # Twice for whole strips with their eaves, then once for what is still too thin within the wall line.
            inn = polys(safe(shapely.intersection, P, shell)); core = inn.buffer(-.26 if turn < 2 else -.12, join_style=2).buffer(.27 + inset if turn < 2 else .13, join_style=2); left = polys(safe(shapely.difference, P if turn < 2 else inn, core))
            for r in getattr(left, "geoms", [left]):
                if r.is_empty or r.area < .015: continue
                c = r.representative_point(); z = plane_at(q, c.x, c.y); near = r.buffer(.03); own = polys(safe(shapely.difference, R[i][0], r)); best = (near.intersection(own).area if not own.is_empty else 0, -1)
                for j, (Q, o) in enumerate(R):
                    if j != i and Q.intersects(near): best = max(best, (near.intersection(Q).area, j))
                j = best[1]
                if j < 0 or abs(plane_at(R[j][1], c.x, c.y) - z) < .4: continue
                own = shapely.set_precision(polys(own.buffer(-.015, join_style=2).buffer(.015, join_style=2)), .001); r = polys(safe(shapely.difference, R[i][0], own))       # no needles left behind
                R[j][0] = polys(shapely.set_precision(polys(safe(shapely.union, R[j][0], r)).buffer(.004, join_style=2).buffer(-.004, join_style=2), .001)); R[i][0] = polys(own); moved = True
    if not moved: return surf
    out = [(k, r) for k, r in surf if k != "RoofSurface"]
    for P, q in R:
        for g in getattr(P, "geoms", [P]):
            if g.is_empty or g.area < .02: continue
            g = shapely.geometry.polygon.orient(g, 1); out.append(("RoofSurface", [np.array([(x, y, plane_at(q, x, y)) for x, y in np.asarray(i.coords)[:-1, :2]]) for i in (g.exterior, *g.interiors)]))
    return out


def round_towers(g):
    """Round or many-sided corner towers in an outline: runs of short edges that keep turning the same way. [(centre, radius), ...]"""
    g = shapely.geometry.polygon.orient(g, 1); c = np.asarray(g.exterior.coords)[:-1, :2]; N = len(c); out = []
    if N < 8: return out
    e = np.roll(c, -1, 0) - c; L = np.hypot(*e.T); a = np.arctan2(e[:, 1], e[:, 0]); turn = (np.roll(a, -1) - a + np.pi) % (2 * np.pi) - np.pi; ok = L < 2.2
    if ok.all(): return out
    start = int(np.nonzero(~ok)[0][0]); k = 0
    while k < N:
        i = (start + k) % N
        if not ok[i]: k += 1; continue
        run, tot = [i], 0.
        while len(run) < N and ok[(run[-1] + 1) % N] and .1 < turn[run[-1]] < 1.2: tot += turn[run[-1]]; run.append((run[-1] + 1) % N)
        k += len(run)
        if len(run) < 5 or tot < np.radians(148): continue
        p = c[[*run, (run[-1] + 1) % N]]; q = np.linalg.lstsq(np.c_[2 * p, np.ones(len(p))], (p ** 2).sum(1), rcond=None)[0]; r = float(np.sqrt(q[2] + q[0] ** 2 + q[1] ** 2)); err = np.abs(np.hypot(*(p - q[:2]).T) - r).max()
        if .9 < r < 4.2 and err < .25 * r: out.append((q[:2], r))
    return out


def cones(surf, foot, P):
    """A cone on each round tower whose lidar points fall away from a peak at its centre. The roof tool only knows a few flat planes and bends them into a twisted cap.

    Peak and eave heights are measured. Returns the roof and the cones made: [(x, y, radius, eave, peak), ...]"""
    made = []
    for c, r in round_towers(foot):
        d = np.hypot(P[:, 0] - c[0], P[:, 1] - c[1]); m = d < r * .97; v = np.array([c[0] - foot.centroid.x, c[1] - foot.centroid.y]); v = v / (np.hypot(*v) + 1e-9); free = (P[:, :2] - c) @ v > -.25 * r; q = P[m & free]; e = d[m & free]
        if len(q) < 25: continue
        hub, rim = q[e < .32 * r], q[e > .72 * r]
        if len(hub) < 3 or len(rim) < 6: continue
        top, low = float(np.percentile(hub[:, 2], 90)), float(np.median(rim[:, 2])); keep = q[:, 2] > low - 1.2; fit = np.corrcoef(e[keep], q[keep, 2])[0, 1]
        if top - low < .9 or top - low > 7 or fit > -.62: continue
        k = (top - low) / (.70 * r); top += .16 * r * k; z = lambda x, y, t: top - k * ((x - c[0]) * np.cos(t) + (y - c[1]) * np.sin(t)); disc = Point(c).buffer(r + .12, 6).intersection(foot); n = 14 if k < 1.2 else 22; W = []; flat = [shapely.make_valid(Polygon(R[0][:, :2])) if kind == "RoofSurface" and abs(newell(R[0])[2]) > 1e-6 else Polygon() for kind, R in surf]; wide = Point(c).buffer(r * 1.3)
        old_cap = [not g.is_empty and g.intersection(wide).area > .55 * g.area for g in flat]; main = [q for q, o in zip(surf, old_cap) if not o]
        for i in range(n):
            t0, t1 = 2 * np.pi * i / n, 2 * np.pi * (i + 1) / n; t = (t0 + t1) / 2; w = polys(safe(shapely.intersection, disc, Polygon([c, c + 2 * r * np.array([np.cos(t0), np.sin(t0)]), c + 2 * r * np.array([np.cos(t1), np.sin(t1)])])))
            if w.is_empty or w.area < .02: continue
            g = w.centroid; far = roof_at(main, *(np.array([g.x, g.y]) * 1.35 - c * .35)) if main else None; inside = (np.array([g.x, g.y]) - c) @ v < -.2 * r
            if inside and far is not None and far > z(g.x, g.y, t) + .15: continue      # the main roof stands higher here and stays
            W.append((w, t))
        if len(W) < n * .5: continue
        cut = shapely.union_all([w.buffer(.004, join_style=2) for w, _ in W]); out = []
        for m, (kind, R) in enumerate(surf):
            if kind != "RoofSurface": out.append((kind, R)); continue
            if abs(newell(R[0])[2]) < 1e-6: continue
            left = polys(safe(shapely.difference, shapely.make_valid(Polygon(R[0][:, :2], [i[:, :2] for i in R[1:]])), cut)); left = polys(left.buffer(-.03, join_style=2).buffer(.03, join_style=2).intersection(left)) if not left.is_empty else left
            for h in getattr(left, "geoms", [left]):
                if h.is_empty or h.area < .05: continue
                h = shapely.geometry.polygon.orient(h, 1); by = R[0]
                if old_cap[m]:                              # what is left of the old bent cap takes the plane of the roof beside it
                    o = [(-g.intersection(h.buffer(.1)).area, i) for i, g in enumerate(flat) if not old_cap[i] and not g.is_empty and g.distance(h) < .1]; by = surf[min(o)[1]][1][0] if o else by
                out.append((kind, [np.array([(x, y, plane_at(by, x, y)) for x, y in np.asarray(i.coords)[:-1, :2]]) for i in (h.exterior, *h.interiors)]))
        for w, t in W:
            for h in getattr(w, "geoms", [w]):
                if h.area > .02: h = shapely.geometry.polygon.orient(h, 1); out.append(("RoofSurface", [np.array([(x, y, z(x, y, t)) for x, y in np.asarray(h.exterior.coords)[:-1, :2]])]))
        surf = out; made.append([*Z(c), round(r, 2), round(low, 2), round(top, 2)])
    return surf, made


def steps(surf, shell):
    """Walls inside the outline: wherever one roof plane ends above another, a wall fills the height between them.

    They are read off the same roof plan that is drawn, so a wall always reaches both roofs. [origin, along, outward, [(u, z), ...]]"""
    out = []
    for k, r in surf:
        if k != "RoofSurface" or abs(newell(r[0])[2]) < 1e-6: continue
        P = shapely.make_valid(Polygon(r[0][:, :2], [i[:, :2] for i in r[1:]])).simplify(.015)
        for g in getattr(polys(P), "geoms", [polys(P)]):
            if g.is_empty: continue
            for a, b, n, *_ in ring_edges(g):
                l = float(np.hypot(*(b - a))); d = (b - a) / l
                if l < .04: continue
                L = LineString([a, b]).intersection(shell)
                for h in getattr(L, "geoms", [L]):
                    if h.geom_type != "LineString" or h.length < .04 or not shell.contains(Point(h.interpolate(.5, True).coords[0] - n * .06)): continue      # the building must stand behind it
                    u = np.sort((np.asarray(h.coords)[:, :2] - a) @ d)[[0, -1]]; a2, b2 = a + d * u[0], a + d * u[1]; run, m = [], u[1] - u[0]; zi = lambda t: plane_at(r[0], *(a2 + d * t - n * .02))
                    def flush():
                        if len(run) > 1 and max(q[1] - q[2] for q in run) > .06: out.append(dict(o=a2, d=d, n=n, r=[(t, lo) for t, hi, lo in run] + [(t, hi) for t, hi, lo in reversed(run)]))
                        run.clear()
                    for u0, z0, u1, z1 in profile(surf, a2, b2, -n):
                        e0, e1 = zi(u0) - z0, zi(u1) - z1
                        if e0 <= .02 and e1 <= .02: flush(); continue
                        c0, c1 = u0, u1
                        if e0 < 0: c0 = u0 + (u1 - u0) * -e0 / (e1 - e0); flush()
                        if e1 < 0: c1 = u0 + (u1 - u0) * e0 / (e0 - e1)
                        f = lambda t: z0 + (z1 - z0) * (t - u0) / max(u1 - u0, 1e-6); run += [(c0, zi(c0), min(f(c0), zi(c0))), (c1, zi(c1), min(f(c1), zi(c1)))]
                        if e1 < 0: flush()
                    flush()
    return out


def square_tower(surf, foot, B, inset, g):
    """A tower whose square outline is known from the lidar. The roof tool rounded it off, so its outline and top are set here, and the roof behind closes up to it."""
    n = np.array(B["cut"][:2]); v = np.array([-n[1], n[0]]); o = n * B["cut"][2]; past = Polygon([o + v * -900, o + v * 900, o + v * 900 + n * 60, o - v * 900 + n * 60]); ring = Polygon(B["ring"]); T = shapely.geometry.polygon.orient(ring.buffer(-inset, join_style=2), 1); z = g + B["z"]; out, low, hole = [], [], []
    for k, r in surf:
        if k != "RoofSurface": continue
        P = shapely.make_valid(Polygon(r[0][:, :2], [i[:, :2] for i in r[1:]]))
        if r[0][:, 2].min() > z - 4 and P.intersects(ring): hole.append(P)
        else: low.append([P, r[0]])
    H = polys(unary_union(hole).buffer(.05, join_style=2)).difference(unary_union([p for p, _ in low])); a, b = sorted((q for q in low if q[0].intersects(H)), key=lambda q: -q[0].area)[:2]; F = lambda x, y: plane_at(a[1], x, y) - plane_at(b[1], x, y)
    ca = np.array([newell(a[1]), newell(b[1])]); s = -ca[:, :2] / ca[:, 2:]; d = s[0] - s[1]; m = d / np.linalg.norm(d); c = np.array(H.centroid.coords[0]); z2 = lambda q, i, p: q[1].mean(0)[2] + s[i] @ (p - q[1].mean(0)[:2]); p0 = c - m * (z2(a, 0, c) - z2(b, 1, c)) / np.linalg.norm(d); w = np.array([-m[1], m[0]]); half = Polygon([p0 + w * 99, p0 - w * 99, p0 - w * 99 - m * 99, p0 + w * 99 - m * 99])
    a[0] = a[0].union(H.intersection(half)); b[0] = b[0].union(H.difference(half))
    for P, q in low:
        P = polys(shapely.set_precision(P.difference(T).difference(past).buffer(-.02, join_style=2).buffer(.02, join_style=2), .001)); c = q.mean(0); nn = newell(q)
        for h in getattr(P, "geoms", [P]):
            if not h.is_empty and h.area > .02: h = shapely.geometry.polygon.orient(h, 1); out.append(("RoofSurface", [np.array([(x, y, c[2] - (nn[0] * (x - c[0]) + nn[1] * (y - c[1])) / nn[2]) for x, y in np.asarray(i.coords)[:-1, :2]]) for i in (h.exterior, *h.interiors)]))
    out.append(("RoofSurface", [np.c_[np.asarray(T.exterior.coords)[:-1, :2], np.full(len(T.exterior.coords) - 1, z)]])); return out, polys(foot.difference(past).union(ring)), T.boundary


def low_parts(surf, gz):
    """Roof pieces one storey high beside something taller."""
    R = [(r[0], r[0][:, 2].mean() - gz) for k, r in surf if k == "RoofSurface"]
    top = max((h for _, h in R), default=0)
    if top < 5.2: return []
    g = [Polygon(r[:, :2]).buffer(.03, join_style=2) for r, h in R if h < 4.7 and h < top - 1.8]
    g = polys(unary_union(g).buffer(-.03, join_style=2)) if g else Polygon()
    return [p for p in getattr(g, "geoms", [g]) if p.area > 1.5]


def projections(b, foot, surf):
    """Porches and bays: thin pieces that stick out of the body, and low roofs at the front or back."""
    f = np.array([b.fx, b.fy]); out = []; body = foot.buffer(-1.9, join_style=2).buffer(1.92, join_style=2).intersection(foot)
    if body.is_empty or body.area < .45 * foot.area: body = foot
    cand = [(p, "stick") for p in getattr(polys(foot.difference(body)), "geoms", [polys(foot.difference(body))]) if p.area > .8]
    low = low_parts(surf, b.gmin); cand += [(p.intersection(foot), "low") for p in low]
    used = Polygon(); c = foot.centroid
    if b["style"] == "decker" and foot.area > 60:
        fronts = [p for p, how in cand if how == "low" and not p.is_empty]
        for p, side, n in decker_porches(b, foot):
            # A porch with its own lower roof ends where that roof does.
            q = np.asarray(p.exterior.coords)[:, :2]; mid = np.array([p.centroid.x, p.centroid.y]); tip = mid + n * ((q @ n).max() - mid @ n - .3); z0 = roof_at(surf, *tip); size = (q @ n).max() - (q @ n).min()
            brk = next((k for k in np.arange(.2, size, .1) if z0 is not None and (roof_at(surf, *(tip - n * k)) or z0) - z0 > .8), None)
            if z0 is None or (brk is not None and brk < .75): continue
            if brk is not None:
                low = unary_union([Polygon(r[0][:, :2]).buffer(.03, join_style=2) for k, r in surf if k == "RoofSurface" and plane_at(r[0], *tip) - z0 < .8 and r[0][:, 2].mean() - z0 < .8]); p = polys(p.intersection(low).buffer(-.06, join_style=2).buffer(.06, join_style=2))
                if p.is_empty: continue
                p = max(getattr(p, "geoms", [p]), key=lambda g: g.area)
                if p.area / p.minimum_rotated_rectangle.area < .6: continue
            if p.geom_type != "Polygon" or p.area < 2: continue
            if any(p.intersection(q).area > .35 * p.area for q in fronts): continue
            inner = p.boundary.difference(foot.boundary.buffer(.12)); inner = shapely.line_merge(inner) if inner.geom_type == "MultiLineString" else inner
            if inner.is_empty: continue
            L = max(getattr(inner, "geoms", [inner]), key=lambda q: q.length); out.append(dict(kind="porch", side=side, how="decker", g=p, inner=L.simplify(.1), n=n, depth=2., w=L.length)); used = unary_union([used, p])
    for p, how in sorted(cand, key=lambda q: q[1] != "low"):
        p = polys(p.difference(used.buffer(.05))) if not used.is_empty else p
        if p.geom_type != "Polygon" or p.area < .8: continue
        inner = p.boundary.difference(foot.boundary.buffer(.12)); w = inner.length
        if w < .9: continue
        depth = p.area / w; v = np.array([p.centroid.x - c.x, p.centroid.y - c.y])
        ls = inner.geoms if hasattr(inner, "geoms") else [inner]; L = max(ls, key=lambda q: q.length); a, z = np.asarray(L.coords)[0, :2], np.asarray(L.coords)[-1, :2]
        n = np.array([-(z - a)[1], (z - a)[0]]); n /= np.linalg.norm(n) + 1e-9; m = np.array([p.centroid.x, p.centroid.y]) - (a + z) / 2; n = n if n @ m > 0 else -n
        side = "front" if n @ f > .75 else "rear" if n @ f < -.75 else "side"; square = p.area / p.minimum_rotated_rectangle.area
        wood = b.wall in ("clapboard", "shingle", "stucco")
        if how == "stick" and depth <= 1.35 and 1.4 <= w <= 5.4 and not (square > .93 and depth > 1.15): kind = "bay"
        elif wood and b["style"] in ("house", "victorian", "decker") and 1.0 <= depth <= 3.9 and p.area < 46 and (side != "side" or how == "low") and square > .72 and (how == "low" or b["style"] == "decker"): kind = "porch"
        else: continue
        if kind == "porch" and side == "rear" and how == "low" and p.area > 20: continue     # a rear kitchen wing, not a porch
        out.append(dict(kind=kind, side=side, how=how, g=p, inner=L.simplify(.1), n=n, depth=depth, w=w)); used = unary_union([used, p])
    return out


def decker_porches(b, foot):
    """Stacked porches on a wood three-decker. The outline shows the slanted bay; the square corner beside it is the porch.

    Interpreted from the recorded outline and the recorded type, so the building card says so."""
    f = np.array([b.fx, b.fy]); r = shapely.geometry.polygon.orient(foot, 1).simplify(.12); c = np.asarray(r.exterior.coords)[:, :2]; e = np.diff(c, axis=0); L = np.hypot(*e.T); n = np.c_[e[:, 1], -e[:, 0]] / L[:, None]; ok = n @ f > .85
    if not ok.any(): return []
    k = np.nonzero(ok)[0]; axis = max(k, key=lambda i: L[(n @ n[i]) > .98].sum()); N = n[axis]; D = np.array([-N[1], N[0]]); q = c @ np.array([D, N]).T; u, v = q.T; out = []
    par = np.abs(n @ N); diag = (par > .2) & (par < .97) & (L > .5); box_ = lambda u0, u1, v0, v1: Polygon([D * a + N * z for a, z in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))])
    for sign, side in ((1, "front"), (-1, "rear")):
        V = v * sign; top = V.max(); zone = foot.intersection(Polygon([D * a + N * sign * z for a, z in ((u.min() - 1, top - 3.4), (u.max() + 1, top - 3.4), (u.max() + 1, top + 1), (u.min() - 1, top + 1))]))
        if zone.is_empty: continue
        zu = np.concatenate([np.asarray(g.exterior.coords)[:, :2] @ D for g in getattr(polys(zone), "geoms", [polys(zone)])]); u0, u1 = zu.min(), zu.max(); w = u1 - u0
        near = [i for i in np.nonzero(diag)[0] if min(V[i], V[i + 1]) > top - 3.0]; du = [x for i in near for x in (u[i], u[i + 1])]; mid = (u0 + u1) / 2; left, right = [x for x in du if x < mid], [x for x in du if x >= mid]
        if side == "front":
            if left and right and len(near) >= 4: a, z = max(left) + .05, min(right) - .05          # two bays with the porch between them
            elif right or left: a, z = (u0, max(u0 + 1.8, min(right) - .05)) if right else (min(u1 - 1.8, max(left) + .05), u1)
            else:                                                                               # no bay drawn: the piece that steps forward, or half the front
                fwd = [x for i in range(len(c) - 1) if par[i] > .97 and n[i] @ N > 0 and v[i] > top - .25 for x in (u[i], u[i + 1])]; a, z = (min(fwd), max(fwd)) if fwd and max(fwd) - min(fwd) < .7 * w else ((u0, mid + .2) if b.fid % 2 else (mid - .2, u1))
            if z - a > .64 * w and w > 5: a, z = (a, a + .6 * w) if a - u0 < .3 else (z - .6 * w, z)
            deep = 2.0
        else:
            fwd = [x for i in range(len(c) - 1) if par[i] > .97 and n[i] @ N < 0 and V[i] > top - .2 for x in (u[i], u[i + 1])]
            if not fwd: continue
            a, z = min(fwd), max(fwd)
            if z - a > .72 * w or z - a > 6: continue
            low = [V[i] for i in range(len(c) - 1) if V[i] < top - .8 and V[i] > top - 3.6]; deep = min(3.2, max(1.6, top - max(low))) if low else 0
            if not deep: continue
        if z - a < 1.7: continue
        s0 = foot.intersection(box_(a - .02, z + .02, v.min() - 1, v.max() + 1)); vv = max((np.asarray(g.exterior.coords)[:, :2] @ (N * sign)).max() for g in getattr(polys(s0), "geoms", [polys(s0)]))
        lo, hi = sorted((sign * (vv - deep), sign * (vv + .5))); p = polys(foot.intersection(box_(a, z, lo, hi)))
        if p.geom_type != "Polygon": p = max(p.geoms, key=lambda g: g.area)
        if p.area > 2.4 and p.area / p.minimum_rotated_rectangle.area > .8 and polys(foot.difference(p.buffer(.01))).geom_type == "Polygon": out.append((p, side, N * sign))
    return out


def plane_at(q, x, y):
    """Height of one roof plane over a point, carried on past its edge."""
    n = newell(q); c = q.mean(0); return float(np.clip(c[2] - (n[0] * (x - c[0]) + n[1] * (y - c[1])) / n[2], q[:, 2].min() - .25, q[:, 2].max() + .25)) if abs(n[2]) > 1e-6 else c[2]


def profile(surf, a, b, n):
    """Roof height along a line just inside an edge: [(u0, z0, u1, z1), ...] from a to b, with a step wherever the roof steps."""
    l = float(np.hypot(*(b - a))); d = (b - a) / l; a2, b2 = a - n * .03, b - n * .03; L = LineString([a2, b2]); out = []
    x0, x1, y0, y1 = min(a2[0], b2[0]) - .1, max(a2[0], b2[0]) + .1, min(a2[1], b2[1]) - .1, max(a2[1], b2[1]) + .1
    for q, c, g, lo, hi, P, W, full, bb in planes_of(surf):
        if bb[2] < x0 or bb[0] > x1 or bb[3] < y0 or bb[1] > y1: continue
        h = L.intersection(full); at = lambda p: float(np.clip(c[2] - (p - c[:2]) @ g, lo, hi))
        for e in getattr(h, "geoms", [h]):
            if e.geom_type != "LineString" or e.length < .03: continue
            u = np.sort((np.asarray(e.coords)[:, :2] - a2) @ d)[[0, -1]]; out.append([u[0], at(a2 + d * u[0]), u[1], at(a2 + d * u[1])])
    if not out: return []
    out.sort(); P = [out[0]]
    for q in out[1:]:                                       # where two pieces overlap or leave a gap, they meet halfway
        o = P[-1]
        if q[2] <= o[2] + .02: continue
        m = (o[2] + q[0]) / 2; k0 = (o[3] - o[1]) / max(o[2] - o[0], 1e-6); k1 = (q[3] - q[1]) / max(q[2] - q[0], 1e-6); o[3] += k0 * (m - o[2]); o[2] = m; q = [m, q[1] + k1 * (m - q[0]), q[2], q[3]]
        if abs(q[1] - o[3]) < .06 and abs(k0 - k1) < .03: o[2], o[3] = q[2], q[3]
        else: P.append(q)
    k = (P[0][3] - P[0][1]) / max(P[0][2] - P[0][0], 1e-6); P[0][1] -= k * P[0][0]; P[0][0] = 0.; o = P[-1]; k = (o[3] - o[1]) / max(o[2] - o[0], 1e-6); o[3] += k * (l - o[2]); o[2] = l
    return P


def keep_above(surf, zc):
    """A roof plane fitted to too few points can dive under the ground. Below zc it is levelled off, so roof and wall still meet."""
    out = []
    for k, r in surf:
        q = r[0]; n = newell(q)
        if k != "RoofSurface" or q[:, 2].min() >= zc - .05 or abs(n[2]) < 1e-6: out.append((k, r)); continue
        c = q.mean(0); g = n[:2] / n[2]; m = np.hypot(*g); P = shapely.make_valid(Polygon(q[:, :2], [i[:, :2] for i in r[1:]])); z = lambda p: c[2] - (p - c[:2]) @ g
        if m < 1e-6: out.append((k, [np.c_[i[:, :2], np.full(len(i), zc)] for i in r])); continue
        d = g / m; e = np.array([-d[1], d[0]]); o = c[:2] + d * (c[2] - zc) / m; half = Polygon([o + e * 200, o - e * 200, o - e * 200 - d * 200, o + e * 200 - d * 200])
        for part, f in ((P.intersection(half), z), (P.difference(half), lambda p: np.full(len(p), zc))):
            for h in getattr(polys(part), "geoms", [polys(part)]):
                if h.is_empty or h.area < .01: continue
                h = shapely.geometry.polygon.orient(h, 1 if n[2] > 0 else -1); out.append((k, [np.c_[np.asarray(i.coords)[:, :2], f(np.asarray(i.coords)[:, :2])] for i in (h.exterior, *h.interiors)]))
    return out


def ring_edges(g):
    """Edges of a polygon as (a, b, outward normal, turn at a, turn at b). A turn is tan(half the angle), below zero where the outline turns inward."""
    g = shapely.geometry.polygon.orient(g, 1); out = []
    for r in (g.exterior, *g.interiors):
        c = np.asarray(r.coords)[:-1, :2]; N = len(c)
        for i in range(N):
            a, b = c[i], c[(i + 1) % N]; l = np.hypot(*(b - a))
            if l < .02: continue
            t = (b - a) / l; pa, nb = a - c[i - 1], c[(i + 2) % N] - b; turn = lambda p, q: float(np.clip(np.tan(np.arctan2(p[0] * q[1] - p[1] * q[0], p @ q) / 2), -1.5, 1.5)); out.append((a, b, np.array([t[1], -t[0]]), turn(pa, t), turn(t, nb)))
    return out


def planes_of(surf):
    """Outline, plane and bounds of every roof piece, worked out once per roof plan."""
    if G.get("_surf") is not surf:
        L = []
        for k, r in surf:
            if k != "RoofSurface": continue
            q = r[0]; n = newell(q)
            if abs(n[2]) < 1e-6: continue
            P = Polygon(q[:, :2]); full = shapely.make_valid(Polygon(q[:, :2], [i[:, :2] for i in r[1:]])).buffer(.01); W = P.buffer(.05); P = shapely.make_valid(P); [shapely.prepare(g) for g in (P, W)]; c = q.mean(0)
            L.append((q, c, n[:2] / n[2], q[:, 2].min() - .25, q[:, 2].max() + .25, P, W, full, W.bounds))
        G["_surf"], G["_planes"] = surf, L
    return G["_planes"]


def roof_at(surf, x, y, tol=.05):
    """Highest roof plane over a point."""
    best = None
    for q, c, g, lo, hi, P, W, full, b in planes_of(surf):
        if x < b[0] or x > b[2] or y < b[1] or y > b[3] or not shapely.contains_xy(W if tol else P, x, y): continue
        z = c[2] - g[0] * (x - c[0]) - g[1] * (y - c[1]); best = z if best is None else max(best, z)
    return best


def main_axis(foot):
    """Direction of the longest run of parallel outline edges."""
    c = np.asarray(foot.exterior.coords)[:, :2]; e = np.diff(c, axis=0); L = np.hypot(*e.T); a = np.arctan2(e[:, 1], e[:, 0]) % (np.pi / 2); w = np.array([(L * (np.abs((a - x + np.pi / 4) % (np.pi / 2) - np.pi / 4) < .06)).sum() for x in a]); k = a[w.argmax()]; return np.array([np.cos(k), np.sin(k)])


def extras(b, foot, surf, P, beside=()):
    """Chimneys and rooftop units: small groups of lidar points standing clear of the roof planes."""
    AX = main_axis(foot); RT = np.array([AX, [-AX[1], AX[0]]])
    x0, y0, x1, y1 = foot.bounds; m = (P[:, 0] > x0) & (P[:, 0] < x1) & (P[:, 1] > y0) & (P[:, 1] < y1); q = P[m]
    if len(q) < 20: return []
    q = q[shapely.contains_xy(foot.buffer(-.15), q[:, 0], q[:, 1])]; top = np.full(len(q), np.nan)
    for k, r in surf:
        if k != "RoofSurface": continue
        c = r[0]; n = newell(c)
        if abs(n[2]) < 1e-3: continue
        i = shapely.contains_xy(Polygon(c[:, :2]).buffer(.02), q[:, 0], q[:, 1]); top[i] = np.fmax(top[i], c[0, 2] - (n[0] * (q[i, 0] - c[0, 0]) + n[1] * (q[i, 1] - c[0, 1])) / n[2])
    e = q[:, 2] - top; hi = e > .45
    G.setdefault("fit", []).extend(np.abs(e[np.abs(e) < 3]).tolist()[::9])
    if hi.sum() < 4: return []
    s = .35; w, h = int((x1 - x0) / s) + 3, int((y1 - y0) / s) + 3; g = np.zeros((h, w)); ix, iy = ((q[hi, 0] - x0) / s).astype(int) + 1, ((q[hi, 1] - y0) / s).astype(int) + 1
    np.maximum.at(g, (iy, ix), e[hi]); lab, n = ndimage.label(g > 0, np.ones((3, 3))); out = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        mm = lab[iy, ix] == i; pts = q[hi][mm]
        if len(pts) < 5: continue
        q2 = pts[:, :2] @ RT.T; lo, up = q2.min(0), q2.max(0); c = (lo + up) / 2 @ RT; edge = foot.boundary.distance(Point(c)); d = np.clip(np.minimum(up - lo, max(.5, 2 * edge - .5)), .5, None)
        a, bb = pts[:, :2].min(0), pts[:, :2].max(0); hh = float(np.percentile(e[hi][mm], 85)); base = float(np.nanmedian(top[hi][mm]))
        # Points on the face of a taller roof beside them, or below it, belong to that wall. They are not a box on this roof.
        spot = Polygon([(a[0], a[1]), (bb[0], a[1]), (bb[0], bb[1]), (a[0], bb[1])]).buffer(.75); C = Point(c); taller = False
        for S in (surf, *beside):
            for k, r in S:
                if k != "RoofSurface": continue
                g2 = Polygon(r[0][:, :2])
                if not g2.is_valid or not g2.intersects(spot) or g2.buffer(-.02).contains(C): continue
                nb = shapely.ops.nearest_points(g2, C)[0]; z = plane_at(r[0], nb.x, nb.y); taller |= z > base + .5 and z > base + hh - .9
        if taller: continue
        pitched = b.flat < .5; kind = None
        if pitched and d.max() < 1.9 and .6 < hh < 4.5: kind = "chimney"; d = np.clip(d, .55, 1.3)
        elif not pitched and d.max() < 9 and .5 < hh < 4.5: kind = "chimney" if d.max() < 1.3 and hh > .9 and b.yr_built < 1945 else "unit"
        if not kind: continue
        # It must stand on this roof at all four corners, and a chimney must clear the roof around it.
        for _ in range(4):
            zc = [roof_at(surf, *(c + AX * e * d[0] / 2 + np.array([-AX[1], AX[0]]) * f * d[1] / 2), 0) for e, f in ((-1, -1), (1, -1), (1, 1), (-1, 1), (0, 0))]
            if all(z is not None for z in zc) or min(d) < .5: break
            d = d * .85                                     # over the edge: draw it smaller
        if any(z is None for z in zc): continue
        rim = [roof_at(surf, *(c + np.array([np.cos(t) * (d[0] / 2 + .5), np.sin(t) * (d[1] / 2 + .5)]))) for t in np.arange(12) * np.pi / 6]
        if kind == "chimney" and max([z for z in rim if z is not None] + zc) > base + hh - .2: continue
        if kind == "unit" and (max(zc) - min(zc) > .6 or min(d) < .3): continue
        out.append([kind, *Z(c), round(min(zc) - .2, 2), round(base + hh, 2), *Z(d)])
    return out[:14]


def one(b, P, near, near_top):
    surf = [(k, [np.asarray(q, float) for q in r]) for k, r in G["roofs"][b.fid]["surfaces"]]; foot = b.geometry if b.geometry.geom_type == "Polygon" else max(b.geometry.geoms, key=lambda q: q.area); dem = G["dem"]; raw = G["raw"]
    f = np.array([b.fx, b.fy]); wood = b.wall in ("clapboard", "shingle", "stucco"); pitched = b.flat < .55; hg = float(b.gmin); surf = keep_above(surf, hg + 2.1) if b.height > 4 else surf
    foot = shapely.geometry.polygon.orient(shapely.make_valid(foot).simplify(.02) if foot.simplify(.02).geom_type == "Polygon" else foot, 1); foot = foot if foot.geom_type == "Polygon" else b.geometry
    inset = 0 if b["style"] in ("shed",) and b.area < 12 else (.32 if pitched else .3 if b["style"] in ("decker",) or (wood and b.height > 6) else 0)
    own = None
    if "block" in LAND.get(int(b.fid), {}): surf, foot, own = square_tower(surf, foot, LAND[int(b.fid)]["block"], inset, hg); foot = shapely.geometry.polygon.orient(foot if foot.geom_type == "Polygon" else max(foot.geoms, key=lambda q: q.area), 1)
    surf, caps = cones(surf, foot, P)
    # Edges shared with a neighbour stay put. The others move in together under the eaves, as one closed outline.
    E = ring_edges(foot); party = [any(near.geometry.iloc[q].distance(Point((e[0] + e[1]) / 2 + e[2] * .1)) < .12 for q in near.sindex.query(Point((e[0] + e[1]) / 2).buffer(.3))) if len(near) else False for e in E]; body = foot
    if inset:
        body = foot.difference(unary_union([LineString([e[0], e[1]]).buffer(inset, cap_style=3, join_style=2) for e, t in zip(E, party) if not t] or [Polygon()])).buffer(-.05, join_style=2).buffer(.05, join_style=2)
        if body.geom_type != "Polygon": body = max(body.geoms, key=lambda g: g.area) if len(getattr(body, "geoms", [])) else foot
        if body.area < .55 * foot.area or body.area < foot.area - foot.length * inset * 1.25: body, inset = foot, 0
    surf = tidy(surf, body, inset); shell = body; bays, porches, rings = [], [], []; inner = shell.buffer(-.07, join_style=2)
    for p in (projections(b, foot, surf) if b.main and len(E) > 3 else []):
        if p["kind"] == "bay": bays.append(p["g"].buffer(.12)); continue
        Q = p["g"]; pts = np.asarray(p["inner"].coords)[:, :2]; m = pts.mean(0) + p["n"] * .25; under = Q.buffer(-.12, join_style=2)
        # The ceiling hangs from the lowest part of the roof above it, so a sloping roof never cuts through it.
        if under.geom_type != "Polygon" or under.is_empty: continue
        zz = [z for z in (roof_at(surf, *q) for q in [*np.asarray(under.segmentize(.6).exterior.coords)[:, :2], (Q.centroid.x, Q.centroid.y)]) if z is not None]; zr = float(np.percentile(zz, 4)) if zz else None
        rest = body.difference(Q.buffer(.01, join_style=2)).buffer(-.08, join_style=2).buffer(.08, join_style=2)
        if zr is None or rest.is_empty or zr - max(hg, float(dem([m[0]], [m[1]])[0])) < 2.7: continue      # too low to stand under
        if rest.geom_type != "Polygon":
            big = max(rest.geoms, key=lambda g: g.area)
            if big.area < .97 * rest.area: continue
            rest = big
        deck = Q.buffer(.03, join_style=2).intersection(inner).buffer(-.04, join_style=2).buffer(.04, join_style=2).simplify(.03); deck = max(getattr(deck, "geoms", [deck]), key=lambda g: g.area)
        if deck.geom_type != "Polygon" or deck.area < 1.2: continue
        body = rest; ring = np.asarray(shapely.geometry.polygon.orient(deck, 1).exterior.coords)[:-1, :2]; line = inner.boundary; outer = [int(line.distance(Point((ring[i] + ring[(i + 1) % len(ring)]) / 2)) < .05 and np.linalg.norm(ring[(i + 1) % len(ring)] - ring[i]) > .3) for i in range(len(ring))]
        levels = 1 if p["how"] == "low" or zr - hg < 5.2 else int(round((zr - hg - .9) / 2.95)); rings.append((Q, zr))
        porches.append(dict(ring=Z(ring), outer=outer, levels=levels, top=round(float(zr), 2), n=Z(p["n"]), how=p["how"], side=p["side"], z=round(float(dem([m[0]], [m[1]])[0]), 2)))
    def kinds(mid, n):
        front = float(n @ f); road = G["roads"].sindex.query(LineString([mid + n * .5, mid + n * 15]), predicate="intersects"); return (32 if front > .8 else 0) | (64 if front < -.8 else 0) | (128 if len(road) else 0) | (4 if any(q.contains(Point(mid)) for q in bays) else 0)
    W, walls = [], []; add = lambda o, d, n, r, fl, gz, lg, bl, free=(): walls.append(dict(**(dict(x=[Z(q) for q in free]) if free else {}), o=Z(o), d=np.round(d, 6).tolist(), n=np.round(n, 6).tolist(), r=[Z(q) for q in r], f=fl, g=round(gz, 2), lg=round(lg, 2), b=round(float(bl), 1)))
    def thin(a, d, n, q, lo=None):
        """Where the roof behind a wall is only a hand deep, the wall is seen from behind too, so it gets a back. Returns the stretches that must stay free of windows."""
        cuts = np.linspace(q[0], q[2], max(2, int((q[2] - q[0]) / .12) + 1)); run, out = [], []; top = lambda t: q[1] + (q[3] - q[1]) * (t - q[0]) / max(q[2] - q[0], 1e-6)
        for t0, t1 in [*zip(cuts[:-1], cuts[1:]), (None, None)]:
            h = None
            if t0 is not None:
                m = (t0 + t1) / 2; g = [lo if lo is not None and not shell.contains(Point(p)) else roof_at(surf, *p) for p in (a + d * m - n * e for e in (.12, .24, .36))]; g = [v for v in g if v is not None]; h = min(g) if g else None; h = h if h is not None and h < top(m) - .3 else None
            if h is not None: run.append((t0, t1, h)); continue
            if run:
                u0, u1, zl = float(run[0][0]), float(run[-1][1]), min(r[2] for r in run) - .1; l = u1 - u0; back = dict(o=a + d * u1 - n * .03, r=[(0, zl), (l, zl), (l, top(u0)), (0, top(u1))]); out.append((u0, u1, zl)); add(back["o"], -d, -n, [back["r"]], 1024, zl, zl, -99); run = []
        return out
    for a, z, n, *_ in ring_edges(body.simplify(.015)):
        l = float(np.hypot(*(z - a))); d = (z - a) / l; mid = (a + z) / 2; T = profile(surf, a, z, n)
        if not T:                                           # the roof plan stops a little short of the outline here
            h = [roof_at(surf, *(a + d * l * t - n * e)) for e in (.15, .4, .8) for t in (.5, .1, .9)]; h = [q for q in h if q is not None]
            if not h: continue
            T = [[0., h[0], l, h[0]]]
        free = [x for q in T for x in thin(a, d, n, q)]
        u = np.linspace(0, l, max(3, int(l / 1.2) + 2)); gg = np.array([dem(*(a + n * e + d * u[:, None]).T) for e in (.2, .5)]); rw = np.nanmin([raw(*(a + n * .2 + d * u[:, None]).T)]); z0 = min(hg, gg.min(), max(rw, gg.min() - 1.5)) - .5; back = any(q.buffer(.13).contains(Point(mid + n * .1)) for q, _ in rings)
        poly = [(0, z0), (l, z0)] + [pt for q in reversed(T) for pt in ((q[2], q[3]), (q[0], q[1]))]; block = -99.
        for t in (.2, .5, .8) if len(near) else ():
            block = max([block, *(near_top[i] for i in near.sindex.query(Point(a + d * l * t + n * 1.3), predicate="within"))])
        add(a, d, n, [poly], 1 * (not back) | 2 | (16 if back else 0) | kinds(mid, n), float(np.median(gg)), float(gg.min()), block, free); W.append(dict(o=a, d=d, n=n, len=l, mid=mid, ground=True, T=T))
    # A beam under the roof along each open side of a porch.
    for Q, zr in rings:
        q = shell.intersection(Q.buffer(.02, join_style=2)); q = max(getattr(q, "geoms", [q]), key=lambda g: g.area)
        if q.geom_type != "Polygon" or q.is_empty: continue
        for a, z, n, *_ in ring_edges(q.simplify(.02)):
            if body.buffer(.03).contains(Point((a + z) / 2 + n * .1)) or np.hypot(*(z - a)) < .1: continue
            T = profile(surf, a, z, n)
            if T: d = (z - a) / np.hypot(*(z - a)); l = float(np.hypot(*(z - a))); add(a, d, n, [[(0, zr - .38), (l, zr - .38)] + [pt for t in reversed(T) for pt in ((t[2], max(t[3], zr - .3)), (t[0], max(t[1], zr - .3)))]], 9 | kinds((a + z) / 2, n), zr - .38, zr - .38, -99)
    # Steps between roofs, kept inside the wall line.
    eaves = []
    for w in steps(surf, shell):
        c = np.array(w["r"]); l = c[:, 0].max(); mid = w["o"] + w["d"] * l / 2; zl = float(c[:, 1].min()); k = kinds(mid, w["n"]) & ~4; hi = c[len(c) // 2:][::-1]; free = thin(w["o"], w["d"], w["n"], [hi[0, 0], hi[0, 1], hi[-1, 0], hi[-1, 1]], zl)
        if any(q.contains(Point(mid - w["n"] * .1)) for q, _ in rings): free = [(0, l, -99)]; add(w["o"] + w["d"] * l - w["n"] * .1, -w["d"], -w["n"], [np.c_[l - c[:, 0], c[:, 1]][::-1]], kinds(mid, -w["n"]) & ~4 | 8, zl, zl, -99)      # seen from inside the porch as well
        add(w["o"], w["d"], w["n"], [c], k, zl, zl, -99, free)
        if l > .3 and not (own is not None and own.distance(Point(mid)) < .06): eaves.append([*Z([*(w["o"] + w["d"] * hi[0, 0]), hi[0, 1], *(w["o"] + w["d"] * hi[-1, 0]), hi[-1, 1], *w["n"]]), 256 | k, 0, 0])
    for (a, z, n, ca, cz), t in zip(E, party):
        for q in profile(surf, a, z, n):
            d = (z - a) / np.hypot(*(z - a)); m = a + d * (q[0] + q[2]) / 2
            if t and max([near_top[i] for i in near.sindex.query(Point(m + n * .3), predicate="within")], default=-99) > min(q[1], q[3]) - .3: continue
            eaves.append([*Z([*(a + d * q[0]), q[1], *(a + d * q[2]), q[3], *n]), 1 | (512 if t else 0) | kinds(m, n), round(ca * inset, 3) if q[0] < .01 else 0, round(cz * inset, 3) if q[2] > np.hypot(*(z - a)) - .01 else 0])
    roofs = [[Z(r) for r in rings] for k, rings in surf if k == "RoofSurface"]
    # Shop names go on the street wall nearest their mapped point.
    signs = []; po = G["poi"]; k = po.sindex.query(foot.buffer(5), predicate="intersects")
    for i in k:
        pt = po.geometry[i]; t = po.tags[i]
        if not foot.contains(pt) and min((g.distance(pt) for g in near.geometry.iloc[near.sindex.query(pt.buffer(5))]), default=9) < foot.distance(pt): continue
        cand = []
        for j, w in enumerate(W):
            if not w["ground"] or w["len"] < 2.4: continue
            hit = G["roads"].sindex.query(LineString([w["mid"] + w["n"] * .5, w["mid"] + w["n"] * 15]), predicate="intersects")
            cand.append((LineString([w["o"], w["o"] + w["d"] * w["len"]]).distance(pt) - (4 if len(hit) else 0), j))
        if not cand: continue
        w = W[min(cand)[1]]; signs.append(dict(name=t["name"], kind=t.get("shop") or t.get("amenity") or t.get("office") or t.get("craft") or "shop", num=t.get("addr:housenumber"), n=Z(w["n"]), p=Z([pt.x, pt.y]), up=int(bool(t.get("level") and t["level"] not in ("0", "1")))))
    ob = G["osmb"]; k = ob.sindex.query(foot.centroid, predicate="within"); name = ob.tags[k[0]].get("name") if len(k) else None
    R = lambda v, d=None: None if v is None or (isinstance(v, float) and np.isnan(v)) or v is pd.NA else (d(v) if d else v)
    seed = zlib.crc32(f"{b.gis_id}:{round(b.geometry.centroid.x)}:{round(b.geometry.centroid.y)}".encode())
    rec = dict(id=int(b.fid), seed=seed, name=name, addr=R(b.address), use=R(b.lu_desc), type=R(b.bldg_type), style=b["style"], yr=R(b.yr_built, int), storeys=R(b.storeys, float), levels=int(round(b.levels)), storeysSrc=b.storeys_src, lot=R(b.land_sf, int),
        value=R(b.total_value, int), records=R(b.records, int), units=R(b.res_units, int), wall=b.wall, wallSrc=b.wall_src, wallRec=R(b.ext_fnished), roof=b.roof, roofSrc=b.roof_src, roofRec=R(b.roof_cover), roofRgb=[int(x) for x in (b.rr, b.rg, b.rb)] if not np.isnan(b.rr) else None,
        flat=round(float(b.flat), 2), g=round(hg, 2), top=round(float(b.top), 2), main=int(b.main), src=b.src, c=Z([foot.centroid.x, foot.centroid.y]), face=Z(f), inset=inset, area=round(b.area), axis=Z(main_axis(foot)), cones=caps)
    return dict(a=rec, walls=walls, eaves=eaves, roofs=roofs, porches=porches, signs=signs, ex=extras(b, foot, surf, P, [G['roofs'][f]['surfaces'] for f in near.fid if f in G['roofs']]), foot=Z(np.asarray(foot.exterior.coords)[:-1, :2]))


BARE = {33427}      # the open platform at Roxbury Crossing, which rails.py draws from the same laser points


def tile(ij):
    if not G: load()
    i, j = ij; x0, y0 = i * 250, j * 250; B = G["b"]; c = B.geometry.centroid; m = (c.x >= x0) & (c.x < x0 + 250) & (c.y >= y0) & (c.y < y0 + 250); out, bad = [], []
    P, A = cloud(x0 - 60, y0 - 60, x0 + 310, y0 + 310); P = P[A[:, 0] == 6]
    for _, b in B[m].iterrows():
        if int(b.fid) in BARE: continue
        k = [q for q in B.sindex.query(b.geometry.buffer(6)) if B.fid.iloc[q] != b.fid]; near = B.iloc[k].reset_index(drop=True)
        try: out.append(one(b, P, near, near.mid.values))
        except Exception as e: bad.append((int(b.fid), repr(e)[:120]))
    p = OUT / f"b_{i}_{j}.json"; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(json.dumps(dict(x0=x0, y0=y0, buildings=out), separators=(",", ":")))
    fit = np.array(G.pop("fit", [0]))
    return ij, len(out), sum(len(o["porches"]) for o in out), sum(any(w["f"] & 4 for w in o["walls"]) for o in out), sum(len(o["signs"]) for o in out), sum(len(o["ex"]) for o in out), p.stat().st_size, float(np.median(fit)), bad


if __name__ == "__main__":
    T = targets(sys.argv[1:])
    with ProcessPoolExecutor(5) as ex:
        for ij, n, po, ba, si, e, s, fit, bad in ex.map(tile, T): print(ij, "buildings", n, "porches", po, "with bays", ba, "signs", si, "roof extras", e, f"{s/1e3:.0f} KB roof fit {fit:.2f} m", "FAILED" if bad else "", bad[:3], flush=True)
