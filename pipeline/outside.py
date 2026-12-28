"""The world beyond the working box: simple buildings, terrain and land cover that fade into the haze, with the downtown skyline.

Recorded: City roof heights (2010), newer towers from OpenStreetMap where a height is given, USGS terrain, and national land cover classes.
Simplified: every building is a plain block with a flat top. usage: outside.py --fetch, then outside.py"""
import gzip, io, json, sys, time, zipfile
import mapbox_earcut as earcut, numpy as np, rasterio, requests, shapely
from shapely.geometry import Polygon, box
from geo import *
from area import SITE
from pack import blob

W0, S0 = map(float, ll(WEST, SOUTH)); E0, N0 = map(float, ll(EAST, NORTH)); BOX = box(W0, S0, E0, N0)
X0, Y0, X1, Y1 = -9000, -9000, 9500, 10500; STEP = 50
FT_BOX = [X0 / FT + OX, Y0 / FT + OY, X1 / FT + OX, Y1 / FT + OY]; NX, NY = (X1 - X0) // STEP + 1, (Y1 - Y0) // STEP + 1
D = RAW / "outside"


def fetch():
    D.mkdir(parents=True, exist_ok=True); half = STEP / 2 / FT; bb = ",".join(f"{v:.2f}" for v in (FT_BOX[0] - half, FT_BOX[1] - half, FT_BOX[2] + half, FT_BOX[3] + half))
    u = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"
    r = requests.get(u, params=dict(bbox=bb, bboxSR=2249, imageSR=2249, size=f"{NX},{NY}", format="tiff", pixelType="F32", interpolation="RSP_BilinearInterpolation", f="image"), headers=UA, timeout=180); r.raise_for_status(); assert r.content[:2] in (b"II", b"MM"), r.text[:300]
    (D / "dem.tif").write_bytes(r.content); record("outside_terrain", D / "dem.tif", u, "Public domain (USGS)", note=f"3DEP bare earth, read at {STEP} m for the area around the map"); print("terrain", len(r.content))
    u = "https://www.mrlc.gov/geoserver/mrlc_display/NLCD_2021_Land_Cover_L48/wms"; lo, la = _t.transform([FT_BOX[0], FT_BOX[2]], [FT_BOX[1], FT_BOX[3]], direction="INVERSE")
    r = requests.get(u, params=dict(service="WMS", version="1.1.1", request="GetMap", layers="NLCD_2021_Land_Cover_L48", styles="", srs="EPSG:4326", bbox=f"{lo[0]},{la[0]},{lo[1]},{la[1]}", width=800, height=820, format="image/png"), headers=UA, timeout=180); r.raise_for_status(); assert r.content[:4] == b"\x89PNG", r.text[:300]
    (D / "landcover.png").write_bytes(r.content); (D / "landcover.json").write_text(json.dumps([lo[0], la[0], lo[1], la[1]])); record("outside_landcover", D / "landcover.png", u, "Public domain (USGS, MRLC)", note="National Land Cover Database 2021, 30 m"); print("land cover", len(r.content))
    s, w, n, e = la[0], lo[0], la[1], lo[1]; q = f"[out:json][timeout:170];(way[building][height]({s},{w},{n},{e});way[\"building:part\"][height]({s},{w},{n},{e}););out tags geom;"
    for u in ("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"):
        for _ in range(3):
            try:
                r = requests.post(u, data={"data": q}, headers=UA, timeout=200)
                if r.status_code == 200 and r.json().get("elements"): (D / "osm_heights.json").write_bytes(r.content); record("outside_osm", D / "osm_heights.json", u, "ODbL 1.0", len(r.json()["elements"]), "Buildings with a recorded height, around the map", "© OpenStreetMap contributors"); print("osm", len(r.json()["elements"])); return
                why = f"HTTP {r.status_code}"
            except (requests.RequestException, ValueError) as x: why = x
            time.sleep(8)
    fail("outside_osm", u, why)


