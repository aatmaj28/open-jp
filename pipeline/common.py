"""Shared paths, study area and manifest helpers."""
import contextlib, datetime, fcntl, hashlib, json, threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
WORK = ROOT / "data" / "work"
MANIFEST = ROOT / "data" / "manifest.json"
WEST, SOUTH, EAST, NORTH = BBOX = (-71.133, 42.290, -71.089, 42.3385)
FT = 1200 / 3937                       # US survey foot in metres
PDDL = "PDDL 1.0"
UA = {"User-Agent": "map-data-pipeline/0.1"}   # generic on purpose: no personal or project name
# Fields that must never be written to disk or reach the browser.
PRIVATE = {"owner", "mail_addressee", "mail_street_address", "mail_city", "mail_state",
           "mail_zip_code", "mail_address", "mail zip_code", "mail cs", "mail_cs"}
_tlock = threading.Lock()


@contextlib.contextmanager
def _lock():
    """Threads and separate download processes both write the manifest."""
    p = ROOT / "data" / ".lock"
    p.parent.mkdir(parents=True, exist_ok=True)
    with _tlock, open(p, "w") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        yield


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def record(name, path, url, licence, rows=None, note=None, credit=None):
    with _lock():
        m = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
        m[name] = {k: v for k, v in dict(
            file=str(Path(path).relative_to(ROOT)), url=url, licence=licence, credit=credit,
            downloaded=datetime.date.today().isoformat(), rows=rows,
            bytes=Path(path).stat().st_size, sha256=sha256(path), note=note).items() if v is not None}
        MANIFEST.parent.mkdir(parents=True, exist_ok=True)
        MANIFEST.write_text(json.dumps(dict(sorted(m.items())), indent=1) + "\n")


def fail(name, url, why):
    with _lock():
        p = ROOT / "data" / "failures.json"
        d = json.loads(p.read_text()) if p.exists() else {}
        d[name] = {"url": url, "error": str(why)[:300], "date": datetime.date.today().isoformat()}
        p.write_text(json.dumps(d, indent=1) + "\n")
