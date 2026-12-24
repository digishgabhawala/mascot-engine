"""Canonical poses: the fits from fit_poses.py, cleaned by hand (rounded, symmetrical where the drawing is,
hidden limbs made plausible). Running this file scores them against the references: only the camera and
position are fitted, never the angles. Overlays go to out/measure/canon-*.png."""
import sys
import numpy as np
from scipy.optimize import least_squares
from fit_poses import A, draw, screen
from rig import solve


def mirror(j):
    return {k[:-1] + ("R" if k[-1] == "L" else "L"): (x, -y, -z) for k, (x, y, z) in j.items()}


ARMS_DOWN_L = dict(shoulderL=(-10, 0, 6), elbowL=(-10, 0, 0), wristL=(5, 0, -15))
ARMS_DOWN = {**ARMS_DOWN_L, **mirror(ARMS_DOWN_L)}
FEET_OUT = dict(ankleL=(0, 35, 0), ankleR=(0, -35, 0))
SHRUG_L = dict(shoulderL=(-15, 65, 15), elbowL=(-135, 0, 0), wristL=(30, 0, 15))

POSES = {
    "stand": dict(joints={**ARMS_DOWN, **FEET_OUT}, hands=("relaxed", "relaxed")),
    "walk": dict(joints=dict(hips=(5, -15, 0), chest=(0, 35, 0), head=(0, -5, 0), shoulderL=(30, 0, 5), elbowL=(-10, 0, 0), shoulderR=(-30, 0, -5), elbowR=(-25, 0, 0),
                             hipL=(-35, 0, 0), kneeL=(5, 0, 0), hipR=(30, 0, 0), kneeR=(10, 0, 0)), hands=("relaxed", "fist")),
    "armsCrossed": dict(joints={**dict(shoulderL=(-45, -55, -15), elbowL=(-80, 0, 0), wristL=(-15, 0, -30), shoulderR=(-40, 60, 15), elbowR=(-90, 0, 0), wristR=(-25, 0, 10)), **FEET_OUT},
                        hands=("relaxed", "open"), stretch=dict(wristL=1.15, wristR=1.1)),
    "point": dict(joints={**dict(shoulderL=(-110, 0, 5), elbowL=(-5, 0, 10), wristL=(-35, 0, 35), shoulderR=(25, 75, 0), elbowR=(-40, 0, 0)), **FEET_OUT}, hands=("point", "relaxed")),
    "shrug": dict(joints={**SHRUG_L, **mirror(SHRUG_L), **FEET_OUT, "head": (0, 0, 5)}, hands=("open", "open")),
    "thumbsUp": dict(joints={**ARMS_DOWN_L, **dict(shoulderR=(-25, 5, -25), elbowR=(-95, 0, 0), wristR=(5, 0, -5)), **FEET_OUT}, hands=("relaxed", "thumbsUp")),
    "holdMug": dict(joints={**ARMS_DOWN_L, **dict(shoulderR=(-40, 65, 10), elbowR=(-95, 0, 0), wristR=(20, 0, -20)), **FEET_OUT}, hands=("relaxed", "grip")),
    "typing": dict(joints=dict(spine=(10, 0, 0), chest=(5, 0, 0), head=(5, 0, 0), shoulderL=(-35, -20, 0), elbowL=(-75, 0, 0), wristL=(5, 0, 0), shoulderR=(-35, 20, 0), elbowR=(-75, 0, 0),
                               wristR=(5, 0, 0), hipL=(-85, 0, 0), hipR=(-85, 0, 0), kneeL=(85, 0, 0), kneeR=(85, 0, 0)), hands=("open", "open"), stretch=dict(wristL=1.15, wristR=1.15)),
    "holdCable": dict(joints=dict(hips=(10, 0, 0), spine=(5, 0, 0), head=(10, 0, 0), shoulderL=(-40, -30, 0), elbowL=(-60, 0, 0), wristL=(-10, 0, 0), shoulderR=(-40, 5, 0), elbowR=(-75, 0, 0),
                                  wristR=(10, 0, 0), hipL=(-15, 0, 0), hipR=(-15, 0, 0), ankleL=(5, 0, 0), ankleR=(5, 0, 0)), hands=("grip", "grip"), stretch=dict(wristL=1.15, wristR=1.05)),
    # as drawn: the bridge sags, so his hands are about 0.10 H higher than his feet
    "crawl": dict(joints=dict(hips=(55, 0, -10), spine=(10, 0, 0), chest=(30, 20, 25), neck=(-40, 0, 0), head=(-35, 0, 0), shoulderL=(-105, 0, 10), elbowL=(-10, 0, 0), wristL=(-30, 0, 0),
                              shoulderR=(-110, 0, 25), elbowR=(-10, 0, 0), wristR=(-55, 0, 0), hipL=(-50, 0, 0), kneeL=(75, 0, 0), ankleL=(-40, 0, 0), hipR=(-100, 0, 0),
                              kneeR=(95, 0, 0), ankleR=(-45, 0, 0)), hands=("open", "open")),
    # same pose for a level floor; not in the references, so it has no overlay
    "crawlFlat": dict(joints=dict(hips=(83, 0, 0), spine=(5, 0, 0), chest=(5, 0, 0), neck=(-40, 0, 0), head=(-35, 0, 0), shoulderL=(-93, 0, 5), elbowL=(0, 0, 0), wristL=(-80, 0, 0),
                                  shoulderR=(-93, 0, -5), elbowR=(0, 0, 0), wristR=(-80, 0, 0), hipL=(-88, 0, 0), kneeL=(80, 0, 0), ankleL=(-25, 0, 0), hipR=(-128, 0, 0),
                                  kneeR=(105, 0, 0), ankleR=(0, 0, 0)), hands=("open", "open")),
}
# which way each palm or thumb faces in the world (x = his left, y up, z forward), seen in the reference
UP, DOWN, IN_L, IN_R = (0, 1, 0), (0, -1, 0), (-1, 0, 0), (1, 0, 0)
AIM = {
    "stand": dict(L=dict(thumb=(-.8, 0, .6)), R=dict(thumb=(.8, 0, .6))),
    "walk": dict(L=dict(thumb=(0, 0, 1)), R=dict(thumb=(0, 0, 1))),
    "armsCrossed": dict(L=dict(palm=(0, 0, -1)), R=dict(palm=(0, 0, -1))),
    "point": dict(L=dict(palm=DOWN), R=dict(palm=(0, 0, -1))),
    "shrug": dict(L=dict(palm=UP), R=dict(palm=UP)),
    "thumbsUp": dict(L=dict(thumb=(-.8, 0, .6)), R=dict(thumb=UP)),
    "holdMug": dict(L=dict(thumb=(-.8, 0, .6)), R=dict(thumb=UP)),
    "typing": dict(L=dict(palm=DOWN), R=dict(palm=DOWN)),
    "holdCable": dict(L=dict(palm=(-.6, -.8, 0)), R=dict(palm=(.8, -.6, 0))),
    "crawl": dict(L=dict(palm=DOWN), R=dict(palm=DOWN)),
    "crawlFlat": dict(L=dict(palm=DOWN), R=dict(palm=DOWN)),
}
# lowest point of a contact, measured down from its marker (fractions of H)
CONTACT = dict(toeL=.012, toeR=.012, heelL=.005, heelR=.005, wristL=.028, wristR=.028)


