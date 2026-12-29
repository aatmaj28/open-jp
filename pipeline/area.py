"""Which 250 m tiles are built, and in how much detail.

Full detail: the City's Jamaica Plain and Mission Hill boundaries, the whole Arnold Arboretum and Jamaica Pond, plus 250 m.
The rest of the working box gets the light version only. usage: area.py writes public/data/area.json and the notice about the Arboretum's data"""
import functools, json
import numpy as np, shapely
from shapely.geometry import box
from geo import *

TILES = WORK / "tiles"          # full exports, before packing. Not committed.
SITE = ROOT / "public" / "data"
HERO = [(i, j) for i in (-2, -1, 0) for j in (-4, -3, -2)]


@functools.cache
def detail():
    """The detailed area. The Arboretum's own boundary layer comes without shapes, so OpenStreetMap's outline is used."""
    n = neighborhoods(); o = osm(); a = o[o.tags.map(lambda t: t.get("name") in ("Arnold Arboretum", "Arnold Arboretum of Harvard University", "Jamaica Pond", "Jamaica Pond Park"))]
    return shapely.unary_union([*n[n.name.isin(["Jamaica Plain", "Mission Hill"])].geometry, *[polys(shapely.make_valid(g)) for g in a.geometry if g.geom_type in ("Polygon", "MultiPolygon")]]).buffer(250)


@functools.cache
def grid():
    """Every tile with at least half its width inside the working box, with True where it is built in full detail."""
    w, s = map(float, ll(WEST, SOUTH)); e, n = map(float, ll(EAST, NORTH)); D = detail(); shapely.prepare(D)
    return {(i, j): bool(D.intersects(box(i * 250, j * 250, i * 250 + 250, j * 250 + 250))) for i in range(round(w / 250), round(e / 250)) for j in range(round(s / 250), round(n / 250))}


def targets(a):
    """Command line to tiles: nothing or all, detail, hero, or pairs of numbers."""
    if a in ([], ["all"]): return list(grid())
    if a == ["detail"]: return [t for t, d in grid().items() if d]
    if a == ["hero"]: return HERO
    return [(int(a[k]), int(a[k + 1])) for k in range(0, len(a), 2)]


NOTICE = """Arnold Arboretum data

This data belongs to the Arnold Arboretum of Harvard University
(https://arboretum.harvard.edu). It is used here with permission. It is not
covered by the MIT license of this project's code.

What it is: the plants of the Arboretum in the map tiles (public/data/full/*.bin.gz),
with the name, family, accession number, year planted, place and size that the
site shows for each, and the mulch paths drawn in the ground of the same tiles.
The tiles also hold data of other sources, which keep their own terms. README.md
lists them all.

The permission is for this site. To use the Arboretum's data anywhere else, ask
the Arnold Arboretum.
"""


def notice():
    """Say next to the data whose it is. config.json holds the switch for the Arboretum's records. The full records stay in data/raw, out of the repository."""
    for f in (SITE / "ARBORETUM.txt", SITE / "full" / "ARBORETUM.txt"):
        f.parent.mkdir(parents=True, exist_ok=True); f.write_text(NOTICE) if CFG["arboretum"] else f.unlink(missing_ok=True)


if __name__ == "__main__":
    g = grid(); D = detail(); notice()
    (SITE / "area.json").write_text(json.dumps(dict(tile=250, arboretum=bool(CFG["arboretum"]), full=[list(t) for t, d in g.items() if d], light=[list(t) for t, d in g.items() if not d]), separators=(",", ":")))
    print(len(g), "tiles,", sum(g.values()), "in full detail,", round(D.area / 1e6, 1), "km2 with the 250 m margin")
