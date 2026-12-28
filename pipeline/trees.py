"""One tree list from four records: City street and park trees, Arnold Arboretum, OpenStreetMap, and trees the 2021
lidar shows that nobody lists. Heights and crown sizes are measured from the lidar for all of them.

Writes data/work/trees.parquet: x, y, ground, height, crown radius, dbh, species, source."""
import json, re, sys
from concurrent.futures import ProcessPoolExecutor
import geopandas as gpd, numpy as np, pandas as pd, shapely
from scipy import ndimage
from scipy.spatial import cKDTree
from geo import *
from terrain import Dem
from viz import cloud

C = 0.5
def cell(b):
    """Tree tops in one 250 m square, from a canopy height grid of vegetation points."""
    x0, y0 = b; pad = 14; P, A = cloud(x0 - pad, y0 - pad, x0 + 250 + pad, y0 + 250 + pad)
    m = (A[:, 0] >= 3) & (A[:, 0] <= 5)
    if m.sum() < 30: return []
    every, back, K = P[A[:, 0] != 2], A[A[:, 0] != 2, 2], None; P = P[m]; h = P[:, 2] - Dem("dem_raw")(P[:, 0], P[:, 1]); ok = (h > 2) & (h < 42); P, h = P[ok], h[ok]
    n = int((250 + 2 * pad) / C); ix = ((P[:, 0] - x0 + pad) / C).astype(int).clip(0, n - 1); iy = ((P[:, 1] - y0 + pad) / C).astype(int).clip(0, n - 1)
    g = np.zeros((n, n)); np.maximum.at(g, (iy, ix), h); g = np.maximum(g, ndimage.median_filter(g, 3))
    s = ndimage.gaussian_filter(g, 1.6)
    # Taller trees have wider crowns, so the search window grows with height.
    top = np.zeros_like(s, bool)
    for lo, hi, r in ((3, 8, 2.0), (8, 14, 3.0), (14, 20, 4.0), (20, 45, 5.0)):
        k = int(r / C); yy, xx = np.mgrid[-k:k+1, -k:k+1]
        top |= (s == ndimage.maximum_filter(s, footprint=xx**2 + yy**2 <= k * k)) & (s >= lo) & (s < hi)
    lab, cnt = ndimage.label(top)
    if not cnt: return []
    ctr = np.array(ndimage.center_of_mass(top, lab, range(1, cnt + 1)))
    vy, vx = np.nonzero(g > 2); d, i = cKDTree(ctr).query(np.c_[vy, vx], distance_upper_bound=11 / C)
    ok = np.isfinite(d); area = np.bincount(i[ok], minlength=cnt) * C * C
    out = []
    for q, (cy, cx) in enumerate(ctr):
        x, y = x0 - pad + (cx + .5) * C, y0 - pad + (cy + .5) * C
        if x0 <= x < x0 + 250 and y0 <= y < y0 + 250 and area[q] > 3:
            mine = ok & (i == q)
            hh = g[vy[mine], vx[mine]]
            top_h, r = float(np.percentile(hh, 98)), float(np.sqrt(area[q] / np.pi)); K = K or cKDTree(every[:, :2]); near = np.array(K.query_ball_point([x, y], max(1.5, min(r, 5))), int)
            near = near[every[near, 2] - every[near, 2].max() > -.7 * top_h]      # the upper part, clear of parked cars and fences
            out.append((x, y, top_h, r, float((back[near] == 1).mean()) if len(near) > 5 else 0.0))
    return out


def dbh_cm(v, rng):
    try: n = float(v)
    except (TypeError, ValueError): n = 0
    if n > 0: return min(n, 80) * 2.54
    m = re.findall(r"\d+", rng or ""); return (sum(map(float, m)) / len(m) * 2.54) if m else np.nan


