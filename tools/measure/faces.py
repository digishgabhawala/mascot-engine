"""Measure brows and eye openings per expression, relative to the smile in front-hero.

Brow points are the centre line of each brow (inner end, middle, outer end) read from the enlarged crops.
Eye openings are segmented: the white component(s) around the iris inside each lens.
"""
import numpy as np
from scipy import ndimage as ndi
from common import load

# image: H, lens centre y (R, L), brow points R and L, iris centres R and L.  R = Dev's right = image left.
F = {
    "front-hero": (936, (199.5, 199.5), ((492, 170), (472, 168.5), (452, 173)), ((523, 169.5), (546, 167), (566, 173)), (475, 196.5), (539.5, 196.5)),
    "shrug-front": (936, (199.5, 199.5), ((491, 168), (474, 166.5), (456, 171.5)), ((524, 169.5), (543, 167), (561, 171)), (474, 197), (539, 197)),
    "point-front": (934, (199, 193), ((484, 166), (468, 165), (450, 172)), ((521, 162), (544, 160), (562, 167)), (471, 197), (539, 192)),
    "skeptical": (936, (199.5, 199.5), ((492, 182), (475, 185.5), (459, 186.5)), ((520, 167), (538, 157.5), (554, 151)), (483, 199), (532, 197)),
    "surprised": (936, (199.5, 199.5), ((484, 150), (468, 156.5), (453, 168)), ((528, 148.5), (547, 155.5), (562, 169)), (474, 197), (540, 197)),
    "walk-threequarter": (936, (201, 200), ((505, 176), (486, 172), (466, 169)), ((530, 174), (545, 165), (560, 160)), (488, 195), (542, 197)),
    "walk-side": (948, (203, 202), ((417, 171), (402, 168), (388, 165)), ((449, 171), (467, 166.5), (487, 162.5)), (401, 202), (463, 201)),
    "mug-smile": (1719, (332, 330), ((441, 275), (405, 272), (375, 282)), ((505, 274), (540, 268), (572, 276)), (414, 326), (533, 323)),
    "thumbs-up": (1646, (307, 307), ((492, 256), (456, 253), (420, 262)), ((546, 256), (585, 248), (618, 258)), (464, 306), (576, 304)),
}


# eyes whose white is off to one side of the iris: search this box (x0, y0, x1, y1) instead
BOX = {("skeptical", "R"): (455, 189, 494, 210), ("skeptical", "L"): (523, 188, 558, 207), ("walk-threequarter", "R"): (461, 186, 497, 209)}


def brow(points, lens_y, H):
    (xi, yi), (_, ym), (xo, yo) = points
    return (lens_y - ym) / H, np.degrees(np.arctan2(yi - yo, abs(xi - xo)))


def eye(name, centre, side="R"):
    """Bounding box (width, height) of the visible white plus iris, in px."""
    H = F[name][0]
    k = H / 936
    a = load(name)
    if (name, side) in BOX:
        x0, y0, x1, y1 = BOX[name, side]
        ys, xs = np.where(a[y0:y1, x0:x1].min(-1) > 215)
        return xs.max() - xs.min() + 1, ys.max() - ys.min() + 1
    cx, cy = centre
    x0, x1, y0, y1 = (int(v) for v in (cx - 22 * k, cx + 22 * k, cy - 21 * k, cy + 21 * k))
    w = a[y0:y1, x0:x1].min(-1) > 215
    lab, n = ndi.label(w)
    keep = np.zeros_like(w)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    r = np.hypot((xx - cx), (yy - cy)) / k
    for i in range(1, n + 1):
        m = lab == i
        # drop the light ring on the frame (far away) and tiny specks; keep parts that touch the iris
        if m.sum() > 12 * k and r[m].min() < 13 and np.percentile(r[m], 90) < 18.5:
            keep |= m
    if not keep.any():
        return None
    ys, xs = np.where(keep)
    return xs.max() - xs.min() + 1, ys.max() - ys.min() + 1


def measure():
    H, ly, br, bl, ir, il = F["front-hero"]
    base = [brow(br, ly[0], H), brow(bl, ly[1], H)]
    e0 = np.mean([eye("front-hero", c)[1] / H for c in (ir, il)])
    out = {}
    for n, (H, ly, br, bl, ir, il) in F.items():
        row = {}
        for side, pts, y, b, c in (("R", br, ly[0], base[0], ir), ("L", bl, ly[1], base[1], il)):
            up, ang = brow(pts, y, H)
            wh = eye(n, c, side)
            row[side] = dict(raise_=round(float(up - b[0]), 3), tilt=int(round(ang - b[1])), open=round(float(wh[1] / H / e0), 2) if wh else None, px=wh and tuple(int(v) for v in wh))
        out[n] = row
    return out


if __name__ == "__main__":
    for n, r in measure().items():
        print(f"{n:18s}", "  ".join(f"{s}: raise {v['raise_']:+.3f} tilt {v['tilt']:+d} open {v['open']} {v['px']}" for s, v in r.items()))
