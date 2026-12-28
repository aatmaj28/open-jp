"""Download every source into data/raw. Cached files are kept; --force fetches again.

usage: python pipeline/download.py [group ...] [--force]
groups: city, models, ground, terrain, imagery, osm, arboretum, transit, sky, state
Groups are independent, so several can run at the same time. The lidar has its own script, lidar.py.
"""
import concurrent.futures as cf, csv, io, json, sys, time, zipfile
import requests
from common import *

FORCE = "--force" in sys.argv
CKAN = "https://data.boston.gov/api/3/action/package_show?id="
GP = "https://gisportal.boston.gov/arcgis/rest/services/"
AGO = "https://services.arcgis.com/sFnw0xNflSi8J0uh/arcgis/rest/services/"
P3D = "https://maps.bostonplans.org/3d/"
TILES = [f"BOS_{c}_{r}" for c in "DEFG" for r in range(5, 10) if (c, r) != ("D", 5)]
ENV = dict(geometry=",".join(map(str, BBOX)), geometryType="esriGeometryEnvelope",
           inSR="4326", spatialRel="esriSpatialRelIntersects")


def get(url, tries=4, **kw):
    for n in range(tries):
        try:
            r = requests.get(url, headers=UA, timeout=kw.pop("timeout", 90), **kw)
            if r.status_code == 200:
                return r
            err = f"HTTP {r.status_code}"
            if r.status_code in (400, 401, 403, 404):
                break
        except requests.RequestException as e:
            err = e
        time.sleep(2 ** n)
    raise RuntimeError(f"{err} for {url}")


def cached(path):
    return path.exists() and path.stat().st_size > 0 and not FORCE


def fetch(name, url, file, licence, note=None, credit=None, count=None):
    path = RAW / file
    if cached(path):
        return f"{name}: cached"
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".part")
    with get(url, stream=True, timeout=180) as r, open(tmp, "wb") as f:
        for b in r.iter_content(1 << 20):
            f.write(b)
    if path.suffix == ".zip":
        bad = zipfile.ZipFile(tmp).testzip()
        if bad:
            raise RuntimeError(f"corrupt member {bad}")
    tmp.rename(path)
    record(name, path, url, licence, count(path) if count else None, note, credit)
    return f"{name}: {path.stat().st_size/1e6:.1f} MB"


def ckan(name, package, fmt, file, licence=PDDL, note=None):
    path = RAW / file
    if cached(path):
        return f"{name}: cached"
    res = get(CKAN + package).json()["result"]["resources"]
    url = next(r["url"] for r in res if r["format"].upper() == fmt.upper())
    def count(p):
        if p.suffix == ".geojson":
            return len(json.loads(p.read_text())["features"])
        if p.suffix == ".csv":
            with open(p, newline="", encoding="utf-8-sig", errors="replace") as f:
                return sum(1 for _ in csv.reader(f)) - 1
    return fetch(name, url, file, licence, note, "City of Boston", count)


def arcgis(name, layer, file, licence=PDDL, fields=None, where="1=1", note=None, credit="City of Boston",
           area=True, out_sr=2249, workers=3, grid=1):
    """All rows of one layer as GeoJSON-like features in EPSG:2249. fields=None means every
    non-private field. Private fields are never requested."""
    path = RAW / file
    if cached(path):
        return f"{name}: cached"
    path.parent.mkdir(parents=True, exist_ok=True)
    meta = get(layer, params={"f": "json"}).json()
    have = [f["name"] for f in meta["fields"]]
    oid = meta.get("objectIdField") or next(f["name"] for f in meta["fields"] if f["type"] == "esriFieldTypeOID")
    want = [f for f in (fields or have) if f in have and f.lower() not in PRIVATE and "shape" not in f.lower()]
    if oid not in want:
        want.append(oid)
    ids = set()
    w, s, e, n = BBOX
    for i in range(grid):
        for j in range(grid):
            q = dict(where=where, returnIdsOnly="true", f="json")
            if area:
                q |= ENV | {"geometry": f"{w+(e-w)*i/grid},{s+(n-s)*j/grid},{w+(e-w)*(i+1)/grid},{s+(n-s)*(j+1)/grid}"}
            d = get(layer + "/query", params=q).json()
            if "error" in d:
                raise RuntimeError(d["error"])
            ids |= set(d.get("objectIds") or [])
    ids = sorted(ids)
    if not ids:
        raise RuntimeError("no rows returned")
    step = 250
    def page(i):
        for t in range(4):
            r = requests.post(layer + "/query", headers=UA, timeout=120, data=dict(
                objectIds=",".join(map(str, ids[i:i+step])), outFields=",".join(want), outSR=out_sr,
                returnGeometry="true", returnZ="false", f="json"))
            d = r.json() if r.status_code == 200 else {"error": r.status_code}
            if "features" in d:
                return d["features"]
            time.sleep(2 ** t)
        raise RuntimeError(f"page {i}: {d.get('error')}")
    with cf.ThreadPoolExecutor(workers) as ex:
        feats = [f for p in ex.map(page, range(0, len(ids), step)) for f in p]
    if len(feats) != len(ids):
        raise RuntimeError(f"{len(feats)} rows of {len(ids)}")
    path.write_text(json.dumps(dict(crs=out_sr, geometryType=meta.get("geometryType"), fields=want, features=feats)))
    record(name, path, layer, licence, len(feats), note, credit)
    return f"{name}: {len(feats)} rows"


