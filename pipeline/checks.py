"""The accuracy tests. Each compares what was built with a source it was not simply copied from, where one exists.
Runs in parallel, writes data/checks.json, and exits with 1 if any test fails. usage: checks.py"""
import gzip, json, pickle, re, subprocess, sys, time, urllib.request
from concurrent.futures import ProcessPoolExecutor
import geopandas as gpd, numpy as np, pandas as pd, shapely
from shapely.geometry import LineString, Point, Polygon, box
from geo import *
from terrain import Dem
from viz import cloud

from area import SITE, TILES, grid

EVERY = list(grid()); FULL = [t for t, d in grid().items() if d]
def R(check, limit, result, ok): return dict(check=check, limit=limit, result=result, ok=None if ok is None else bool(ok))
def study(): return box(*[float(v) for v in (*ll(WEST, SOUTH), *ll(EAST, NORTH))])
def tiles(k, T=EVERY): return [json.loads((TILES / f"{k}_{i}_{j}.json").read_text()) for i, j in T]
def ground(i, j):
    """The terrain grid exactly as the browser gets it."""
    b = gzip.decompress((SITE / "full" / f"{i}_{j}.bin.gz").read_bytes())[16:]; n = int(np.frombuffer(b, "<u4", 1)[0]); h = json.loads(b[4:4 + n]); t, off, size = h["arrays"]["dem"]
    z = np.frombuffer(b, "<" + t, size, 4 + n + off).reshape(126, 126) / 256 + h["meta"]["base"]
    from scipy.ndimage import map_coordinates
    return lambda x, y: map_coordinates(z, [(np.asarray(y, float) - j * 250) / 2, (np.asarray(x, float) - i * 250) / 2], order=1, mode="nearest")


def footprint_overlap():
    b = gpd.read_parquet(WORK / "buildings.parquet"); b = b[b.src == "city"]; G = pickle.load(open(WORK / "roofs.pkl", "rb")); v = []
    for f, g in zip(b.fid, b.geometry):
        s = G.get(f)
        if not s: continue
        r = shapely.union_all([shapely.make_valid(Polygon(q[0][:, :2])) for k, q in s["surfaces"] if k == "RoofSurface"]); v.append(r.intersection(g).area / r.union(g).area)
    v = np.array(v); return [R("Rebuilt roofs overlap the City footprint (shared area / joint area). Not an independent check: the roofs were built inside these same footprints", "median at least 85%", f"median {np.median(v):.1%}, lowest 5% below {np.percentile(v, 5):.1%}, {len(v):,} buildings", np.median(v) >= .85)]


def model_overlap():
    b = gpd.read_parquet(WORK / "buildings.parquet"); M = [m for m in pickle.load(open(WORK / "models.pkl", "rb")) if m["type"] == "Building"]; rng = np.random.default_rng(4); area = study(); v = []; dz = []
    for k in rng.permutation(len(M)):
        m = M[k]; c = (m["v"][:, :2].min(0) + m["v"][:, :2].max(0)) / 2
        if not area.contains(Point(c)): continue
        t = shapely.polygons(m["v"][m["f"]][:, :, :2]); t = t[shapely.area(t) > .01]
        if not len(t): continue
        u = shapely.union_all(t); hit = b.iloc[b.sindex.query(u, predicate="intersects")]; a = shapely.intersection(hit.geometry.values, u); a = shapely.area(a)
        if not len(a) or a.max() < .3 * u.area: continue
        q = hit.iloc[int(a.argmax())]; v.append(a.max() / max(u.area, 1e-6)); dz.append(m["v"][:, 2].max() - q.top)
        if len(v) == 1500: break
    v = np.array(v); return [R("City 3D models lie on the matched footprint", "median at least 85%", f"median {np.median(v):.1%}, {len(v):,} models picked at random", np.median(v) >= .85)]


