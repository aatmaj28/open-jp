"""Which routes serve the area, where they run and where they stop, for the live layer.

Read from the MBTA's published schedule files: a route belongs here when one of its trips stops inside the area. Nothing is listed by hand.
Trains are laid on the tracks OpenStreetMap has. Which of the three commuter tracks a train uses is not published, so that is estimated: it keeps to the right.
A bus keeps to the lane right of the middle of the road, worked out from the city's road outlines. Heights come from the 2021 lidar.
Writes public/data/transit.json. Coordinates are whole centimetres, each one the step from the one before. usage: transit.py"""
import collections, csv, io, json, zipfile
import numpy as np, shapely
from scipy.ndimage import gaussian_filter1d, median_filter
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from geo import *
from area import SITE, grid
from terrain import Dem

Z = zipfile.ZipFile(RAW / "transit/gtfs.zip"); T = lambda f: csv.DictReader(io.TextIOWrapper(Z.open(f), "utf-8-sig")); STEP = 3.0
KIND = {"Orange": "orange", "Green-D": "greenD", "Green-E": "green"}


def normal(q):
    d = np.gradient(q, axis=0); d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9; return d, np.c_[d[:, 1], -d[:, 0]]      # along, and to the right


def slide(q, off, n):
    """Move a line sideways and leave no kinks in it."""
    r = q + n * off[:, None]; return np.c_[gaussian_filter1d(r[:, 0], 1.5, mode="nearest"), gaussian_filter1d(r[:, 1], 1.5, mode="nearest")] if len(r) > 6 else r


def crossings(q, n, lines, tree, reach):
    """How far to the right of each point the lines cross, with the line each crossing belongs to."""
    out = []
    for p, m in zip(q, n):
        ray = LineString([p - m * reach, p + m * reach]); row = []
        for k in tree.query(ray, predicate="intersects"):
            x = lines[k].intersection(ray); row += [(float((np.array([g.x, g.y]) - p) @ m), k) for g in getattr(x, "geoms", [x]) if g.geom_type == "Point"]
        out.append(row)
    return out


def fill(v):
    ok = np.isfinite(v); return np.interp(np.arange(len(v)), np.nonzero(ok)[0], v[ok]) if ok.any() else np.zeros(len(v))


