"""Write DATA_REPORT.md from the manifest and any check results in data/checks.json."""
import datetime, json
from common import *

m = json.loads(MANIFEST.read_text())
L = ["# Data report", "", f"Generated {datetime.date.today():%B %-d, %Y} by `pipeline/report.py`.", "",
     "## Sources", "", "| Source | Rows | Size | Downloaded | Licence | Notes |", "|---|---:|---:|---|---|---|"]
group = {}
for k, v in m.items():
    base = k.rsplit("_BOS", 1)[0] if "_BOS_" in k else k
    group.setdefault(base, []).append(v)
for k, vs in group.items():
    rows = sum(v.get("rows") or 0 for v in vs)
    size = sum(v["bytes"] for v in vs) / 1e6
    if k == "lidar": size = sum(f.stat().st_size for f in (RAW / "lidar").glob("*.bin")) / 1e6
    L.append(f"| {k}{f' ({len(vs)} tiles)' if len(vs) > 1 else ''} | {rows or '':,} | {size:,.1f} MB | {vs[0]['downloaded']} | {vs[0]['licence']} | {vs[0].get('note', '')} |"
             if rows else f"| {k}{f' ({len(vs)} tiles)' if len(vs) > 1 else ''} | | {size:,.1f} MB | {vs[0]['downloaded']} | {vs[0]['licence']} | {vs[0].get('note', '')} |")
notes = ROOT / "data" / "notes.md"
if notes.exists(): L += ["", notes.read_text().strip()]
c = ROOT / "data" / "checks.json"
if c.exists():
    L += ["", "## Accuracy checks", "", "| Check | Limit | Result | Passed |", "|---|---|---|---|"]
    for r in json.loads(c.read_text()): L.append(f"| {r['check']} | {r['limit']} | {r['result']} | { {True: 'yes', False: '**no**', None: 'so far'}[r['ok']] } |")
(ROOT / "DATA_REPORT.md").write_text("\n".join(L) + "\n")
print("DATA_REPORT.md written,", len(m), "manifest rows")