if __name__ == "__main__":
    (xa, xb), (ya, yb) = ll([WEST, EAST], [SOUTH, NORTH])
    sq = [(x, y) for x in range(-1750, 2000, 250) for y in range(-2750, 2750, 250)]
    # Reading the laser survey is the slow part, so its result is kept. "trees.py match" only pairs it with the records again.
    if "match" in sys.argv[1:]: L = np.load(WORK / "crowns.npy")
    else:
        with ProcessPoolExecutor(6) as ex: L = np.array([t for r in ex.map(cell, sq, chunksize=4) for t in r])
        np.save(WORK / "crowns.npy", L)
    # A laser pulse comes back several times from leaves and twigs, but once from a wall, a pole or a chimney. Real street trees almost never pass .7.
    solid = L[:, 4] > .7; print("lidar tree tops", len(L), "of which solid things, left out", solid.sum()); L = L[~solid]
    t = geojson(RAW / "city/trees.geojson", ["id", "spp_com", "spp_bot", "dbh", "dbh_range", "park"])
    bad = t.spp_bot.fillna("").str.contains("Empty|Planting|Scheduled|Stump|Removed|Vacant|Proposed", case=False) | t.spp_com.fillna("").str.contains("Empty|Planting|Scheduled|Stump|Removed|Vacant", case=False)
    in_box = (t.geometry.x > xa) & (t.geometry.x < xb) & (t.geometry.y > ya) & (t.geometry.y < yb)
    print("city rows in box", in_box.sum(), "not standing trees", (bad & in_box).sum()); t = t[in_box & ~bad]
    city = pd.DataFrame(dict(x=t.geometry.x, y=t.geometry.y, species=t.spp_bot, common=t.spp_com, dbh=[dbh_cm(a, b) for a, b in zip(t.dbh, t.dbh_range)], src="city", rid=t.id.astype(str)))
    a = esri(RAW / "arboretum/plants.json", ["ACC_NUM_AND_QUAL", "GENUS", "SPECIES", "SCIENTIFIC_NAME", "COMMON_NAME", "FAMILY", "HABIT", "DBH_NUM", "HEIGHT_NUM", "HEIGHT_UNIT", "SPREAD_NUM", "SPREAD_UNIT", "NUM_PLTS", "PLANT_DT", "MEASURE_DT", "IS_MASS", "IS_DEAD", "IS_NURSERY"])
    a = a[(a.IS_DEAD.fillna(0) == 0) & (a.IS_NURSERY.fillna(0) == 0)]
    arb = pd.DataFrame(dict(x=a.geometry.x, y=a.geometry.y, species=a.SCIENTIFIC_NAME, common=a.COMMON_NAME, dbh=a.DBH_NUM, src="arboretum", rid=a.ACC_NUM_AND_QUAL, habit=a.HABIT, genus=a.GENUS, family=a.FAMILY))
    unit = lambda u: u.map({"meters": 1, "feet": .3048, "centimeters": .01, "inches": .0254}); year = lambda c: pd.to_datetime(pd.to_numeric(c, errors="coerce"), unit="ms", errors="coerce").dt.year
    arb["rec_h"] = pd.to_numeric(a.HEIGHT_NUM, errors="coerce") * unit(a.HEIGHT_UNIT); arb["rec_w"] = pd.to_numeric(a.SPREAD_NUM, errors="coerce") * unit(a.SPREAD_UNIT); arb["planted"], arb["seen"] = year(a.PLANT_DT), year(a.MEASURE_DT)
    arb["many"] = (a.IS_MASS.fillna(0) == 1) | (pd.to_numeric(a.NUM_PLTS, errors="coerce").fillna(1) > 1); arb.loc[~arb.rec_h.between(.03, 45), "rec_h"] = np.nan
    o = osm(); o = o[(o.kind == "node") & o.tags.map(lambda q: q.get("natural") == "tree")]
    ot = pd.DataFrame(dict(x=o.geometry.x, y=o.geometry.y, species=o.tags.map(lambda q: q.get("species") or q.get("genus")), common=None, dbh=np.nan, src="osm", rid=o.osm_id.astype(str)))
    if len(ot):
        near = cKDTree(np.r_[city[["x", "y"]].values, arb[["x", "y"]].values]).query(ot[["x", "y"]].values)[0]; ot = ot[near > 3]
    R = pd.concat([city, arb, ot], ignore_index=True)
    # Give each recorded tree the lidar crown nearest its trunk. Leaning crowns can be a few metres off.
    # Shrubs, vines and garden plants stand under taller trees, so they only take a crown that is as low as they are.
    shrub = R.habit.isin(["Shrub", "Vine", "Herbaceous", "Geophyte", "Intermediate (shrub/tree)"]).values; med = R[shrub].groupby("genus").rec_h.quantile(.9); lim = np.where(shrub, np.fmax(R.rec_h.fillna(R.genus.map(med)).fillna(1.5).values * 1.5, 2.5) + .5, 99.0); lim[(R.habit == "Intermediate (shrub/tree)").values] = np.fmax(lim[(R.habit == "Intermediate (shrub/tree)").values], 8)
    T = cKDTree(L[:, :2]); d, i = T.query(R[["x", "y"]].values, k=3); used = np.zeros(len(L), bool); H = np.full(len(R), np.nan); K = np.full(len(R), np.nan)
    for r in np.argsort(d[:, 0]):
        for dd, ii in zip(d[r], i[r]):
            if dd < max(2.5, L[ii, 3] * .9) and not used[ii] and L[ii, 2] <= lim[r]: used[ii] = True; H[r], K[r] = L[ii, 2], L[ii, 3]; break
    # Unlisted lidar crowns that belong to a listed trunk (a second top in the same crown) are not new trees.
    listed = cKDTree(R[["x", "y"]].values[~shrub | np.isfinite(H)]); dist = listed.query(L[:, :2])[0]; new = ~used & (dist > np.maximum(2.5, L[:, 3] * .8))
    P = pd.DataFrame(dict(x=L[new, 0], y=L[new, 1], species=None, common=None, dbh=np.nan, src="lidar", rid=[f"L{int(x*10)}_{int(y*10)}" for x, y in L[new, :2]]))
    R["height"], R["crown"] = H, K; P["height"], P["crown"] = L[new, 2], L[new, 3]
    R = pd.concat([R, P], ignore_index=True); R["ground"] = Dem()(R.x, R.y); R["measured"] = R.height.notna()
    R.to_parquet(WORK / "trees.parquet"); print(R.groupby("src").agg(n=("x", "size"), measured=("measured", "sum"), h=("height", "median"), crown=("crown", "median")))
