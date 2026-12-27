"""Turn rebuilt roofs into building shells the browser can dress with windows, porches and trim.

What is recorded: footprint, wall planes, roof planes, chimneys and rooftop equipment (lidar), porch and bay outlines.
What is interpreted: whether a front projection is an open porch or a bay. usage: shells.py hero | i j ..."""
import json, pickle, sys, zlib
from concurrent.futures import ProcessPoolExecutor
import geopandas as gpd, numpy as np, pandas as pd, shapely
from scipy import ndimage
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from geo import *
from ground import HERO, OUT
from terrain import Dem
from viz import cloud
G = {}
Z = lambda a: np.round(np.asarray(a, float), 3).tolist()


def load():
    G["b"] = gpd.read_parquet(WORK / "buildings.parquet"); G["roofs"] = pickle.load(open(WORK / "roofs.pkl", "rb")); G["dem"] = Dem()
    o = osm(); poi = o[(o.kind == "node") & o.tags.map(lambda t: "name" in t and any(k in t for k in ("shop", "amenity", "office", "craft", "healthcare")) and t.get("amenity") not in ("bicycle_rental", "car_sharing", "charging_station", "parking", "public_bookcase"))]
    G["poi"] = poi.reset_index(drop=True); G["osmb"] = o[o.tags.map(lambda t: "building" in t and "name" in t) & (o.geom_type != "Point")].reset_index(drop=True)
    G["roads"] = esri(RAW / "city/cad_roads.json", ["TYPE"])


def newell(r):
    n = np.zeros(3); q = r - r[0]
    for i in range(1, len(q) - 1): n += np.cross(q[i], q[i + 1])
    return n


def walls_of(surf, foot):
    """Coplanar wall pieces joined into whole facades: [origin, along, outward, polygon in (u, z)]."""
    # Measured from the building's own centre: far from it, a tiny difference in angle would move a wall by metres.
    planes = []; c0 = np.array([foot.centroid.x, foot.centroid.y])
    for k, rings in surf:
        if k != "WallSurface": continue
        rings = [np.asarray(h) - (*c0, 0) for h in rings]; r = rings[0]; n = newell(r); a = np.linalg.norm(n) / 2
        if a < .03: continue
        n = n[:2] / (np.linalg.norm(n[:2]) + 1e-9); off = float(np.median(r[:, :2] @ n)); d = np.array([-n[1], n[0]])
        poly = Polygon(np.c_[r[:, :2] @ d, r[:, 2]], [np.c_[h[:, :2] @ d, h[:, 2]] for h in rings[1:]])
        poly = shapely.make_valid(poly)
        for p in planes:
            if p[0] @ n > .9994 and np.abs(r[:, :2] @ p[0] - p[1]).max() < .08: p[3].append(shapely.make_valid(Polygon(np.c_[r[:, :2] @ p[2], r[:, 2]], [np.c_[h[:, :2] @ p[2], h[:, 2]] for h in rings[1:]]))); break
        else: planes.append([n, off, d, [poly]])
    out = []
    for n, off, d, ps in planes:
        g = polys(unary_union([p.buffer(.02, join_style=2) for p in ps]).buffer(-.02, join_style=2))
        for p in getattr(g, "geoms", [g]):
            if p.is_empty or p.area < .08: continue
            p = p.simplify(.03); u0 = p.bounds[0]; out.append(dict(o=c0 + n * off + d * u0, d=d, n=n, g=shapely.affinity.translate(p, -u0, 0)))
    return out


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
            if brk is not None: v1 = (q @ n).max(); d = np.array([-n[1], n[0]]); p = polys(p.intersection(Polygon([d * a + n * v for a, v in ((-1e4, v1 - brk - .3), (1e4, v1 - brk - .3), (1e4, v1 + 1), (-1e4, v1 + 1))])))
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


