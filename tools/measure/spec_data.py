"""Pixel measurements and canonical choices behind docs/dev-spec.json. Edit here, then run make_spec.py.

A view maps pixels to fractions of total height H:  Y = (bottom - y) / H,  X or Z = sign * (x - origin) / H.
"""
VIEWS = {  # top/bottom are the outer edges of the outline; sign makes +X Dev's left and +Z his front
    "front-hero": dict(top=44, bottom=980, origin=510.5, axis="x", sign=1),
    "turnaround-0": dict(top=12, bottom=718, origin=140, axis="x", sign=1),
    "point-front": dict(top=44, bottom=978, origin=521, axis="x", sign=1),
    "turnaround-1": dict(top=7, bottom=713, origin=104, axis="z", sign=-1),
    "turnaround-3": dict(top=7, bottom=713, origin=76, axis="z", sign=1),
    "turnaround-2": dict(top=12, bottom=721, origin=136, axis="x", sign=-1),
    "stand-side": dict(top=46, bottom=990, origin=506, axis="z", sign=-1),
}

# name: (x, y, note). Fill edge unless the note says outer. Mirrored points are given for Dev's left (image right in front).
FRONT = {
    "hairTop": (535, 44, "outer; tip of the cowlick"), "hairCrown": (500, 47, "outer; top of the hair mass"),
    "hairline": (539, 121, "top of the bare forehead"), "browCentre": (547, 168, "middle of the brow bar"),
    "glassesCentre": (544, 199.5, "lens centre; the side value is the near lens as drawn, but build the lens plane at z = 0.106"), "eyeCentre": (540, 198, "centre of the white"),
    "earTop": (590, 187, ""), "earBottom": (578, 236, ""), "earOuter": (604.5, 205, "outer"),
    "noseBottom": (507, 242, "outer edge of the nose line"), "mouthCentre": (509, 257, "smile line"),
    "chin": (509, 301, "skin edge"), "chinOuter": (509, 314, "outer; thick chin line"),
    "neckSide": (543, 312, ""), "collarFront": (510, 348, "skin edge; the black neckline is 7 px below"),
    "shoulderSeamTop": (633, 350, "corner of the silhouette"), "shoulderJoint": (629, 372, "inferred, for the rig"),
    "armpit": (609, 430, "where sleeve and body lines meet"), "sleeveEndOuter": (667, 447, ""), "sleeveEndInner": (616, 470, ""),
    "elbow": (647, 521, "level of the crease marks"), "wrist": (657, 634, "narrowest point"), "thumbTip": (629, 692, ""),
    "fingertips": (636, 718, ""), "fingertipsOuter": (636, 727, "outer"), "hemSide": (602, 613, ""), "hemCentre": (510.5, 629.5, ""),
    "crotch": (510.5, 677, "fold line; the gap opens at y 685"), "hipJoint": (561, 655, "inferred, for the rig"),
    "knee": (566, 787, "inferred: midway between hip and ankle; trousers show no knee"), "trouserCuff": (560, 921, "bottom edge"),
    "ankle": (565, 925, "inferred, for the rig"), "shoeToeOuter": (648, 965, "outer"), "shoeHeelInner": (536, 940, "outer"),
    "sole": (610, 980, "outer"),
}
# These are measured from the middle of the face (x = 507.25), because the head is drawn 3 px off the body axis.
FACE_CENTRE = 507.25
FACE_POINTS = {"browCentre", "glassesCentre", "eyeCentre", "earTop", "earBottom", "earOuter", "noseBottom", "mouthCentre", "chin", "chinOuter"}
SIDE = {
    "hairTop": (80, 7, "outer; cowlick"), "browFront": (35, 98, "face plane"), "glassesCentre": (49, 119, "near lens as drawn; build the lens plane at z = 0.106"),
    "noseTip": (23, 143, ""), "noseBase": (32, 152, "under the nose"), "upperLip": (36, 160, ""), "mouthCorner": (58, 161, ""),
    "chinFront": (40, 185, ""), "chin": (53, 196, ""), "chinOuter": (53, 202, "outer"), "jawCorner": (105, 150, "jaw line starts at the ear lobe"),
    "earTop": (117, 111, ""), "earBottom": (107, 149, ""), "earFront": (105, 130, ""), "earBack": (127, 124, ""),
    "hairBack": (160, 106, ""), "napeTip": (134, 186, "outer"), "neckFront": (77, 201, ""), "neckBack": (121, 201, ""),
    "collarFront": (81, 226, ""), "collarBack": (129, 207, ""), "shoulderSeamTop": (120, 231, ""), "chestFront": (53, 302, ""), "back": (153, 288, ""),
    "sleeveEndFront": (93, 313, ""), "sleeveEndBack": (148, 311, ""), "elbow": (122, 362, "crease level"), "wrist": (105, 446, "narrowest point"),
    "fingertipsOuter": (98, 515, "outer"), "hemFront": (52, 435, ""), "hemBack": (147, 432, ""), "knee": (107, 568, "inferred"),
    "trouserCuff": (112, 677, ""), "ankle": (112, 655, "inferred"), "shoeToe": (43, 694, "near shoe, outer"), "shoeHeel": (135, 690, "outer"), "sole": (90, 713, "outer"),
}
BACK = {  # Dev's left, so image LEFT here
    "hairTop": (118, 12, "outer; cowlick"), "earOuter": (66, 137, "outer"), "napeTipCentre": (138, 196, ""), "neckSide": (111, 205, ""),
    "collarBack": (136, 218, "top of the shirt"), "collarSeam": (136, 229, ""), "shoulderSeamTop": (46, 246, ""), "sleeveEndOuter": (22, 315, ""),
    "sleeveEndInner": (58, 326, ""), "elbow": (40, 379, "crease level"), "wrist": (32, 450, ""), "fingertipsOuter": (50, 524, "outer"),
    "hemSide": (69, 436, ""), "hemCentre": (136, 447, ""), "backPocketTop": (97, 459, "centre of the pocket"), "backPocketBottom": (97, 491, ""),
    "crotch": (136, 494, ""), "trouserCuff": (98, 686, ""), "shoeToeOuter": (55, 700, "outer"),
}

