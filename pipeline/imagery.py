"""Mosaic the 2025 state aerial imagery (red, green, blue, near infrared) to 0.5 m on the local grid.

Used only for measuring: roof colour, and planted ground against paving. It is never published."""
import json, zipfile
from concurrent.futures import ProcessPoolExecutor
import numpy as np, rasterio
from rasterio.enums import Resampling
from rasterio.transform import Affine
from rasterio.warp import reproject
from geo import *
X0, Y0, W, H, S = -1750, -2800, 3750, 5500, 0.5


def one(z):
    n = next(n for n in zipfile.ZipFile(z).namelist() if n.lower().endswith(".jp2"))
    dst = np.zeros((4, int(H / S), int(W / S)), "u1")
    with rasterio.open(f"/vsizip/{z}/{n}") as s:
        k = 4; a = s.read(out_shape=(4, s.height // k, s.width // k), resampling=Resampling.average)
        T = s.transform * Affine.scale(k)
        reproject(a, dst, src_transform=T, src_crs=s.crs, dst_transform=Affine(S, 0, X0 + OX * FT, 0, S, Y0 + OY * FT), dst_crs=26986, resampling=Resampling.bilinear)
    return dst


if __name__ == "__main__":
    out = np.zeros((4, int(H / S), int(W / S)), "u1")
    with ProcessPoolExecutor(4) as ex:
        for d in ex.map(one, sorted((RAW / "imagery").glob("*.zip"))): out = np.maximum(out, d)
    np.save(WORK / "imagery.npy", out); print("mosaic", out.shape, "covered", float((out[0] > 0).mean()))
