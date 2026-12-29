"""The plain map: what the round map in the corner, the full map and the run around Jamaica Pond are drawn from.

Recorded: street and path lines with their names, parks, water, rails (OpenStreetMap), and the places of the Bluebikes docks.
The run around the pond is the shortest closed way along the recorded paths that goes once around the water, measured along those lines.
usage: map.py   writes public/data/map.json.gz and public/data/pond.json"""
import collections, gzip, heapq, json, math
import numpy as np, shapely
from shapely.ops import unary_union
from geo import *
from area import SITE, grid
from terrain import Dem

BOX = shapely.box(-2300, -3250, 2450, 3050)
ROAD = {"motorway": 0, "trunk": 0, "primary": 0, "secondary": 0, "tertiary": 1, "unclassified": 2, "residential": 2, "living_street": 2, "motorway_link": 1, "trunk_link": 1, "primary_link": 1, "secondary_link": 1, "tertiary_link": 1, "service": 3, "pedestrian": 4, "footway": 4, "path": 4, "steps": 4, "track": 4, "cycleway": 5}


def line(g):
    """Points in decimetres, each as the step from the one before."""
    p = np.rint(shapely.get_coordinates(g) * 10).astype(int); return np.vstack([p[:1], np.diff(p, axis=0)]).ravel().tolist()


def rings(g, tol):
    g = shapely.simplify(shapely.make_valid(g).intersection(BOX), tol); out = []
    for q in shapely.get_parts(g) if g.geom_type != "Polygon" else [g]:
        if q.geom_type == "Polygon" and q.area > 60: out.append([line(q.exterior)] + [line(r) for r in q.interiors if shapely.Polygon(r).area > 200])
    return out


def loop(o, pond):
    """The shortest way around: a search in which every step also counts how often it has crossed a line from the middle of the pond to its shore."""
    near = pond.buffer(75); c = pond.representative_point(); far = shapely.LineString([c, (c.x - 3000, c.y)]); E = collections.defaultdict(list); xy = {}
    for g, t in zip(o.geometry, o.tags):
        if t.get("highway") not in ("footway", "path", "cycleway", "pedestrian") or g.geom_type != "LineString" or t.get("footway") in ("sidewalk", "crossing") or not near.intersects(g): continue
        P = shapely.get_coordinates(g)
        for a, b in zip(P[:-1], P[1:]):
            A, B = tuple(np.round(a, 2)), tuple(np.round(b, 2)); xy[A] = a; xy[B] = b; s = shapely.LineString([a, b]); k = (1 if b[1] > a[1] else -1) if s.intersects(far) else 0; L = s.length; E[A].append((B, L, k)); E[B].append((A, L, -k))
    best = (1e9, None)
    for A in {A for A in E for B, L, k in E[A] if k}:
        D = {(A, 0): 0}; back = {}; Q = [(0, A, 0)]
        while Q:
            d, n, w = heapq.heappop(Q)
            if d > D.get((n, w), 1e9) or d >= best[0]: continue
            if n == A and w == -1: break
            for m, L, k in E[n]:
                v = w + k
                if abs(v) > 1: continue
                if d + L < D.get((m, v), 1e9): D[(m, v)] = d + L; back[(m, v)] = (n, w); heapq.heappush(Q, (d + L, m, v))
        for w in (-1, 1):
            if D.get((A, w), 1e9) < best[0]:
                p, s = [], (A, w)
                while s != (A, 0): p.append(xy[s[0]]); s = back[s]
                p.append(xy[A]); best = (D[(A, w)], np.array(p))
    return best