def heights():
    b = gpd.read_parquet(WORK / "buildings.parquet")
    # The City gives the average height of each roof part, not its peak: over 1,601 sloped parts it matches the lidar average with no
    # bias and sits 1.7 m below the peak. So averages are compared with averages, and the peak is printed too.
    e = gpd.read_parquet(WORK / "roof_parts.parquet"); e = pd.DataFrame(dict(id=e.OBJECTID, z=e.ROOF_ELEV_2010 * FT, a=e.area)); e = e[e.z > 0].set_index("id"); G = pickle.load(open(WORK / "roofs.pkl", "rb")); d, pk = [], []
    f = gpd.read_parquet(WORK / "footprints.parquet"); q = b[b.src == "city"].merge(f[["fid", "parts"]], on="fid")
    for fid, parts, top in zip(q.fid, q.parts, q.top):
        p = e.loc[[k for k in parts if k in e.index]]; s = [r[0] for k, r in G.get(fid, dict(surfaces=[]))["surfaces"] if k == "RoofSurface"]
        if not len(p) or not s: continue
        w, h = zip(*[(g.area, g.centroid) for g in (Polygon(r[:, :2]) for r in s)]); z = []
        for r, c in zip(s, h): k = np.linalg.lstsq(np.c_[r[:, :2] - (c.x, c.y), np.ones(len(r))], r[:, 2], rcond=None)[0]; z.append(k[2])
        city = np.average(p.z, weights=p.a); d.append(np.average(z, weights=w) - city); pk.append(top - city)
    d, pk = np.abs(d), np.abs(pk); return [R("Average roof height against the City roof break data (2010)", "median difference under 1.5 m", f"median {np.median(d):.2f} m, 90% within {np.percentile(d, 90):.1f} m, {len(d):,} buildings. Comparing our roof peak with the City average instead gives {np.median(pk):.2f} m", np.median(d) < 1.5)]


def lidar_at(x, y):
    P, A = cloud(x - .7, y - .7, x + .7, y + .7); P = P[A[:, 0] == 2]; return float(np.median(P[:, 2])) if len(P) >= 3 else None


def terrain():
    out = []
    for name, inside, seed in (("whole study area", None, 11), ("the full-detail tiles, as sent to the browser", FULL, 12)):
        rng = np.random.default_rng(seed); d = []; D = Dem(); a = study().bounds
        while len(d) < 200:
            if inside: t = FULL[rng.integers(len(FULL))]; x, y = (np.array(t) + rng.random(2)) * 250; g = ground(*t)
            else: x, y = rng.uniform(a[0], a[2]), rng.uniform(a[1], a[3]); g = D
            z = lidar_at(x, y)
            if z is not None: d.append(abs(float(g([x], [y])[0]) - z))
        d = np.array(d); out.append(R(f"Terrain against lidar ground points: {name}", "under 0.5 m at 200 random points", f"{(d < .5).sum()} of 200 under 0.5 m, median {np.median(d):.2f} m, largest {d.max():.2f} m", (d < .5).all()))
    return out


def stops():
    import csv, io, zipfile
    g = {s["stop_id"]: s for s in csv.DictReader(io.StringIO(zipfile.ZipFile(RAW / "transit/gtfs.zip").read("stops.txt").decode("utf-8-sig")))}; d = []
    for t in tiles("p"):
        for x, y, z, n, s in t["stops"]: a, b = ll(float(g[s]["stop_lon"]), float(g[s]["stop_lat"])); d.append(float(np.hypot(a - x, b - y)))
    d = np.array(d); S = json.loads((SITE / "stations.json").read_text()); e = np.array([np.hypot(*(np.array(ll(float(g[s["id"]]["stop_lon"]), float(g[s["id"]]["stop_lat"])), float) - (s["x"], s["y"]))) for s in S])
    out = [R("Stations and bus stops against their GTFS position", "within 5 m, all stations and at least 30 stops", f"{len(S)} stations, largest offset {e.max():.2f} m. {len(d)} bus stops, largest {d.max():.2f} m. This only proves nothing moved, because GTFS is also the source", (d < 5).all() and (e < 5).all() and len(d) >= 30)]
    # OpenStreetMap mappers place the same stops by eye, which makes a second opinion on GTFS itself.
    o = osm(); q = {t["ref"]: (h.x, h.y) for h, t in zip(o.geometry, o.tags) if t.get("highway") == "bus_stop" and t.get("ref") and h.geom_type == "Point"}; v = np.array([np.hypot(x - q[s][0], y - q[s][1]) for t in tiles("p") for x, y, z, n, s in t["stops"] if s in q])
    return out + [R("The same bus stops against OpenStreetMap, for information", "no limit set", f"{len(v)} stops found in both: median {np.median(v):.1f} m apart, {(v < 5).mean():.0%} within 5 m, {(v < 15).mean():.0%} within 15 m", None)]


