"""Puts several screenshots side by side. usage: grid.py out.png cols width a.png b.png ..."""
import sys
from PIL import Image
o, c, w, *f = sys.argv[1:]; c, w = int(c), int(w); I = [Image.open(p).convert("RGB") for p in f]; I = [i.resize((w, round(i.height * w / i.width)), Image.LANCZOS) for i in I]; h = max(i.height for i in I); r = -(-len(I) // c); G = Image.new("RGB", (c * w + (c - 1) * 6, r * h + (r - 1) * 6), "white")
for k, i in enumerate(I): G.paste(i, ((k % c) * (w + 6), (k // c) * (h + 6)))
G.save(o)