def roof_at(surf, x, y):
    """Highest roof plane over a point."""
    best = None; pt = Point(x, y)
    for k, r in surf:
        if k != "RoofSurface": continue
        q = r[0]
        if not Polygon(q[:, :2]).buffer(.05).contains(pt): continue
        n = newell(q)
        if abs(n[2]) < 1e-6: continue
        z = q[0, 2] - (n[0] * (x - q[0, 0]) + n[1] * (y - q[0, 1])) / n[2]; best = z if best is None else max(best, z)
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
        # Points at the height of a taller roof right beside them belong to that roof's edge, not to a box on this one.
        spot = Polygon([(a[0], a[1]), (bb[0], a[1]), (bb[0], bb[1]), (a[0], bb[1])]).buffer(.75)
        if any(k == "RoofSurface" and abs(r[0][:, 2].max() - base - hh) < .9 and r[0][:, 2].max() > base + .4 and Polygon(r[0][:, :2]).buffer(.01).intersects(spot) for S in (surf, *beside) for k, r in S): continue
        pitched = b.flat < .5
        if pitched and d.max() < 1.9 and .6 < hh < 4.5: out.append(["chimney", *Z(c), round(base - .8, 2), round(base + hh, 2), *Z(np.clip(d, .55, 1.3))])
        elif not pitched and d.max() < 9 and .5 < hh < 4.5: out.append(["chimney" if d.max() < 1.3 and hh > .9 and b.yr_built < 1945 else "unit", *Z(c), round(base - .1, 2), round(base + hh, 2), *Z(d)])
    return out[:14]


