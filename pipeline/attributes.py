"""Join each building to its lot, address, materials, measured roof colour, street front and shop names.

Writes data/work/buildings.parquet. No owner or mailing field is read anywhere in this pipeline."""
import re, pickle
import geopandas as gpd, numpy as np, pandas as pd, shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point
from geo import *
from terrain import Dem
import imagery as im

WALL = {"M - Vinyl": "clapboard", "F - Frame/Clapbrd": "clapboard", "W - Wood Shake": "shingle", "B - Brick/Stone": "brick", "C - Cement Board": "clapboard",
 "01 - Brick": "brick", "A - Asbestos": "shingle", "09 - Wood Siding": "clapboard", "S - Stucco": "stucco", "P - Asphalt": "shingle", "10 - Alum/Vinyl": "clapboard",
 "03 - Poured Concr": "concrete", "K - Concrete": "concrete", "12 - Conc Block": "concrete", "U - Alum Siding": "clapboard", "02 - Stone": "stone", "04 - Precast Concr": "concrete",
 "11 - Metal Siding": "metal", "V - Brck/Stn Venr": "brick", "G - Glass": "glass", "08 - Stucco": "stucco", "06 - Metal/Glass": "glass", "05 - Concr & Glass": "glass",
 "15 - Corrug Siding": "metal", "16 - Cement Board": "clapboard", "07 - Stone/Marble": "stone"}
ROOF = {"A": "asphalt", "R": "rubber", "C": "gravel", "S": "slate", "T": "tile", "W": "wood", "O": "asphalt"}
norm = lambda s: re.sub(r"[^a-z0-9 ]", "", str(s or "").lower()).replace(" street", " st").replace(" avenue", " av").replace(" ave", " av").replace(" road", " rd").strip()
num = lambda v: pd.to_numeric(v, errors="coerce")


def lots():
    p = parcels(); p["main"] = p.pid == p.gis_id
    for c in ("yr_built", "res_floor", "land_sf", "total_value", "living_area", "yr_remodel"): p[c] = num(p[c])
    p.loc[~p.yr_built.between(1630, 2027), "yr_built"] = np.nan
    p = p.sort_values(["gis_id", "main", "total_value"], ascending=[True, False, False])
    mode = lambda s: s.dropna().mode().iloc[0] if s.notna().any() else None
    g = p.groupby("gis_id"); q = g.first()
    q["records"] = g.size(); q["total_value"] = g.total_value.sum(); q["condo"] = g.lu.apply(lambda s: s.isin(["CD", "CM"]).any())
    for c in ("ext_fnished", "roof_cover", "roof_structure", "bldg_type"): q[c] = g[c].apply(mode)
    q["yr_built"] = g.yr_built.min(); q["storeys"] = g.res_floor.max()
    return q


