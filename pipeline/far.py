"""The light version of the land, for everything beyond the full-detail tiles. One file per 1000 m square.

Height every 10 m, a 1 m colour picture made from our own ground materials (not from photographs), every tree as a point with its size and class,
street lamps, and all water as one surface at one level per pond. usage: far.py"""
import functools, gzip, json, sys
from concurrent.futures import ProcessPoolExecutor
import mapbox_earcut as earcut, numpy as np, pandas as pd, shapely
from PIL import Image, ImageDraw
from area import SITE, TILES, grid
from geo import *
from pack import blob, read
from terrain import Dem

# Average colour of each ground material as the full shader draws it, in linear light. Vegetation (None) is coloured in the browser by season.
COL = {0: None, 1: (.083, .082, .080), 2: (.350, .340, .318), 3: (.235, .118, .084), 4: (.100, .098, .095), 5: (.34, .31, .265), 6: (.090, .089, .086), 7: (.094, .093, .090), 8: (.215, .122, .075), 9: (.045, .105, .092), 10: (.055, .075, .065), 11: None, 12: (.33, .32, .305), 13: (.100, .098, .095), 14: None, 15: (.12, .118, .112), 16: (.165, .150, .135)}
DIRT, LITTER = np.array((.118, .090, .062)), np.array((.158, .102, .054)); SS = 3
srgb = lambda c: np.where(c <= .0031308, 12.92 * c, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - .055)
D = lambda v, t: np.diff(np.asarray(v).round().astype("i8"), prepend=0).astype(t)


GENUS = json.loads((ROOT / "src/world/species.json").read_text())["genus"]      # group each recorded genus is colored as


def paint(i, j):
    """One tile as 250 x 250 pixels of colour and greenness, north at the top."""
    a, m = read(TILES / f"g_{i}_{j}.bin"); n = 250 * SS; im = Image.new("L", (n, n), 15); d = ImageDraw.Draw(im); p = a["pos"].reshape(-1, 3)[:, :2] / 256 * SS; p = np.c_[p[:, 0], n - p[:, 1]]; I = a["idx"].reshape(-1, 3); mt = a["mat"][I[:, 0]]
    for q, k in zip(p[I].reshape(-1, 6).tolist(), mt.tolist()): d.polygon(q, fill=k)
    M = np.asarray(im); g = Image.new("L", (n, n), 0); d = ImageDraw.Draw(g); G = a["green"][I].mean(1)
    veg = np.isin(mt, (0, 11, 14))
    for q, k in zip(p[I[veg]].reshape(-1, 6).tolist(), G[veg].astype(int).tolist()): d.polygon(q, fill=k)
    g = np.asarray(g) / 255; g = np.where(M == 14, np.maximum(g, .75), g); t = ((g - .13) / .14).clip(0, 1); k = t * t * (3 - 2 * t); k = np.where(M == 11, k * .35, k); isv = np.isin(M, (0, 11, 14)); A = np.where(isv, k, 0)
    lut = np.array([COL.get(q) or tuple(DIRT * .6 + LITTER * .4) for q in range(17)]); C = lut[M]; C[M == 11] = LITTER * .92
    if "paint" in a:
        w = Image.new("L", (n, n), 0); d = ImageDraw.Draw(w); q = a["paint"].reshape(-1, 3)[:, :2] / 256 * SS; q = np.c_[q[:, 0], n - q[:, 1]]; J = a["paintIdx"].reshape(-1, 3); c = a["paintCol"][J[:, 0]]
        for r, k in zip(q[J[c < 2]].reshape(-1, 6).tolist(), c[c < 2].tolist()): d.polygon(r, fill=int(k) + 1)
        w = np.asarray(w)[..., None]; C = np.where(w == 1, C * .62 + .20, np.where(w == 2, C * .62 + np.array((.18, .12, .02)), C))
    f = lambda v: v.reshape(250, SS, 250, SS, -1).mean((1, 3)); return f(C), f(A)[..., 0]