def assessment():
    """Stream the FY2026 roll and keep only property fields. Owner names and mailing
    addresses are dropped in memory and never touch the disk."""
    path = RAW / "city/assessment_fy26_public.csv"
    if cached(path):
        return "assessment: cached"
    path.parent.mkdir(parents=True, exist_ok=True)
    res = get(CKAN + "property-assessment").json()["result"]["resources"]
    url = next(r["url"] for r in res if "fy2026" in r["url"] and r["url"].endswith(".csv"))
    n = 0
    with get(url, stream=True, timeout=180) as r, open(path, "w", newline="") as out:
        lines = (l.decode("utf-8-sig" if i == 0 else "utf-8", "replace") for i, l in enumerate(r.iter_lines()))
        rd = csv.reader(lines); head = next(rd)
        keep = [i for i, h in enumerate(head) if h.strip().lower() not in PRIVATE
                and not h.strip().lower().startswith("mail") and "owner" not in h.strip().lower()]
        wr = csv.writer(out); wr.writerow([head[i].strip() for i in keep])
        for row in rd:
            if len(row) == len(head):
                wr.writerow([row[i].strip() for i in keep]); n += 1
    dropped = [h for i, h in enumerate(head) if i not in keep]
    record("assessment", path, url, PDDL, n, f"Dropped while streaming: {', '.join(dropped)}", "City of Boston Assessing")
    return f"assessment: {n} rows, dropped {dropped}"


OVERPASS = """[out:json][timeout:170][bbox:%s,%s,%s,%s];
(nwr[highway];nwr[railway];nwr[waterway];nwr[natural];nwr[water];nwr[landuse];nwr[leisure];nwr[amenity];nwr[shop];
nwr[barrier];nwr[man_made];nwr[historic];nwr[tourism];nwr[office];nwr[craft];nwr[building];nwr["building:part"];
nwr[public_transport];nwr[power];nwr[emergency];nwr[golf];relation[type=multipolygon];);out body geom;"""


def osm():
    path = RAW / "osm/osm.json"
    if cached(path):
        return "osm: cached"
    path.parent.mkdir(parents=True, exist_ok=True)
    q = OVERPASS % (SOUTH, WEST, NORTH, EAST)
    err = None
    for url in ("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"):
        for t in range(3):
            try:
                r = requests.post(url, data={"data": q}, headers=UA, timeout=200)
                if r.status_code == 200 and r.json().get("elements"):
                    path.write_bytes(r.content); d = r.json()
                    record("osm", path, url, "ODbL 1.0", len(d["elements"]),
                           f"OSM data as of {d['osm3s']['timestamp_osm_base']}", "© OpenStreetMap contributors")
                    return f"osm: {len(d['elements'])} elements"
                err = f"HTTP {r.status_code}"
            except (requests.RequestException, ValueError) as e:
                err = e
            time.sleep(8)
    raise RuntimeError(err)


