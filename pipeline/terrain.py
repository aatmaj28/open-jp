"""Terrain on the local grid from the 2021 lidar bare earth model, in metres NAVD88.

Writes data/work/dem.npy (1 m, row 0 = south) and dem.json. The road and yard surface uses a light blur so
lidar noise does not show as ripples; the unsmoothed grid is kept for the accuracy check."""
import json, numpy as np, rasterio
from scipy.ndimage import gaussian_filter, map_coordinates
from pyproj import Transformer
from geo import *

X0, Y0, X1, Y1 = -2000, -3000, 2250, 2950


def main():
    with rasterio.open(RAW / "terrain/dem_1m_2021.tif") as s:
        a = s.read(1).astype("f8"); T = ~s.transform; crs = s.crs
        a[a == s.nodata] = np.nan
    x, y = np.meshgrid(np.arange(X0, X1 + 1) + OX * FT, np.arange(Y0, Y1 + 1) + OY * FT)
    e, n = Transformer.from_crs(26986, crs, always_xy=True).transform(x, y)
    c, r = T * (e, n)
    bad = np.isnan(a); a[bad] = np.nanmedian(a)
    z = map_coordinates(a, [r - .5, c - .5], order=1, mode="nearest").astype("f4")
    np.save(WORK / "dem_raw.npy", z); np.save(WORK / "dem.npy", gaussian_filter(z, 1.1).astype("f4"))
    (WORK / "dem.json").write_text(json.dumps(dict(x0=X0, y0=Y0, step=1, shape=z.shape)))
    print("terrain", z.shape, "min", z.min(), "max", z.max(), "nodata", int(bad.sum()))


class Dem:
    def __init__(s, name="dem"): s.z = np.load(WORK / f"{name}.npy")
    def __call__(s, x, y): return map_coordinates(s.z, [np.asarray(y, float) - Y0, np.asarray(x, float) - X0], order=1, mode="nearest")


if __name__ == "__main__": main()
