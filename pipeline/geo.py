"""Load each source layer as a GeoDataFrame in local metres. Only whitelisted fields leave this file."""
import json, zipfile
import geopandas as gpd, numpy as np, pandas as pd, shapely
from pyproj import Transformer
from shapely.geometry import LineString, MultiLineString, Point, Polygon, shape
from shapely.ops import transform
from common import *

CFG = json.loads((ROOT / "config.json").read_text())
OX, OY = CFG["origin_ft"]
_t = Transformer.from_crs(4326, 2249, always_xy=True)


def ll(lon, lat):
    x, y = _t.transform(lon, lat)
    return (np.asarray(x) - OX) * FT, (np.asarray(y) - OY) * FT


def ll_geom(g):
    return transform(lambda x, y, z=None: ll(x, y), shapely.force_2d(g))


def geojson(path, fields):
    d = zipfile.ZipFile(path) if str(path).endswith(".zip") else None
    j = json.loads(d.read(next(n for n in d.namelist() if n.endswith("json"))) if d else path.read_text())
    w, s, e, n = WEST - .012, SOUTH - .009, EAST + .012, NORTH + .009
    rows = []
    for f in j["features"]:
        g = f["geometry"]
        if not g or not g.get("coordinates"): continue
        g = shape(g)
        if g.is_empty: continue
        a, b, c, dd = g.bounds
        if c < w or a > e or dd < s or b > n: continue
        rows.append([f["properties"].get(k) for k in fields] + [ll_geom(g)])
    return gpd.GeoDataFrame(pd.DataFrame(rows, columns=[*fields, "geometry"]), geometry="geometry")


def streets():
    """The City's road surface, and the traffic islands in it. The islands are recorded in the same layer, but nobody drives on them."""
    g = esri(RAW / "city/cad_roads.json", ["TYPE"]); k = g.TYPE == "RD-TRAF-ISLAND"; return g[~k].reset_index(drop=True), g[k].reset_index(drop=True)


def esri(path, fields):
    j = json.loads(path.read_text()); assert j["crs"] == 2249
    q = lambda r: (np.asarray(r, float)[:, :2] - (OX, OY)) * FT
    rows = []
    for f in j["features"]:
        g = f.get("geometry")
        if not g: continue
        if "x" in g:
            if not np.isfinite(float(g["x"] or "nan")): continue
            o = Point((g["x"] - OX) * FT, (g["y"] - OY) * FT)
        elif "paths" in g: o = MultiLineString([q(p) for p in g["paths"] if len(p) > 1])
        elif "rings" in g:
            rings = [q(r) for r in g["rings"] if len(r) > 3]
            if not rings: continue
            area = [np.sum(r[:-1, 0] * r[1:, 1] - r[1:, 0] * r[:-1, 1]) / 2 for r in rings]
            shells = [Polygon(r) for r, a in zip(rings, area) if a < 0]; holes = [Polygon(r) for r, a in zip(rings, area) if a > 0]
            if not shells: shells, holes = holes, []
            o = shapely.make_valid(shapely.unary_union(shells))
            if holes: o = o.difference(shapely.make_valid(shapely.unary_union([shapely.make_valid(h) for h in holes])))
            o = polys(o)
        else: continue
        if not o.is_empty: rows.append([f["attributes"].get(k) for k in fields] + [o])
    return gpd.GeoDataFrame(pd.DataFrame(rows, columns=[*fields, "geometry"]), geometry="geometry")


def polys(g):
    """Only the polygon parts of a geometry."""
    if g.geom_type in ("Polygon", "MultiPolygon"): return g
    return shapely.unary_union([p for p in getattr(g, "geoms", []) if p.geom_type in ("Polygon", "MultiPolygon")])


PARCEL = ["pid", "gis_id", "cm_id", "full_address", "st_num", "st_num2", "st_name", "unit_num", "bldg_seq", "num_bldgs", "lu", "lu_desc",
          "bldg_type", "res_floor", "res_units", "com_units", "rc_units", "land_sf", "gross_area", "living_area", "total_value", "yr_built",
          "yr_remodel", "structure_class", "roof_structure", "roof_cover", "ext_fnished"]
def parcels(): return esri(RAW / "city/parcels.json", PARCEL)
def roof_parts(): return geojson(RAW / "city/roof_breaks.zip", ["OBJECTID", "PART_USE", "GRND_ELEV_2010", "ROOF_ELEV_2010", "BLDG_HGT_2010", "IEL_TYPE", "Added"])
def neighborhoods(): return geojson(RAW / "city/neighborhoods.geojson", ["name"])


def osm():
    """OSM elements with tags, geometry as shapely in local metres."""
    rows = []
    for e in json.loads((RAW / "osm/osm.json").read_text())["elements"]:
        t = e.get("tags")
        if not t: continue
        if e["type"] == "node": g = Point(*ll(e["lon"], e["lat"]))
        elif e["type"] == "way":
            c = [(p["lon"], p["lat"]) for p in e.get("geometry", []) if p]
            if len(c) < 2: continue
            p = np.c_[ll(*np.array(c).T)]
            closed = len(c) > 3 and c[0] == c[-1]
            line = ("highway" in t or "barrier" in t or "railway" in t) and t.get("area") != "yes"
            g = polys(shapely.make_valid(Polygon(p))) if closed and not line else LineString(p)
        else:
            if t.get("type") != "multipolygon": continue
            ways = {"outer": [], "inner": []}
            for m in e.get("members", []):
                if m["type"] == "way" and m.get("geometry"):
                    c = np.array([(p["lon"], p["lat"]) for p in m["geometry"] if p])
                    if len(c) > 1: ways["inner" if m.get("role") == "inner" else "outer"].append(LineString(np.c_[ll(*c.T)]))
            mk = lambda w: shapely.unary_union(list(shapely.polygonize([shapely.unary_union(w)]).geoms)) if w else Polygon()
            g = mk(ways["outer"]).difference(mk(ways["inner"]))
        if not g.is_empty: rows.append((e["type"], e["id"], t, g))
    return gpd.GeoDataFrame(pd.DataFrame(rows, columns=["kind", "osm_id", "tags", "geometry"]), geometry="geometry")
