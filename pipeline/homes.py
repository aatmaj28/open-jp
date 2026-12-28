"""What the cards, the search box and the colored maps read: one record for every building on the map, every address, street and named place, and the lot lines.

Writes public/data/homes.bin.gz (buildings, in the order the browser draws them), find.bin.gz (search) and lots.bin.gz (lot lines).
No owner, mailing or occupancy field is read here or anywhere before. usage: homes.py, after shells.py and transit.py"""
import collections, gzip, json, re
import geopandas as gpd, numpy as np, pandas as pd, shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, unary_union
from area import SITE, TILES, grid
from geo import *
from pack import blob
from terrain import Dem

X0, Y0 = -2600, -3600                                         # corner that stored positions are counted from, in metres
two = lambda a: (lambda v: np.concatenate([v & 255, v >> 8]).astype("u1"))(np.asarray(a).astype("<i8") & 65535)
class S2(np.ndarray): pass


def save(name, arrays, meta):
    """The same container as pack.py. Arrays marked s2 are two-byte numbers stored as differences, low bytes first, which packs far smaller."""
    head, blobs, off = {}, [], 0
    for k, a in arrays.items():
        if isinstance(a, tuple): v = np.asarray(a[1]).round().astype("i8"); b = two(np.diff(v, prepend=0)).tobytes(); t, n = "s2", len(b)
        else: a = np.ascontiguousarray(a); b = a.tobytes(); t, n = a.dtype.str[1:], int(a.size)
        head[k] = [t, off, n]; b += b"\0" * (-len(b) % 4); blobs.append(b); off += len(b)
    h = json.dumps(dict(arrays=head, meta=meta), separators=(",", ":"), ensure_ascii=False).encode(); h += b" " * (-len(h) % 4); z = gzip.compress(np.uint32(len(h)).tobytes() + h + b"".join(blobs), 9); (SITE / name).write_bytes(z); print(name, f"{len(z) / 1e3:.0f} KB")