# Same feature measured in several references (y pixels), to show how far they disagree.
COMPARE = {
    "chin, outer": {"front-hero": 314, "turnaround-0": 215, "point-front": 318, "turnaround-1": 202, "stand-side": 305},
    "lens centre": {"front-hero": 199.5, "turnaround-0": 126.5, "point-front": 196, "turnaround-1": 119, "stand-side": 202},
    "neckline, front": {"front-hero": 348, "turnaround-0": 241, "point-front": 347, "turnaround-1": 226, "stand-side": 347},
    "elbow crease": {"front-hero": 521, "turnaround-0": 372, "turnaround-1": 362, "turnaround-2": 379, "stand-side": 533},
    "hem, front centre": {"front-hero": 629.5, "turnaround-0": 451, "point-front": 627.5, "turnaround-1": 435, "turnaround-2": 447, "stand-side": 632},
    "crotch fold": {"front-hero": 677, "turnaround-0": 488, "point-front": 678, "turnaround-2": 494},
    "fingertips, outer": {"front-hero": 727, "turnaround-0": 524, "turnaround-1": 515, "turnaround-2": 524, "stand-side": 737},
    "trouser cuff": {"front-hero": 921, "turnaround-0": 673, "point-front": 923, "turnaround-1": 677, "turnaround-2": 686, "stand-side": 936},
}
WIDTHS = {  # (left, right) pixel edges
    "hair, tip to tip": {"front-hero": (403, 615), "turnaround-0": (60, 219), "turnaround-2": (59, 214), "point-front": (388, 614)},
    "ear to ear, outer": {"front-hero": (411, 605), "turnaround-0": (66, 211), "turnaround-2": (65, 208), "point-front": (408, 602)},
    "sleeve to sleeve, outer": {"front-hero": (344.5, 677), "turnaround-0": (16.5, 264), "turnaround-2": (14.5, 257)},
    "hem, outer": {"front-hero": (408.5, 611.5), "turnaround-0": (64.5, 216), "turnaround-2": (62, 209)},
    "body depth at the belly, outer": {"turnaround-1": (45, 156), "stand-side": (420, 596)},
}

# Cross-sections for lofting (px read from the scans): torso widths from front-hero, depths from turnaround-1 at the same Y.
# hero row, hero (left, right) fill, turnaround-1 row, (front, back) fill
TORSO = [(361, (381, 641), 246, (69, 147)), (380, (398, 624), 260, (63, 151)), (416, (410, 610), 288, (54, 153)), (473, (418, 603), 330, (53, 150)),
         (509, (422, 599), 358, (52, 146)), (565, (420, 600), 400, (51, 147)), (590, (422, 598), 419, (53, 146)), (612, (418, 603), 434, (52, 147))]
LEG = [(699, (422, 499), 501, (77, 134)), (746, (423, 491), 537, (80, 131)), (787, (426, 486), 568, (85, 131)), (830, (429, 485), 600, (89, 133)),
       (872, (431, 484), 632, (92, 132)), (898, (430, 483), 652, (94, 131)), (915, (428, 484), 664, (90, 131))]
