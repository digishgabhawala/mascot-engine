"""Estimate joint angles: joints are marked by eye on a reference (pixels), then the canonical skeleton
is fitted to them. Forearm stretch is left free so that drawings that cheat arm length show up as numbers.
Prints angles and mean error; draws the fitted skeleton (from the ROUNDED angles) into out/measure/pose-*.png.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.optimize import least_squares
from common import OUT, path
from rig import BONES, project, solve

# H = figure height in px (close-ups: from head height). yaw/pitch = camera. pts = marked joints.
# init = starting angles; only joints listed there are fitted (z/y/x entries that are None stay 0).
A = {
    "stand": dict(img="front-hero", H=936, yaw=0, pitch=0, pts=dict(
        shoulderR=(392, 372), elbowR=(375, 521), wristR=(365, 634), tipR=(386, 722), shoulderL=(629, 372), elbowL=(647, 521),
        wristL=(657, 634), tipL=(636, 722), hipL=(561, 655), hipR=(460, 655), kneeL=(566, 787), kneeR=(456, 787), ankleL=(565, 925), ankleR=(457, 925)),
        init=dict(shoulderL=(0, None, 6), shoulderR=(0, None, -6), elbowL=(-15, None, 0), elbowR=(-15, None, 0), wristL=(0, None, -15), wristR=(0, None, 15),
                  hipL=(0, None, 2), hipR=(0, None, -2), kneeL=(0, None, None), kneeR=(0, None, None))),
    "walk": dict(img="walk-side", H=948, yaw=50, pitch=8, pts=dict(
        neck=(492, 325), shoulderR=(405, 368), elbowR=(390, 512), wristR=(318, 595), tipR=(295, 665), shoulderL=(628, 368), elbowL=(672, 505),
        wristL=(724, 612), tipL=(727, 690), hipL=(545, 655), kneeL=(474, 785), ankleL=(420, 912), toeL=(330, 925), heelL=(418, 972),
        hipR=(495, 655), kneeR=(562, 770), ankleR=(650, 878), toeR=(615, 958), heelR=(698, 890)),
        init=dict(hips=(0, 0, None), chest=(None, 0, None), shoulderL=(25, None, 10), elbowL=(-10, None, None), shoulderR=(-20, None, -10),
                  elbowR=(-45, None, None), hipL=(-30, None, None), kneeL=(5, None, None), ankleL=(-15, None, None), hipR=(20, None, None), kneeR=(25, None, None),
                  ankleR=(20, None, None))),
    "walk34": dict(img="walk-threequarter", H=936, yaw=-35, pitch=8, pts=dict(
        neck=(506, 325), shoulderR=(395, 372), elbowR=(375, 521), wristR=(366, 634), tipR=(385, 718), shoulderL=(605, 372), elbowL=(620, 522),
        wristL=(657, 612), tipL=(664, 690), hipR=(462, 655), kneeR=(533, 780), ankleR=(575, 912), toeR=(668, 905), heelR=(582, 970),
        hipL=(550, 655), kneeL=(478, 775), ankleL=(412, 868), toeL=(448, 950), heelL=(362, 882)),
        init=dict(hips=(0, 0, None), chest=(None, 0, None), shoulderL=(-15, None, 8), elbowL=(-25, None, None), shoulderR=(10, None, -8),
                  elbowR=(-10, None, None), hipR=(-30, None, None), kneeR=(5, None, None), ankleR=(-15, None, None), hipL=(20, None, None), kneeL=(30, None, None),
                  ankleL=(20, None, None))),
    "armsCrossed": dict(img="arms-crossed-front", H=936, yaw=0, pitch=0, pts=dict(
        shoulderR=(395, 372), elbowR=(396, 512), wristR=(545, 478), tipR=(610, 425), shoulderL=(626, 372), elbowL=(618, 505), wristL=(458, 470), tipL=(430, 460)),
        # depth is invisible from the front, so the wrists are told to clear the shirt and each other
        world=[("wristR", 2, .105), ("wristL", 2, .150), ("elbowL", 2, .06), ("elbowR", 2, .05), ("tipR", 2, .10), ("tipL", 2, .10)],
        init=dict(shoulderL=(-30, -60, 0), elbowL=(-100, None, None), wristL=(0, 0, 0), shoulderR=(-30, 60, 0), elbowR=(-100, None, None), wristR=(0, 0, 40))),
    "point": dict(img="point-front", H=934, yaw=0, pitch=0, pts=dict(
        shoulderL=(612, 352), elbowL=(634, 312), wristL=(660, 268), tipL=(732, 198), shoulderR=(404, 372), elbowR=(396, 520), wristR=(440, 590)),
        init=dict(shoulderL=(-85, None, 15), elbowL=(-10, None, 10), wristL=(0, None, 20), shoulderR=(20, 115, -5), elbowR=(-50, None, None)),
        world=[("wristR", 2, -.115), ("tipR", 2, -.115)]),
    "shrug": dict(img="shrug-front", H=936, yaw=0, pitch=0, pts=dict(
        shoulderR=(392, 372), elbowR=(374, 530), wristR=(312, 440), tipR=(208, 408), shoulderL=(629, 372), elbowL=(647, 530), wristL=(709, 440), tipL=(813, 408)),
        init=dict(shoulderL=(-5, 40, 8), elbowL=(-130, None, None), wristL=(0, None, -40), shoulderR=(-5, -40, -8), elbowR=(-130, None, None), wristR=(0, None, 40))),
    "thumbsUp": dict(img="thumbs-up", H=1646, yaw=0, pitch=0, pts=dict(
        shoulderR=(317, 613), elbowR=(200, 825), wristR=(222, 725), tipR=(226, 645)),
        # the fist points at the viewer and only the thumb points up, so the hand is told to come forward
        world=[("tipR", 2, .245)], init=dict(shoulderR=(-25, 5, -25), elbowR=(-95, None, None), wristR=(20, None, 0))),
    "holdMug": dict(img="mug-smile", H=1719, yaw=0, pitch=0, pts=dict(
        shoulderR=(270, 648), elbowR=(290, 895), wristR=(505, 815), tipR=(612, 785)),
        init=dict(shoulderR=(-15, 50, 0), elbowR=(-105, None, None), wristR=(0, None, 0))),
    "typing": dict(img="laptop-side", H=1243, yaw=55, pitch=10, pts=dict(
        neck=(705, 465), shoulderL=(800, 520), elbowL=(772, 755), wristL=(503, 725), tipL=(368, 722), shoulderR=(622, 520), elbowR=(610, 690), wristR=(492, 665),
        hipL=(790, 950)),
        init=dict(spine=(5, None, None), chest=(5, 0, None), shoulderL=(-15, -10, None), elbowL=(-85, None, None), wristL=(10, None, None), shoulderR=(-30, 10, None), elbowR=(-65, None, None),
                  hipL=(-85, None, None), hipR=(-85, None, None), kneeL=(85, None, None), kneeR=(85, None, None))),
    "holdCable": dict(img="cable", H=1320, yaw=55, pitch=10, pts=dict(
        neck=(690, 420), shoulderL=(785, 490), elbowL=(728, 728), wristL=(495, 760), tipL=(378, 762), shoulderR=(608, 475), elbowR=(592, 660), wristR=(410, 675), tipR=(312, 690),
        hipL=(815, 905), hipR=(745, 905)),
        init=dict(hips=(0, None, None), spine=(10, None, None), chest=(5, 0, None), shoulderL=(-15, -10, None), elbowL=(-65, None, None), wristL=(0, None, None),
                  shoulderR=(-25, 5, None), elbowR=(-60, None, None), wristR=(0, None, None))),
    "crawl": dict(img="bridge-crawl", H=1020, yaw=50, pitch=14, floor=dict(wristL=.128, wristR=.128, toeL=.012, toeR=.012), pts=dict(
        shoulderL=(540, 338), elbowL=(550, 495), wristL=(537, 628), tipL=(510, 703), shoulderR=(440, 372), elbowR=(436, 495), wristR=(412, 606), tipR=(350, 632),
        hipL=(705, 428), hipR=(640, 452), kneeL=(682, 585), ankleL=(805, 630), toeL=(785, 712), heelL=(845, 648), kneeR=(593, 556), ankleR=(615, 635), toeR=(556, 672), heelR=(636, 655)),
        init=dict(hips=(62, 0, 0), spine=(5, None, None), chest=(8, 18, 0), shoulderL=(-85, None, 5), elbowL=(-5, None, None), wristL=(-65, None, None), shoulderR=(-85, None, -5),
                  elbowR=(-15, None, None), wristR=(-65, None, None), hipL=(-70, None, None), kneeL=(75, None, None), ankleL=(-10, None, None), hipR=(-110, None, None), kneeR=(85, None, None),
                  ankleR=(-35, None, None))),
}
STRETCH = ("wristL", "wristR")


def unpack(v, a, keys):
    pose = {}
    for (j, i), val in zip(keys, v[4:4 + len(keys)]):
        pose.setdefault(j, [0, 0, 0])[i] = val
    st = dict(zip(STRETCH, v[4 + len(keys):]))
    return pose, st


def screen(pos, a, cam):
    ox, oy, yaw, pitch = cam
    return {k: np.array([ox, oy]) + project(p, yaw, pitch) * a["H"] * np.array([1, -1]) for k, p in pos.items()}


SPINE = ("hips", "spine", "chest")


def fit(name):
    a = A[name]
    keys = [(j, i) for j, e in a["init"].items() for i in range(3) if e[i] is not None]
    v0 = [a["init"][j][i] for j, i in keys]
    first = screen(solve({}), a, (0, 0, a["yaw"], a["pitch"]))
    ref = "shoulderL" if "shoulderL" in a["pts"] else "shoulderR"
    o0 = np.array(a["pts"][ref]) - first[ref]
    x0 = np.r_[o0, a["yaw"], a["pitch"], v0, 1, 1]
    soft = np.array([15 if j in SPINE else 45 for j, _ in keys])   # how far each angle may drift from its start
    cam = 6 if a["yaw"] else .1

    def res(v):
        pose, st = unpack(v, a, keys)
        pos = solve(pose, st)
        s = screen(pos, a, v[:4])
        extra = [(pos[k][i] - t) / .01 for k, i, t in a.get("world", [])]
        if "floor" in a:                # contact points share one height
            hs = np.array([pos[k][1] - o for k, o in a["floor"].items()])
            extra += list((hs - hs.mean()) / .01)
        r = [(s[k] - np.array(p)) / a["H"] / .01 for k, p in a["pts"].items()]
        prior = (v[4:4 + len(keys)] - v0) / soft
        return np.r_[np.ravel(r), extra, prior, (v[2:4] - [a["yaw"], a["pitch"]]) / cam, (v[-2:] - 1) / .08]
    lo = np.r_[-5000, -5000, -90, -5, [-200] * len(keys), .75, .75]
    hi = np.r_[5000, 5000, 90, 30, [200] * len(keys), 1.6, 1.6]
    for n, (j, i) in enumerate(keys):       # hinges do not bend backwards
        if j.startswith("elbow") and i == 0:
            hi[4 + n] = 0
        if j.startswith("knee") and i == 0:
            lo[4 + n] = 0
    v = least_squares(res, np.clip(x0, lo + 1e-6, hi - 1e-6), bounds=(lo, hi)).x
    pose, st = unpack(v, a, keys)
    pose = {j: [int(5 * round(c / 5)) for c in e] for j, e in pose.items()}
    pos = solve(pose, st)
    s = screen(pos, a, v[:4])
    err = np.mean([np.hypot(*(s[k] - np.array(p))) for k, p in a["pts"].items()]) / a["H"]
    return pose, st, s, err, v[2:4], pos


def draw(name, s):
    a = A[name]
    im = Image.open(path(a["img"])).convert("RGB")
    d = ImageDraw.Draw(im)
    for k, p in BONES:
        if k[-1] in "LR" and a["pts"].get(k) is None and a["pts"].get(p) is None:
            continue
        d.line([tuple(s[p]), tuple(s[k])], fill=(255, 0, 200) if not k.endswith("R") else (255, 140, 0), width=4)
    for k, p in a["pts"].items():
        x, y = p
        d.ellipse([x - 5, y - 5, x + 5, y + 5], outline=(0, 80, 255), width=3)
    im.save(OUT / f"pose-{name}.png")


if __name__ == "__main__":
    for n in sys.argv[1:] or A:
        pose, st, s, err, cam, pos = fit(n)
        draw(n, s)
        print(f"{n}  ({A[n]['img']}, camera yaw {cam[0]:.0f}, pitch {cam[1]:.0f})  mean error {err:.3f} H   forearm stretch L {st['wristL']:.2f} R {st['wristR']:.2f}")
        for j, e in pose.items():
            print(f"     {j:10s} {e}")
        low = {k: round(float(pos[k][1]), 3) for k in ("tipL", "tipR", "toeL", "toeR", "heelL", "heelR", "kneeL", "kneeR")}
        print("     world: wrist L", np.round(pos["wristL"], 3), "R", np.round(pos["wristR"], 3), " heights", low)
