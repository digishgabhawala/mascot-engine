"""Line weights. Each sample is a short segment drawn across one stroke; the width is the
distance between the two half-brightness crossings around the darkest point (sub-pixel)."""
import numpy as np
from scipy import ndimage as ndi
from common import load, luma

# Equivalent full height in pixels of each figure (close-ups: head height divided by 0.289).
H = {"front-hero": 936, "stand-side": 944, "turnaround-0": 706, "turnaround-1": 706, "turnaround-2": 709,
     "mug-smile": 1719, "thumbs-up": 1646}

SEGS = {
    "front-hero": {
        "outer": [(330, 560, 362, 560), (690, 560, 660, 560), (405, 800, 440, 803), (613, 800, 580, 803), (503, 800, 470, 800),
                  (519, 800, 550, 800), (440, 262, 470, 252), (580, 262, 548, 252), (352, 395, 385, 405), (669, 395, 637, 405),
                  (405, 320, 418, 352), (616, 320, 603, 352), (430, 985, 430, 962), (404, 200, 430, 205), (614, 200, 588, 205),
                  (398, 572, 365, 572), (621, 572, 655, 572)],
        "chin": [(509, 292, 509, 324)],
        "garment edge": [(380, 445, 380, 482), (640, 445, 640, 482), (509, 612, 509, 650), (509, 340, 509, 362), (450, 905, 446, 932)],
        "seam": [(384, 382, 408, 376), (614, 376, 638, 382), (470, 350, 460, 366), (380, 440, 376, 458), (509, 652, 493, 652),
                 (510, 652, 528, 652), (424, 646, 440, 660), (509, 358, 509, 372)],
        "finger": [(354, 690, 368, 684), (362, 698, 378, 690)],
        "glasses": [(470, 212, 470, 236), (542, 212, 542, 236), (453, 197, 430, 197), (488, 197, 504, 197), (513, 196, 528, 196)],
        "bridge": [(507, 180, 507, 204)],
        "lid line": [(474, 178, 474, 190), (539, 178, 539, 190)],
        "nose": [(490, 226, 506, 226), (507, 226, 507, 248)],
        "mouth": [(508, 250, 508, 266), (490, 249, 487, 262)],
    },
    "stand-side": {
        "outer": [(414, 540, 440, 540), (612, 540, 586, 540), (586, 800, 560, 800), (436, 800, 460, 797), (400, 262, 424, 255),
                  (550, 280, 566, 280), (506, 996, 506, 972), (440, 392, 455, 398)],
        "chin": [(440, 290, 440, 316)],
        "garment edge": [(470, 624, 470, 650), (560, 466, 560, 490)],
        "seam": [(526, 440, 548, 440), (555, 455, 555, 470), (548, 350, 556, 366)],
        "finger": [(524, 710, 534, 710), (537, 710, 547, 710)],
        "glasses": [(445, 220, 445, 238), (456, 200, 474, 200)],
        "temple": [(490, 176, 490, 206)],
        "mouth": [(436, 250, 438, 268)],
    },
    "turnaround-0": {"outer": [(8, 410, 28, 410), (272, 410, 254, 410), (70, 600, 90, 600), (212, 600, 194, 600)],
                     "garment edge": [(140, 440, 140, 462)], "glasses": [(112, 138, 112, 158)]},
    "turnaround-1": {"outer": [(40, 344, 60, 344), (128, 540, 144, 540), (60, 540, 72, 540), (26, 160, 42, 164)],
                     "chin": [(55, 188, 55, 208)], "temple": [(80, 103, 80, 124)], "glasses": [(50, 134, 50, 148)],
                     "garment edge": [(70, 430, 70, 446)]},
    "turnaround-2": {"outer": [(8, 410, 28, 410), (264, 410, 246, 410), (64, 600, 82, 600), (208, 600, 192, 600)],
                     "garment edge": [(137, 444, 137, 460)]},
    "mug-smile": {"outer": [(222, 870, 256, 868), (640, 440, 590, 432)], "chin": [(482, 506, 482, 556)],
                  "garment edge": [(300, 770, 294, 806)], "glasses": [(406, 366, 406, 396), (340, 330, 372, 330)],
                  "bridge": [(475, 300, 475, 336)], "mouth": [(460, 418, 460, 438), (480, 450, 480, 468)], "lid line": [(412, 292, 412, 308)]},
    "thumbs-up": {"outer": [(840, 930, 806, 930)], "chin": [(520, 474, 520, 524)], "glasses": [(454, 340, 454, 372)],
                  "mouth": [(520, 400, 520, 422)], "bridge": [(520, 282, 520, 310)], "lid line": [(465, 274, 465, 292)]},
}


def width(lum, seg, step=0.1):
    x0, y0, x1, y1 = map(float, seg)
    n = int(np.hypot(x1 - x0, y1 - y0) / step)
    t = np.linspace(0, 1, n)
    p = ndi.map_coordinates(lum, [y0 + t * (y1 - y0), x0 + t * (x1 - x0)], order=1)
    # darkest point nearest the middle
    c = min(np.where(p <= p.min() + 12)[0], key=lambda i: abs(i - n / 2))

    def cross(direction):
        i = c
        while 0 < i < n - 1:
            j = i + direction
            seen = p[max(0, j - 30):j + 1] if direction < 0 else p[j:j + 30]
            if p[j] >= (p[c] + min(seen.max(), 200)) / 2 and seen.max() - p[c] > 25:
                return j
            i = j
        return None
    a, b = cross(-1), cross(1)
    return None if a is None or b is None else (b - a) * step * np.hypot(x1 - x0, y1 - y0) / (n * step)


def measure():
    out = {}
    for name, groups in SEGS.items():
        lum = luma(load(name))
        for g, segs in groups.items():
            w = [width(lum, s) for s in segs]
            ok = [v for v in w if v]
            out.setdefault(g, {})[name] = (round(float(np.median(ok)) / H[name], 5) if ok else None,
                                           [round(float(v), 1) if v else None for v in w])
    return out


if __name__ == "__main__":
    for g, d in measure().items():
        print(g)
        for n, (f, px) in d.items():
            print(f"   {n:14s} {f}  px {px}")