def trees():
    a = {k: 0 for k in range(4)}
    for t in tiles("p"):
        for r in t["trees"]: a[r[7]] += 1
    # Border tiles reach past the edge of the map box. City trees were cut at the box, Arboretum plants at the tiles, so each is counted the way it was placed.
    T = set(EVERY); A = study().bounds; inn = lambda g: np.array([q in T for q in zip(np.floor(g.x / 250).astype(int), np.floor(g.y / 250).astype(int))], bool); boxed = lambda g: ((g.x > A[0]) & (g.x < A[2]) & (g.y > A[1]) & (g.y < A[3])).values
    c = geojson(RAW / "city/trees.geojson", ["spp_bot", "spp_com"]); w = "Empty|Planting|Scheduled|Stump|Removed|Vacant"; c = c[~(c.spp_bot.fillna("").str.contains(w + "|Proposed", case=False) | c.spp_com.fillna("").str.contains(w, case=False))]; c = c[inn(c.geometry) & boxed(c.geometry)]
    p = esri(RAW / "arboretum/plants.json", ["IS_DEAD", "IS_NURSERY"]); p = p[(p.IS_DEAD.fillna(0) == 0) & (p.IS_NURSERY.fillna(0) == 0)]; p = p[inn(p.geometry)]
    return [R("Listed trees on the map against valid records in the mapped area", "equal", f"City {a[0]:,} of {len(c):,}, Arboretum {a[1]:,} of {len(p):,}", a[0] == len(c) and a[1] == len(p)), dict(total=sum(a.values()), osm=a[2], lidar=a[3])]


def stand_part(T):
    up, off, stray, n, walls, raw = [], [], [], 0, 0, Dem("dem_raw")
    for t in tiles("b", T):
        for b in t["buildings"]:
            n += 1; F = Polygon(b["foot"]); near = F.buffer(.4); gap = -9.
            for w in b["walls"]:
                o, d = np.array(w["o"]), np.array(w["d"]); r = np.array(w["r"][0]); walls += 1; L = LineString([o + d * r[:, 0].min(), o + d * r[:, 0].max()])
                if L.length > .05 and L.difference(near).length > .3: stray.append(b["a"]["addr"] or b["a"]["id"])
                if w["f"] & 2:
                    u = np.linspace(r[:, 0].min(), r[:, 0].max(), 5); q = o + d * u[:, None] + np.array(w["n"]) * .2; gap = max(gap, float(r[:, 1].min() - raw(q[:, 0], q[:, 1]).min()))
            up.append(gap); q = np.array([F.buffer(.6).exterior.interpolate(s, normalized=True).coords[0] for s in np.linspace(0, 1, max(40, int(F.length)), endpoint=False)]); z = raw(q[:, 0], q[:, 1]); off.append((max(0., z.min() - b["a"]["g"], b["a"]["g"] - z.max()), b["a"]["addr"]))
    return up, off, stray, n, walls