def terrain():
    """Only the study window of the 2021 lidar 1 m bare earth model, read by HTTP range."""
    import rasterio
    from rasterio.windows import from_bounds
    from pyproj import Transformer
    path = RAW / "terrain/dem_1m_2021.tif"
    url = ("https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/MA_CentralEastern_2021_B21/TIFF/"
           "USGS_1M_19_x32y469_MA_CentralEastern_2021_B21.tif")
    if cached(path):
        return "terrain: cached"
    path.parent.mkdir(parents=True, exist_ok=True)
    with rasterio.open(url) as src:
        t = Transformer.from_crs(4326, src.crs, always_xy=True)
        xs, ys = zip(*[t.transform(x, y) for x in (WEST, EAST) for y in (SOUTH, NORTH)])
        b = src.bounds; pad = 400
        win = from_bounds(max(b.left, min(xs)-pad), max(b.bottom, min(ys)-pad), min(b.right, max(xs)+pad),
                          min(b.top, max(ys)+pad), src.transform).round_offsets().round_lengths()
        a = src.read(1, window=win)
        prof = dict(driver="GTiff", width=a.shape[1], height=a.shape[0], count=1, dtype=a.dtype, crs=src.crs,
                    transform=src.window_transform(win), nodata=src.nodata, compress="deflate", predictor=3, tiled=True)
        with rasterio.open(path, "w", **prof) as dst:
            dst.write(a, 1)
        note = f"window {a.shape[1]}x{a.shape[0]} px, {src.crs}, metres NAVD88, valid {float((a != src.nodata).mean()):.4f}"
    record("terrain", path, url, "Public domain (USGS)", None, note, "USGS 3DEP, 2021 lidar")
    return "terrain: " + note


def imagery_jobs():
    """MassGIS spring 2025 aerial imagery, 15 cm, red green blue and near infrared. Used only to measure
    roof colour and to tell planted ground from paving. No image is published."""
    layer = "https://services1.arcgis.com/hGdibHYSPO59RG1h/arcgis/rest/services/Color_2025_Aerial_Imagery_Index/FeatureServer/0/query"
    fs = get(layer, params=ENV | dict(where="1=1", outFields="TILE_NAME,URL", returnGeometry="false", f="json")).json()["features"]
    return [(lambda a=f["attributes"]: fetch("imagery_" + a["TILE_NAME"], a["URL"], f"imagery/{a['TILE_NAME']}.zip",
             "MassGIS open data", "Spring 2025, 15 cm, 4 band", "MassGIS")) for f in fs]


PARCEL = ("https://gis.boston.gov/arcgis/rest/services/Assessing/PROPERTY_ASSESSMENT_PARCEL_JOIN_FY26/MapServer/0")
ARB = "https://gis.arboretum.harvard.edu/arcgis/rest/services/Maps/Explorer/MapServer/"
HC = "Arnold Arboretum of Harvard University"
HL = "Copyright Harvard. Written permission granted for the public site with full credit (recorded 2026-12-27)"

def simple(name, layer, **k):
    return lambda: arcgis(name, layer, f"city/{name}.json", **k)

