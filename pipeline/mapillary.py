"""Street photos from Mapillary (CC BY-SA 4.0) of the shop fronts and three-deckers, looked at for colour, material and signs only.
Pictures stay in photos/mapillary (never in the repository or the site). Which photo was used, with link, date and author, goes to photos/mapillary.json.
The token is read from .env, sent only to Mapillary, and never printed. usage: mapillary.py shops|deckers"""
import datetime, io, json, sys, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw
from geo import *
from geo import _t
OUT = ROOT / "photos" / "mapillary"; TOK = next((l.split("=", 1)[1].strip().strip("\"'") for l in (ROOT / ".env").read_text().splitlines() if l.strip().startswith("MAPILLARY_TOKEN=")), "")
STREETS = ("Centre St", "South St", "Huntington Ave", "Tremont St", "S Huntington Ave", "Perkins St", "Day St", "Hyde Park Ave", "Washington St", "Green St", "Seaverns Ave", "Pond St", "Boylston St")


def get(url, head=True):
    r = urllib.request.Request(url, headers={"User-Agent": "map-data-pipeline/0.1", **({"Authorization": "OAuth " + TOK} if head else {})})
    for k in range(3):
        try: return urllib.request.urlopen(r, timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 403, 404): raise SystemExit(f"Mapillary answered {e.code}") from None
        except OSError: pass
    return b""


def around(x, y, r=26):
    """Photos taken within r metres of a point."""
    a = _t.transform((x - r) / FT + OX, (y - r) / FT + OY, direction="INVERSE"); b = _t.transform((x + r) / FT + OX, (y + r) / FT + OY, direction="INVERSE")
    q = urllib.parse.urlencode(dict(fields="id,captured_at,is_pano,computed_geometry,computed_compass_angle,compass_angle,computed_rotation,geometry,creator,thumb_2048_url", bbox=",".join(f"{v:.6f}" for v in (*a, *b)), limit=300)); d = get("https://graph.mapillary.com/images?" + q)
    return json.loads(d)["data"] if d else []


def targets(kind):
    T = []
    for f in sorted((WORK / "tiles").glob("b_*.json")):
        for b in json.loads(f.read_text())["buildings"]:
            a = b["a"]; street = (a.get("addr") or ""); main = any(street.endswith(" " + s) for s in STREETS)
            if kind == "shops" and main and b["signs"]:
                done = []      # signs within 12 m on the same wall share one view
                for s in sorted(b["signs"], key=lambda s: (np.round(s["n"], 1).tolist(), -s["p"][0] * s["n"][1] + s["p"][1] * s["n"][0])):
                    if done and np.dot(done[-1]["n"], s["n"]) > .9 and np.hypot(done[-1]["p0"][0] - s["p"][0], done[-1]["p0"][1] - s["p"][1]) < 12: g = done[-1]; g["name"] += " / " + s["name"]; g["pp"].append(s["p"]); g["p"] = np.mean([q[:2] for q in g["pp"]], 0).round(2).tolist(); continue
                    done.append(dict(id=a["id"], name=s["name"], addr=street, p=s["p"][:2], p0=s["p"], pp=[s["p"]], n=s["n"], g=a["g"], wide=15))
                T += done
            if kind == "deckers" and a["style"] == "decker" and a.get("face"): T.append(dict(id=a["id"], name=a["wallRec"] or a["wall"], addr=street, p=[a["c"][0] + a["face"][0] * 6, a["c"][1] + a["face"][1] * 6], n=a["face"], g=a["g"], wide=15, tall=True))
    if kind == "deckers":      # every nth one near the two best known groups
        near = lambda t, c, r: np.hypot(t["p"][0] - c[0], t["p"][1] - c[1]) < r
        T = [t for t in T if near(t, (90, -300), 420) or near(t, (615, 1830), 330) or near(t, (250, 620), 260)]; T.sort(key=lambda t: t["id"] * 7919 % 10007); T = T[:120]
    return T