def standing(parts):
    up, off, stray = ([x for p in parts for x in p[k]] for k in range(3)); n, walls = (sum(p[k] for p in parts) for k in (3, 4))
    up = np.array(up); o = np.array([v for v, _ in off])
    return [R("No building floats: lowest wall edge against the ground beside it", "at most 0.5 m above ground", f"{(up > .5).sum()} of {n} buildings float, highest gap {up.max():.2f} m (below zero means set into the ground)", (up <= .5).all()),
            R("No building sinks: stated ground level against the ground around it", "within 0.5 m", f"{(o > .5).sum()} of {n} buildings are off, largest {o.max():.2f} m", (o <= .5).all()),
            R("Every wall stands on its own building", "none more than 0.4 m outside", f"{len(stray)} of {walls:,} walls outside{': ' + ', '.join(map(str, sorted(set(map(str, stray)))[:8])) if stray else ''}", not stray)]


def solid():
    """Finished geometry of every building on the map, exactly as the browser draws it (tools/solid.mjs)."""
    q = subprocess.run(["node", "tools/solid.mjs"], cwd=ROOT, capture_output=True, text=True, timeout=1800)
    if q.returncode: return [R("Buildings are solid", "no faults", q.stderr[-300:], False)]
    d = json.loads(q.stdout.strip().splitlines()[-1]); f = d["faults"]; who = lambda k: [x for x in f if x["kind"] == k]
    say = lambda k, n: f"{len(who(k))} faults in {n}" + (": " + ", ".join(sorted({str(x["addr"] or x["id"]) for x in who(k)})[:6]) if who(k) else "")
    return [R("No gaps in walls or roofs: 24 views around every building, a hole of 0.2 m or more counts", "none", say("gap", f"{d['buildings']:,} buildings"), not who("gap")),
            R("Every chimney and rooftop unit is bedded in a roof and clears the roof beside it", "none unsupported", say("chimney", f"{d['chimneys']:,}"), not who("chimney")),
            R("Every cornice has a wall behind it, and every part touches its building", "none detached", say("trim", f"{d['trims']:,} places tested"), not who("trim"))]


def addresses():
    A = [f for f in json.loads((RAW / "city/addresses.json").read_text())["features"] if f["attributes"]["map_par_id"] and not f["attributes"]["unit"]]; b = gpd.read_parquet(WORK / "buildings.parquet"); n = neighborhoods(); rng = np.random.default_rng(20); known = set(b.gis_id.dropna()); res = []; every = [0, 0]
    x = (np.array([[f["geometry"]["x"], f["geometry"]["y"]] for f in A], float) - (OX, OY)) * FT; pts = shapely.points(x)
    for name in ("Jamaica Plain", "Mission Hill"):
        k = np.nonzero(shapely.contains(n[n.name == name].geometry.union_all(), pts))[0]; k = [i for i in k if A[i]["attributes"]["map_par_id"] in known]; pick = set(rng.choice(k, 10, replace=False).tolist())
        for i in k:
            j = b.sindex.nearest(pts[i], max_distance=30)[1]; ok = len(j) > 0 and A[i]["attributes"]["map_par_id"] in set(b.gis_id.iloc[j]); every[0] += ok; every[1] += 1
            if i in pick: res.append((A[i]["attributes"]["full_address"], ok))
    bad = [a for a, ok in res if not ok]; return [R("20 random addresses, 10 in each neighborhood, land on the right building", "20 of 20", f"{20 - len(bad)} of 20{' (missed ' + ', '.join(bad) + ')' if bad else ''}. All {every[1]:,} addresses: {every[0] / every[1]:.1%}", not bad)]


