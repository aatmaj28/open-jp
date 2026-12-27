"""Read the City OBJ building models into data/work/models.pkl: catalogue fields plus mesh, local metres.

Only structures that exist are kept (Current, Complete, Under Construction, Approved Demo).
History and proposed models are skipped."""
import csv, io, json, pickle, zipfile, collections
from multiprocessing import Pool
import numpy as np
from common import *

OX, OY = json.loads((ROOT / "config.json").read_text())["origin_ft"]
KEEP = {"Current", "Complete", "Under Construction", "Approved Demo"}


def mesh(text):
    v, f = [], []
    for l in text.splitlines():
        if l.startswith("v "): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith("f "):
            i = [int(t.split("/")[0]) - 1 for t in l.split()[1:]]
            f += [(i[0], i[k], i[k + 1]) for k in range(1, len(i) - 1)]
    return np.asarray(v, float), np.asarray(f, int)


def tile(path):
    z = zipfile.ZipFile(path); names = {n.rsplit("/", 1)[-1][:-8]: n for n in z.namelist() if n.endswith("_OBJ.zip")}
    rows = list(csv.DictReader(io.StringIO(z.read("catalog.csv").decode("utf-8-sig", "replace"))))
    out, status, missing = [], collections.Counter(r["Status"] for r in rows), 0
    for r in rows:
        if r["Status"] not in KEEP: continue
        n = names.get(r["Model_ID"])
        if not n: missing += 1; continue
        y = zipfile.ZipFile(io.BytesIO(z.read(n)))
        v, f = mesh(y.read(next(k for k in y.namelist() if k.endswith(".obj"))).decode("latin-1"))
        if len(v) == 0 or len(f) == 0: missing += 1; continue
        cx, cy = float(r["Centr_X_Ft"]) + 731100, float(r["Centr_Y_Ft"]) + 2902900
        # Find the axis order and offset from the catalogue centroid instead of assuming one.
        best = None
        for zup in (True, False):
            p = v if zup else np.c_[v[:, 0], -v[:, 2], v[:, 1]]
            for off in ((0, 0), (731100, 2902900)):
                c = (p[:, :2].min(0) + p[:, :2].max(0)) / 2 + off
                d = np.hypot(c[0] - cx, c[1] - cy)
                if best is None or d < best[0]: best = (d, p + (*off, 0), zup, off[0] > 0)
        d, p, zup, off = best
        p = np.c_[(p[:, 0] - OX) * FT, (p[:, 1] - OY) * FT, p[:, 2] * FT]
        out.append(dict(id=r["Model_ID"], type=r["StructType"], name=r["Name"], status=r["Status"], lod=float(r["Model_LOD"] or 0),
            survey=r["Survey_Dt"][:10], survey_src=r["Survey_Src"], credit=r["Model_Cred"], ground=float(r["Gnd_El_Ft"] or "nan") * FT,
            parcel=r["Parcel_ID"], off=d, layout=(zup, off), v=p.astype("f4"), f=f.astype("i4")))
    return path.stem, out, status, missing


if __name__ == "__main__":
    with Pool(6) as p: res = p.map(tile, sorted((RAW / "models").glob("*.zip")), chunksize=1)
    seen, models = set(), []
    for t, out, st, miss in res:
        print(t, dict(st), "kept", len(out), "missing", miss)
        for m in out:
            if m["id"] not in seen: seen.add(m["id"]); models.append(m)
    pickle.dump(models, open(WORK / "models.pkl", "wb"))
    c = collections.Counter
    print(len(models), c(m["type"] for m in models), c((m["type"], m["lod"]) for m in models), c(m["layout"] for m in models), c(m["survey"] for m in models).most_common(12))
    print("centroid offset ft: median", np.median([m["off"] for m in models]), "p99", np.percentile([m["off"] for m in models], 99))
