"""Finds openly licensed reference photos on Wikimedia Commons for the landmarks. They are looked at for shape, colour and material only.
Pictures go to photos/ (never in the repository or the site); link, date, licence and author go to photos/commons.json. usage: photos.py [subject ...]"""
import html, json, re, sys, time, urllib.parse, urllib.request
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]; OUT = ROOT / "photos" / "commons"; UA = {"User-Agent": "map-data-pipeline/0.1"}; OPEN = re.compile(r"^(CC BY|CC0|CC-BY|Public domain|PD|No restrictions|CC BY-SA)", re.I)
# name: (search words, latitude, longitude, radius in metres; 0 means words only)
SUBJECTS = {
    "mission": (["Mission Church Boston", "Basilica of Our Lady of Perpetual Help Boston"], 42.3337, -71.0999, 160), "brigham": (["Brigham Circle Boston"], 42.3343, -71.1046, 120), "parkerhill": (["McLaughlin Playground Boston", "Parker Hill Boston Mission Hill view"], 42.3293, -71.1027, 250),
    "roxburycrossing": (["Roxbury Crossing station"], 42.3315, -71.0954, 120), "boathouse": (["Jamaica Pond Boat House", "Jamaica Pond bandstand gazebo"], 42.3166, -71.1171, 120), "pond": (["Jamaica Pond Boston"], 0, 0, 0), "hyde": (["Hyde Square Jamaica Plain"], 42.3220, -71.1095, 150), "brewery": (["Samuel Adams Brewery Boston", "Haffenreffer Brewery"], 42.3155, -71.1028, 150),
    "jackson": (["Jackson Square station MBTA"], 42.3231, -71.0996, 120), "stonybrook": (["Stony Brook station MBTA"], 42.3172, -71.1043, 100), "greenst": (["Green Street station MBTA"], 42.3105, -71.1074, 100), "corridor": (["Southwest Corridor Park Boston", "Orange Line Southwest Corridor"], 0, 0, 0),
    "foresthills": (["Forest Hills MBTA station", "Forest Hills station headhouse"], 42.3005, -71.1138, 180), "casey": (["Casey Arborway", "Casey Overpass"], 42.3017, -71.1150, 200), "hunnewell": (["Hunnewell Building Arnold Arboretum"], 42.3078, -71.1205, 120), "arbgate": (["Arnold Arboretum gate"], 42.3078, -71.1197, 100), "bussey": (["Bussey Hill Arnold Arboretum"], 42.3009, -71.1228, 200),
    "peters": (["Peters Hill Arnold Arboretum"], 42.2938, -71.1275, 250), "lilac": (["Arnold Arboretum lilacs", "Arnold Arboretum autumn"], 0, 0, 0), "orangeline": (["MBTA Orange Line CRRC train"], 0, 0, 0), "greenline": (["MBTA Green Line Type 8 Heath Street", "Green Line E branch trolley Boston"], 0, 0, 0),
    "bus": (["MBTA bus New Flyer XDE40", "MBTA route 39 articulated bus XDE60"], 0, 0, 0), "commuter": (["MBTA HSP46", "MBTA Commuter Rail train Forest Hills", "MBTA bilevel coach"], 0, 0, 0), "bikes": (["Bluebikes station Boston dock", "Blue Bikes Boston bicycle"], 0, 0, 0)}


def api(**q):
    u = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(dict(format="json", formatversion=2, action="query", **q))
    for k in range(6):
        time.sleep(1.2)      # one request at a time, with a pause, as Commons asks
        try:
            r = json.load(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=40))
            if "error" not in r: return r
            last = RuntimeError(r["error"].get("info")); time.sleep(6 * (k + 1))      # a busy search answers with an error message, not with a failure
        except Exception as e: last = e; time.sleep(float(getattr(e, "headers", {}).get("Retry-After") or 8 * (k + 1)) if hasattr(e, "headers") else 8)
    raise last


def find(name):
    words, la, lo, r = SUBJECTS[name]; info = dict(prop="imageinfo", iiprop="url|extmetadata|size|mime", iiurlwidth=1280); got = {}
    qs = [dict(generator="search", gsrsearch=f"{w} filetype:bitmap", gsrnamespace=6, gsrlimit=14) for w in words] + ([dict(generator="geosearch", ggscoord=f"{la}|{lo}", ggsradius=max(10, r), ggsnamespace=6, ggslimit=20)] if r else [])
    for q in qs:
        for p in api(**q, **info).get("query", {}).get("pages", []):
            i = (p.get("imageinfo") or [{}])[0]; m = i.get("extmetadata", {}); t = lambda k: html.unescape(re.sub("<[^>]+>", "", m.get(k, {}).get("value", ""))).strip()
            if "jpeg" in i.get("mime", "") and OPEN.match(t("LicenseShortName")) and i.get("width", 0) >= 700: got[p["title"]] = dict(subject=name, title=p["title"][5:], link=i["descriptionurl"], date=t("DateTimeOriginal")[:40], licence=t("LicenseShortName"), author=t("Artist")[:80], thumb=i["thumburl"])
    return list(got.values())[:16]


def save(p):
    f = OUT / f"{p['subject']}_{re.sub(r'[^A-Za-z0-9]+', '_', p['title'])[:70]}.jpg"; p["file"] = f.name
    if f.exists(): return p
    for k in range(4):
        time.sleep(.6)
        try: f.write_bytes(urllib.request.urlopen(urllib.request.Request(p["thumb"], headers=UA), timeout=60).read()); return p
        except Exception: time.sleep(8 * (k + 1))
    p["file"] = None; return p


if __name__ == "__main__":
    names = sys.argv[1:] or list(SUBJECTS); OUT.mkdir(parents=True, exist_ok=True); J = OUT.parent / "commons.json"; old = json.loads(J.read_text()) if J.exists() else []
    L = []
    for n in names:
        q = [save(p) for p in find(n)]; L += q; J.write_text(json.dumps([p for p in old if p["subject"] not in names] + L, indent=1)); print(n, sum(bool(p["file"]) for p in q), flush=True)