def main():
    o = osm(); o = o[o.geometry.intersects(BOX)]; names, ix = [], {}
    def name(n):
        if not n: return -1
        if n not in ix: ix[n] = len(names); names.append(n)
        return ix[n]
    by = collections.defaultdict(list)
    for g, t in zip(o.geometry, o.tags):
        k = ROAD.get(t.get("highway"))
        if k is None or g.geom_type != "LineString" or t.get("tunnel") == "yes" and k > 2 or t.get("footway") in ("sidewalk", "crossing") or t.get("service") in ("parking_aisle", "driveway") or t.get("access") == "private" and k == 3: continue
        by[(k, name(t.get("name") if k != 3 or t.get("name") else ""))].append(g)
    roads = []
    for (k, n), l in sorted(by.items(), key=lambda q: -q[0][0]):
        m = shapely.line_merge(unary_union(l).intersection(BOX))
        for g in shapely.get_parts(m):
            if g.geom_type == "LineString" and g.length > (12 if k > 2 else 4): roads.append([k, n, line(shapely.simplify(g, .7 if k < 3 else 1.1))])
    rail = []
    for kind, test in ((0, lambda t: t.get("railway") == "subway"), (1, lambda t: t.get("railway") in ("light_rail", "tram")), (2, lambda t: t.get("railway") == "rail" and not t.get("service"))):
        l = [g for g, t in zip(o.geometry, o.tags) if test(t) and g.geom_type == "LineString" and not t.get("service")]
        for g in shapely.get_parts(shapely.line_merge(unary_union(l).intersection(BOX))):
            if g.geom_type == "LineString" and g.length > 40: rail.append([kind, line(shapely.simplify(g, 1.2))])
    area = lambda f: [(g, t) for g, t in zip(o.geometry, o.tags) if g.geom_type in ("Polygon", "MultiPolygon") and f(t)]
    wet = area(lambda t: t.get("natural") == "water"); W = unary_union([g for g, _ in wet]); P = area(lambda t: t.get("leisure") in ("park", "garden", "nature_reserve", "pitch", "playground", "recreation_ground") or t.get("landuse") in ("cemetery", "forest", "recreation_ground", "grass", "allotments") or t.get("natural") == "wood"); G = unary_union([shapely.make_valid(g) for g, _ in P]).buffer(1.5).buffer(-1.5).difference(W)
    label = []
    for g, t in [*wet, *area(lambda t: t.get("leisure") in ("park", "garden", "nature_reserve") or t.get("landuse") == "cemetery")]:
        n = t.get("name"); q = g.intersection(BOX)
        if n and q.area > (900 if t.get("natural") == "water" else 6000): p = shapely.polylabel(max(shapely.get_parts(q), key=lambda a: a.area), 5) if hasattr(shapely, "polylabel") else q.representative_point(); label.append([name(n), round(p.x), round(p.y), round(math.sqrt(q.area)), 1 if t.get("natural") == "water" else 0])
    full = unary_union([shapely.box(i * 250, j * 250, i * 250 + 250, j * 250 + 250) for (i, j), d in grid().items() if d]); docks = []
    for s in json.loads((RAW / "transit/bluebikes.json").read_text())["data"]["stations"]:
        x, y = ll(s["lon"], s["lat"])
        if full.contains(shapely.Point(x, y)): docks.append([s["station_id"], s["name"], round(float(x), 1), round(float(y), 1)])
    d = dict(names=names, roads=roads, rail=rail, green=rings(G, 2.2), water=rings(W, 1.2), label=label, docks=docks)
    b = gzip.compress(json.dumps(d, separators=(",", ":")).encode(), 9); (SITE / "map.json.gz").write_bytes(b)
    pond = next(g for g, t in wet if t.get("name") == "Jamaica Pond"); L, Q = loop(o, shapely.Polygon(pond.exterior if pond.geom_type == "Polygon" else max(pond.geoms, key=lambda a: a.area).exterior)); dem = Dem(); Q = np.array(shapely.get_coordinates(shapely.segmentize(shapely.LineString(Q), 6))); z = dem(Q[:, 0], Q[:, 1]) if callable(dem) else np.zeros(len(Q))
    (SITE / "pond.json").write_text(json.dumps(dict(length=round(L, 1), way=[[round(float(x), 2), round(float(y), 2), round(float(h), 2)] for (x, y), h in zip(Q, z)]), separators=(",", ":")))
    print(f"{len(roads)} lines, {len(names)} names, {len(rail)} rails, {len(d['green'])} green, {len(d['water'])} water, {len(docks)} docks, {len(b) / 1024:.0f} KB; around the pond {L:.0f} m = {L / 1609.344:.3f} mi, {len(Q)} points")


if __name__ == "__main__": main()
