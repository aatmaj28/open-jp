"""Write DATA_REPORT.md from the manifest and any check results in data/checks.json."""
import datetime, json
from common import *
from geo import CFG

m = json.loads(MANIFEST.read_text())
L = ["# Data report", "", f"Generated {datetime.date.today():%B %-d, %Y} by `pipeline/report.py`.", "",
     "## Sources", "", "| Source | Rows | Size | Downloaded | Licence | Notes |", "|---|---:|---:|---|---|---|"]
group = {}
for k, v in m.items():
    base = k.rsplit("_BOS", 1)[0] if "_BOS_" in k else k
    group.setdefault(base, []).append(v)
for k, vs in group.items():
    rows = sum(v.get("rows") or 0 for v in vs)
    size = sum(v["bytes"] for v in vs) / 1e6
    if k == "lidar": size = sum(f.stat().st_size for f in (RAW / "lidar").glob("*.bin")) / 1e6
    L.append(f"| {k}{f' ({len(vs)} tiles)' if len(vs) > 1 else ''} | {rows or '':,} | {size:,.1f} MB | {vs[0]['downloaded']} | {vs[0]['licence']} | {vs[0].get('note', '')} |"
             if rows else f"| {k}{f' ({len(vs)} tiles)' if len(vs) > 1 else ''} | | {size:,.1f} MB | {vs[0]['downloaded']} | {vs[0]['licence']} | {vs[0].get('note', '')} |")
L += ["", "### Read live, never stored", "", "The visitor's browser asks these while the page is live, and stops when the tab is hidden or another time is chosen.", "", "| Feed | Used for | How often | Terms |", "|---|---|---|---|",
      "| [MBTA V3 API](https://api-v3.mbta.com) | Trains, buses, alerts, arrivals | Vehicles every 10 s in one request, alerts every 3 minutes, arrivals only when a stop or vehicle card is open. At most 18 requests a minute, no key | MassDOT developers licence agreement |",
      "| [Bluebikes GBFS](https://gbfs.lyft.com/gbfs/2.3/bos/en/gbfs.json) | Bikes and empty docks | Once a minute | Bluebikes data licence agreement |",
      "| [National Weather Service](https://api.weather.gov), station KBOS | Cloud, rain, snow, fog, wind, temperature | Every 10 minutes | Public domain |",
      "| [Open-Meteo](https://open-meteo.com) | Snow depth, and all weather when KBOS does not answer | Every 10 minutes | CC BY 4.0 |"]
notes = ROOT / "data" / "notes.md"
if notes.exists(): L += ["", notes.read_text().strip()]
g = ROOT / "data" / "hidden_gaps.json"
if g.exists():
    G = sorted(json.loads(g.read_text()), key=lambda r: -(r["area"] or 0))
    L += ["", "## Buildings whose gaps are hidden, not corrected", "", f"In these {len(G)} buildings a hole in the walls or roof is covered by giving the surface behind it a second side. The shape itself is still wrong there. The size is that of the largest hole seen from any of 24 directions.", "", "| Address | Largest hole | City building number | Tile |", "|---|---:|---:|---|"] + [f"| {r['addr'] or 'no address, outside Boston'} | {r['area']} m² | {r['id']} | {r['tile']} |" for r in G]
c = ROOT / "data" / "checks.json"
if c.exists():
    L += ["", "## Accuracy checks", "", "| Check | Limit | Result | Passed |", "|---|---|---|---|"]
    for r in json.loads(c.read_text()): L.append(f"| {r['check']} | {r['limit']} | {r['result']} | { {True: 'yes', False: '**no**', None: 'so far'}[r['ok']] } |")
v = ROOT / "data" / "live_checks.json"
if v.exists():
    R = json.loads(v.read_text()); R = R["checks"] if isinstance(R, dict) else R
    L += ["", "## Checks of the live layer", "", "Run by `tools/live.mjs` with real MBTA, Bluebikes and weather answers, so the result can be repeated: 12 minutes from the night of December 27, 2026, and 12 minutes from the rush hour of Monday, December 28, 2026, 7:46 to 7:58 am. Rain, snow, fog and failing feeds are made up for the test only.", "", "| Check | Result | Passed |", "|---|---|---|"]
    for r in R: L.append(f"| {r['check']} | {str(r['result']).replace('|', '/')[:220]} | {'yes' if r['ok'] else '**no**'} |")
