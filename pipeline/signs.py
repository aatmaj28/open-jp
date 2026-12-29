"""Street name signs, one way signs, bus stop signs and station signs.

Recorded: the names, which streets meet where and which run one way (City of Boston street file), the posts of street lights and utility poles (City),
bus stops, their routes and station doors (MBTA). Estimated: which corners of a crossing carry a sign, and the exact spot of its post. Boston hangs most of them
from the nearest pole, so a recorded pole at the corner is used first. Brookline's own signs look different and are not drawn.
usage: signs.py   writes public/data/signs.json"""
import collections, csv, io, json, math, zipfile
import geopandas as gpd, numpy as np, shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, box
from shapely.ops import unary_union
from geo import *
from pack import read
from area import SITE, TILES, grid
from terrain import Dem

SKIP = {"A71", "A72", "A74", "A63", "A75"}; REACH = 26


def turn(a, b): return (math.atan2(b[1], b[0]) - math.atan2(a[1], a[0])) % (2 * math.pi)
def meet(p, d, q, e):
    c = d[0] * e[1] - d[1] * e[0]
    if abs(c) < .25: return (p + q) / 2
    t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / c; r = p + d * t; return r if np.hypot(*(r - (p + q) / 2)) < 26 else (p + q) / 2


def main():
    full = unary_union([box(i * 250, j * 250, i * 250 + 250, j * 250 + 250) for (i, j), d in grid().items() if d]); shapely.prepare(full); dem = Dem()
    road = unary_union(polys(unary_union(esri(RAW / "city/cad_roads.json", ["TYPE"]).geometry.values))); shapely.prepare(road); house = gpd.read_parquet(WORK / "footprints.parquet").geometry.values; HT = shapely.STRtree(house)
    clear = lambda x, y, r=.35: not len(HT.query(Point(x, y).buffer(r), predicate="intersects"))
    s = gpd.read_file(RAW / "city/streets_sam.geojson")[["st_name", "st_type", "pre_dir", "suf_dir", "cfcc", "oneway", "geometry"]]; s = s[s.st_name.notna() & ~s.cfcc.isin(SKIP)]; seg = []
    for r in s.itertuples():
        g = shapely.line_merge(ll_geom(r.geometry)); g = max(g.geoms, key=lambda x: x.length) if g.geom_type != "LineString" else g
        if g.length < 1 or not full.buffer(60).intersects(g): continue
        t = lambda v: "" if v is None or v != v else str(v).strip().upper(); seg.append(dict(P=shapely.get_coordinates(g), g=g, n=(" ".join(filter(None, [t(r.pre_dir), t(r.st_name)])), " ".join(filter(None, [t(r.st_type), t(r.suf_dir)]))), one=t(r.oneway) == "FT", big=t(r.cfcc)[:2] in ("A1", "A2", "A3")))
    ends = np.array([q for e in seg for q in (e["P"][0], e["P"][-1])]); T = cKDTree(ends); top = list(range(len(ends)))
    def find(i):
        while top[i] != i: top[i] = top[top[i]]; i = top[i]
        return i
    for a, b in T.query_pairs(1.): top[find(a)] = find(b)
    # The two halves of a divided street make one crossing.
    for a, b in T.query_pairs(24.):
        if seg[a // 2]["n"] == seg[b // 2]["n"] and a // 2 != b // 2 and find(a) != find(b): top[find(a)] = find(b)
    J = collections.defaultdict(list)
    for i in range(len(ends)): J[find(i)].append(i)
    pole = []
    for f in TILES.glob("s_*.json"):
        d = json.loads(f.read_text()); pole += [(p[0], p[1], p[2], 3 if p[5] == 2 else 2) for p in d["lights"] if p[5] != 1] + [(x, y, z, 4) for x, y, z, *_ in d["poles"]]
    pole += [(*q, 1) for q in read(SITE / "roads.bin.gz")[0]["sp"].reshape(-1, 3)]; pole = np.array(pole); PT = cKDTree(pole[:, :2]); names, posts, used = {}, [], set(); idx = lambda n: names.setdefault(n, len(names)); tally = collections.Counter()
    for m in J.values():
        inner = set(m); arms = []
        for i in m:
            e = seg[i // 2]; k = i % 2
            if (i ^ 1) in inner and e["g"].length < 40: continue
            P = e["P"] if k == 0 else e["P"][::-1]; L = LineString(P); q = np.array(L.interpolate(min(11, L.length)).coords[0]); u = q - P[0]; h = np.hypot(*u)
            if h > .5: arms.append(dict(p=P[0], d=u / h, n=e["n"], one=0 if not e["one"] else 1 if k == 0 else -1, big=e["big"]))
        if len({a["n"] for a in arms}) < 2: continue
        c = np.mean([a["p"] for a in arms], 0)
        if not full.contains(Point(c)): continue
        arms.sort(key=lambda a: math.atan2(a["d"][1], a["d"][0])); spots = []
        for i, a in enumerate(arms):
            b = arms[(i + 1) % len(arms)]; w = turn(a["d"], b["d"])
            if a["n"] == b["n"] or not .55 < w < 2.9: continue
            th = math.atan2(a["d"][1], a["d"][0]) + w / 2; v = np.array([math.cos(th), math.sin(th)]); o = meet(a["p"], a["d"], b["p"], b["d"]); hit = None
            for r in np.arange(2, REACH, .4):
                q = o + v * r
                if not road.contains(Point(q)) and road.distance(Point(q)) > .55: hit = q; break
            if hit is None or not clear(*hit): continue
            best, z = 0, None
            for j in PT.query_ball_point(hit, 8.5):
                x, y, zz, k = pole[j]; u = pole[j, :2] - o
                if j in used or turn(a["d"], u) > w or road.contains(Point(x, y)): continue
                sc = {1: 9, 2: 7, 3: 6, 4: 5}[int(k)] - np.hypot(x - hit[0], y - hit[1]) * .45
                if sc > best: best, z = sc, j
            spots.append((best + (1.5 if a["big"] or b["big"] else 0), i, a, b, hit if z is None else pole[z, :2], 0 if z is None else int(pole[z, 3]), z, v))
        if not spots: tally["no room for a post"] += 1; continue
        spots.sort(key=lambda t: -t[0]); take = [spots[0]]
        if len(arms) >= 4 or any(a["big"] for a in arms):
            rest = [t for t in spots[1:] if t[7] @ take[0][7] < .3 and np.hypot(*(t[4] - take[0][4])) > 7]
            if rest: take.append(min(rest, key=lambda t: t[7] @ take[0][7] * 3 - t[0] * .2))
        for _, _, a, b, q, k, j, v in take:
            if j is not None: used.add(j)
            blades = []
            for e in (a, b):
                d = -e["d"]
                if k and not clear(*(q + d * 1.1), .15): d = -d
                blades.append([idx(e["n"]), round(float(d[0]), 3), round(float(d[1]), 3)])
            ways = [[round(float(e["d"][0] * e["one"]), 3), round(float(e["d"][1] * e["one"]), 3)] for e in (a, b) if e["one"]]; z = float(dem(np.array([q[0]]), np.array([q[1]]))[0]) if j is None else pole[j, 2]
            posts.append([round(float(q[0]), 2), round(float(q[1]), 2), round(float(z), 2), k, blades, ways]); tally[["own post", "signal", "street light", "old street light", "utility pole"][k]] += 1; tally["one way"] += len(ways)
    # Bus stops, each facing the traffic that comes to it.
    tr = json.loads((SITE / "transit.json").read_text()); route = {p["id"]: [tr["routes"][r]["n"] for r in p["r"] if not r.startswith("Shuttle") and tr["routes"][r]["t"] == 3] for p in tr["stops"]}; stops, lines = [], shapely.STRtree([e["g"] for e in seg]); bnames = []; shift = []; C = Curb(polys(unary_union(streets()[0].geometry.values)))
    for f in sorted(TILES.glob("p_*.json")):
        for x, y, z, n, i in json.loads(f.read_text())["stops"]:
            k = lines.nearest(Point(x, y)); g = seg[k]["g"]; t = g.project(Point(x, y)); a, b = (np.array(g.interpolate(v).coords[0]) for v in (max(0, t - 3), min(g.length, t + 3))); d = (b - a) / (np.hypot(*(b - a)) + 1e-9); side = d[0] * (y - a[1]) - d[1] * (x - a[0])
            if g.distance(Point(x, y)) > 25: d = np.array([1., 0])
            elif side > 0: d = -d      # traffic keeps right, so the stop is on the right of its street
            w = C.beside(x, y, .7, .45, right=(float(d[1]), -float(d[0]))) or (x, y)      # the record marks where the bus stops, the sign stands beside it
            if w != (x, y): shift.append(np.hypot(w[0] - x, w[1] - y)); x, y, z = round(w[0], 2), round(w[1], 2), round(float(dem(np.array([w[0]]), np.array([w[1]]))[0]), 2)
            stops.append([x, y, z, round(float(d[0]), 3), round(float(d[1]), 3), n, route.get(i, [])])
    print(len(shift), "bus stop signs set beside the curb, by", round(float(np.median(shift)), 1), "m in the middle and", round(float(max(shift)), 1), "m at most")
    # Stations: a sign at every recorded door, and one beside every platform on the street.
    G = [r for r in csv.DictReader(io.StringIO(zipfile.ZipFile(RAW / "transit/gtfs.zip").read("stops.txt").decode("utf-8-sig")))]; st = {v["id"]: v for v in json.loads((SITE / "stations.json").read_text())}; doors = collections.defaultdict(list); plat = collections.defaultdict(list)
    for r in G:
        if r["parent_station"] in st and r["location_type"] in ("0", "2"): (doors if r["location_type"] == "2" else plat)[r["parent_station"]].append(np.array(ll(float(r["stop_lon"]), float(r["stop_lat"])), float))
    stations = []; line = lambda i: sorted({r for p in tr["stops"] if p["id"] == i or p.get("n") == st[i]["name"] for r in p["r"] if not r.startswith("Shuttle")})
    for i, v in st.items():
        P = doors[i] or [p for k, p in enumerate(plat[i]) if all(np.hypot(*(p - q)) > 6 for q in plat[i][:k])]
        for p in P:
            if not full.contains(Point(p)): continue
            ok = [(np.hypot(dx, dy), p[0] + dx, p[1] + dy) for dx in np.arange(-9, 9.1, .75) for dy in np.arange(-9, 9.1, .75) if clear(p[0] + dx, p[1] + dy, .7) and (not road.contains(Point(p[0] + dx, p[1] + dy)))]
            if not ok: tally["station sign without room"] += 1; continue
            _, x, y = min(ok); k = lines.nearest(Point(x, y)); g = seg[k]["g"]; t = g.project(Point(x, y)); a, b = (np.array(g.interpolate(w).coords[0]) for w in (max(0, t - 3), min(g.length, t + 3))); d = (b - a) / (np.hypot(*(b - a)) + 1e-9); stations.append([round(float(x), 2), round(float(y), 2), round(float(dem(np.array([x]), np.array([y]))[0]), 2), round(float(d[0]), 3), round(float(d[1]), 3), v["name"], v["modes"]])
    # Lanes that OpenStreetMap maps as bus only. The lettering repeats at an estimated distance. No source records a paint color, so none is drawn.
    lanes = []
    for e in json.loads((RAW / "osm/osm.json").read_text())["elements"]:
        t = e.get("tags", {})
        if e["type"] != "way" or t.get("highway") != "busway" or t.get("tunnel") or t.get("bridge") or t.get("covered") == "yes": continue
        g = LineString(np.c_[ll([p["lon"] for p in e["geometry"]], [p["lat"] for p in e["geometry"]])])
        for v in np.arange(10, max(10.1, g.length - 8), 42):
            if g.length < 18: break
            a, b = (np.array(g.interpolate(q).coords[0]) for q in (v - 1.5, v + 1.5)); d = (b - a) / np.hypot(*(b - a)); q = (a + b) / 2
            if full.contains(Point(q)) and road.contains(Point(q)): lanes.append([round(float(q[0]), 2), round(float(q[1]), 2), round(float(dem(np.array([q[0]]), np.array([q[1]]))[0]) - .055, 2), round(float(d[0]), 3), round(float(d[1]), 3)])
    (SITE / "signs.json").write_text(json.dumps(dict(names=[list(n) for n in names], posts=posts, stops=stops, stations=stations, lanes=lanes), separators=(",", ":")))
    print(len(posts), "posts with", sum(len(p[4]) for p in posts), "name signs of", len(names), "streets;", dict(tally), ";", len(stops), "bus stops,", len(stations), "station signs,", len(lanes), "bus lane marks,", round((SITE / "signs.json").stat().st_size / 1e3), "KB"); print(collections.Counter(n[1] for n in names)); print(sorted(n[0] for n in names)[:400])


if __name__ == "__main__": main()
