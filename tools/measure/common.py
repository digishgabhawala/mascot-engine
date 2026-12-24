"""Shared helpers for measuring the Dev reference images.

Every measurement is made on the original pixels. "Outer" means including the black
outline; "fill" means the coloured area inside it, which is where a 3D mesh surface sits
when outlines are drawn as an expanded hull.
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parents[2]
REFS = ROOT / "refs"
OUT = ROOT / "out" / "measure"

# Seed colours used only to label pixels, not the final palette (see palette.py).
CLASSES = {
    "L": [(0, 0, 0), (12, 10, 10)],                     # line
    "S": [(253, 192, 131), (233, 152, 106), (245, 185, 125)],  # skin
    "H": [(48, 39, 31), (33, 27, 22), (77, 63, 49)],    # hair
    "G": [(66, 155, 90), (45, 115, 67), (120, 190, 110)],  # shirt green
    "T": [(92, 91, 92), (70, 69, 70)],                  # trousers / shoes grey
    "W": [(254, 254, 254)],                             # white (background or eye)
}


def path(name):
    for sub in ("dev", "scenes"):
        p = REFS / sub / f"{name}.png"
        if p.exists():
            return p
    raise FileNotFoundError(name)


def load(name):
    return np.asarray(Image.open(path(name)).convert("RGB")).astype(np.int16)


def luma(a):
    return a @ np.array([0.299, 0.587, 0.114])


def labels(a):
    """Label each pixel with the nearest class seed; returns a char array."""
    keys, seeds = [], []
    for k, cols in CLASSES.items():
        for c in cols:
            keys.append(k)
            seeds.append(c)
    seeds = np.array(seeds, float)
    d = ((a[:, :, None, :].astype(float) - seeds) ** 2).sum(-1)
    return np.array(keys)[d.argmin(-1)]


def figure_mask(a, tol=40):
    """Figure = everything not reachable from the border through background colour."""
    h, w, _ = a.shape
    bg = np.median(np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]), axis=0)
    near = np.abs(a - bg).max(-1) < tol
    lab, _ = ndi.label(near)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    back = np.isin(lab, edge[edge > 0])
    m = ~back
    lab, n = ndi.label(m)
    if n == 0:
        return m
    sizes = ndi.sum(m, lab, range(1, n + 1))
    return lab == (1 + int(np.argmax(sizes)))


def runs(row):
    """Run-length encode one row of labels: [(label, start, end_exclusive), ...]."""
    out, s = [], 0
    for i in range(1, len(row) + 1):
        if i == len(row) or row[i] != row[s]:
            out.append((row[s], s, i))
            s = i
    return out


def show_runs(lab, y=None, x=None, lo=0, hi=None, minlen=2):
    line = lab[y, lo:hi] if y is not None else lab[lo:hi, x]
    return " ".join(f"{k}{s+lo}-{e+lo-1}({e-s})" for k, s, e in runs(line) if e - s >= minlen)