def main():
    fp = gpd.read_parquet(WORK / "footprints.parquet"); roofs = pickle.load(open(WORK / "roofs.pkl", "rb"))
    b = fp[fp.fid.isin(roofs)].reset_index(drop=True); print("buildings", len(b))
    dem = Dem(); L = lots(); b["area"] = b.area
    # Lots for buildings the City footprints lack.
    P = parcels()[["gis_id", "geometry"]].drop_duplicates("gis_id"); no = b.gis_id.isna()
    j = gpd.sjoin(gpd.GeoDataFrame(b.loc[no, ["fid"]], geometry=b[no].representative_point()), P, predicate="within").drop_duplicates("fid").set_index("fid").gis_id
    b.loc[no, "gis_id"] = b[no].fid.map(j)
    b = b.join(L[[c for c in L.columns if c not in ("geometry", "gis_id")]], on="gis_id")
    # Heights: ground from the terrain, top and eave from the rebuilt roof.
    def ends(f):
        z = np.concatenate([r[0][:, 2] for k, r in roofs[f]["surfaces"] if k == "RoofSurface"]); return z.max(), z.min(), np.median(z)
    b[["top", "low", "mid"]] = [ends(f) for f in b.fid]
    ring = [np.asarray(g.exterior.coords)[:, :2] if g.geom_type == "Polygon" else np.asarray(max(g.geoms, key=lambda q: q.area).exterior.coords)[:, :2] for g in b.geometry]
    b["gmin"], b["gmax"] = zip(*[(z.min(), z.max()) for z in (dem(r[:, 0], r[:, 1]) for r in ring)])
    b["height"] = b.top - b.gmin
    kinds = {f: roofs[f]["attr"] for f in b.fid}
    def flat(f):
        a = t = 0
        for k, r in roofs[f]["surfaces"]:
            if k != "RoofSurface": continue
            q = r[0]; n = np.zeros(3)
            for i in range(len(q)): n += np.cross(q[i] - q[0], q[(i + 1) % len(q)] - q[0])
            s = np.linalg.norm(n) / 2; t += s; a += s if s and abs(n[2]) / np.linalg.norm(n) > .985 else 0
        return a / t if t else 1
    b["flat"] = [flat(f) for f in b.fid]
    main_ = b.groupby("gis_id").area.transform("max") == b.area; b["main"] = main_ | b.gis_id.isna() | ((b.kind != "OUTBLDG") & (b.area > 55))
    # Measured roof colour, and how green it looks (a tree over the roof spoils the reading).
    img = np.load(WORK / "imagery.npy"); H = img.shape[1]; col = np.full((len(b), 3), np.nan)
    import rasterio.features; from rasterio.transform import Affine
    for i, g in enumerate(b.geometry):
        e = g.buffer(-.9); e = g if e.is_empty else e; x0, y0, x1, y1 = e.bounds
        c0, r0 = int((x0 - im.X0) / .5), int((y0 - im.Y0) / .5); w, h = int((x1 - x0) / .5) + 2, int((y1 - y0) / .5) + 2
        if c0 < 0 or r0 < 0 or c0 + w > img.shape[2] or r0 + h > H: continue
        m = rasterio.features.rasterize([e], (h, w), transform=Affine(.5, 0, im.X0 + c0 * .5, 0, .5, im.Y0 + r0 * .5), dtype="uint8") == 1
        px = img[:, r0:r0 + h, c0:c0 + w][:, m].astype(float)
        if px.shape[1] < 6: continue
        nd = (px[3] - px[0]) / (px[3] + px[0] + 1); lum = px[:3].mean(0); ok = (nd < .12) & (lum > np.percentile(lum, 35))
        if ok.sum() >= 5: col[i] = np.median(px[:3, ok], 1)
    b[["rr", "rg", "rb"]] = col
    # Address points from the City's address system.
    a = esri(RAW / "city/addresses.json", ["full_address", "street_number", "full_street_name", "street_number_sort", "unit", "parcel_id", "zip_code"])
    a = a[a.unit.isna() | (a.unit == "")]; s = gpd.sjoin(a, b[["fid", "geometry"]], predicate="within")
    first = s.sort_values("street_number_sort").groupby("fid"); b["address"] = b.fid.map(first.full_address.first()); b["street"] = b.fid.map(first.full_street_name.agg(lambda q: q.mode().iloc[0]))
    fill = b.address.isna() & b.main; pa = a.sort_values("street_number_sort").groupby("parcel_id")
    b.loc[fill, "address"] = b[fill].gis_id.map(pa.full_address.first()); b.loc[fill, "street"] = b[fill].gis_id.map(pa.full_street_name.first())
    # The street each building faces: its own street by name, or else the nearest one.
    st = geojson(RAW / "city/streets_sam.geojson", ["pre_dir", "st_name", "st_type", "suf_dir"])
    st["n"] = [norm(" ".join(v for v in r[:4] if isinstance(v, str))) for r in st.itertuples(index=False)]; st = st[st.geometry.notna()].reset_index(drop=True); assert len(set(st.n)) > 1000, "street names were not read"
    by = {k: shapely.unary_union(v.geometry.tolist()) for k, v in st.groupby("n")}; tree = st.sindex; own = 0
    face = np.full((len(b), 2), np.nan); front = np.full(len(b), np.nan)
    for i, (g, n) in enumerate(zip(b.geometry, b.street)):
        c = g.centroid; ln = by.get(norm(n)) if isinstance(n, str) else None
        if ln is None or ln.distance(c) > 90: k = tree.nearest(c, return_all=False)[1][0]; ln = st.geometry[k]
        else: own += 1
        q = ln.interpolate(ln.project(c)) if ln.geom_type == "LineString" else shapely.ops.nearest_points(ln, c)[0]
        v = np.array([q.x - c.x, q.y - c.y]); d = np.hypot(*v)
        if d > .1: face[i] = v / d; front[i] = d
    b["fx"], b["fy"] = face.T; b["street_d"] = front
    b["wall"] = b.ext_fnished.map(WALL); b["wall_src"] = np.where(b.wall.notna(), "record", "estimate")
    b["roof"] = b.roof_cover.map(lambda v: ROOF.get(str(v)[:1]) if v else None); b["roof_src"] = np.where(b.roof.notna(), "record", "estimate")
    cls = b.structure_class.fillna("").str[:1]; t = b.bldg_type.fillna("").str
    b["wall"] = b.wall.fillna(pd.Series(np.select([cls.isin(["C", "B", "A"]), cls == "E", b.kind == "OUTBLDG", b.area > 450], ["brick", "metal", "clapboard", "brick"], "clapboard"), index=b.index))
    b["roof"] = b.roof.fillna(pd.Series(np.where(b.flat > .6, "rubber", "asphalt"), index=b.index))
    height_storeys = ((b.mid - b.gmin) / 3.05).round().clip(1, 40); b["storeys_src"] = np.where(b.storeys.notna() & b.main, "record", "estimate")
    b["levels"] = np.where(b.storeys.notna() & b.main, b.storeys, height_storeys)
    wood = b.wall.isin(["clapboard", "shingle", "stucco"]); lu = b.lu.fillna("")
    church = t.contains("CHURCH"); retail = t.contains("RETAIL|RET/|STORE|RESTAURANT|RES /COMM") | b.lu_desc.fillna("").str.contains("RET|STORE|REST|COMMERCIAL USE")
    b["style"] = np.select([~b.main & (b.area < 90), church, retail & (b.area < 2500), (t.startswith("DK") | ((lu == "R3") & (b.levels >= 3))) & wood, t.startswith(("RM", "RE", "TH")) & ~wood,
        lu.isin(["E", "EA"]) | (t.contains("SCHOOL|HOSPITAL|COLLEGE|LIBRARY|FIRE")), lu.isin(["I", "C", "CC", "CP", "CL"]), (b.levels >= 3) & ~wood, wood & (b.yr_built < 1905) & (b.flat < .5)],
        ["shed", "church", "shop", "decker", "row", "institution", "commercial", "apartment", "victorian"], "house")
    keep = ["fid", "gis_id", "geometry", "src", "area", "main", "address", "street", "lu", "lu_desc", "bldg_type", "yr_built", "yr_remodel", "storeys", "levels", "storeys_src", "land_sf", "living_area", "total_value", "records", "condo",
            "res_units", "ext_fnished", "roof_cover", "roof_structure", "wall", "wall_src", "roof", "roof_src", "rr", "rg", "rb", "style", "flat", "top", "low", "mid", "gmin", "gmax", "height", "fx", "fy", "street_d", "kind"]
    b = b[keep]; b.to_parquet(WORK / "buildings.parquet")
    for c in ("style", "wall", "roof", "wall_src", "roof_src"): print(c, b[b.main][c].value_counts().to_dict())
    print("address", b[b.main].address.notna().mean().round(3), "year", b[b.main].yr_built.notna().mean().round(3), "roof colour", b.rr.notna().mean().round(3))


if __name__ == "__main__": main()
