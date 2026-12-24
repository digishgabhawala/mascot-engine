"""Flat colours of each reference: the most common exact-ish colours inside a region.
palette.py NAME x0 y0 x1 y1 [n]   or   palette.py --table"""
import sys
import numpy as np
from common import load

BIN = 8


def modes(px, n=6, bin_=BIN):
    """Histogram modes; each is refined to the median of pixels within 10 of the peak."""
    q = px // bin_
    key = q[:, 0] * 4096 + q[:, 1] * 64 + q[:, 2]
    left = np.ones(len(px), bool)
    out = []
    for _ in range(n):
        if left.sum() < 0.004 * len(px):
            break
        k, c = np.unique(key[left], return_counts=True)
        p = k[c.argmax()]
        centre = np.median(px[key == p], axis=0)
        near = np.abs(px - centre).max(1) <= 10
        med = np.median(px[near], axis=0).astype(int)
        out.append(("#%02x%02x%02x" % tuple(med), (near & left).sum() / len(px)))
        left &= ~near
        left &= np.abs(px - med).max(1) > 14
    return out


# image: region name -> box (x0, y0, x1, y1)
BOXES = {
    "front-hero": {"face": (450, 225, 566, 296), "forearm R": (352, 520, 396, 620), "forearm L": (628, 520, 672, 620),
                   "hair": (415, 60, 600, 150), "sideburn": (420, 150, 445, 178), "shirt": (421, 360, 600, 615),
                   "shoulder rim": (400, 325, 455, 345), "trousers": (424, 650, 498, 890), "shoe": (385, 930, 475, 962),
                   "sole": (385, 960, 470, 972), "neck": (478, 305, 542, 345), "nose tip": (500, 220, 512, 230),
                   "outline": (346, 560, 348, 570), "iris": (468, 190, 484, 206)},
    "turnaround-0": {"face": (95, 150, 183, 190), "shirt": (76, 235, 205, 430), "trousers": (76, 480, 130, 660),
                     "hair": (72, 30, 205, 90), "shoe": (50, 675, 118, 705)},
    "turnaround-1": {"face": (40, 145, 100, 190), "shirt": (53, 250, 90, 430), "trousers": (90, 500, 131, 660),
                     "hair": (45, 25, 160, 100), "nape": (120, 100, 155, 170), "shoe": (50, 675, 130, 705)},
    "turnaround-2": {"shirt": (76, 235, 195, 430), "trousers": (76, 510, 118, 660), "hair": (76, 30, 195, 95),
                     "nape": (90, 115, 180, 180), "arm": (22, 340, 55, 440)},
    "stand-side": {"face": (425, 235, 525, 290), "shirt": (433, 400, 520, 630), "trousers": (505, 760, 565, 930),
                   "hair": (430, 60, 550, 115), "nape": (500, 130, 595, 180), "arm": (550, 490, 594, 600), "shoe": (455, 940, 560, 965)},
    "mug-smile": {"face": (370, 380, 600, 520), "shirt": (380, 610, 640, 1020), "hair": (300, 70, 650, 240),
                  "arm": (260, 800, 500, 940), "teeth": (440, 425, 520, 450), "iris": (398, 308, 430, 344)},
    "thumbs-up": {"face": (420, 360, 630, 480), "shirt": (360, 600, 700, 1020), "hair": (360, 60, 690, 220), "arm": (740, 800, 805, 1000)},
    "point-front": {"face": (450, 225, 566, 296), "shirt": (430, 360, 610, 600), "trousers": (432, 660, 500, 890), "hair": (415, 60, 600, 150)},
    "arms-crossed-side": {"face": (460, 255, 570, 320), "shirt": (440, 540, 590, 620), "trousers": (500, 700, 580, 900), "hair": (450, 70, 630, 200)},
    "walk-threequarter": {"face": (450, 225, 566, 296), "shirt": (430, 360, 590, 600), "trousers": (440, 640, 600, 900), "hair": (415, 60, 600, 150)},
    "walk-side": {"face": (400, 240, 530, 300), "shirt": (430, 360, 600, 600), "trousers": (430, 630, 640, 880), "hair": (380, 60, 580, 150)},
    "skeptical": {"face": (450, 225, 566, 296), "shirt": (421, 360, 600, 615), "trousers": (424, 650, 498, 890), "hair": (415, 60, 600, 150),
                  "outline": (346, 560, 348, 570)},
    "laptop-side": {"face": (560, 300, 690, 420), "shirt": (620, 500, 860, 900), "hair": (520, 90, 780, 240), "trousers": (520, 880, 820, 990)},
    "laptop-threequarter": {"face": (470, 380, 600, 475), "shirt": (560, 540, 820, 840), "hair": (400, 110, 700, 280)},
    "surprised": {"face": (450, 225, 566, 296), "shirt": (421, 545, 600, 615), "trousers": (424, 650, 498, 890), "mouth": (492, 250, 524, 281)},
    "cable": {"face": (520, 300, 680, 410), "shirt": (640, 450, 900, 830), "hair": (460, 70, 750, 200), "trousers": (680, 850, 890, 1000)},
    "monitor": {"face": (540, 330, 700, 450), "shirt": (700, 450, 980, 830), "hair": (450, 70, 760, 230)},
    "net": {"face": (610, 260, 740, 350), "shirt": (580, 560, 780, 730), "hair": (590, 80, 810, 180), "trousers": (570, 750, 740, 840)},
    "scales": {"face": (490, 260, 610, 330), "shirt": (480, 400, 660, 720), "hair": (440, 70, 650, 170), "trousers": (485, 750, 650, 830)},
    "bridge-crawl": {"face": (330, 270, 430, 360), "shirt": (430, 280, 720, 440), "hair": (240, 110, 450, 200), "trousers": (650, 420, 740, 600)},
}

if __name__ == "__main__":
    if sys.argv[1] == "--table":
        for n, boxes in BOXES.items():
            a = load(n)
            print(n)
            for r, (x0, y0, x1, y1) in boxes.items():
                px = a[y0:y1, x0:x1].reshape(-1, 3)
                print(f"   {r:13s}", "  ".join(f"{h} {s:4.0%}" for h, s in modes(px)))
    else:
        x0, y0, x1, y1 = map(int, sys.argv[2:6])
        px = load(sys.argv[1])[y0:y1, x0:x1].reshape(-1, 3)
        for h, s in modes(px, int(sys.argv[6]) if len(sys.argv) > 6 else 8):
            print(h, f"{s:.1%}")