# The same sources in plain words, for the About panel.
WHAT = [("City of Boston", ("parcels", "trees", "streetlights"), "Streets and their names, sidewalks, curb ramps, trees, lamps, poles, hydrants, signals, addresses and property records. The names and postal addresses of owners are left out", "https://data.boston.gov"),
        ("Boston Planning Department", ("model_BOS_D_6", "groundplan_BOS_D_6"), "3D building models and the ground plan", "https://www.bostonplans.org/3d-data-maps/3d-smart-model/3d-data-download"),
        ("USGS 3D Elevation Program", ("lidar", "terrain"), "Laser survey flown in 2021: ground, roof and tree heights", "https://www.usgs.gov/3d-elevation-program"),
        ("OpenStreetMap contributors", ("osm",), "Paths, tracks, platforms, water, shop names, opening hours and street furniture", "https://www.openstreetmap.org/copyright"),
        ("Arnold Arboretum of Harvard University", ("arboretum_plants",), "Plants and paths, used with written permission", "https://arboretum.harvard.edu"),
        ("MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts", ("state_buildings",), "Building outlines outside Boston, and aerial photographs used only for measuring", "https://www.mass.gov/orgs/massgis-bureau-of-geographic-information"),
        ("National Land Cover Database, USGS and MRLC", ("outside_landcover",), "Where woods, open land, water and towns lie beyond the map, with land heights from the USGS elevation service", "https://www.mrlc.gov"),
        ("MBTA and MassDOT", ("gtfs",), "Stops, stations, routes and live vehicles", "https://www.mbta.com/developers"),
        ("Bluebikes", ("bluebikes",), "Bike docks and live bike counts", "https://bluebikes.com/system-data"),
        ("Yale Bright Star Catalogue", ("stars",), "Where the stars stand and how bright they are. The moon and planets are worked out with astronomy-engine", "http://tdc-www.harvard.edu/catalogs/bsc5.html")]
# Read by the visitor's browser while the page is live. Nothing of these is stored in the site.
LIVE = [("National Weather Service", "Weather now, measured at Logan Airport", "Public domain (US government)", "https://www.weather.gov/documentation/services-web-api"),
        ("Open-Meteo", "Snow depth, and the weather when the airport does not answer", "CC BY 4.0", "https://open-meteo.com")]
TERMS = {"City of Boston": "https://opendatacommons.org/licenses/pddl/1-0/", "Boston Planning Department": "https://opendatacommons.org/licenses/pddl/1-0/", "OpenStreetMap contributors": "https://opendatacommons.org/licenses/odbl/1-0/", "MBTA and MassDOT": "https://www.mass.gov/files/documents/2017/10/27/develop_license_agree_0.pdf", "Bluebikes": "https://bluebikes.com/data-license-agreement", "Open-Meteo": "https://creativecommons.org/licenses/by/4.0/"}
SHORT = {"arboretum_plants": "Belongs to the Arnold Arboretum of Harvard University, used with permission. Not covered by the MIT license"}
out = [dict(name=n, what=w, licence=SHORT.get(ks[0], m[ks[0]]["licence"]), link=u, date=f"{datetime.date.fromisoformat(m[ks[0]]['downloaded']):%B %-d, %Y}") for n, ks, w, u in WHAT if ks[0] in m and (CFG["arboretum"] or "arboretum" not in ks[0])] + [dict(name=n, what=w, licence=l, link=u) for n, w, l, u in LIVE]
for o in out:
    if o["name"] in TERMS: o["terms"] = TERMS[o["name"]]
(ROOT / "public/data/sources.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
(ROOT / "DATA_REPORT.md").write_text("\n".join(L) + "\n")
print("DATA_REPORT.md written,", len(m), "manifest rows")