# The City's land use codes and descriptions in plain words, and the group each is colored as.
GROUP = ["No record", "One home", "Two homes", "Three homes", "Apartments and condos", "Homes over shops", "Shops and offices", "Industry", "Public, school, health or worship"]
LU = {"R1": ("One-family house", 1), "R2": ("Two-family house", 2), "R3": ("Three-family house", 3), "R4": ("Four to six apartments", 4), "A": ("Apartment building", 4), "CM": ("Condominiums", 4), "RC": ("Homes and shops or offices", 5), "RL": ("Residential land", 0), "C": ("Commercial", 6), "CC": ("Commercial condominium", 6), "CP": ("Commercial", 6), "CL": ("Commercial land", 6), "I": ("Industrial", 7), "E": ("Public or nonprofit", 8), "EA": ("Public or nonprofit", 8)}
SAY = {"SUBSD HOUSING S- 8": "Subsidized apartments", "APT 4-6 UNITS": "Four to six apartments", "OTHER EXEMPT BLDG": "Public or nonprofit building", "APT 7-30 UNITS": "Seven to thirty apartments", "COLLEGE (academic)": "College", "COMM MULTI-USE": "Several commercial uses", "HOSPITAL (exempt)": "Hospital", "STRIP CTR STORES": "Row of stores", "EXEMPT 121A PROP": "Affordable housing (chapter 121A)", "SCHOOL": "School", "CITY OF BOSTON": "City of Boston", "BOS HOUSING AUTHOR": "Boston Housing Authority", "MULTIPLE BLDGS/1 LOT": "Several buildings on one lot", "CHARITABLE Organization": "Charity", "OTHER PUBLIC LAND": "Public land", "RES ANCILL IMPROVEMT": "Side building of a home", "RET/WHSL/SERVICE": "Store or service", "REPAIR GARAGE": "Repair garage", "CHURCH, SYNAGOGUE": "House of worship", "OFFICE 1-2 STORY": "Offices", "OLD WHSE, GARAGE": "Warehouse or garage", "LABORATORY/Medical/Biology": "Laboratory", "LUXURY APARTMENT": "Apartment building", "OFFICE /Administration": "Offices", "REHAB /Convalescent facility": "Rehabilitation or nursing home", "U.S. GOVERNMENT": "Federal government", "RESTAURANT/Cafeteria": "Restaurant", "SERVICE Center/Retail": "Store or service", "RES LAND (Unusable)": "Residential land", "MEDICAL OFFICE": "Medical offices", "OFFICE: INDUSTRIAL": "Offices and industry", "WAREHOUSE /DISTRIB": "Warehouse", "BAR/TAVERN/PUB": "Bar", "RELIGIOUS Organization": "Religious organization", "CORRECTIONAL BLDG": "Correctional building", "ROOMING HOUSE": "Rooming house", "OFFICE 3-9 STORY": "Offices", "DORMITORY  bd": "Dormitory", "INDUSTRIAL LOFT": "Industrial loft", "BANK BUILDING": "Bank", "CELL CARRIER": "Phone mast site", "ADMINISTRATIVE BLDG": "Offices", "Laundromat /Cleaner": "Laundromat or cleaner", "FIRE STATION": "Fire station", "PRIV SCHOOL /COLLEGE": "Private school or college", "RECTORY, CONVENT": "Rectory or convent", "ELDERLY HOME": "Home for older people", "MEDICAL CLINIC Outpatient": "Clinic", "RESTAURANT/Lounge": "Restaurant", "RETAIL STORE DETACH": "Store", "ELEC SUBSTATION": "Electric substation", "SUPERMARKET": "Supermarket", "MACHINE SHOP (small)": "Machine shop",
       "COMMERCIAL LAND": "Commercial land", "Commonwealth of Mass": "State of Massachusetts", "POLICE STATION": "Police station", "WATER TREATMT PLANT": "Water works", "DORM /Residence Hall": "Dormitory", "ASSISTED LIVING/ Elderly": "Assisted living", "COMM PKG GARAGE": "Parking garage", "OLD MANUFACTURING": "Factory", "NEW MANUFACTURING": "Factory", "TRAINING /PRIV EDUC": "Private school or training", "DAY CARE": "Child care", "PARKING LOT": "Parking lot", "DORMITORY  rm": "Dormitory", "AUTO SUPPLY/Service": "Car parts or service", "MINI-STORAGE WHSE": "Self storage", "LABORATORY": "Laboratory", "OFFICE CLS A-": "Offices", "COM LAND (Secondary)": "Commercial land", "DAIRY": "Dairy", "FAST FOOD Restaurant": "Quick food", "SELF-SERV STATION": "Gas station", "BOTTLING PLANT": "Bottling plant", "APT 100+ UNITS": "More than 100 apartments", "ATHLETIC /SPORTS CTR": "Sports center", "PARKING GARAGE": "Parking garage", "ELEC POWER PLANT": "Power plant", "OFFICE (ATTACHED)": "Offices", "POSTAL SERVICE": "Post office", "NURSING /CONV HOME": "Nursing home", "DAY CARE CENTER": "Child care", "LIBRARY": "Library", "AUTO SALVAGE YARD": "Car salvage yard", "PRIV CITY CLUB": "Private club", "WAREHOUSE": "Warehouse", "BOST REDEVELOP AUTH": "Boston Redevelopment Authority", "CONDO PARKING (RES)": "Parking for condominiums", "SUBSD HOUSING S-202": "Subsidized homes for older people", "APARTMENT BLDG": "Apartment building", "SOCIAL CLUB": "Social club", "ACTIVITY/ Social Center": "Social center", "FOOD PROCESS PLANT": "Food plant", "EXM NON-PUBLIC LAND": "Land of a nonprofit"}
WALLS = {"M": "Vinyl siding", "F": "Clapboard", "W": "Wood shingle", "B": "Brick or stone", "C": "Cement board", "A": "Asbestos shingle", "S": "Stucco", "P": "Asphalt siding", "K": "Concrete", "U": "Aluminum siding", "V": "Brick or stone veneer", "G": "Glass", "01": "Brick", "02": "Stone", "03": "Poured concrete", "04": "Precast concrete", "05": "Concrete and glass", "06": "Metal and glass", "07": "Stone or marble", "08": "Stucco", "09": "Wood siding", "10": "Aluminum or vinyl", "11": "Metal siding", "12": "Concrete block", "15": "Corrugated siding", "16": "Cement board"}
ROOFS = {"A": "Asphalt shingle", "R": "Rubber", "C": "Tar and gravel", "S": "Slate", "T": "Tile", "W": "Wood shingle", "O": "Other"}
ZONES = ["No record", "One-family homes", "Two-family homes", "Three-family homes", "Row houses", "Apartments", "Shops and business", "Mixed use", "Industry", "Institutions and community", "Open space"]
def zone(use, kind):
    k = (kind or "").lower()
    if "open space" in (use or "").lower() or "conservation" in k: return 10
    for w, i in (("one-family", 1), ("two-family", 2), ("three-family", 3), ("row house", 4), ("multifamily", 5), ("apartment", 5)):
        if w in k: return i
    return {"Commercial": 6, "Mixed-Use": 7, "Industrial": 8, "Community/Institutional": 9, "Miscellaneous": 8}.get(use, 0)