ARM = [(476, (361, 405), 330, (103, 141)), (520, (355, 396), 366, (106, 139)), (560, (350, 395), 396, (102, 135)), (600, (350, 386), 426, (96, 125)), (632, (353, 379), 446, (94, 118))]
SLEEVE = [(400, (366, 406), 276, (95, 148)), (447, (354, 409), 311, (93, 149))]
# face without hair or ears: hero row, skin (left, right), then depth of the face front and of the skull/hair back in turnaround-1
HEAD = [(121, (440, 575), 65, (36, 157)), (165, (437, 578), 98, (36, 160)), (200, (441, 574), 125, (37, 154)), (224, (446, 571), 143, (36, 143)), (236, (448, 569), 152, (36, 105)),
        (248, (450, 566), 161, (36, 104)), (260, (454, 563), 170, (37, 101)), (272, (462, 554), 179, (39, 95)), (284, (474, 542), 188, (40, 82)), (296, (487, 529), 195, (44, 63))]

FACE_FRONT = [(441, 200), (446, 224), (450, 248), (454, 260), (462, 272), (474, 284), (487, 296), (495, 300.5), (523, 300.5), (529, 296), (542, 284), (554, 272), (563, 260), (566, 248), (571, 224), (574, 200)]
FACE_SIDE = [(35, 98), (35, 112), (23, 143), (30, 151), (36, 154), (36, 165), (40, 176), (39, 186), (43, 193), (53, 196), (65, 195), (78, 190), (90, 182), (98, 172), (103, 160), (105, 150)]
FRINGE = [(447, 156), (468, 152), (487, 137), (489, 147), (496, 159), (503, 147), (512, 134), (525, 122), (553, 121), (565, 137), (568, 156), (573, 178)]
HAIR_BACK_SIDE = [(166, 92), (166, 106), (163, 120), (153, 134), (146, 148), (138, 162), (134, 176), (134, 186)]
NECKLINE = [(465, 318), (470, 330), (485, 343), (510, 348), (535, 343), (550, 330), (555, 318)]

GLASSES = dict(R=(470.5, 199.5), L=(544, 199.5), inner=(24.5, 22), frame=6.5, bridge=((500, 514), (187, 196)))
EYES = dict(R=dict(white=(458, 488, 186, 209), iris=(475, 196.5), light=(471.5, 192)), L=dict(white=(525, 556, 186, 209), iris=(539.5, 196.5), light=(535, 192)), irisR=(9, 10), lightR=2.6)

# Hair: tip x from the front (cross-checked with the back view), depth from turnaround-1. The drawings use the same tip
# in both views, which no single 3D lock can do well, so most locks have a "side twin". See section 5 of the document.
# id: (name, root, tip, base width, bend, front px or None, back px or None, side px or None)
LOCKS = {
    "A1": ("main flick, right", (-.050, .940, .040), (-.112, .955, .055), .045, "runs outward and slightly down, then the last third curls up", (403, 86), (213, 44), None),
    "A2": ("main flick, forward twin", (-.030, .945, .070), (-.045, .974, .132), .042, "same shape, pointing forward", None, None, (8, 25)),
    "B1": ("upper flick, right", (-.035, .965, .020), (-.085, .975, .020), .030, "short, hooks up at the end", (431, 67), (193, 30), None),
    "B2": ("upper flick, forward twin", (-.015, .965, .050), (-.030, .992, .097), .030, "short, hooks up at the end", None, None, (35, 11)),
    "C": ("crown edge", (.010, .982, .000), (-.047, .987, -.008), .040, "lies flat on the crown, blunt tip", (466, 55), (170, 23), (110, 13)),
    "D": ("cowlick", (.052, .950, .012), (.026, .999, .034), .040, "tallest spike; bends back over towards his right", (535, 45), (118, 13), (80, 7)),
    "E": ("small spike", (.075, .950, -.042), (.070, .977, -.041), .014, "thin and nearly straight up", (576, 66), (87, 30), (133, 20)),
    "F1": ("outer tuft, left", (.070, .955, -.020), (.104, .928, -.020), .034, "arches up, out and down", (609, 111), (63, 62), None),
    "F2": ("outer tuft, back twin", (.020, .955, -.055), (.022, .925, -.099), .034, "arches up, back and down", None, None, (174, 61)),
    "G1": ("side lock, left", (.078, .930, -.010), (.109, .880, -.015), .045, "falls down and out, ends in a point", (614, 156), (60, 97), None),
    "G2": ("side lock, back twin", (.015, .930, -.065), (.015, .874, -.098), .045, "falls down and back, ends in a point", None, None, (173, 96)),
    "H1": ("low wing, right", (-.075, .930, .035), (-.110, .888, .025), .040, "falls down and out", (406, 149), (212, 91), None),
    "H2": ("low wing, forward twin", (-.045, .935, .080), (-.042, .887, .124), .040, "falls forward and down over the right brow", None, None, (15, 87)),
    "I": ("forelock (the fang)", (.012, .925, .088), (-.0155, .877, .106), .026, "falls from the parting, narrows to a point above the nose", (496, 159), None, None),
    "J": ("sideburns, both sides", (.073, .880, .015), (.072, .820, .010), .020, "flat wedge in front of the ear", None, None, (97, 134)),
    "K": ("nape points: one large, two small", (0, .790, -.030), (0, .742, -.043), .050, "V shape on the neck, small points at x = +0.013 and -0.014", None, (138, 196), (134, 186)),
}

