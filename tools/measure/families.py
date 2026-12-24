"""Which references are edits of the same base picture? Compares each full-size image to front-hero
region by region: the share of pixels whose dark line art agrees."""
import numpy as np
from common import load, luma, figure_mask

base = luma(load("front-hero")) < 60
regions = {"hair": (40, 160, 400, 620), "face": (165, 310, 440, 580), "torso": (320, 440, 440, 580),
           "hips": (560, 700, 410, 610), "legs": (700, 980, 370, 650)}
names = ["arms-crossed-front", "shrug-front", "skeptical", "surprised", "walk-threequarter", "point-front",
         "arms-crossed-side", "stand-side", "walk-side", "mug-smile", "thumbs-up"]
for n in names:
    d = luma(load(n)) < 60
    row = []
    for r, (y0, y1, x0, x1) in regions.items():
        a, b = base[y0:y1, x0:x1], d[y0:y1, x0:x1]
        row.append(f"{r} {(a & b).sum() / max(1, (a | b).sum()):.2f}")
    print(f"{n:20s}", "  ".join(row))
print()
for n in ["front-hero", "turnaround-0", "turnaround-1", "turnaround-2", "turnaround-3", "stand-side", "point-front",
          "mug-smile", "thumbs-up", "skeptical", "walk-threequarter"]:
    a = load(n)
    m = figure_mask(a)
    ys, xs = np.where(m)
    print(f"{n:20s} figure box x {xs.min()}-{xs.max()}  y {ys.min()}-{ys.max()}  h {ys.max()-ys.min()+1} w {xs.max()-xs.min()+1}")