def best(t):
    """The clearest view of this front: facing it, 7 to 24 m away, recent."""
    p, n = np.array(t["p"][:2]), np.array(t["n"][:2]); c = p + n * 12; out = []
    for i in around(*c):
        g = (i.get("computed_geometry") or i.get("geometry") or {}).get("coordinates")
        if not g or not i.get("thumb_2048_url"): continue
        q = np.array(ll(*g[:2]), float); v = p - q; d = np.hypot(*v); out_ = (q - p) @ n
        if d < 6 or d > 26 or out_ < 4: continue
        head = i.get("computed_compass_angle", i.get("compass_angle")) or 0; to = np.degrees(np.arctan2(v[0], v[1])); off = (to - head + 180) % 360 - 180; pano = bool(i.get("is_pano"))
        if not pano and abs(off) > 38: continue
        yr = datetime.datetime.fromtimestamp(i["captured_at"] / 1000, datetime.timezone.utc); out.append((abs(d - 13) * .5 + (0 if pano else abs(off) * .12) + (2026 - yr.year) * .9 + (1 - out_ / d) * 14, dict(img=i["id"], off=float(off), d=float(d), pano=pano, at=q.round(2).tolist(), rot=i.get("computed_rotation"), date=yr.strftime("%Y-%m-%d"), by=(i.get("creator") or {}).get("username", ""), url=i.get("thumb_2048_url"))))
    out.sort(key=lambda o: o[0]); return out[0][1] if out else None


def crop(im, t, b):
    """The part of the photo that shows this front."""
    W, H = im.size; half = np.degrees(np.arctan(t["wide"] / 2 / b["d"])) + 7
    if b["pano"] and b["rot"]:      # look straight at the wall from where the camera stood, upright
        w, h = 640, 460; th = np.linalg.norm(b["rot"]); k = np.array(b["rot"]) / max(th, 1e-9); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); R = np.eye(3) + np.sin(th) * K + (1 - np.cos(th)) * K @ K
        v = np.array(t["p"][:2]) - b["at"]; f = np.array([*(v / np.hypot(*v)), .14 if t.get("tall") else .05]); f /= np.linalg.norm(f); r = np.cross(f, [0, 0, 1]); r /= np.linalg.norm(r); up = np.cross(r, f); m = w / 2 / (t["wide"] / 2 / b["d"]) * .8
        u, q = np.meshgrid(np.arange(w) - w / 2, h * .55 - np.arange(h)); D = (f[None, None] * m + r * u[..., None] + up * q[..., None]) @ R.T; x = ((np.arctan2(D[..., 0], D[..., 2]) / (2 * np.pi) + .5) * W).astype(int).clip(0, W - 1); y = ((.5 - np.arctan2(-D[..., 1], np.hypot(D[..., 0], D[..., 2])) / np.pi) * H).astype(int).clip(0, H - 1); return Image.fromarray(np.asarray(im)[y, x])
    fov = 68; f = (W / 2) / np.tan(np.radians(fov / 2)); x = W / 2 + f * np.tan(np.radians(b["off"])); w = f * np.tan(np.radians(min(half, 34))); return im.crop((int(max(0, x - w)), int(H * .08), int(min(W, x + w)), int(H * .86)))


def one(t):
    try: b = best(t)
    except SystemExit as e: return str(e)
    if not b: return None
    f = OUT / f"{b['img']}.jpg"
    if not f.exists():
        d = get(b.pop("url"), False)
        if not d: return None
        f.write_bytes(d)
    b.pop("url", None); c = crop(Image.open(f).convert("RGB"), t, b); c.thumbnail((640, 460)); return dict(t, **b), c


if __name__ == "__main__":
    kind = sys.argv[1]; OUT.mkdir(parents=True, exist_ok=True); T = targets(kind); print(len(T), "fronts wanted")
    with ThreadPoolExecutor(8) as ex: R = [r for r in ex.map(one, T)]
    bad = {r for r in R if isinstance(r, str)}; print("answers refused:", bad or "none"); R = [r for r in R if r and not isinstance(r, str)]; print(len(R), "fronts found in", len({r[0]["img"] for r in R}), "photos")
    [f.unlink() for f in OUT.glob(f"sheet_{kind}_*.jpg")]
    J = ROOT / "photos" / "mapillary.json"; old = json.loads(J.read_text()) if J.exists() else {}; old[kind] = [r[0] for r in R]; J.write_text(json.dumps(old, indent=1, ensure_ascii=False))
    for k in range(0, len(R), 12):      # sheets to look at, four across
        s = Image.new("RGB", (4 * 640, 3 * 488), "#222"); d = ImageDraw.Draw(s)
        for i, (t, c) in enumerate(R[k:k + 12]): x, y = i % 4 * 640, i // 4 * 488; s.paste(c, (x, y + 26)); d.text((x + 4, y + 4), f"{t['id']} {t['name'][:52]} | {t['addr'][:22]} | {t['date'][:7]}", fill="white", font_size=18)
        s.save(OUT / f"sheet_{kind}_{k // 12}.jpg", quality=82)
