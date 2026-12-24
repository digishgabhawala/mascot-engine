"""Turn spec_data.py, rig.py and canon_poses.py into docs/dev-spec.json, and refresh the generated tables
in docs/dev-style-spec.md (between <!-- table:NAME --> and <!-- /table -->)."""
import json
import re
import numpy as np
import lines
import spec_data as D
from canon_poses import AIM, CONTACT, POSES, score
from common import ROOT
from expressions import EXPRESSIONS, HANDS
from fit_poses import A
from rig import REST, hand_twist, solve

HERO, SIDE1 = "front-hero", "turnaround-1"
r4 = lambda v: round(float(v), 4)


def H(view):
    return D.VIEWS[view]["bottom"] - D.VIEWS[view]["top"]


def Y(view, y):
    return r4((D.VIEWS[view]["bottom"] - y) / H(view))


def X(view, x):
    v = D.VIEWS[view]
    return r4(v["sign"] * (x - v["origin"]) / H(view))


def landmarks(view, pts):
    ax = D.VIEWS[view]["axis"]
    shift = lambda k: X(HERO, D.FACE_CENTRE) if view == HERO and k in D.FACE_POINTS else 0
    return {k: {"y": Y(view, y), ax: r4(X(view, x) - shift(k)), "px": [x, y], **({"note": n} if n else {})} for k, (x, y, n) in pts.items()}


def loft(rows, centred):
    out = []
    for hy, (a, b), sy, (f, bk) in rows:
        half, z0, z1 = (b - a) / 2 / H(HERO), X(SIDE1, f), X(SIDE1, bk)
        c = 0 if centred else abs(X(HERO, (a + b) / 2))
        out.append({"y": Y(HERO, hy), "x": r4(c), "halfWidth": r4(half), "zFront": z0, "zBack": z1})
    return out


def poly(view, pts):
    return [[X(view, x), Y(view, y)] for x, y in pts]


