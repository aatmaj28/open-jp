"""The opening hours that OpenStreetMap has for shops, cafes, banks and clinics, as hours of the week.
A rule this cannot read for certain (by appointment, by season) leaves the place out, so it counts as not recorded. usage: hours.py   writes src/world/hours.json"""
import json, re
import numpy as np, shapely
from geo import *

D = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]; DAY = r"(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)"; T = r"\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}"
RULE = re.compile(rf"(?P<d>{DAY}(?:\s*-\s*{DAY})?(?:\s*,\s*{DAY}(?:\s*-\s*{DAY})?)*)?\s*:?\s*(?P<t>{T}(?:\s*,\s*{T})*|off|closed|24/7)", re.I)


def week(s):
    if re.search(r"Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|sun|dawn|dusk|week|\"|\|\||\+|easter|\[", s): return None
    w = [None] * 7
    for part in s.split(";"):
        fresh = set()
        if not part.strip(): continue
        left = RULE.sub("", part).strip(" ,")
        if left: return None
        for m in RULE.finditer(part):
            days = []
            for r in re.findall(rf"({DAY})(?:\s*-\s*({DAY}))?", m["d"] or "Mo-Su"):
                if "PH" in r: continue
                a = D.index(r[0]); b = D.index(r[1]) if r[1] else a; days += [(a + k) % 7 for k in range((b - a) % 7 + 1)]
            t = m["t"].lower(); v = [] if t in ("off", "closed") else [[0, 24]] if t == "24/7" else []
            for h in re.findall(T, t):
                a, b = ([int(x) + int(y) / 60 for x, y in [q.strip().split(":")]][0] for q in h.split("-")); v.append([round(a, 2), round(b + 24 if b <= a else b, 2)])
            for k in days:
                if k in fresh: w[k] = (w[k] or []) + v
                else: w[k] = v; fresh.add(k)
    return [x or [] for x in w] if any(w) else None


def main():
    out, bad = [], []
    for e in json.loads((RAW / "osm/osm.json").read_text())["elements"]:
        t = e.get("tags", {}); s = t.get("opening_hours")
        if not s or not t.get("name") or not any(k in t for k in ("shop", "amenity", "office", "healthcare", "craft", "leisure")): continue
        w = week(s)
        if not w: bad.append((t["name"], s)); continue
        if "lat" in e: p = (e["lon"], e["lat"])
        elif e.get("geometry"): g = np.array([(q["lon"], q["lat"]) for q in e["geometry"]]); p = g.mean(0)
        elif "center" in e: p = (e["center"]["lon"], e["center"]["lat"])
        else: continue
        x, y = ll(*p); out.append([t["name"], round(float(x)), round(float(y)), w])
    out.sort(key=lambda r: (r[0], r[1])); (ROOT / "src/world/hours.json").write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in out) + "\n]\n"); print(len(out), "places with hours;", len(bad), "left out:", bad)


if __name__ == "__main__":
    assert week("Mo-We 11:00-24:00, Th,Fr 11:00-01:00, Sa 10:00-01:00")[3] == [[11, 25]] and week("Th-Tu 08:00-15:00, 17:00-22:00")[2] == [] and week("Mo-Fr 08:00-14:00; Sa-Su closed")[6] == []; main()