PALETTE = {
    "skin": dict(base="#FAC28F", shadow="#D38663", light="#FFDCA7", src="front-hero; median of 20 images #FCC18C, shadow #D58763"),
    "hair": dict(base="#362D25", shadow="#1E1915", light="#675545", src="front-hero; medians #372D26, #231B17, #5D4B3B"),
    "shirt": dict(base="#439A59", shadow="#347348", light="#81D480", src="front-hero; medians #459A59, #377649"),
    "trousers": dict(base="#5C5B5B", shadow="#454344", light=None, src="front-hero; medians #5D5D5D, #454244"),
    "shoes": dict(base="#474648", shadow="#383738", light=None, src="front-hero"),
    "sole": dict(base="#444444", shadow="#343334", light=None, src="front-hero; stand-side has a lighter #5B5A5A"),
    "line": dict(base="#010101", shadow=None, light=None, src="front-hero"),
    "glasses": dict(base="#010101", shadow=None, light="#FFFEFF", src="front-hero; the light is a thin ring inside the frame"),
    "eyeWhite": dict(base="#FEFEFE", shadow=None, light=None, src="front-hero"),
    "iris": dict(base="#010101", shadow=None, light="#453C33", src="front-hero; the light is a crescent in the lower half"),
    "mouthInside": dict(base="#010101", shadow=None, light=None, src="surprised"),
    "tongue": dict(base="#CE4345", shadow=None, light=None, src="surprised; cable #D05A53, bridge-crawl #E8876C"),
    "teeth": dict(base="#FEFEFE", shadow=None, light=None, src="mug-smile"),
}

LINES = {  # canonical weight, then what lines.py measured
    "silhouette": (.0090, "outer edge of the body and of every separate limb"), "chin": (.0140, "underside of the jaw, front view; 0.008 in side view"),
    "garmentEdge": (.0090, "sleeve end, shirt hem, neckline, trouser cuff"), "seam": (.0024, "armhole, stitching, collar band, fly, pocket"),
    "finger": (.0025, "lines between fingers when the hand is closed or relaxed"), "glassesFrame": (.0070, "ring; thicker (0.009) where it meets the arm"),
    "glassesBridge": (.0095, ""), "glassesArm": (.0098, "side view"), "upperLid": (.0042, ""), "nose": (.0042, ""), "mouth": (.0038, "tapers to a point at the ends"),
}

CLOTHES = {  # fractions of H; front-hero unless a source is given
    "collarBand": .012, "sleeveStitchAboveEdge": .012,
    "frontPocket": {"from": [.076, .372], "to": [.096, .345], "note": "one curved line each side"},
    "fly": {"x": [-.012, .009], "yTop": .365, "yBottom": .332}, "crotchCrease": {"halfWidth": .035, "y": .325},
    "cuffCrease": {"y": .083, "width": .037, "note": "one slanted line per leg"},
    "backPocket": {"centreX": .055, "yTop": .370, "yBottom": .324, "width": .048, "source": "turnaround-2"},
    "backSeam": {"yTop": .374, "yBottom": .330, "source": "turnaround-2"},
    "shoe": {"length": .129, "width": .055, "heelToCuff": .060, "toeHeight": .035, "soleBand": .011, "heelBehindAnkle": .034, "source": "turnaround-1, stand-side; width inferred"},
    "toeOutFront": 35, "toeOutSide": 5,
}
SHADING = {
    "shadowShareOfArea": {"skin": .15, "hair": .48, "shirt": .21, "trousersAndShoes": .27, "source": "front-hero, shares.py"},
    "lightShareOfArea": {"skin": .06, "hair": .08, "shirt": .02},
    "castBands": {"chinOnNeck": .015, "sleeveOnArm": .0065, "hemOnTrousers": .008, "fringeOnForehead": .005, "glassesOnCheek": .0035},
    "limbShadowWidth": .16,
    "light": "chosen, not measured: fixed to the camera, 35 degrees above it and 15 degrees to the image left",
}
CAMERA = {"heroPitch": 12, "source": "front-hero: the shoe sole slope gives 12 degrees, the hem sag 15 or less (a hem can also dip by itself)", "maxFov": 25}