def build():
    g, e = D.GLASSES, D.EYES
    fcx = D.FACE_CENTRE
    n = lambda v: r4(v / H(HERO))
    head = {
        "faceCentreX": X(HERO, fcx),
        "note": "in front-hero the face sits at x = faceCentreX; every x in this block, and the front landmarks from brow to chin, are measured from it, so use 0 on the model",
        "outlineFront": [[r4((x - fcx) / H(HERO)), Y(HERO, y)] for x, y in D.FACE_FRONT], "outlineSide": poly(SIDE1, D.FACE_SIDE),
        "ear": {"y": .821, "height": n(49), "depth": r4(22 / H(SIDE1)), "sticksOut": n(604.5 - 575), "zCentre": -.017, "source": "front-hero, turnaround-1"},
        "nose": {"tip": [0, Y(SIDE1, 143), X(SIDE1, 23)], "bottomY": Y(HERO, 242), "width": n(29), "projection": r4((36 - 23) / H(SIDE1)), "bridgeStartY": Y(HERO, 212)},
        "glasses": {"centreX": n((g["L"][0] - g["R"][0]) / 2), "centreY": Y(HERO, g["L"][1]), "innerRadius": [n(g["inner"][0]), n(g["inner"][1])], "frame": n(g["frame"]),
                    "bridgeWidth": n(14), "bridgeThickness": n(9), "bridgeY": Y(HERO, 191.5), "armY": .849, "zFront": .106, "source": "front-hero; arm height and depth turnaround-1"},
        "eye": {"centreX": n((540.5 - 473) / 2), "centreY": Y(HERO, 197.5), "white": [n(30), n(23)], "irisRadius": [n(9), n(10)], "irisY": Y(HERO, 196.5),
                "highlight": {"radius": n(2.6), "dx": n(-4), "dy": n(4.5)}},
        "brow": {"innerX": n(13.5), "outerX": n(61), "topY": Y(HERO, 163.5), "innerY": Y(HERO, 169.5), "tailY": Y(HERO, 178), "thickness": n(11.5), "tailThickness": n(3.5)},
        "mouth": {"y": Y(HERO, 257), "width": n(62), "sag": n(6), "lipMarkY": Y(HERO, 269), "lipMarkWidth": n(25)},
    }
    hair = {"cap": {"halfWidth": .088, "topY": .985, "zFront": .095, "zBack": -.080, "source": "front-hero, turnaround-1"},
            "parting": {"x": .038, "y": .925, "note": "whorl on his left where all strands meet"},
            "note": "hair x values are measured from the body axis, face x values from the face centre; the 0.0035 between them is under half an outline and can be ignored",
            "fringeEdgeFront": poly(HERO, D.FRINGE), "backEdgeSide": poly(SIDE1, D.HAIR_BACK_SIDE), "locks": {}}
    for k, (name, root, tip, w, bend, f, b, s) in D.LOCKS.items():
        o = {"name": name, "root": list(root), "tip": list(tip), "baseWidth": w, "bend": bend, "length": r4(np.linalg.norm(np.subtract(tip, root))), "measured": {}}
        if f:
            o["measured"][HERO] = {"x": X(HERO, f[0]), "y": Y(HERO, f[1])}
        if b:
            o["measured"]["turnaround-2"] = {"x": X("turnaround-2", b[0]), "y": Y("turnaround-2", b[1])}
        if s:
            o["measured"][SIDE1] = {"z": X(SIDE1, s[0]), "y": Y(SIDE1, s[1])}
        hair["locks"][k] = o
    hair["order"] = "K and J first, then F, G, H, A, B, C, E, D, and I last (on top)"

    measured = lines.measure()
    weights = {k: {"weight": w, "note": note, "measured": {n_: v for n_, (v, _) in measured.get(ALIAS.get(k, k), {}).items() if v}} for k, (w, note) in D.LINES.items()}
    poses = {}
    for k, p in POSES.items():
        o = {"joints": {j: list(v) for j, v in p["joints"].items()}, "hands": dict(zip("LR", p["hands"])),
             "handTwist": {s: hand_twist(p["joints"], s, **AIM[k][s]) for s in "LR"}}
        if p.get("stretch"):
            o["forearmStretch"] = {j[-1]: v for j, v in p["stretch"].items()}
        if k in A:
            _, errs, cam, pos, root = score(k)
            o.update(reference=A[k]["img"], camera={"yaw": round(float(cam[0])), "pitch": round(float(cam[1]))}, meanError=round(float(np.mean(list(errs.values()))), 3))
        else:
            pos = solve(p["joints"])
            root = -min(pos[c][1] - d for c, d in CONTACT.items())
        o["hipsHeight"] = round(.363 + float(root), 3)
        poses[k] = o
    return {
        "id": "dev", "version": 1,
        "units": "fractions of total height H, hair tip to sole including the outline; multiply by 1.75 for metres",
        "axes": "Y up, Dev faces +Z, +X is his left; origin on the ground between the feet",
        "handTwist": "degrees about the hand's own long axis (Euler y), applied to the hand mesh inside the wrist joint; at 0 the thumb points to +Z and the palm faces the thigh",
        "rotations": "degrees, THREE.Euler(x, y, z, 'XYZ'), in the parent joint's frame; all joint frames are parallel to the world in the rest pose",
        "heightMetres": 1.75,
        "sources": {k: {"H": H(k), **v} for k, v in D.VIEWS.items()},
        "skeleton": {k: {"parent": p, "position": list(v)} for k, (p, v) in REST.items() if k not in ("chin", "crown", "noseTip")},
        "boneLengths": {"upperArm": .166, "forearm": .130, "hand": .099, "thigh": .141, "shin": .147, "foot": .129, "shoulderWidth": .253, "hipWidth": .108},
        "landmarks": {"front": {"source": HERO, "points": landmarks(HERO, D.FRONT)}, "side": {"source": SIDE1, "points": landmarks(SIDE1, D.SIDE)},
                      "back": {"source": "turnaround-2", "points": landmarks("turnaround-2", D.BACK)}},
        "sections": {"torso": loft(D.TORSO, True), "leg": loft(D.LEG, False), "arm": loft(D.ARM, False), "sleeve": loft(D.SLEEVE, False), "head": loft(D.HEAD, True)},
        "palette": {k: {t: v for t, v in p.items() if v} for k, p in D.PALETTE.items()},
        "shading": D.SHADING, "camera": D.CAMERA, "clothes": D.CLOTHES,
        "lineWeights": weights, "head": head, "hair": hair, "hands": HANDS, "expressions": EXPRESSIONS, "poses": poses,
        "comparison": {"heights": {k: {r: Y(r, y) for r, y in row.items()} for k, row in D.COMPARE.items()},
                       "widths": {k: {r: r4((b - a) / H(r)) for r, (a, b) in row.items()} for k, row in D.WIDTHS.items()}},
    }


ALIAS = {"silhouette": "outer", "garmentEdge": "garment edge", "glassesFrame": "glasses", "glassesBridge": "bridge", "glassesArm": "temple", "upperLid": "lid line"}


def md(head, rows):
    return "\n".join(["| " + " | ".join(head) + " |", "|" + "---|" * len(head)] + ["| " + " | ".join(str(c) for c in r) + " |" for r in rows])