def square(IJ):
    I, J = IJ; X0, Y0 = I * 1000, J * 1000; dem = Dem(); T = [(i, j) for (i, j) in grid() if i // 4 == I and j // 4 == J]; rgb = np.zeros((1000, 1000, 3)); al = np.zeros((1000, 1000)); tr, la = [], []
    for i, j in T:
        c, a = paint(i, j); y, x = (3 - (j - J * 4)) * 250, (i - I * 4) * 250; rgb[y:y + 250, x:x + 250] = c; al[y:y + 250, x:x + 250] = a
        p = json.loads((TILES / f"p_{i}_{j}.json").read_text()); s = json.loads((TILES / f"s_{i}_{j}.json").read_text()); kin = [GENUS.get((q[1] or "").split(" ")[0], 8) if q[1] else 0 for q in p["species"]] + [0]; t = np.array([[*r[:9], (r[12] if r[8] else 255) if r[7] == 1 else r[5], kin[r[9]]] for r in p["trees"]], float).reshape(-1, 11); tr.append(t[np.argsort(t[:, 0])]); la.append(np.array([[*r[:3], r[5]] for r in s["lights"]], float).reshape(-1, 4))
    im = Image.fromarray(np.dstack([srgb(rgb) * 255, 255 - (al * 235)]).round().astype("u1"), "RGBA"); im.save(SITE / "far" / f"c_{I}_{J}.webp", quality=80, alpha_quality=70, method=5)      # alpha: 255 hard ground, 20 full grass
    t, l = np.concatenate(tr), np.concatenate(la); gx, gy = np.meshgrid(X0 + np.arange(101) * 10, Y0 + np.arange(101) * 10); z = sum(dem(gx + a, gy + b) for a in (-2, 2) for b in (-2, 2)) / 4
    z -= 1.6 * shapely.contains_xy(ponds(), gx, gy)      # the bed, clear of the water surface
    arr = dict(z=D((z.ravel() + 20) * 200, "<u2"), tx=D((t[:, 0] - X0) * 64, "<u2"), ty=D((t[:, 1] - Y0) * 64, "<u2"), tz=D((t[:, 2] + 20) * 200, "<u2"), th=(t[:, 3] * 5).round().clip(1, 255).astype("u1"), tg=t[:, 9].astype("u1"), tc=(t[:, 4] * 10).round().clip(2, 255).astype("u1"), tk=t[:, 5].astype("u1"), tr=t[:, 10].astype("u1"), ts=t[:, 7].astype("u1"), lx=D((l[:, 0] - X0) * 64, "<u2"), ly=D((l[:, 1] - Y0) * 64, "<u2"), lz=D((l[:, 2] + 20) * 200, "<u2"), lk=l[:, 3].astype("u1"))
    b = gzip.compress(blob(arr, dict(x0=X0, y0=Y0, tiles=[list(q) for q in T])), 9); (SITE / "far" / f"l_{I}_{J}.bin.gz").write_bytes(b); return IJ, len(t), len(l), len(b), (SITE / "far" / f"c_{I}_{J}.webp").stat().st_size


def wet(o): return [(t, polys(g)) for g, t in zip(o.geometry, o.tags) if (t.get("natural") == "water" or t.get("water") in ("pond", "lake", "river")) and g.geom_type in ("Polygon", "MultiPolygon")]


@functools.cache
def ponds(): return shapely.unary_union([shapely.make_valid(g) for t, g in wet(osm()) if g.area > 400])


def water():
    """Every mapped pond and stream surface, level, with its height read from the terrain inside it."""
    o = osm(); dem = Dem("dem_raw"); V, I, n, info = [], [], 0, []
    for t, g in wet(o):
        for p in getattr(g, "geoms", [g]):
            if p.is_empty or p.area < 60: continue
            core = p.buffer(-3); core = core if not core.is_empty else p; b = core.bounds; q = np.random.default_rng(1).uniform(b[:2], b[2:], (4000, 2)); q = q[shapely.contains_xy(core, q[:, 0], q[:, 1])]; z = float(np.median(dem(q[:, 0], q[:, 1]))) if len(q) else float(dem([p.centroid.x], [p.centroid.y])[0])
            p = p.simplify(.15).buffer(.9, join_style=2, mitre_limit=2)      # it reaches in under the bank, or the sky shows through below the edge of the land
            if p.geom_type != "Polygon": p = max(p.geoms, key=lambda q: q.area)
            rings = [np.asarray(r.coords)[:-1, :2] for r in (p.exterior, *p.interiors)]; v = np.concatenate(rings); f = earcut.triangulate_float64(v, np.cumsum([len(r) for r in rings]).astype("u4")).reshape(-1, 3); a, b2, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; cw = (b2[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b2[:, 1] - a[:, 1]) < 0; f[cw] = f[cw][:, ::-1]
            V.append(np.c_[v, np.full(len(v), z + .02)]); I.append(f + n); n += len(v); info.append(dict(name=t.get("name"), area=round(p.area), level=round(z, 2), y=round(z + .02, 3), box=[round(q, 1) for q in p.bounds]))
    b = gzip.compress(blob(dict(pos=np.concatenate(V).astype("<f4"), idx=np.concatenate(I).astype("<u4")), dict(water=info)), 9); (SITE / "far" / "water.bin.gz").write_bytes(b); print("water", len(info), "surfaces", [i for i in info if i["area"] > 5000])


if __name__ == "__main__":
    (SITE / "far").mkdir(parents=True, exist_ok=True); Q = sorted({(i // 4, j // 4) for i, j in grid()}); water()
    with ProcessPoolExecutor(6) as ex:
        S = 0
        for ij, t, l, b, c in ex.map(square, Q): S += b + c; print(ij, "trees", t, "lamps", l, f"land {b/1e3:.0f} KB picture {c/1e3:.0f} KB", flush=True)
    print(len(Q), "squares", f"{S/1e6:.1f} MB")
