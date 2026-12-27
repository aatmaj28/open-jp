"""Puts before and after pictures of the same cameras side by side. usage: pairs.py before_dir after_dir out.jpg width name ..."""
import sys
from pathlib import Path
from PIL import Image
a, b, out, w, *names = sys.argv[1:]; w = int(w); L = []
for n in names:
    p = [next(Path(d).glob(f"{n}.*")) for d in (a, b)]; q = [Image.open(x).convert("RGB") for x in p]; L.append([i.resize((w, round(i.height * w / i.width)), Image.LANCZOS) for i in q])
h = L[0][0].height; o = Image.new("RGB", (w * 2 + 6, (h + 6) * len(L) - 6), "white")
for k, (x, y) in enumerate(L): o.paste(x, (0, k * (h + 6))); o.paste(y, (w + 6, k * (h + 6)))
o.save(out, quality=88); print(out, o.size)