def tables(s):
    f3 = lambda v: f"{v:.3f}"
    sgn = lambda v: f"{v:+.3f}"
    t = {}
    f, sd, b = (s["landmarks"][k]["points"] for k in ("front", "side", "back"))
    names = list(f) + [k for k in sd if k not in f] + [k for k in b if k not in f and k not in sd]
    cell = lambda p, k, ax: f"{sgn(p[k][ax])}, {f3(p[k]['y'])}" if k in p else ""
    note = lambda k: next((p[k]["note"] for p in (f, sd, b) if k in p and "note" in p[k]), "")
    t["landmarks"] = md(["Landmark", "Front x, y (`front-hero`)", "Side z, y (`turnaround-1`)", "Back x, y (`turnaround-2`)", "Note"],
                        [[k, cell(f, k, "x"), cell(sd, k, "z"), cell(b, k, "x"), note(k)] for k in names])
    t["skeleton"] = md(["Joint", "Parent", "x", "y", "z", "y in metres"], [[f"`{k}`", v["parent"] or "root", *(f3(c) for c in v["position"]), f"{v['position'][1] * 1.75:.3f}"]
                       for k, v in s["skeleton"].items() if not k.endswith("R")])
    for part in ("torso", "leg", "arm", "sleeve", "head"):
        t["section-" + part] = md(["y", "centre x", "half width", "z front", "z back"], [[f3(r["y"]), f3(r["x"]), f3(r["halfWidth"]), sgn(r["zFront"]), sgn(r["zBack"])] for r in s["sections"][part]])
    for kind in ("heights", "widths"):
        refs = ["front-hero", "turnaround-0", "point-front", "turnaround-1", "stand-side", "turnaround-2"]
        rows = []
        for k, row in s["comparison"][kind].items():
            rows.append([k, *(f3(row[r]) if r in row else "" for r in refs), f3(max(row.values()) - min(row.values()))])
        t[kind] = md([{"heights": "Height above ground (y)", "widths": "Width"}[kind], *refs, "Spread"], rows)
    t["palette"] = md(["Part", "Base", "Shadow", "Light", "Source"], [[k, *(f"`{p[c]}`" if c in p else "" for c in ("base", "shadow", "light")), p["src"]] for k, p in s["palette"].items()])
    t["lines"] = md(["Line", "Canonical weight", "mm at 1.75 m", "Measured", "Where"],
                    [[k, f"{v['weight']:.4f}", f"{v['weight'] * 1750:.0f}", ", ".join(f"{n} {m:.4f}" for n, m in v["measured"].items()), v["note"]] for k, v in s["lineWeights"].items()])
    vec = lambda v: "(" + ", ".join(sgn(c) if i != 1 else f3(c) for i, c in enumerate(v)) + ")"
    meas = lambda o: "; ".join(n.replace("front-hero", "front").replace("turnaround-1", "side").replace("turnaround-2", "back") + " " + ", ".join(f"{a} {sgn(c) if a != 'y' else f3(c)}" for a, c in m.items())
                               for n, m in o["measured"].items())
    t["locks"] = md(["Lock", "What it is", "Root (x, y, z)", "Tip (x, y, z)", "Base width", "Bend", "Tip as drawn"],
                    [[k, o["name"], vec(o["root"]), vec(o["tip"]), f3(o["baseWidth"]), o["bend"], meas(o)] for k, o in s["hair"]["locks"].items()])
    t["hands"] = md(["Shape", "Fingers", "Thumb", "Seen in"], [[f"`{k}`", v["fingers"], v["thumb"], v["source"]] for k, v in s["hands"]["shapes"].items()])
    ex = []
    for k, v in s["expressions"]["states"].items():
        p = lambda q: f"{sgn(q['raise'])}, {q['tilt']:+d}°"
        ex.append([f"**{k}**", p(v["browR"]), p(v["browL"]), f"{v['lidR']:.2f} / {v['lidL']:.2f}", f"{sgn(v['gaze'][0])}, {sgn(v['gaze'][1])}", v["mouth"]["text"], v["extra"], v["source"]])
    t["expressions"] = md(["Face", "Right brow: raise, tilt", "Left brow: raise, tilt", "Eye open R / L", "Gaze x, y", "Mouth", "Also", "Source"], ex)
    for k, p in s["poses"].items():
        j = ", ".join(f"`{n}` ({', '.join(str(c) for c in v)})" for n, v in p["joints"].items())
        cam = f"`{p['reference']}`, camera yaw {p['camera']['yaw']}°, pitch {p['camera']['pitch']}°, mean error {p['meanError']:.3f}" if "reference" in p else "no reference; tuned so hands and toes touch a level floor"
        t.setdefault("poses", []).append([f"**{k}**", j, "; ".join(f"{s} {p['hands'][s]}, twist {p['handTwist'][s]}" for s in "LR"), p["hipsHeight"], cam + ("; forearm length " + ", ".join(f"{a} x{b}" for a, b in p["forearmStretch"].items()) if "forearmStretch" in p else "")])
    t["poses"] = md(["Pose", "Joint rotations (x, y, z) in degrees", "Hand shape and twist", "Hips height", "Fitted to"], t["poses"])
    return t


if __name__ == "__main__":
    spec = build()
    text = json.dumps(spec, indent=1)
    text = re.sub(r"\[\s+([-\d.,\s]+?)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    (ROOT / "docs/dev-spec.json").write_text(text + "\n")
    doc = ROOT / "docs/dev-style-spec.md"
    if doc.exists():
        body, tb = doc.read_text(), tables(spec)
        used = re.findall(r"<!-- table:([\w-]+) -->", body)
        for k in used:
            body = re.sub(rf"(<!-- table:{k} -->\n).*?(<!-- /table -->)", lambda m: m.group(1) + tb[k] + "\n" + m.group(2), body, flags=re.S)
        doc.write_text(body)
        print("tables filled:", ", ".join(used), "| unused:", ", ".join(set(tb) - set(used)) or "none")
    print("wrote docs/dev-spec.json", len(text), "bytes")
