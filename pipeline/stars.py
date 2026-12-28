"""The stars a person can see, for the night sky.

From the Yale Bright Star Catalogue, 5th edition: every star to magnitude 5.5, with its place (J2000), brightness and colour.
Writes public/data/stars.bin: 8 bytes a star. Three 16 bit numbers give the direction, one byte (magnitude + 2) * 30, one byte (B-V + 0.5) * 100. usage: stars.py"""
import gzip
import numpy as np
from geo import RAW
from area import SITE

out = []
for l in gzip.open(RAW / "stars/bsc5.gz", "rt", encoding="latin1"):
    try: m = float(l[102:107]); ra = (float(l[75:77]) + float(l[77:79]) / 60 + float(l[79:83]) / 3600) * np.pi / 12; de = (float(l[84:86]) + float(l[86:88]) / 60 + float(l[88:90]) / 3600) * np.pi / 180 * (-1 if l[83] == "-" else 1)
    except ValueError: continue                                                      # fourteen entries are novas and other objects without a place
    if m > 5.5: continue
    try: bv = float(l[109:114])
    except ValueError: bv = .6
    out.append((np.cos(de) * np.cos(ra), np.cos(de) * np.sin(ra), np.sin(de), m, bv))
a = np.array(sorted(out, key=lambda r: r[3])); r = np.zeros(len(a), dtype=[("d", "<i2", 3), ("m", "u1"), ("c", "u1")]); r["d"] = np.round(a[:, :3] * 32767); r["m"] = np.clip((a[:, 3] + 2) * 30, 0, 255).round(); r["c"] = np.clip((a[:, 4] + .5) * 100, 0, 255).round()
(SITE / "stars.bin").write_bytes(r.tobytes()); print(len(a), "stars,", (SITE / "stars.bin").stat().st_size, "bytes. Brightest:", a[0].round(3))