def main():
    T = list(grid()); A = [(i, j, json.loads((TILES / f"b_{i}_{j}.json").read_text())["buildings"]) for i, j in T]; starts, B = [], []
    for i, j, l in A: starts.append([i, j, len(B)]); B += l
    f = SITE / "area.json"; f.write_text(json.dumps(json.loads(f.read_text()) | {"first": {f"{i},{j}": n for i, j, n in starts}}, separators=(",", ":")))      # the browser adds a tile's first number to the place in its list
    N = len(B); p = gpd.read_parquet(WORK / "buildings.parquet").drop_duplicates("fid").set_index("fid").reindex([b["a"]["id"] for b in B]); foot = [Polygon(b["foot"]) for b in B]; mid = np.array([[g.centroid.x, g.centroid.y] for g in foot]); num = lambda s: pd.to_numeric(s, errors="coerce").fillna(0).values
    code = p.lu.fillna("").str[:2].str.strip().values; desc = p.lu_desc.fillna("").values; use = [SAY.get(d) if c in ("A", "C", "E", "EA", "I", "CC", "CP", "R4") or d in SAY and c not in ("R1", "R2", "R3", "CM", "RC") else None for c, d in zip(code, desc)]; tidy = lambda d: re.sub(r"\s+", " ", re.sub(r"\s*/\s*", " or ", d)).strip().capitalize()
    use = [u or LU.get(c, ("", 0))[0] if c in ("R1", "R2", "R3", "CM", "RC", "") or not d else u or tidy(d) for u, c, d in zip(use, code, desc)]; uses = ["", *sorted({u for u in use if u})]; ui = np.array([uses.index(u or "") for u in use], "u1"); grp = np.array([LU.get(c, ("", 0))[1] for c in code], "u1")
    z = geojson(RAW / "city/zoning.geojson", ["Zoning_District", "Subdistrict_Type", "Subdistrict_Use"]); pts = gpd.GeoDataFrame(geometry=shapely.points(mid)); hit = gpd.sjoin(pts, z.set_geometry(z.geometry.make_valid()), predicate="within"); hit = hit[~hit.index.duplicated()].reindex(range(N)); zn = [f"{t}, {d}" if isinstance(t, str) else "" for t, d in zip(hit.Subdistrict_Type, hit.Zoning_District)]; zones = ["", *sorted({v for v in zn if v})]; zi = np.array([zones.index(v) for v in zn], "u1"); zg = np.array([zone(u, t) if isinstance(t, str) else 0 for u, t in zip(hit.Subdistrict_Use, hit.Subdistrict_Type)], "u1")
    first = lambda t: lambda v: list(t).index(re.split(r"\s*-", str(v))[0].strip()) + 1 if isinstance(v, str) and re.split(r"\s*-", v)[0].strip() in t else 0
    ring = [np.asarray(shapely.simplify(g, .05).exterior.coords)[:-1] for g in foot]; q = np.concatenate(ring); a0 = [b["a"] for b in B]; lots = p.gis_id.values; share = collections.Counter(l for l, m in zip(lots, p.main.fillna(False)) if m and isinstance(l, str)); addr = [a.get("addr") or "" for a in a0]; name = [a.get("name") or "" for a in a0]
    flags = np.array([(a["storeysSrc"] == "record") + 2 * (a["wallSrc"] == "record") + 4 * (a["roofSrc"] == "record") + 8 * bool(a["main"]) + 16 * (a["src"] == "city") for a in a0], "u1"); f = np.array([a["face"] if a.get("face") else (0, 0) for a in a0], float)
    save("homes.bin.gz", dict(on=np.array([len(r) for r in ring], "<u2"), ox=("s2", (q[:, 0] - X0) * 10), oy=("s2", (q[:, 1] - Y0) * 10), yr=("s2", num(p.yr_built)), rm=("s2", num(p.yr_remodel)), use=ui, grp=grp, zi=zi, zg=zg, st=np.clip(np.array([(a["storeys"] or a["levels"] or 0) * 2 for a in a0]), 0, 255).astype("u1"), un=np.clip(np.where(num(p.res_units) > 0, num(p.res_units), [a.get("units") or 0 for a in a0]), 0, 65535).astype("<u2"),
        lot=num(p.land_sf).astype("<u4"), val=num(p.total_value).astype("<u4"), nb=np.array([min(255, share.get(l, 0)) for l in lots], "u1"), wall=np.array([first(WALLS)(v) for v in p.ext_fnished], "u1"), roof=np.array([first(ROOFS)(v) for v in p.roof_cover], "u1"), fl=flags, fx=np.round(f[:, 0] * 127).astype("i1"), fy=np.round(f[:, 1] * 127).astype("i1"), g=("s2", [(a["g"] + 20) * 20 for a in a0]), h=("s2", [(a["top"] - a["g"]) * 20 for a in a0]), text=np.frombuffer("\n".join(addr).encode(), "u1")),
        dict(tiles=starts, x0=X0, y0=Y0, uses=uses, zones=zones, groups=GROUP, zoneGroups=ZONES, walls=["", *WALLS.values()], roofs=["", *ROOFS.values()], names={str(i): n for i, n in enumerate(name) if n}))
    print(N, "buildings", {GROUP[k]: int((grp == k).sum()) for k in range(len(GROUP))}, {ZONES[k]: int((zg == k).sum()) for k in range(len(ZONES))}); unknown = sorted({d for d, c in zip(desc, code) if d and d not in SAY and c not in ("R1", "R2", "R3", "CM", "RC", "R4", "RL")}); print(len(unknown), "descriptions only tidied:", [tidy(d) for d in unknown][:60])

    # Search: every City address without a unit number, joined to its building; every street; every named place.
    a = esri(RAW / "city/addresses.json", ["full_address", "street_number", "full_street_name", "street_number_sort", "unit", "parcel_id", "street_body", "street_full_suffix"]); a = a[(a.unit.isna() | (a.unit == "")) & a.street_number.notna()]; area = unary_union([box(i * 250, j * 250, i * 250 + 250, j * 250 + 250) for i, j in T]); shapely.prepare(area); a = a[shapely.contains_xy(area, a.geometry.x, a.geometry.y)].drop_duplicates(["street_number", "full_street_name"])
    tree = shapely.STRtree(foot); P = a.geometry.values; near, d = [], []
    for pt, pid in zip(P, a.parcel_id):
        k = tree.query(pt.buffer(25)); 
        if not len(k): near.append(-1); continue
        s = [foot[i].distance(pt) + (0 if lots[i] == pid else 12) + (0 if a0[i]["main"] else 6) for i in k]; near.append(int(k[int(np.argmin(s))]))
    a["b"] = near; S = {}; names = {}
    for n, b2, suf in zip(a.full_street_name, a.street_body, a.street_full_suffix): names[n] = n
    for n, x, y, nb, bi, so in sorted(zip(a.full_street_name, a.geometry.x, a.geometry.y, a.street_number, a.b, a.street_number_sort.fillna(0)), key=lambda r: (r[0], r[5], r[3])): S.setdefault(n, []).append((nb, x, y, bi))
    st = geojson(RAW / "city/streets_sam.geojson", ["pre_dir", "st_name", "st_type", "suf_dir"]); st = st[st.geometry.notna()]; st["n"] = [" ".join(v for v in r[:4] if isinstance(v, str)) for r in st.itertuples(index=False)]; real = {re.sub(r"[^a-z0-9]", "", n.lower()): n for n in S}; st["n"] = [real.get(re.sub(r"[^a-z0-9]", "", n.lower()), n.title()) for n in st.n]; streets = []; hd = neighborhoods()
    for n, g in st.groupby("n"):
        if len(n) < 3: continue
        g = unary_union(g.geometry.values); g = (linemerge(g) if g.geom_type == "MultiLineString" else g).intersection(area)
        if g.is_empty or g.length < 25: continue
        L = max(getattr(g, "geoms", [g]), key=lambda q: q.length); m = L.interpolate(.5, True); u, v = L.interpolate(max(0, L.length / 2 - 6)), L.interpolate(min(L.length, L.length / 2 + 6)); hood = next((h for h, q in zip(hd.name, hd.geometry) if q.contains(m)), ""); streets.append([n, round(m.x), round(m.y), round(float(np.degrees(np.arctan2(v.x - u.x, v.y - u.y))) % 360), round(g.length), hood])
    key = lambda s: re.sub(r"[^a-z0-9]", "", s.lower()); have = {key(s[0]): s for s in streets}; lost = [n for n in S if key(n) not in have]
    for n in lost: q = np.array([[r[1], r[2]] for r in S[n]]); m = np.median(q, 0); streets.append([n, round(m[0]), round(m[1]), 0, 0, next((h for h, g in zip(hd.name, hd.geometry) if g.contains(Point(m))), "")])
    KIND = [("shop", {"convenience": "Convenience store", "hairdresser": "Hairdresser", "supermarket": "Supermarket", "alcohol": "Liquor store", "beauty": "Beauty salon", "bakery": "Bakery", "clothes": "Clothes shop", "car_repair": "Car repair", "books": "Bookshop", "bicycle": "Bike shop", "hardware": "Hardware store", "florist": "Florist"}, "Shop"), ("amenity", {"restaurant": "Restaurant", "school": "School", "place_of_worship": "Place of worship", "fast_food": "Quick food", "cafe": "Cafe", "library": "Library", "bank": "Bank", "hospital": "Hospital", "community_centre": "Community center", "dentist": "Dentist", "fuel": "Gas station", "college": "College", "university": "University", "fire_station": "Fire station", "clinic": "Clinic", "bar": "Bar", "pub": "Pub", "childcare": "Child care", "pharmacy": "Pharmacy", "kindergarten": "Preschool", "police": "Police station", "post_office": "Post office", "ice_cream": "Ice cream", "theatre": "Theater", "arts_centre": "Arts center", "cinema": "Cinema", "marketplace": "Market", "veterinary": "Vet", "boat_rental": "Boat rental", "courthouse": "Courthouse", "monastery": "Monastery"}, None), ("leisure", {"park": "Park", "playground": "Playground", "garden": "Garden", "nature_reserve": "Nature reserve", "pitch": "Playing field", "fitness_centre": "Gym", "sports_centre": "Sports center", "dog_park": "Dog park", "bandstand": "Bandstand", "ice_rink": "Ice rink", "village_green": "Green", "common": "Green", "swimming_pool": "Swimming pool", "golf_course": "Golf course", "track": "Running track"}, None), ("tourism", {"museum": "Museum", "artwork": "Artwork", "hotel": "Hotel", "attraction": "Sight", "gallery": "Gallery", "viewpoint": "Viewpoint"}, None), ("historic", {}, "Historic place"), ("natural", {"water": "Water", "peak": "Hill", "wood": "Wood", "wetland": "Wetland"}, None), ("landuse", {"cemetery": "Cemetery"}, None), ("place", {"square": "Square"}, None)]
    o = osm(); o = o[o.tags.map(lambda t: "name" in t)]; places, got = [], {}
    for t, g in zip(o.tags, o.geometry):
        k = next((m.get(t[k], other) for k, m, other in KIND if k in t and m.get(t[k], other)), None); c = g.representative_point() if g.geom_type != "Point" else g
        if not k or not area.contains(c) or t.get("amenity") in ("social_facility", "prison") or g.length > 6000 and k not in ("Park", "Nature reserve", "Cemetery"): continue
        n = t["name"].strip(); e = got.get(n.lower()); r = round(float(np.sqrt(max(g.area, 1) / np.pi)))
        if e and np.hypot(e[2] - c.x, e[3] - c.y) < 260 + e[4]:
            if r > e[4]: e[2:5] = [round(c.x), round(c.y), r]
            continue
        bi = -1 if r > 60 or k in ("Park", "Playground", "Garden", "Playing field", "Artwork", "Water", "Hill") else next((int(i) for i in tree.query(c, predicate="within")), -1); e = got[n.lower()] = [n, k, round(c.x), round(c.y), r, bi]; places.append(e)
    tr = json.loads((SITE / "transit.json").read_text())
    for s in tr["stops"]:
        if s["t"] == 0: places.append([s["n"], "Station", round(s["x"]), round(s["y"]), 0, -1, s["id"]])
    kinds = sorted({q[1] for q in places}); [q.__setitem__(1, kinds.index(q[1])) for q in places]; streets.sort(key=lambda s: s[0]); at = {key(s[0]): i for i, s in enumerate(streets)}; rows = sorted(((at[key(n)], r) for n, l in S.items() for r in l), key=lambda q: q[0])
    save("find.bin.gz", dict(s=("s2", [r[0] for r in rows]), x=("s2", [(r[1][1] - X0) * 10 for r in rows]), y=("s2", [(r[1][2] - Y0) * 10 for r in rows]), b=("s2", [r[1][3] + 1 for r in rows]), text=np.frombuffer("\n".join(r[1][0] for r in rows).encode(), "u1")), dict(x0=X0, y0=Y0, streets=streets, kinds=kinds, places=places))
    print(len(rows), "addresses", f"{np.mean([r[1][3] >= 0 for r in rows]):.1%} on a building;", len(streets), "streets,", len(lost), "from addresses alone;", len(places), "places", collections.Counter(kinds[q[1]] for q in places).most_common(12))

    # Lot lines, each drawn once, broken often enough to follow the ground.
    P = parcels(); P = P.drop_duplicates("gis_id"); P = P[P.intersects(area)]; L = linemerge(shapely.unary_union(shapely.set_precision(P.geometry.boundary.values, .05)).intersection(area)); D = Dem(); n, xy = [], []
    for g in getattr(L, "geoms", [L]):
        g = g.simplify(.12)
        if g.length < .6: continue
        c = np.asarray(g.segmentize(9).coords)[:, :2]; n.append(len(c)); xy.append(c)
    q = np.concatenate(xy); save("lots.bin.gz", dict(n=np.array(n, "<u2"), x=("s2", (q[:, 0] - X0) * 10), y=("s2", (q[:, 1] - Y0) * 10), z=("s2", (D(q[:, 0], q[:, 1]) + 20) * 50)), dict(x0=X0, y0=Y0, lots=len(P))); print(len(P), "lots,", len(n), "lines,", len(q), "points")


    # Bike lanes and paths from the City's network: 1 kept apart from cars, 2 painted lane, 3 shared with cars.
    KINDS = {1: ("SUP", "SUPM", "SUPN", "SBL", "SBLBL", "SBLSL", "CFSBL", "CFBS"), 2: ("BL", "BFBL", "CFBL", "BLSL", "BL-PEAKBUS"), 3: ("SLM", "SLMTC")}; g = geojson(RAW / "city/bike_network.geojson", ["ExisFacil"]); g = g[g.geometry.notna()]; n, xy, kd = [], [], []; far = lambda q: q if q.geom_type != "GeometryCollection" else unary_union([v for v in q.geoms if v.length])
    for k, v in KINDS.items():
        q = far(unary_union(g.geometry[g.ExisFacil.isin(v)].values).intersection(area)); q = linemerge(q) if q.geom_type == "MultiLineString" else q
        for l in getattr(q, "geoms", [q]):
            if l.length < 3: continue
            c = np.asarray(l.simplify(.2).segmentize(8).coords)[:, :2]; n.append(len(c)); xy.append(c); kd.append(k)
    q = np.concatenate(xy); save("bikes.bin.gz", dict(n=np.array(n, "<u2"), k=np.array(kd, "u1"), x=("s2", (q[:, 0] - X0) * 10), y=("s2", (q[:, 1] - Y0) * 10), z=("s2", (D(q[:, 0], q[:, 1]) + 20) * 50)), dict(x0=X0, y0=Y0)); print(len(n), "bike lines", {k: round(sum(np.hypot(*np.diff(c, axis=0).T).sum() for c, h in zip(xy, kd) if h == k)) for k in KINDS}, "m")

if __name__ == "__main__": main()
