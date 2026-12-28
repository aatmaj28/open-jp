"""Writes the list of every reference photo opened for the landmarks, shops and three-deckers into DECISIONS.md: link, date, licence and author.
The pictures themselves stay in photos/, outside the repository and the site. usage: photolist.py"""
import datetime, json, re, sys
from pathlib import Path
sys.argv = [sys.argv[0], "shops"]
from mapillary import OUT, get
from common import ROOT

P = ROOT / "photos"; NAME = dict(mission="Mission Church", roxburycrossing="Roxbury Crossing station", jackson="Jackson Square station", greenst="Green Street station", casey="Casey Arborway", bussey="Bussey Hill", foresthills="Forest Hills station", lilac="Lilacs", greenline="Green Line E branch", brigham="Brigham Circle", hunnewell="Hunnewell Building", stonybrook="Stony Brook station", corridor="Southwest Corridor Park", orangeline="Orange Line trains and the cut", brewery="Brewery complex", pond="Jamaica Pond", arbgate="Arboretum gates", parkerhill="Parker Hill", hyde="Hyde Square", peters="Peters Hill", boathouse="Boathouse", bus="MBTA buses", commuter="Commuter Rail trains", bikes="Bluebikes docks")
USED = {"mission": "Shape of the spires, dome and front, stone and openings", "roxburycrossing": "Platform, canopy, braces and entrance", "jackson": "Bus shelter and entrance", "greenst": "Walls of the cut, platform and frames", "casey": "Layout only, compared with the City's drawing", "bussey": "Look of the hilltop", "foresthills": "Clock tower, roof and entrances", "lilac": "Flower colour and habit", "greenline": "Tracks in the street", "brigham": "General view", "hunnewell": "Brick, openings and roof", "stonybrook": "Arches, brick and canopy", "corridor": "General view", "orangeline": "Track, wires, black panels and train colours", "brewery": "The stack and its lettering, brick", "pond": "General view", "arbgate": "None shows the main gate, so street photos were used for it", "parkerhill": "General view", "hyde": "General view", "peters": "General view", "boathouse": "Gables, timber, brick and roof colour", "bus": "Shape and colours of the live buses, outside and inside", "commuter": "Colours of the locomotive and coaches", "bikes": "Not used for a model: the docks were already drawn"}
esc = lambda s: re.sub(r"\s+", " ", str(s or "not stated")).replace("|", "/").strip(); short = lambda s, n=80: s if len(s) <= n else s[:n - 1] + "…"
def day(s): m = re.match(r"\d{4}-\d{2}-\d{2}", str(s)); return m[0] if m else short(esc(re.sub(r"<[^>]+>", "", str(s))), 32)


def main():
    c = json.loads((P / "commons.json").read_text()); L = ["<!-- photos: written by pipeline/photolist.py -->", "", "#### Landmarks, from Wikimedia Commons", "", "Every photo below was opened. The second line under each heading says what it was used for. A search brings up some pictures that show something else; those were looked at once and not used."]
    for k in dict.fromkeys(x["subject"] for x in c):
        R = [x for x in c if x["subject"] == k]; L += ["", f"**{NAME.get(k, k)}**", "", USED.get(k, ""), "", "| Photo | Date | Licence | Author |", "|---|---|---|---|"] + [f"| [{short(esc(Path(x['title']).stem.replace('[', '(').replace(']', ')')))}]({x['link'].replace('(', '%28').replace(')', '%29').replace(' ', '_')}) | {day(x['date'])} | {esc(x['licence'])} | {short(esc(re.sub(r'<[^>]+>', '', str(x['author']))), 60)} |" for x in R]
    m = json.loads((P / "mapillary.json").read_text()); rows = {}
    for kind, what in (("shops", "Shop front"), ("deckers", "Three-decker")):
        for x in m[kind]:
            if x.get("img"): rows.setdefault(x["img"], [x["date"], x["by"], []])[2].append(f"{what}, {esc(x['addr'])}")
    for x in json.loads((P / "gate.json").read_text()): rows.setdefault(x["img"], [x["date"], x["by"], []])[2].append("Arboretum main gate")
    extra = P / "mapillary_extra.json"; E = json.loads(extra.read_text()) if extra.exists() else {}
    for f in sorted(OUT.glob("*.jpg")):
        if f.stem.isdigit() and f.stem not in rows:
            if f.stem not in E:
                d = json.loads(get(f"https://graph.mapillary.com/{f.stem}?fields=captured_at,creator") or b"{}"); E[f.stem] = [datetime.datetime.fromtimestamp(d["captured_at"] / 1000, datetime.timezone.utc).strftime("%Y-%m-%d") if d.get("captured_at") else "not stated", (d.get("creator") or {}).get("username", "")]
            rows[f.stem] = [*E[f.stem], ["Opened in a first pass, replaced by a clearer view"]]
    extra.write_text(json.dumps(E)); L += ["", "#### Shops, three-deckers and the Arboretum gate, from Mapillary", "", f"{len(rows)} photos, all CC BY-SA 4.0. Used for paint, brick and awning colours and for the look of the gate.", "", "| Photo | Date | Author | What it shows |", "|---|---|---|---|"]
    L += [f"| [{k}](https://www.mapillary.com/app/?pKey={k}) | {d} | {esc(b)} | {short('; '.join(dict.fromkeys(w)), 110)} |" for k, (d, b, w) in sorted(rows.items(), key=lambda r: r[1][2][0])]; L += ["", "<!-- end photos -->"]
    p = ROOT / "DECISIONS.md"; s = p.read_text(); t = "\n".join(L); s = re.sub(r"<!-- photos:.*?<!-- end photos -->", lambda _: t, s, flags=re.S) if "<!-- photos:" in s else s.rstrip() + "\n\n### Photos opened in phase 5\n\n" + t + "\n"; p.write_text(s); print(len(c), "from Commons,", len(rows), "from Mapillary")


if __name__ == "__main__": main()
