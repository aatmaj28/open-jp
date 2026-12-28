"""Garden and retaining walls that follow the ground. The City model gives where each wall stands, but one flat top for its whole length, often metres too high.
Here the outline is kept and the height is read again from the 2021 lidar: laser points on top of the wall, above the higher side of the ground.
Where too few points hit a thin wall, it gets a plain low height and counts as estimated. usage: walls.py [part/parts], then walls.py join"""
import pickle, sys
import mapbox_earcut as earcut, numpy as np, shapely
from scipy.ndimage import maximum_filter, minimum_filter
from geo import *
from area import grid
from terrain import Dem
from viz import cloud

LOW = .5


def fit(m, P, D, hi, lo):
    v, f = m["v"], m["f"].reshape(-1, 3); a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; n = np.cross(b - a, c - a); top = n[:, 2] > .5 * np.linalg.norm(n, axis=1).clip(1e-9)
    if not top.any(): return None
    g = shapely.unary_union(shapely.make_valid(shapely.polygons(np.stack([a, b, c], 1)[top][:, :, :2]))).buffer(.04, join_style="mitre").buffer(-.03, join_style="mitre").simplify(.05); out = []
    for p in getattr(g, "geoms", [g]):
        if p.geom_type != "Polygon" or p.area < .08: continue
        r = np.asarray(shapely.segmentize(shapely.geometry.polygon.orient(shapely.Polygon(p.exterior), 1), 4).exterior.coords)[:-1, :2]; x0, y0, x1, y1 = p.bounds; i0, i1 = np.searchsorted(P[:, 0], [x0, x1]); q = P[i0:i1]; q = q[(q[:, 1] > y0) & (q[:, 1] < y1)]; q = q[shapely.contains_xy(p, q[:, 0], q[:, 1])]; h = np.zeros(0)
        if len(q): h = q[:, 2] - hi(q[:, 0], q[:, 1]); h = h[(h > .12) & (h < 3.6)]
        got = len(h) >= min(12, max(5, .2 * p.length / 2)); t = float(np.percentile(h, 65)) if got else LOW; t = min(max(t, .3), 3.2); zt = hi(r[:, 0], r[:, 1]) + t; zb = lo(r[:, 0], r[:, 1]) - .5; k = len(r); s = np.arange(k); e = (s + 1) % k
        V = np.r_[np.c_[r, zb], np.c_[r, zt]]; F = [np.c_[s, e, e + k], np.c_[s, e + k, s + k]]; F.append(earcut.triangulate_float64(r, np.array([k], "u4")).reshape(-1, 3) + k); F = np.concatenate(F); u = F[2 * k:]; A, B, C = V[u[:, 0]], V[u[:, 1]], V[u[:, 2]]; cw = (B[:, 0] - A[:, 0]) * (C[:, 1] - A[:, 1]) - (C[:, 0] - A[:, 0]) * (B[:, 1] - A[:, 1]) < 0; u[cw] = u[cw][:, ::-1]; F[2 * k:] = u
        out.append(dict(v=V, f=F, h=t, seen=got))
    return out or None


def main(k=0, n=1):
    D = Dem(); w = 3; hi, lo = Dem(), Dem(); hi.z = maximum_filter(D.z, w); lo.z = minimum_filter(D.z, w); W = [m for m in pickle.load(open(WORK / "models.pkl", "rb")) if m["type"] == "Wall"]; c = np.array([m["v"][:, :2].mean(0) for m in W]); T = sorted(grid()); R = []; seen = made = 0
    for i, j in T[k::n]:
        s = np.nonzero((c[:, 0] // 250 == i) & (c[:, 1] // 250 == j))[0]
        if not len(s): continue
        P, A = cloud(i * 250 - 15, j * 250 - 15, i * 250 + 265, j * 250 + 265); m = np.isin(A[:, 0], (1, 2, 6)) & (A[:, 1] == A[:, 2]); P = P[m]; P = P[(P[:, 2] - D(P[:, 0], P[:, 1])) < 6]; P = P[np.argsort(P[:, 0])]
        for q in s:
            for o in fit(W[q], P, D, hi, lo) or []: R.append(o); made += 1; seen += o["seen"]
    pickle.dump(R, open(WORK / f"walls_{k}.pkl", "wb")); print(f"part {k + 1} of {n}: {made} walls, {seen} with a height measured by laser", flush=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["join"]:
        L = sorted(WORK.glob("walls_*.pkl")); R = [r for f in L for r in pickle.load(open(f, "rb"))]; pickle.dump(R, open(WORK / "walls.pkl", "wb")); h = np.array([r["h"] for r in R]); print(len(R), "walls;", sum(r["seen"] for r in R), "measured; height above the higher ground, middle and 95th percentile", np.percentile(h, [50, 95]).round(2)); [f.unlink() for f in L]
    else: main(*map(int, sys.argv[1].split("/"))) if len(sys.argv) > 1 else main()