def score(name):
    a, p = A[name], POSES[name]
    pos = solve(p["joints"], p.get("stretch"))
    first = screen(pos, a, (0, 0, a["yaw"], a["pitch"]))
    o = np.mean([np.array(q) - first[k] for k, q in a["pts"].items()], axis=0)
    w = 8 if a["yaw"] else .1

    def res(v):
        s = screen(pos, a, v)
        return np.r_[np.ravel([(s[k] - np.array(q)) / a["H"] / .01 for k, q in a["pts"].items()]), (v[2:] - [a["yaw"], a["pitch"]]) / w]
    v = least_squares(res, [*o, a["yaw"], a["pitch"]]).x
    s = screen(pos, a, v)
    errs = {k: np.hypot(*(s[k] - np.array(q))) / a["H"] for k, q in a["pts"].items()}
    root = -min(pos[k][1] - c for k, c in CONTACT.items())
    return s, errs, v[2:], pos, root


if __name__ == "__main__":
    for n in sys.argv[1:] or POSES:
        if n not in A:
            pos = solve(POSES[n]["joints"])
            root = -min(pos[k][1] - c for k, c in CONTACT.items())
            print(f"{n}: hips height {.363 + root:.3f}", {k: round(float(pos[k][1] - c + root), 3) for k, c in CONTACT.items()})
            continue
        s, errs, cam, pos, root = score(n)
        draw(n, s)
        import shutil
        from common import OUT
        shutil.move(OUT / f"pose-{n}.png", OUT / f"canon-{n}.png")
        worst = max(errs, key=errs.get)
        print(f"{n:12s} yaw {cam[0]:.0f} pitch {cam[1]:.0f}  mean {np.mean(list(errs.values())):.3f}  worst {worst} {errs[worst]:.3f}  hips height {.363 + root:.3f}")
        print("      contacts", {k: round(float(pos[k][1] - c + root), 3) for k, c in CONTACT.items()}, "wrist z", round(float(pos["wristL"][2]), 3), round(float(pos["wristR"][2]), 3))
