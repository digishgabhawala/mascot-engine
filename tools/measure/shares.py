"""How much of each material is drawn in base, shadow and highlight colour (share of its own area)."""
import numpy as np
from common import load, figure_mask

PAL = {"skin": dict(base="#FAC28F", shadow="#D38663", light="#FFDCA7"), "hair": dict(base="#362D25", shadow="#1E1915", light="#675545"),
       "shirt": dict(base="#439A59", shadow="#347348", light="#81D480"), "trousers": dict(base="#5C5B5B", shadow="#454344")}
hexrgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)])
for n in ["front-hero", "turnaround-0", "turnaround-1", "turnaround-2", "stand-side", "point-front", "walk-side", "cable", "scales", "net"]:
    a = load(n)
    m = figure_mask(a) if n not in ("walk-side",) else np.ones(a.shape[:2], bool)
    px = a[m]
    row = []
    for mat, tones in PAL.items():
        c = {t: (np.abs(px - hexrgb(h)).max(1) <= 16).sum() for t, h in tones.items()}
        tot = sum(c.values())
        row.append(f"{mat} " + "/".join(f"{c[t] / tot:.0%}" for t in tones))
    print(f"{n:15s}", "   ".join(row))