def lanes():
    """The lanes of the simulated traffic against the City's street segments, which played no part in making them. One way streets come from OpenStreetMap in the site and from the City here."""
    b = gzip.decompress((SITE / "roads.bin.gz").read_bytes()); n = int(np.frombuffer(b, "<u4", 1)[0]); h = json.loads(b[4:4 + n])["arrays"]; g = lambda k: np.frombuffer(b, "<" + h[k][0], h[k][2], 4 + n + h[k][1]) if h[k][0][-1] != "1" else np.frombuffer(b, h[k][0], h[k][2], 4 + n + h[k][1])
    s, d, m = g("s").reshape(-1, 3), g("d").reshape(-1, 3), g("n"); o, P, D, K = 0, [], [], []
    for i in range(len(m)):
        q = np.vstack([s[i], s[i] + np.cumsum(d[o:o + m[i] - 1], axis=0) / 100])[:, :2]; o += m[i] - 1; L = LineString(q)
        if L.length < 8: continue
        t = np.arange(4, L.length - 3, 4); a, c = (shapely.get_coordinates(shapely.line_interpolate_point(L, t + e)) for e in (-.5, .5)); P.append((a + c) / 2); D.append(c - a); K.append(np.full(len(t), i))
    P, D, K = np.vstack(P), np.vstack(D), np.concatenate(K); D /= np.linalg.norm(D, axis=1)[:, None]
    f = gpd.read_file(RAW / "city/streets_sam.geojson", bbox=study()).explode(index_parts=False); G = [ll_geom(shapely.force_2d(x)) for x in f.geometry]; way = f.oneway.values; T = shapely.STRtree(G); a, c = T.query_nearest(shapely.points(P), max_distance=14, all_matches=False)
    pos = np.array([G[j].project(Point(P[i])) for i, j in zip(a, c)]); at = lambda e: np.array([G[j].interpolate(min(G[j].length, max(0, p + e))).coords[0] for j, p in zip(c, pos)]); u = at(1) - at(-1); u /= np.linalg.norm(u, axis=1)[:, None] + 1e-9; dot = (u * D[a]).sum(1); one = np.array([way[j] in ("FT", "TF") for j in c]); sign = np.array([-1 if way[j] == "TF" else 1 for j in c]); ok = one & (np.abs(dot) > .85); right = (dot * sign)[ok] > 0
    # On a two way street the lane that comes the other way has to lie on the left.
    from scipy.spatial import cKDTree
    left = tot = 0
    for i, near in enumerate(cKDTree(P).query_ball_point(P, 5.5)):
        q = [j for j in near if D[i] @ D[j] < -.94 and abs((P[j] - P[i]) @ D[i]) < 2.2]
        if q: j = min(q, key=lambda j: np.hypot(*(P[j] - P[i]))); w = P[j] - P[i]; tot += 1; left += D[i][0] * w[1] - D[i][1] * w[0] > 0
    return [R("Simulated cars drive the way the City's own street file says on one way streets", ">= 97% of length", f"{right.mean() * 100:.1f}% of {len(right) * 4 / 1e3:.0f} km", right.mean() >= .97), R("Simulated cars keep to the right of the cars that come toward them", ">= 99.5% of length", f"{left / tot * 100:.2f}% of {tot * 4 / 1e3:.0f} km", left / tot >= .995)]


def roadway():
    """Everything upright against the City's road surface. Docks that stand in the street in life are left out."""
    from geo import streets
    from pack import read
    g = shapely.union_all(list(streets()[0].geometry)); shapely.prepare(g); edge = g.boundary; C = {}; add = lambda k, v: C.setdefault(k, []).extend([q[0], q[1]] for q in v)
    for i, j in FULL:
        p, s, x = (json.loads((TILES / f"{k}_{i}_{j}.json").read_text()) for k in "psx"); p |= x.pop("move", {}); add("trunks", p["trees"]); add("lamps", s["lights"]); add("poles", s["poles"])
        for k in ("hydrant", "bench", "bike", "bin", "post"): add("small things", p[k])
        for k, v in x.items():
            if k not in ("ramp", "pit"): add("small things", v)
    A = read(SITE / "roads.bin.gz")[0]; S = json.loads((SITE / "signs.json").read_text()); add("traffic lights", A["sp"].reshape(-1, 3)); add("stop signs", A["stop"].reshape(-1, 5)); add("street name signs", S["posts"]); add("bus stop signs", S["stops"]); add("station signs", S["stations"]); bad = {}
    for k, v in C.items():
        q = np.array(v, float); m = q[shapely.contains_xy(g, q[:, 0], q[:, 1])]; n = sum(edge.distance(Point(p)) > .3 for p in m)
        if n: bad[k] = n
    return [R("Nothing upright stands in the roadway", "none more than 0.3 m past the curb", f"{sum(bad.values())} of {sum(map(len, C.values())):,} trunks, lamps, poles, lights, signs and small things" + (f": {bad}" if bad else ""), not bad)]