def one(b, P, near, near_top):
    surf = G["roofs"][b.fid]["surfaces"]; foot = b.geometry if b.geometry.geom_type == "Polygon" else max(b.geometry.geoms, key=lambda q: q.area); dem = G["dem"]
    W = walls_of(surf, foot); f = np.array([b.fx, b.fy]); wood = b.wall in ("clapboard", "shingle", "stucco"); pitched = b.flat < .55
    inset = 0 if b["style"] in ("shed",) and b.area < 12 else (.32 if pitched else .3 if b["style"] in ("decker",) or (wood and b.height > 6) else 0)
    if inset and foot.buffer(-inset * 2.2, join_style=2).geom_type != "Polygon": inset = 0
    hg = float(b.gmin); line = foot.boundary; shapely.prepare(line)
    for w in W:
        u0, z0, u1, z1 = w["g"].bounds; mid = w["o"] + w["d"] * (u1 / 2); w["mid"] = mid; w["len"] = u1
        w["ext"] = bool(line.distance(Point(mid)) < .12); w["ground"] = z0 < hg + 1.2 and w["ext"]
        if not foot.buffer(.02).contains(Point(mid - w["n"] * .15)) and foot.contains(Point(mid + w["n"] * .15)): w["n"] = -w["n"]
    proj = projections(b, foot, surf) if b.main and len(W) > 3 else []
    porches = []
    for p in proj:
        if p["kind"] == "bay":
            for w in W:
                if w["ext"] and p["g"].buffer(.12).contains(Point(w["mid"])): w["bay"] = 1
            continue
        Q = p["g"]; pts = np.asarray(p["inner"].coords)[:, :2]; segs = [(pts[i], pts[i + 1]) for i in range(len(pts) - 1) if np.linalg.norm(pts[i + 1] - pts[i]) > .2]
        if not segs: continue
        a, z = max(segs, key=lambda q: abs((q[1] - q[0]) / np.linalg.norm(q[1] - q[0]) @ np.array([-p["n"][1], p["n"][0]])) * np.linalg.norm(q[1] - q[0])); m = (a + z) / 2 + p["n"] * .25
        zr = roof_at(surf, *m); zb = roof_at(surf, *((a + z) / 2 - p["n"] * .4))
        if zr is None: continue
        levels = 1 if p["how"] == "low" or zr - hg < 5.2 else int(round((zr - hg - .9) / 2.95))
        ring = np.asarray(Q.simplify(.05).exterior.coords)[:-1, :2]; outer = []
        for i in range(len(ring)):
            e0, e1 = ring[i], ring[(i + 1) % len(ring)]; mm = (e0 + e1) / 2; outer.append(int(line.distance(Point(mm)) < .15 and np.linalg.norm(e1 - e0) > .3))
        # Take the solid walls off the porch outline, leaving the beam under its roof.
        for w in W:
            if not w["ext"]: continue
            if Q.buffer(.15).contains(Point(w["mid"])) or (w["g"].bounds[2] > .3 and Q.buffer(.1).intersects(Point(w["mid"]))):
                q = ring @ w["d"] - w["o"] @ w["d"]; on = np.abs((ring - w["o"]) @ w["n"]) < .2
                if on.sum() < 2: continue
                s0, s1 = q[on].min(), q[on].max(); e = roof_at(surf, *(w["o"] + w["d"] * (s0 + s1) / 2 - w["n"] * .1)) or zr
                w["g"] = polys(w["g"].difference(box(s0 - .02, -99, s1 + .02, e - .38))); w["beam"] = 1; w["ground"] = False
        for e0, e1 in segs:
            l = np.linalg.norm(e1 - e0); t = (e1 - e0) / l; n = np.array([t[1], -t[0]]); mm = (e0 + e1) / 2
            if not Q.buffer(.02).contains(Point(mm + n * .2)): n = -n
            dd = np.array([-n[1], n[0]]); W.append(dict(o=e0 if (e1 - e0) @ dd > 0 else e1, d=dd, n=n, g=Polygon([(0, hg), (l, hg), (l, zr - .02), (0, zr - .02)]), mid=mm, len=l, ext=False, ground=True, back=1))
        porches.append(dict(ring=Z(ring), outer=outer, levels=levels, top=round(float(zr), 2), n=Z(p["n"]), how=p["how"], side=p["side"], z=round(float(dem([m[0]], [m[1]])[0]), 2)))
    # Neighbouring walls that share an end point meet at a new corner after the inset.
    if inset:
        E = [(k, s, w["o"] + w["d"] * (w["len"] if s else 0)) for k, w in enumerate(W) for s in (0, 1)]; C = np.array([e[2] for e in E])
        from scipy.spatial import cKDTree
        near_e = cKDTree(C).query_ball_point(C, .12)
        for w in W: w["new"] = [None, None]
        for (k, s, c), nb in zip(E, near_e):
            w = W[k]; e = inset if w["ext"] else 0; o = w["o"] - w["n"] * e
            best = min((q for q in nb if E[q][0] != k and abs(W[E[q][0]]["d"] @ w["d"]) < .985), key=lambda q: (not W[E[q][0]]["ext"], abs(W[E[q][0]]["d"] @ w["d"])), default=None)
            if best is None: continue
            v = W[E[best][0]]; oo = v["o"] - v["n"] * (inset if v["ext"] else 0); A = np.array([w["d"], -v["d"]]).T
            t = np.linalg.solve(A, oo - o)[0]; ref = w["len"] if s else 0
            if abs(t - ref) < 1.2: w["new"][s] = t
    walls = []
    for w in W:
        gs = w["g"]; own_ext = w["ext"]
        for g in getattr(gs, "geoms", [gs]):
            if g.is_empty or g.area < .06 or w["len"] < .05: continue
            rings = [np.asarray(r.coords)[:-1] for r in (g.exterior, *g.interiors)]
            top_edge = rings[0].copy()
            if inset and "new" in w:
                for r in rings:
                    for s, ref in ((0, 0.), (1, w["len"])):
                        if w["new"][s] is not None: r[np.abs(r[:, 0] - ref) < .08, 0] = w["new"][s]
            if w["ground"]:
                u = np.linspace(-.5, .5, max(3, int(w["len"] / 1.2) + 2)) * w["len"]; gg = np.array([dem(*(w["mid"] + w["n"] * a + w["d"] * u[:, None]).T) for a in (.2, .5)]); foot0 = rings[0][:, 1].min(); rings[0][rings[0][:, 1] < max(hg, foot0) + .5, 1] = min(hg, foot0, gg.min()) - .5; gz = float(np.median(gg)); lowg = float(gg.min())
            else: gz = lowg = float(rings[0][:, 1].min())
            block = -99.
            if w["ext"] and len(near):
                for t in (.2, .5, .8):
                    q = Point(w["o"] + w["d"] * w["len"] * t + w["n"] * 1.3); h = [near_top[i] for i in near.sindex.query(q, predicate="within")]; block = max([block, *h])
            front = float(w["n"] @ f)
            flags = (1 if w["ext"] else 0) | (2 if w["ground"] else 0) | (4 if w.get("bay") else 0) | (8 if w.get("beam") else 0) | (16 if w.get("back") else 0) | (32 if front > .8 else 0) | (64 if front < -.8 else 0)
            q = w["mid"] + w["n"] * 2; road = G["roads"].sindex.query(LineString([w["mid"] + w["n"] * .5, w["mid"] + w["n"] * 15]), predicate="intersects"); flags |= 128 if len(road) and (w["ext"] or w.get("back")) else 0
            walls.append(dict(o=Z(w["o"] - w["n"] * (inset if own_ext else 0)), d=Z(w["d"]), n=Z(w["n"]), r=[Z(r) for r in rings], t=Z(top_edge) if inset and own_ext else 0, f=flags, g=round(gz, 2), lg=round(lowg, 2), b=round(float(block), 1), q=Z(w["o"]) if inset and own_ext else 0))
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
        flat=round(float(b.flat), 2), g=round(hg, 2), top=round(float(b.top), 2), main=int(b.main), src=b.src, c=Z([foot.centroid.x, foot.centroid.y]), face=Z(f), inset=inset, area=round(b.area), axis=Z(main_axis(foot)))
    return dict(a=rec, walls=walls, roofs=roofs, porches=porches, signs=signs, ex=extras(b, foot, surf, P, [G['roofs'][f]['surfaces'] for f in near.fid if f in G['roofs']]), foot=Z(np.asarray(foot.exterior.coords)[:-1, :2]))