GROUPS = {
 "city": lambda: [
    assessment,
    simple("parcels", PARCEL, note="Owner and mailing fields were not requested"),
    lambda: ckan("roofs", "boston-buildings-with-roof-breaks", "GeoJSON", "city/roof_breaks.zip"),
    lambda: ckan("trees", "bprd-trees", "GeoJSON", "city/trees.geojson"),
    lambda: ckan("neighborhoods", "bpda-neighborhood-boundaries", "GeoJSON", "city/neighborhoods.geojson"),
    lambda: ckan("open_space", "open-space", "GeoJSON", "city/open_space.geojson"),
    lambda: ckan("park_features", "park-features", "GeoJSON", "city/park_features.geojson"),
    lambda: ckan("sidewalk_centerline", "sidewalk-centerline", "GeoJSON", "city/sidewalk_centerline.zip"),
    lambda: ckan("streets_managed", "city-of-boston-managed-streets", "GeoJSON", "city/streets_managed.geojson"),
    lambda: ckan("streets_sam", "boston-street-segments-sam-system", "GeoJSON", "city/streets_sam.geojson"),
    lambda: ckan("zoning", "boston-zoning-subdistricts", "GeoJSON", "city/zoning.geojson"),
    lambda: ckan("bike_network", "existing-bike-network-2024", "GeoJSON", "city/bike_network.geojson"),
    simple("addresses", GP + "SAM/Live_SAM_Address/FeatureServer/0"),
    simple("sidewalk_inventory", GP + "Infrastructure/OpenData/MapServer/0"),
    simple("ramps", GP + "Infrastructure/OpenData/MapServer/3"),
    simple("curbs", GP + "Infrastructure/OpenData/MapServer/6"),
    simple("streetlights", GP + "Infrastructure/OpenData/MapServer/11"),
    simple("utility_poles", AGO + "UITILITY_POLE_without_street_light/FeatureServer/0", note="Poles without a street light"),
    simple("signals", GP + "Infrastructure/OpenData/MapServer/12"),
    simple("hydrants", GP + "PublicSafety/OpenData/MapServer/0"),
    simple("cad_roads", AGO + "BPDA_3D_CAD_roads/FeatureServer/0"),
    simple("cad_driveways", AGO + "BPDA_3D_CAD_driveways/FeatureServer/0"),
    simple("cad_parking", AGO + "BPDA_3D_CAD_ParkingLots/FeatureServer/0"),
    simple("sidewalk_areas_2025", AGO + "Boston_2025_Sidewalk_Areas/FeatureServer/86"),
 ],
 "models": lambda: [lambda t=t: fetch("model_" + t, f"{P3D}Bos3d_BldgModels_20251204_OBJ/{t}_BldgModels_OBJ.zip",
    f"models/{t}.zip", PDDL, "Building models, December 2025 release", "Boston Planning Department") for t in TILES],
 "ground": lambda: [lambda t=t: fetch("groundplan_" + t, f"{P3D}Bos3d_Groundplan_DXF/{t}_Groundplan_DXF.zip",
    f"groundplan/{t}.zip", PDDL, "Ground plan DXF", "Boston Planning Department") for t in TILES],
 "terrain": lambda: [terrain],
 "imagery": imagery_jobs,
 "osm": lambda: [osm],
 "arboretum": lambda: [
    lambda: arcgis("arboretum_plants", ARB + "26", "arboretum/plants.json", HL, area=False, credit=HC, fields=[
        "ACC_NUM_AND_QUAL", "GENUS", "SPECIES", "CULTIVAR", "SCIENTIFIC_NAME", "COMMON_NAME", "FAMILY", "HABIT", "DBH_NUM",
        "DBH_UNIT", "HEIGHT_NUM", "HEIGHT_UNIT", "SPREAD_NUM", "SPREAD_UNIT", "IS_MASS", "IS_DEAD", "IS_MAPPED", "IS_NURSERY",
        "PLANT_DT", "MEASURE_DT", "CONDITION", "NUM_PLTS"]),
    *[lambda i=i, n=n: arcgis("arboretum_" + n, ARB + str(i), f"arboretum/{n}.json", HL, area=False, credit=HC)
      for i, n in ((5, "boundary"), (30, "structures"), (31, "roads"), (32, "paths"), (33, "hydrology"))],
    # Layers 5, 30 and 31 answer with names but no outlines. The property layer has the outline, so the boundary is taken from there.
    lambda: arcgis("arboretum_property", ARB + "1", "arboretum/property.json", HL, area=False, credit=HC, fields=["OBJECTID", "Name"])],
 "transit": lambda: [
    lambda: fetch("gtfs", "https://cdn.mbta.com/MBTA_GTFS.zip", "transit/gtfs.zip", "MassDOT Developers License", credit="MBTA"),
    lambda: fetch("bluebikes", "https://gbfs.lyft.com/gbfs/2.3/bos/en/station_information.json", "transit/bluebikes.json",
                  "Bluebikes data licence", credit="Bluebikes", count=lambda p: len(json.loads(p.read_text())["data"]["stations"]))],
 "sky": lambda: [lambda: fetch("stars", "http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz", "stars/bsc5.gz", "Public domain", note="Yale Bright Star Catalogue, 5th revised edition", credit="Hoffleit and Warren, Yale Bright Star Catalogue",
                             count=lambda p: sum(1 for _ in __import__("gzip").open(p)))],
 "state": lambda: [lambda: arcgis("state_buildings",
    "https://services1.arcgis.com/hGdibHYSPO59RG1h/arcgis/rest/services/Building_Structures/FeatureServer/0",
    "state/structures.json", "MassGIS open data", credit="MassGIS", grid=5)],
}

if __name__ == "__main__":
    groups = [a for a in sys.argv[1:] if not a.startswith("-")] or list(GROUPS)
    bad = 0
    for g in groups:
        jobs = GROUPS[g]()
        with cf.ThreadPoolExecutor(4) as ex:
            futs = [ex.submit(j) for j in jobs]
            for f in cf.as_completed(futs):
                try:
                    print(f"[{g}]", f.result(), flush=True)
                except Exception as e:
                    bad += 1
                    print(f"[{g}] FAILED", str(e)[:260], flush=True)
                    fail(f"{g}:{str(e)[-60:]}", "", e)
    sys.exit(1 if bad else 0)