def site():
    """Build the site, open it, and search every file of it for things that must not be there."""
    q = subprocess.run(["npx", "vite", "build", "--logLevel", "error"], cwd=ROOT, capture_output=True, text=True)
    if q.returncode: return [R("The site builds", "no errors", (q.stdout + q.stderr)[-300:], False)]
    pat = {"owner field": rb"(?i)\bowner(_?name)?\b\"?\s*:|OWN_?OCC|CARE_OF", "mailing field": rb"(?i)\bmail_?(addr|city|state|zip|ing)", "email": rb"[\w.+-]+@[\w-]+\.(com|edu|org|net|gov)\b", "key": rb"(?i)(api[_-]?key|secret|token)\"?\s*[:=]\s*\"[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{30}|sk-[A-Za-z0-9]{20}"}
    files = [f for f in (ROOT / "dist").rglob("*") if f.is_file()]; hits = [f"{k} in {f.name}: {m.group(0)[:40].decode('latin-1')}" for f in files for k, p in pat.items() for m in [re.search(p, gzip.decompress(f.read_bytes()) if f.suffix == ".gz" else f.read_bytes())] if m]; size = sum(f.stat().st_size for f in files) / 1e6
    out = [R("No owner names, mailing addresses, emails or keys in the built site", "none", "; ".join(hits) or f"none in {len(files)} files ({size:.0f} MB)", not hits)]
    s = subprocess.Popen(["node", "node_modules/vite/bin/vite.js", "preview", "--port", "5181", "--strictPort"], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(40):
            try: urllib.request.urlopen("http://localhost:5181/", timeout=1); break
            except OSError: time.sleep(.25)
        r = subprocess.run(["node", "tools/count.mjs", "http://localhost:5181/"], cwd=ROOT, capture_output=True, text=True, timeout=90); out.append(json.loads(r.stdout) if r.returncode == 0 else dict(trees=-1, errors=[r.stderr[-300:]]))
    finally: s.terminate(); s.wait()
    return out


if __name__ == "__main__":
    t0 = time.time(); F = [footprint_overlap, model_overlap, heights, terrain, stops, trees, solid, addresses, lanes, roadway, site]
    with ProcessPoolExecutor(6) as ex:
        P = [ex.submit(stand_part, EVERY[k::12]) for k in range(12)]; Q = [ex.submit(f) for f in F]; res = {f.__name__: x.result() for f, x in zip(F, Q)}; res["standing"] = standing([p.result() for p in P])
    c = res["trees"].pop(); s = res["site"].pop() if len(res["site"]) > 1 else None
    if s: res["site"].append(R("Trees drawn in the browser against trees in the area's data", "equal", f"{s['trees']:,} of {c['total']:,}, of which {c['lidar']:,} found by lidar and {c['osm']:,} from OpenStreetMap", s["trees"] == c["total"])); res["site"].append(R("The built site opens without errors", "none", "; ".join(s["errors"]) or "none", not s["errors"]))
    L = [r for v in res.values() for r in v]; (ROOT / "data/checks.json").write_text(json.dumps(L, indent=1))
    for r in L: print({True: "ok  ", False: "FAIL", None: "part"}[r["ok"]], r["check"], "|", r["result"])
    print(f"{time.time() - t0:.0f} s"); sys.exit(any(r["ok"] is False for r in L))