def main():
    dem = Dem(); full = unary_union([box(i * 250, j * 250, i * 250 + 250, j * 250 + 250) for (i, j), d in grid().items()]); wide = full.buffer(60); shapely.prepare(full)
    S = {r["stop_id"]: (r, *ll(float(r["stop_lon"]), float(r["stop_lat"]))) for r in T("stops.txt") if r["stop_lat"]}; inside = {k for k, (r, x, y) in S.items() if full.contains(Point(x, y))}
    pat = {p["representative_trip_id"]: p for p in T("route_patterns.txt")}; trips = {}; shapes = collections.defaultdict(set)
    for t in T("trips.txt"):
        if t["trip_id"] in pat: trips[t["trip_id"]] = t
        shapes[t["route_id"], t["direction_id"]].add(t["shape_id"])
    use = collections.defaultdict(set); serve = collections.defaultdict(set)
    for r in T("stop_times.txt"):
        if r["stop_id"] in inside and r["trip_id"] in trips: t = trips[r["trip_id"]]; use[t["route_id"]].add(r["stop_id"]); serve[r["stop_id"]].add(t["route_id"])
    want = {s for (r, d), l in shapes.items() if r in use for s in l}; pts = collections.defaultdict(list)
    for r in T("shapes.txt"):
        if r["shape_id"] in want: pts[r["shape_id"]].append((int(r["shape_pt_sequence"]), float(r["shape_pt_lon"]), float(r["shape_pt_lat"])))
    # Tracks and roads to lay the routes on.
    o = osm(); rl = [(t, g) for t, g in zip(o.tags, o.geometry) if t.get("railway") in ("rail", "subway", "light_rail") and g.geom_type == "LineString"]
    kind = lambda t: {"rail": "railN" if t.get("name") == "Needham Branch" else "rail", "subway": "orange" if t.get("name") == "Orange Line" else "x", "light_rail": "greenD" if "(D)" in t.get("name", "") else "green" if t.get("name") else "x"}[t["railway"]]
    TR = [g for _, g in rl]; TK = np.array([kind(t) for t, _ in rl]); TT = shapely.STRtree(TR); J = json.loads((SITE / "rails.json").read_text()); hz = {}
    for k in ("orange", "rail", "green"):
        c = [np.c_[shapely.get_coordinates(LineString(t["p"]).segmentize(2), include_z=True), np.full(len(shapely.get_coordinates(LineString(t["p"]).segmentize(2))), t["u"])] for t in J["tracks"] if t["k"] == k]; c = np.concatenate(c); hz[k] = (cKDTree(c[:, :2]), c)
    roads = polys(unary_union(esri(RAW / "city/cad_roads.json", ["TYPE"]).geometry.values)); edge = [LineString(r.coords) for p in getattr(roads, "geoms", [roads]) for r in (p.exterior, *p.interiors)]; ET = shapely.STRtree(edge); shapely.prepare(roads)
    one = [(t, g) for t, g in zip(o.tags, o.geometry) if "highway" in t and g.geom_type == "LineString" and t.get("oneway") == "yes" and t["highway"] not in ("footway", "path", "cycleway", "steps")]; OW = shapely.STRtree([g for _, g in one])
    decks = [(polys(unary_union([Polygon(r) for r in d["p"]])), d) for d in J["decks"]]

    def heading(g, p):
        s = g.project(Point(p)); a, b = g.interpolate(max(0, s - 2)), g.interpolate(min(g.length, s + 2)); v = np.array([b.x - a.x, b.y - a.y]); return v / (np.linalg.norm(v) + 1e-9)

    def rail(q, route):
        d, n = normal(q); X = crossings(q, n, TR, TT, 22); k = KIND.get(route, "rail"); off = np.full(len(q), np.nan)
        for i, row in enumerate(X):
            c = [(v, TK[e]) for v, e in row if (heading(TR[e], q[i] + n[i] * v) @ d[i] > .8 if k != "rail" else abs(heading(TR[e], q[i] + n[i] * v) @ d[i]) > .985)]
            if k != "rail": c = [v for v, e in c if e == k]; off[i] = min(c, key=abs) if c else np.nan; continue
            a = [v for v, e in c if e == "railN"] if route == "CR-Needham" else []; a = a or [v for v, e in c if e == "rail"]
            if a: off[i] = max(a)
        m = median_filter(fill(off), min(len(q) | 1, 15), mode="nearest")                   # switches do not pull a train from its track
        if k == "rail":
            for i, row in enumerate(X):
                c = [v for v, e in row if TK[e] in ("rail", "railN") and abs(v - m[i]) < 1.6]; m[i] = min(c, key=lambda v: abs(v - m[i])) if c else m[i]
        else: m = fill(off)
        r = slide(q, m, n); t, c = hz[{"greenD": "green"}.get(k, k)]; e, i = t.query(r); lost = float(np.mean(~np.isfinite(off)))
        return np.c_[r, np.where(e < 6, c[i, 2], dem(r[:, 0], r[:, 1]))], np.where(e < 6, c[i, 3], 0), lost

    def bus(q):
        d, n = normal(q); X = crossings(q, n, edge, ET, 16); off = np.full(len(q), np.nan); isin = shapely.contains_xy(roads, q[:, 0], q[:, 1])
        for i, row in enumerate(X):
            v = sorted(x for x, _ in row); r = [x for x in v if x > 0]; l = [x for x in v if x < 0]
            if not isin[i]:                                                     # the published line runs just outside the road: step into it
                s = min(v, key=abs) if v else None
                if s is None or abs(s) > 5: continue
                k = v.index(s); a, b = (s, v[k + 1]) if s > 0 and k + 1 < len(v) else (v[k - 1], s) if s < 0 and k else (np.nan, np.nan)
            else: a, b = (l[-1] if l else np.nan), (r[0] if r else np.nan)
            W = b - a
            if not 4.5 < W < 26: continue
            p = q[i] + n[i] * (a + b) / 2; own = any(heading(one[k][1], p) @ d[i] > .8 for k in OW.query(Point(p).buffer(5), predicate="intersects"))
            right = min(3.9 if W > 9.6 else 1.9, W / 2 if own else max(W / 2 - 1.5, W * .27)); off[i] = b - right
        m = fill(off); m = gaussian_filter1d(median_filter(m, min(len(q) | 1, 13), mode="nearest"), 4, mode="nearest"); r = slide(q, np.clip(m, -9, 9), n); z = dem(r[:, 0], r[:, 1])
        for poly, k in decks:                                                        # over the railway cut the bus is on the bridge, not on the ground below
            on = shapely.contains_xy(poly, r[:, 0], r[:, 1])
            if on.any(): s = (r[on] - k["a"]) @ np.array(k["u"]); z[on] = k["z"][0] + (k["z"][1] - k["z"][0]) * np.clip((s - k["s"][0]) / (k["s"][1] - k["s"][0]), 0, 1) - .1
        return np.c_[r, gaussian_filter1d(z, .8, mode="nearest") - .06], np.zeros(len(r)), float(np.mean(~np.isfinite(off)))

    out, seen, ids, info = [], {}, {}, []
    for (route, dr), l in sorted(shapes.items()):
        if route not in use: continue
        for s in sorted(l):
            if s not in pts: continue
            a = np.array(sorted(pts[s]))[:, 1:]; L = LineString(np.c_[ll(a[:, 0], a[:, 1])]); X = L.intersection(wide)
            for g in getattr(X, "geoms", [X]):
                if g.geom_type != "LineString" or g.length < 60: continue
                old = next((e for e in seen.get((route, dr), []) if g.hausdorff_distance(e[0]) < 6), None)
                if old is None:
                    n = int(g.length / STEP) + 1; q = shapely.get_coordinates(shapely.line_interpolate_point(g, np.linspace(0, g.length, n))); r = route.startswith(("CR", "Green", "Orange")); P, u, lost = rail(q, route) if r else bus(q)
                    info.append((lost, route, dr, round(g.length))); P = P[np.r_[True, np.linalg.norm(np.diff(P[:, :2], axis=0), axis=1) > .3]] if len(u) == 0 else P
                    keep = np.zeros(len(P), bool); keep[[0, -1]] = True; st = [(0, len(P) - 1)]      # leave out points that a straight line passes within 12 cm of
                    while st:
                        i, k = st.pop()
                        if k - i < 2: continue
                        v = P[k] - P[i]; w = P[i + 1:k] - P[i]; t = np.clip(w @ v / (v @ v + 1e-9), 0, 1); e = np.linalg.norm(w - t[:, None] * v, axis=1); b = int(e.argmax()) + i + 1
                        if e.max() > .12 or np.ptp(u[i:k + 1]) > 0: keep[b if e.max() > .12 else (i + k) // 2] = True; b = b if e.max() > .12 else (i + k) // 2; st += [(i, b), (b, k)]
                    c = np.round(P[keep] * 100).astype(int); ends_ = [int(Point(g.coords[k]).distance(Point(L.coords[k])) < 1) for k in (0, -1)]; old = (g, len(out)); seen.setdefault((route, dr), []).append(old); out.append(dict(r=route, d=int(dr), p=np.diff(c, axis=0, prepend=np.zeros((1, 3), int)).ravel().tolist(), u=[int(v) for v in u[keep]] if u.any() else 0, e=ends_))
                if old[1] not in ids.setdefault(s, []): ids[s].append(old[1])
    # Stops: platforms and stop signs. A station answers for all of its platforms.
    place, parent = {}, {}
    for k in serve:
        r, x, y = S[k]; p = r["parent_station"]
        if p and p in S: parent[k] = p
        q, px, py = S[p] if p and p in S else S[k]; e = place.setdefault(p or k, dict(id=p or k, n=q["stop_name"], x=round(float(px), 1), y=round(float(py), 1), r=set(), t=0 if p else 1, a=q["wheelchair_boarding"] == "1", k=[])); e["r"] |= serve[k]; e["k"].append([round(float(x), 1), round(float(y), 1)])
    R_ = {}
    ends = {(r["route_id"], r["direction_id"]): r["direction_destination"] for r in T("directions.txt")}
    for r in sorted((r for r in T("routes.txt") if r["route_id"] in use), key=lambda r: int(r["route_sort_order"])): R_[r["route_id"]] = dict(n=r["route_short_name"] or r["route_long_name"], l=r["route_long_name"], t=int(r["route_type"]), c=r["route_color"], d=[ends.get((r["route_id"], k), "") for k in "01"])
    order = {k: i for i, k in enumerate(R_)}; feed = next(iter(T("feed_info.txt")))
    for e in place.values(): e["r"] = sorted(e["r"], key=lambda r: order.get(r, 999)); e["k"] = e["k"] if e["t"] == 0 else 0
    # Longitude and latitude to metres on the map, as a small polynomial, so that the page can place what the live feeds report.
    lo0, la0 = -71.11, 42.31; gx, gy = np.meshgrid(np.linspace(-.05, .05, 40), np.linspace(-.05, .05, 40)); gx, gy = gx.ravel(), gy.ravel(); A = np.c_[np.ones(len(gx)), gx, gy, gx * gx, gx * gy, gy * gy]; XY = np.c_[ll(gx + lo0, gy + la0)]; C = np.linalg.lstsq(A, XY, rcond=None)[0]; print("largest error of the position formula", np.abs(A @ C - XY).max().round(4), "m")
    (SITE / "transit.json").write_text(json.dumps(dict(ll=[lo0, la0, *[round(float(v), 5) for v in C.T.ravel()]], feed=feed["feed_version"], start=feed["feed_start_date"], routes=R_, paths=out, shapes=ids, stops=sorted(place.values(), key=lambda e: e["id"]), child=parent), separators=(",", ":"), ensure_ascii=False))
    print(len(R_), "routes,", len(out), "paths,", len(ids), "shapes,", len(place), "stops,", round((SITE / "transit.json").stat().st_size / 1e3), "KB,", sum(len(p["p"]) // 3 for p in out), "points"); info.sort(reverse=True); print("least sure of the lane:", [(f"{a:.0%}", b, c, d) for a, b, c, d in info[:12]])


if __name__ == "__main__": main()
