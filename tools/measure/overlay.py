"""Draw docs/dev-spec.json back over the references, to check it by eye. Output: out/measure/overlay-*.png"""
import json
from PIL import Image, ImageDraw
from common import OUT, ROOT, path
from spec_data import FACE_POINTS

S = json.loads((ROOT / "docs/dev-spec.json").read_text())
MAG, BLUE, ORG, CYAN = (255, 0, 200), (0, 60, 255), (255, 130, 0), (0, 200, 220)


def mapper(view, k):
    v = S["sources"][view]
    return lambda h, y: ((v["origin"] + v["sign"] * h * v["H"]) * k, (v["bottom"] - y * v["H"]) * k)


def base(view, k):
    im = Image.open(path(view)).convert("RGB")
    im = im.resize((im.width * k, im.height * k), Image.LANCZOS)
    return im, ImageDraw.Draw(im)


def dot(d, p, c, r=4, label=None):
    d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], outline=c, width=2)
    if label:
        d.text((p[0] + r + 2, p[1] - 6), label, fill=c)


def landmarks(view, side, k):
    im, d = base(view, k)
    m = mapper(view, k)
    ax = "z" if side == "side" else "x"
    for n, p in S["landmarks"][side]["points"].items():
        c = S["head"]["faceCentreX"] if side == "front" and n in FACE_POINTS else 0
        dot(d, m(p[ax] + c, p["y"]), MAG, 4, n)
        if ax == "x" and abs(p["x"]) > .02:
            dot(d, m(c - p["x"], p["y"]), ORG, 3)
    secs = S["sections"]
    for part, c in (("torso", BLUE), ("leg", CYAN), ("arm", CYAN), ("sleeve", BLUE), ("head", BLUE)):
        for r in secs[part]:
            if ax == "z":
                d.line([m(r["zFront"], r["y"]), m(r["zBack"], r["y"])], fill=c, width=2)
            else:
                for s in ((1, -1) if r["x"] else (1,)):
                    d.line([m(s * r["x"] - r["halfWidth"], r["y"]), m(s * r["x"] + r["halfWidth"], r["y"])], fill=c, width=2)
    im.save(OUT / f"overlay-{view}.png")


def head(view, ax, k, y_max):
    im, d = base(view, k)
    m = mapper(view, k)
    h = S["head"]
    if ax == "z":
        d.line([m(*p) for p in h["outlineSide"]], fill=MAG, width=2)
        d.line([m(*p) for p in S["hair"]["backEdgeSide"]], fill=BLUE, width=2)
        dot(d, m(h["nose"]["tip"][2], h["nose"]["tip"][1]), CYAN)
    elif S["sources"][view]["sign"] > 0:
        cx = h["faceCentreX"]
        d.line([m(cx + x, y) for x, y in h["outlineFront"]], fill=MAG, width=2)
        d.line([m(*p) for p in S["hair"]["fringeEdgeFront"]], fill=BLUE, width=2)
        g, e, b, mo = h["glasses"], h["eye"], h["brow"], h["mouth"]

        def ell(x, y, rx, ry, c):
            (x0, y0), (x1, y1) = m(cx + x - rx, y + ry), m(cx + x + rx, y - ry)
            d.ellipse([min(x0, x1), y0, max(x0, x1), y1], outline=c, width=2)
        for s in (1, -1):
            ell(s * g["centreX"], g["centreY"], *g["innerRadius"], MAG)
            ell(s * g["centreX"], g["centreY"], g["innerRadius"][0] + g["frame"], g["innerRadius"][1] + g["frame"], MAG)
            ell(s * e["centreX"], e["centreY"], e["white"][0] / 2, e["white"][1] / 2, BLUE)
            ell(s * e["centreX"], e["irisY"], *e["irisRadius"], ORG)
            d.line([m(cx + s * b["innerX"], b["innerY"]), m(cx + s * (b["innerX"] + b["outerX"]) / 2, b["topY"] - b["thickness"] / 2), m(cx + s * b["outerX"], b["tailY"])], fill=CYAN, width=3)
        w = mo["width"] / 2
        d.line([m(cx - w, mo["y"] + mo["sag"] / 2), m(cx, mo["y"] - mo["sag"] / 2), m(cx + w, mo["y"] + mo["sag"] / 2)], fill=CYAN, width=2)
        d.line([m(cx - .02, h["nose"]["bottomY"]), m(cx + .02, h["nose"]["bottomY"])], fill=CYAN, width=2)
    for n, o in S["hair"]["locks"].items():
        i = 2 if ax == "z" else 0
        a, b = m(o["root"][i], o["root"][1]), m(o["tip"][i], o["tip"][1])
        d.line([a, b], fill=ORG, width=2)
        dot(d, b, MAG, 4, n)
    im.crop((0, 0, im.width, int(y_max * k))).save(OUT / f"overlay-head-{view}.png")


OUT.mkdir(parents=True, exist_ok=True)
landmarks("front-hero", "front", 1)
landmarks("turnaround-0", "front", 2)
landmarks("point-front", "front", 1)
landmarks("turnaround-1", "side", 2)
landmarks("turnaround-3", "side", 2)
landmarks("turnaround-2", "back", 2)
head("front-hero", "x", 4, 330)
head("turnaround-0", "x", 5, 230)
head("turnaround-1", "z", 6, 230)
head("turnaround-2", "x", 5, 230)
im = Image.open(OUT / "overlay-head-front-hero.png")
im.crop((380 * 4, 30 * 4, 640 * 4, 330 * 4)).save(OUT / "overlay-head-front-hero.png")
print("overlays written to", OUT)
