"""Small helpers for looking at the data: a top-down canvas in local metres."""
import json, numpy as np
from PIL import Image, ImageDraw
from common import *


class Top:
    def __init__(s, cx, cy, r, px=1300, bg=(236, 236, 232), img=None):
        s.cx, s.cy, s.r, s.k = cx, cy, r, px / (2 * r)
        s.im = img.resize((px, px)) if img else Image.new("RGB", (px, px), bg); s.d = ImageDraw.Draw(s.im)
    def q(s, c): return [((x - s.cx + s.r) * s.k, (s.r - (y - s.cy)) * s.k) for x, y, *_ in c]
    def geom(s, g, fill=None, line=(40, 40, 40), w=2):
        for p in getattr(g, "geoms", [g]):
            if p.geom_type == "Polygon":
                if fill: s.d.polygon(s.q(p.exterior.coords), fill=fill)
                for r in (p.exterior, *p.interiors): s.d.line(s.q(r.coords), fill=line, width=w)
            elif p.geom_type == "LineString": s.d.line(s.q(p.coords), fill=line, width=w)
    def text(s, x, y, t, c=(0, 0, 0)): s.d.text(s.q([(x, y)])[0], t, fill=c)
    def save(s, p): s.im.save(p)


def cloud(x0, y0, x1, y1):
    """Lidar records inside a local box: xyz float array and the class/return fields."""
    dt = np.dtype([("x", "<u2"), ("y", "<u2"), ("z", "<u2"), ("c", "u1"), ("r", "u1"), ("n", "u1")]); C = 500.0
    P, A = [], []
    for i in range(int(np.floor(x0 / C)), int(np.floor(x1 / C)) + 1):
        for j in range(int(np.floor(y0 / C)), int(np.floor(y1 / C)) + 1):
            f = RAW / "lidar" / f"c_{i}_{j}.bin"
            if not f.exists(): continue
            q = np.fromfile(f, dt); x = q["x"] / 100 + i * C; y = q["y"] / 100 + j * C
            m = (x >= x0) & (x < x1) & (y >= y0) & (y < y1)
            P.append(np.c_[x[m], y[m], q["z"][m] / 100 - 50]); A.append(np.c_[q["c"][m], q["r"][m], q["n"][m]])
    return (np.concatenate(P), np.concatenate(A)) if P else (np.zeros((0, 3)), np.zeros((0, 3), "u1"))