def tile(ij):
    if not G: load()
    i, j = ij; x0, y0 = i * 250, j * 250; B = G["b"]; c = B.geometry.centroid; m = (c.x >= x0) & (c.x < x0 + 250) & (c.y >= y0) & (c.y < y0 + 250); out, bad = [], []
    P, A = cloud(x0 - 60, y0 - 60, x0 + 310, y0 + 310); P = P[A[:, 0] == 6]
    for _, b in B[m].iterrows():
        k = [q for q in B.sindex.query(b.geometry.buffer(6)) if B.fid.iloc[q] != b.fid]; near = B.iloc[k].reset_index(drop=True)
        try: out.append(one(b, P, near, near.mid.values))
        except Exception as e: bad.append((int(b.fid), repr(e)[:120]))
    p = OUT / f"b_{i}_{j}.json"; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(json.dumps(dict(x0=x0, y0=y0, buildings=out), separators=(",", ":")))
    fit = np.array(G.pop("fit", [0]))
    return ij, len(out), sum(len(o["porches"]) for o in out), sum(any(w["f"] & 4 for w in o["walls"]) for o in out), sum(len(o["signs"]) for o in out), sum(len(o["ex"]) for o in out), p.stat().st_size, float(np.median(fit)), bad


if __name__ == "__main__":
    a = sys.argv[1:]; T = HERO if a in ([], ["hero"]) else [(int(a[k]), int(a[k + 1])) for k in range(0, len(a), 2)]
    with ProcessPoolExecutor(5) as ex:
        for ij, n, po, ba, si, e, s, fit, bad in ex.map(tile, T): print(ij, "buildings", n, "porches", po, "with bays", ba, "signs", si, "roof extras", e, f"{s/1e3:.0f} KB roof fit {fit:.2f} m", "FAILED" if bad else "", bad[:3], flush=True)
