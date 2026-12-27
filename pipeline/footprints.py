"""Building footprints: City roof parts merged into buildings, plus any 2021 lidar building no footprint covers.

Writes data/work/footprints.parquet and the roof part table used by the accuracy checks."""
import geopandas as gpd, numpy as np, pandas as pd, shapely
from scipy import ndimage
from shapely.geometry import Polygon, box
from geo import *
from viz import cloud


def merged():
    r = roof_parts(); r["geometry"] = r.geometry.map(lambda g: polys(shapely.make_valid(g)))
    r = r[(r.area > 1.0) & ~r.IEL_TYPE.isin(["OVHD-WALKWAY", "FOUNDATION", "RUIN", "CONSTRUCT"])].reset_index(drop=True)
    p = parcels()[["gis_id", "geometry"]].drop_duplicates("gis_id").reset_index(drop=True)
    o = gpd.overlay(r[["OBJECTID", "geometry"]], p, how="intersection", keep_geom_type=True)
    o["a"] = o.area; best = o.sort_values("a").groupby("OBJECTID").gis_id.last()
    r["gis_id"] = r.OBJECTID.map(best)
    # Parts of one lot that touch form one building.
    i, j = r.sindex.query(r.geometry.buffer(0.05), predicate="intersects")
    same = (i < j) & (r.gis_id.values[i] == r.gis_id.values[j]) & pd.notna(r.gis_id.values[i])
    out = (r.IEL_TYPE == "OUTBLDG").values; same &= out[i] == out[j]
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    _, lab = connected_components(coo_matrix((np.ones(same.sum()), (i[same], j[same])), (len(r), len(r))), directed=False)
    r["b"] = lab
    # The snap grid closes hairline gaps between parts without moving walls.
    g = r.groupby("b").agg(gis_id=("gis_id", "first"), kind=("IEL_TYPE", "first"), use=("PART_USE", "first"),
        top_ft=("ROOF_ELEV_2010", "max"), grd_ft=("GRND_ELEV_2010", "min"), parts=("OBJECTID", list), geometry=("geometry", lambda s:
        polys(shapely.unary_union([x.buffer(0.03, join_style=2) for x in s]).buffer(-0.03, join_style=2)))).reset_index(drop=True)
    g = gpd.GeoDataFrame(g, geometry="geometry").explode(index_parts=False).reset_index(drop=True)
    g = g[g.area > 3].reset_index(drop=True); g["src"] = "city"
    r.to_parquet(WORK / "roof_parts.parquet")
    return g


def missing(g, osm_b):
    """Clusters of lidar building points that no footprint covers, matched to OSM or outlined directly."""
    c = 0.5; x0, y0, x1, y1 = [int(v) for v in (-1720, -2790, 1960, 2660)]
    found = []
    tree = g.sindex
    for bx in range(x0, x1, 500):
        P0 = None
        for by in range(y0, y1, 500):
            P, A = cloud(bx - 20, by - 20, bx + 520, by + 520)
            m = (A[:, 0] == 6); P = P[m]
            if len(P) < 100: continue
            n = 1080; ix = ((P[:, 0] - bx + 20) / c).astype(int).clip(0, n - 1); iy = ((P[:, 1] - by + 20) / c).astype(int).clip(0, n - 1)
            hit = np.zeros((n, n), bool); hit[iy, ix] = True
            import rasterio.features, rasterio.transform
            T = rasterio.transform.Affine(c, 0, bx - 20, 0, c, by - 20)
            near = [x.buffer(1.0) for x in g.geometry.iloc[tree.query(box(bx - 20, by - 20, bx + 520, by + 520))]]
            if near: hit &= rasterio.features.rasterize(near, (n, n), transform=T, fill=0, dtype="uint8") == 0
            hit = ndimage.binary_opening(ndimage.binary_closing(hit, iterations=2), iterations=3)
            for s, v in rasterio.features.shapes(hit.astype("uint8"), hit, transform=T):
                q = shape(s); cx, cy = q.centroid.x, q.centroid.y
                if q.area > 18 and bx <= cx < bx + 500 and by <= cy < by + 500: found.append(q)
    rows = []
    for q in found:
        k = osm_b.sindex.query(q, predicate="intersects"); src, geom, oid = "lidar", None, None
        if len(k):
            z = max(k, key=lambda i: osm_b.geometry.iloc[i].intersection(q).area); o = osm_b.geometry.iloc[z]
            if o.intersection(q).area > .5 * q.area:
                new = polys(o.difference(shapely.unary_union(g.geometry.iloc[g.sindex.query(o)].buffer(.05).tolist()))).buffer(-.4, join_style=2).buffer(.4, join_style=2)
                if new.area > 15: src, geom = "osm", new
        if geom is None:                                   # square up the raster outline
            rect = q.minimum_rotated_rectangle
            geom = rect if q.area / rect.area > .8 else q.buffer(.4).simplify(.8).buffer(-.4, join_style=2)
            geom = polys(shapely.make_valid(geom))
        for w in getattr(geom, "geoms", [geom]):
            if w.area > 15: rows.append(dict(gis_id=None, kind="BLDG", use=None, top_ft=None, grd_ft=None, parts=[], geometry=w, src=src))
    return gpd.GeoDataFrame(rows, geometry="geometry")


if __name__ == "__main__":
    g = merged(); print("city buildings", len(g))
    o = osm(); o = o[o.tags.map(lambda t: "building" in t) & o.geom_type.isin(["Polygon", "MultiPolygon"])].reset_index(drop=True)
    m = missing(g, o); print("added from 2021 lidar", len(m), m.src.value_counts().to_dict(), "area", round(m.area.sum()))
    g = pd.concat([g, m], ignore_index=True)
    # Keep new outlines from overlapping each other.
    g = g[~g.geometry.to_wkb().duplicated()].reset_index(drop=True)
    g["fid"] = np.arange(len(g)); g.to_parquet(WORK / "footprints.parquet"); print("total", len(g))
