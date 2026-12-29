"""Small things on the sidewalks that the records place: curb ramps with their raised-dot panels (City), bus shelters, café seating, picnic tables, drinking fountains,
book boxes, information boards and bike repair stands (OpenStreetMap), and the openings in the sidewalk around street trees (trees from the City).
Recorded: that they are there and where. Estimated: which way they face, how they look, and the size of the opening around a tree.
usage: extras.py   writes x_i_j.json next to the other tile parts; run tiles.py afterward"""
import collections, json
import geopandas as gpd, numpy as np, shapely
from shapely.geometry import Point, box
from shapely.ops import unary_union
from geo import *
from area import TILES, grid
from terrain import Dem
from ground import DOWN, UP


def main():
    T = [t for t, d in grid().items() if d]; full = unary_union([box(i * 250, j * 250, i * 250 + 250, j * 250 + 250) for i, j in T]); shapely.prepare(full); dem = Dem(); out = collections.defaultdict(lambda: collections.defaultdict(list)); n = collections.Counter()
    road = polys(unary_union(esri(RAW / "city/cad_roads.json", ["TYPE"]).geometry.values)); road = polys(road.buffer(.06, join_style=2).buffer(-.06, join_style=2)); shapely.prepare(road); ring = [r for p in getattr(road, "geoms", [road]) for r in (p.exterior, *p.interiors)]; RT = shapely.STRtree(ring)
    house = gpd.read_parquet(WORK / "footprints.parquet").geometry.values; HT = shapely.STRtree(house); walk = gpd.read_parquet(WORK / "groundplan.parquet"); walk = walk[walk.layer == "Sidewalk"].geometry.values; WT = shapely.STRtree(walk)
    z = lambda x, y: float(dem(np.array([x]), np.array([y]))[0])
    def add(k, x, y, *v): out[int(x // 250), int(y // 250)][k].append([round(float(q), 2) if isinstance(q, (int, float, np.floating)) else q for q in (x, y, *v)]); n[k] += 1
    def edge(x, y):      # the nearest road edge: the point on it and the direction away from the road
        p = Point(x, y); g = ring[RT.nearest(p)]; t = g.project(p); q = np.array(g.interpolate(t).coords[0]); a, b = (np.array(g.interpolate(v).coords[0]) for v in (max(0, t - .5), min(g.length, t + .5))); u = (b - a) / (np.hypot(*(b - a)) + 1e-9); m = np.array([-u[1], u[0]]); return q, m if not road.contains(Point(q + m * .25)) else -m
    free = lambda x, y, r: not len(HT.query(Point(x, y).buffer(r), predicate="intersects"))
    for g in esri(RAW / "city/ramps.json", ["ramp_id"]).geometry:
        if not full.contains(g): continue
        q, m = edge(g.x, g.y)
        if np.hypot(g.x - q[0], g.y - q[1]) > 3: continue
        h = lambda d: UP - (UP - DOWN - .015) * min(1, max(0, 1 - d / 1.5)); a, b = q + m * .22, q + m * .82; add("ramp", q[0], q[1], z(*a) + h(.22), z(*b) + h(.82), m[0], m[1])
    # Trees that stand in the sidewalk itself.
    for i, j in T:
        for t in json.loads((TILES / f"p_{i}_{j}.json").read_text())["trees"]:
            x, y = t[0], t[1]; p = Point(x, y)
            if road.distance(p) > 2.4 or road.contains(p) or not len(WT.query(p, predicate="within")): continue
            q, m = edge(x, y); d = float(np.hypot(x - q[0], y - q[1]))
            if d < .35: continue
            add("pit", x, y, z(x, y) + UP, m[0], m[1])
    # A shelter stands behind its stop, seen from the street.
    o = osm(); pt = [(g if g.geom_type == "Point" else g.centroid, t) for g, t in zip(o.geometry, o.tags)]; stops = np.array([s[:3] for i, j in T for s in json.loads((TILES / f"p_{i}_{j}.json").read_text())["stops"]], float)
    for g, t in pt:
        if not full.contains(g): continue
        x, y = g.x, g.y; q, m = edge(x, y); away = np.hypot(x - q[0], y - q[1])
        if t.get("highway") == "bus_stop" and t.get("shelter") == "yes":
            d = np.hypot(*(stops[:, :2] - [x, y]).T); k = int(d.argmin()); c = stops[k, :2] if d[k] < 25 else np.array([x, y]); q, m = edge(*c); s = np.array([-m[1], m[0]])
            for along in (3.2, -3.2, 5, -5, 0):
                w = q + s * along + m * 1.75
                if free(*w, 1.0) and not road.contains(Point(w)): add("shelter", *w, z(*w) + UP, m[0], m[1]); break
        elif t.get("leisure") == "picnic_table": add("table", x, y, z(x, y), m[0], m[1])
        elif t.get("amenity") == "drinking_water": add("tap", x, y, z(x, y), m[0], m[1])
        elif t.get("amenity") == "public_bookcase": add("books", x, y, z(x, y), m[0], m[1])
        elif t.get("amenity") == "bicycle_repair_station": add("fix", x, y, z(x, y), m[0], m[1])
        elif t.get("tourism") == "information" and t.get("information") in ("board", "map", "guidepost"): add("board", x, y, z(x, y), m[0], m[1])
        elif t.get("outdoor_seating") in ("yes", "sidewalk", "patio", "terrace", "street"):      # tables on the sidewalk in front of the building
            for along in np.arange(-6, 6.1, 2.1):
                s = np.array([-m[1], m[0]]); w = q + s * along + m * 2.6
                for r in np.arange(1.6, 6, .3):
                    v = q + s * along + m * r
                    if not free(*v, .25): w = q + s * along + m * (r - .95); break
                if free(*w, .55) and not road.contains(Point(w)) and road.distance(Point(w)) > .9 and road.distance(Point(w)) < 5: add("cafe", *w, z(*w) + UP, m[0], m[1])
    # Mapped points can lie a step off. Anything that would stand in the roadway moves to the nearest sidewalk.
    for i, j in T:
        p = json.loads((TILES / f"p_{i}_{j}.json").read_text()); moved = {}
        for k in ("bin", "post", "bench", "bike", "hydrant"):
            for v in p.get(k, []):
                if road.contains(Point(v[0], v[1])) or road.distance(Point(v[0], v[1])) < .3:
                    q, m = edge(v[0], v[1])
                    if np.hypot(v[0] - q[0], v[1] - q[1]) < 5: v[0], v[1] = (round(float(c), 2) for c in q + m * .62); moved[k] = p[k]; n["moved " + k] += 1
        if moved: out[i, j]["move"] = moved
    for i, j in T: (TILES / f"x_{i}_{j}.json").write_text(json.dumps(out[i, j], separators=(",", ":")))
    print(dict(n))


if __name__ == "__main__": main()