from geo import _t
def metres(s):
    import re
    m = re.match(r"\s*([\d.]+)\s*(m|ft|')?", str(s)); return (float(m[1]) * (FT if m[2] in ("ft", "'") else 1)) if m else 0.0


def main():
    with rasterio.open(D / "dem.tif") as s: z = s.read(1)[::-1].astype(float)
    z[(z < -50) | ~np.isfinite(z)] = 0; from scipy.ndimage import map_coordinates; ground = lambda x, y: map_coordinates(z, [(np.asarray(y) - Y0) / STEP, (np.asarray(x) - X0) / STEP], order=1, mode="nearest")
    # Buildings: the City's 2010 heights first, then newer or taller ones from OpenStreetMap.
    j = json.loads(zipfile.ZipFile(RAW / "city/roof_breaks.zip").read("Boston_Buildings_with_Roof_Breaks.geojson")); F = [f for f in j["features"] if f["geometry"] and f["geometry"]["coordinates"] and f["geometry"]["coordinates"][0] and (f["properties"]["BLDG_HGT_2010"] or 0) > 8]
    B = []
    cx = np.array([np.array(f["geometry"]["coordinates"][0][0] if f["geometry"]["type"] == "Polygon" else f["geometry"]["coordinates"][0][0][0])[:2] for f in F]); gx, gy = ll(cx[:, 0], cx[:, 1]); dist = np.hypot(np.maximum(np.maximum(W0 - gx, gx - E0), 0), np.maximum(np.maximum(S0 - gy, gy - N0), 0)); H = np.array([f["properties"]["BLDG_HGT_2010"] * FT for f in F])
    keep = (dist > 0) & (((dist < 900) & (H > 4)) | ((dist < 3000) & (H > 14)) | (H > 26))
    for f, h, d in zip(np.array(F, object)[keep], H[keep], dist[keep]):
        g = shapely.make_valid(ll_geom(shapely.geometry.shape(f["geometry"]))); g = polys(g)
        for p in getattr(g, "geoms", [g]):
            if p.is_empty or p.area < 45: continue
            q = p.simplify(.8 if d < 900 else 1.5); q = q if q.geom_type == "Polygon" and q.is_valid else p; B.append((Polygon(q.exterior), float(h), 0, f["properties"]["PART_USE"] or ""))
    n0 = len(B); tree = shapely.STRtree([b[0] for b in B]); added = 0
    if (D / "osm_heights.json").exists():
        for e in json.loads((D / "osm_heights.json").read_text())["elements"]:
            c = [(p["lon"], p["lat"]) for p in e.get("geometry", []) if p]; h = metres(e["tags"].get("height")); lo = metres(e["tags"].get("min_height", 0))
            if len(c) < 4 or h < 45: continue
            g = polys(shapely.make_valid(Polygon(np.c_[ll(*np.array(c).T)])))
            if g.is_empty or g.geom_type != "Polygon" or g.area < 80 or BOX.intersects(g): continue
            # Skip it where the City already has a building about as tall.
            k = [i for i in tree.query(g) if B[i][0].intersection(g).area > .3 * min(g.area, B[i][0].area)]
            if k and max(B[i][1] for i in k) > h * .8: continue
            B.append((Polygon(g.exterior).simplify(1), h, lo, "tower")); added += 1
    print(n0, "City building parts,", added, "taller buildings from OpenStreetMap")
    # Brookline beside Jamaica Pond and the Riverway: MassGIS outlines with heights from the 2021 lidar, in brookline.py. Kept in files of their own, marked as lower detail.
    side = gpd.read_parquet(WORK / "brookline.parquet"); W2 = 0
    def slopes(g, eave, ridge):
        """A plain gable: the ridge runs along the length of the building. Gives the two roof halves with their heights."""
        q = np.asarray(g.minimum_rotated_rectangle.exterior.coords)[:4, :2]; e = [q[1] - q[0], q[2] - q[1]]; k = int(np.hypot(*e[1]) > np.hypot(*e[0])); d = e[k] / np.hypot(*e[k]); v = np.array([-d[1], d[0]]); m = q.mean(0); w = np.hypot(*e[1 - k]) / 2; far = 400
        z = lambda p: ridge - (ridge - eave) * np.clip(np.abs((p - m) @ v) / w, 0, 1); out = []
        for sg in (1, -1):
            h = g.intersection(Polygon([m - d * far, m + d * far, m + d * far + v * far * sg, m - d * far + v * far * sg]))
            for p in getattr(h, "geoms", [h]):
                if p.geom_type == "Polygon" and p.area > .5: p = shapely.geometry.polygon.orient(Polygon(p.exterior), 1); r = np.asarray(p.exterior.coords)[:-1, :2]; n = np.array([*(v * sg * (ridge - eave)), w]); out.append((r, z(r), n / np.linalg.norm(n), np.abs((r - m) @ v) < 1e-6))
        return out
    BR = np.array([[125, 68, 54], [138, 74, 56], [116, 56, 45], [143, 90, 69]]); CO = np.array([[184, 176, 162], [168, 164, 155], [194, 184, 166], [150, 150, 148]]); GL = np.array([[96, 112, 124], [80, 98, 112], [120, 132, 138]]); WD = np.array([[230, 227, 218], [196, 198, 193], [180, 186, 185], [201, 190, 166], [123, 138, 150], [141, 154, 132]])
    sect = {}
    for g, h, lo, use in B:
        c = g.centroid; key = (int((c.x - X0) // 4700), int((c.y - Y0) // 4900)); sect.setdefault(key, []).append((g, h, lo, use))
    for t in side.itertuples(): c = t.geometry.centroid; sect.setdefault(("br", int(c.y > 1200)), []).append((Polygon(t.geometry.exterior), t.ridge - t.ground, 0, t))
    out = SITE / "far"; tot = 0
    for old in out.glob("o_*.gz"): old.unlink()
    for (I, J), L in sect.items():
        low = I == "br"; ox, oy = (-4500, [-1700, 1000][J]) if low else (X0 + I * 4700 - 300, Y0 + J * 4900 - 300); P, N, C, FA, WI, IX = [], [], [], [], [], []; k = 0
        for g, h, lo, use in L:
            t = use if low else None
            if low: g = g.simplify(.5) if g.simplify(.5).geom_type == "Polygon" and g.simplify(.5).is_valid else g; use = "R1" if g.area < 420 and int(abs(g.centroid.x)) % 4 else ""
            g = shapely.geometry.polygon.orient(g, 1); r = np.asarray(g.exterior.coords)[:-1, :2]; gz = t.ground if low else float(ground(r[:, 0], r[:, 1]).min()); s = int(abs(r[0, 0]) * 7 + abs(r[0, 1]) * 13); wood = use[:1] == "R" and use[:2] not in ("R4", "RC") and h < 14; col, m = (WD[s % 6], 0) if wood else (GL[s % 3], 6) if h > 70 and s % 5 < 3 else (CO[s % 4], 5) if h > 40 or s % 3 == 0 else (BR[s % 4], 2); top = [112, 112, 110]
            if low and t.pitched:      # walls up to a sloping roof, then the roof itself in shingle colours
                eave = max(t.eave, gz + 2.4); fl = max(1, round((eave - gz) / 3)); sh = [[88, 84, 80], [104, 92, 80], [72, 74, 78], [110, 104, 98]][s % 4]
                for q, zt, n, on in slopes(g, min(eave, t.ridge - .4), t.ridge):
                    z0 = gz - 3; nx = np.roll(np.arange(len(q)), -1)
                    for i, j in enumerate(nx):
                        l = np.hypot(*(q[j] - q[i]))
                        if l < .05 or (on[i] and on[j]): continue
                        w = (q[j] - q[i]) / l; cl = max(1, round(l / 3.1)); P += [(*q[i], z0), (*q[j], z0), (*q[j], zt[j]), (*q[i], zt[i])]; N += [(w[1], -w[0], 0)] * 4; C += [(*col, m)] * 4; FA += [(0, (z0 - gz) / 3), (cl, (z0 - gz) / 3), (cl, (zt[j] - gz) / 3), (0, (zt[i] - gz) / 3)]; WI += [(95, 60, 140, min(63, fl))] * 4; IX += [k, k + 1, k + 2, k, k + 2, k + 3]; k += 4
                    tr = earcut.triangulate_float64(q, np.array([len(q)], "u4")).reshape(-1, 3); IX += (tr + k).ravel().tolist(); P += [(*a, b) for a, b in zip(q, zt)]; N += [tuple(n)] * len(q); C += [(*sh, 11)] * len(q); FA += [(0, 0)] * len(q); WI += [(0, 0, 0, 0)] * len(q); k += len(q)
                continue
            if low: h = (t.mid if t.ridge - t.mid > 2 else t.ridge) - t.ground
            n = len(r); a, b = r, np.roll(r, -1, 0); l = np.hypot(*(b - a).T); ok = l > .4; a, b, l = a[ok], b[ok], l[ok]; nn = np.c_[(b - a)[:, 1], -(b - a)[:, 0]] / l[:, None]; cols = np.maximum(1, np.round(l / 3.1)); fl = max(1, round((h - lo) / 3.6)); z0, z1 = gz + lo - (3 if lo == 0 else 0), gz + h
            for i in range(len(a)):
                P += [(*a[i], z0), (*b[i], z0), (*b[i], z1), (*a[i], z1)]; N += [(*nn[i], 0)] * 4; C += [(*col, m)] * 4; v0 = (z0 - gz - lo) / 3.6; v1 = fl; FA += [(0, v0), (cols[i], v0), (cols[i], v1), (0, v1)]; WI += [(150 if m == 6 else 95, 60, 150 if m != 6 else 190, min(63, fl))] * 4; IX += [k, k + 1, k + 2, k, k + 2, k + 3]; k += 4
            t = earcut.triangulate_float64(r, np.array([n], "u4")).reshape(-1, 3); IX += (t + k).ravel().tolist(); P += [(*q, z1) for q in r]; N += [(0, 0, 1)] * n; C += [(*top, 10)] * n; FA += [(0, 0)] * n; WI += [(0, 0, 0, 0)] * n; k += n
        W2 += low * len(L)
        P, N, C, FA, WI = (np.array(v, float) for v in (P, N, C, FA, WI)); sc = 12; q = np.c_[(P[:, 0] - ox) * sc, (P[:, 1] - oy) * sc, (P[:, 2] + 20) * 200].round().clip(0, 65535); df = lambda v, t: np.diff(np.asarray(v).round().astype("i8"), prepend=0).astype(t)
        arr = dict(px=df(q[:, 0], "<u2"), py=df(q[:, 1], "<u2"), pz=df(q[:, 2], "<u2"), **{f"n{'xyz'[i]}": df(N[:, i] * 127, "u1") for i in range(3)}, **{f"c{i}": df(C[:, i], "u1") for i in range(4)}, **{f"w{i}": df(WI[:, i], "u1") for i in range(4)}, f0=df((FA[:, 0] * 256).clip(0, 65535), "<u2"), f1=df(((FA[:, 1] + 8) * 1024).clip(0, 65535), "<u2"), idx=df(np.array(IX), "<u4"))
        b = gzip.compress(blob(arr, dict(x0=ox, y0=oy, scale=sc, buildings=len(L), detail="lower" if low else "outer")), 9); (out / f"o_{I}_{J}.bin.gz").write_bytes(b); tot += len(b); print((I, J), len(L), "buildings", k, "vertices", len(IX) // 3, "triangles", f"{len(b)/1e3:.0f} KB")
    print(W2, "Brookline buildings drawn in lower detail")
    (out / "outer.json").write_text(json.dumps(sorted(f.name for f in out.glob("o_*_*.bin.gz"))))
    # Land: height and cover class on a 50 m grid, with the working box left out.
    from PIL import Image
    from scipy.ndimage import uniform_filter
    im = np.asarray(Image.open(D / "landcover.png").convert("RGB")).astype(int); w, s, e, n = json.loads((D / "landcover.json").read_text()); gx, gy = np.meshgrid(X0 + np.arange(NX) * STEP, Y0 + np.arange(NY) * STEP); lo, la = _t.transform(gx / FT + OX, gy / FT + OY, direction="INVERSE"); r = ((n - la) / (n - s) * im.shape[0]).astype(int).clip(0, im.shape[0] - 1); c = ((lo - w) / (e - w) * im.shape[1]).astype(int).clip(0, im.shape[1] - 1); p = im[r, c]
    key = np.array([[70, 107, 159], [222, 197, 197], [217, 146, 130], [235, 0, 0], [171, 0, 0], [179, 172, 159], [104, 171, 95], [28, 95, 44], [181, 197, 143], [204, 184, 121], [223, 223, 194], [220, 217, 57], [171, 108, 40], [184, 217, 235], [108, 159, 184]]); kind = np.array([3, 4, 5, 6, 7, 5, 1, 1, 1, 2, 2, 2, 2, 2, 2]); cls = kind[np.abs(p[..., None, :] - key).sum(-1).argmin(-1)]
    lev = np.where(cls == 3, z, np.nan); inner = (gx > W0 + 60) & (gx < E0 - 60) & (gy > S0 + 60) & (gy < N0 - 60)
    # How leafy each cover class is, measured where every tree is known: the share of ground under tree crowns inside the box, by class.
    import pandas as pd
    from scipy.ndimage import distance_transform_edt
    t = pd.read_parquet(WORK / "trees.parquet"); s = 5; W, H = int((E0 - W0) / s), int((N0 - S0) / s); cr = t.crown.fillna((t.dbh.fillna(10) * .085 + .9).clip(.8, 6.5)).values; cov = np.zeros((H, W), bool); ux, uy = np.meshgrid(np.arange(W) * s + W0, np.arange(H) * s + S0)
    for q in np.unique(np.ceil(cr)):
        m = np.ceil(cr) == q; g = np.ones((H, W), bool); g[((t.y.values[m] - S0) / s).round().astype(int).clip(0, H - 1), ((t.x.values[m] - W0) / s).round().astype(int).clip(0, W - 1)] = False; cov |= distance_transform_edt(g) * s <= q - .5
    ci = cls[((uy - Y0) / STEP).round().astype(int), ((ux - X0) / STEP).round().astype(int)]; canopy = {int(k): round(float(cov[ci == k].mean()), 3) for k in np.unique(ci)}; print("tree cover by class, measured inside the map", canopy)
    low = int(np.floor(z.min())) - 1; assert (z.max() - low) * 100 < 65536  # the quarry in West Roxbury goes 76 m below sea level
    b = gzip.compress(blob(dict(z=np.diff(((z - low) * 100).round().astype("i8").ravel(), prepend=0).astype("<u2"), cls=np.where(inner, 0, cls).astype("u1").ravel()), dict(x0=X0, y0=Y0, z0=low, step=STEP, nx=NX, ny=NY, canopy=canopy)), 9); (out / "o_land.bin.gz").write_bytes(b); print("land", z.shape, "height", z.min().round(1), z.max().round(1), {int(k): int((cls == k).sum()) for k in np.unique(cls)}, f"{len(b)/1e3:.0f} KB, buildings {tot/1e6:.1f} MB"); void = lev


if __name__ == "__main__": fetch() if "--fetch" in sys.argv else main()
