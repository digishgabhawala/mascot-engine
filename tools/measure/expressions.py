"""Hand shapes and faces. Brow and eye values are what faces.py measures (rounded); mouths are read from the enlarged crops.
Lengths are fractions of H.

Brow raise: how far the middle of the brow moves up from its place in the smile (front-hero). Brow tilt: degrees turned from
the smile, positive when the INNER end drops (angry), negative when it rises (worried). Eye open: visible height of the white
divided by the smile's. Gaze: iris shift, x towards Dev's left, y up.
"""
S = lambda text, **k: dict(text=text, **k)

EXPRESSIONS = {
    "base": "front-hero (the smile). Every value is a change from it.",
    "states": {
        "neutral": dict(browR={"raise": 0.0, "tilt": 0}, browL={"raise": 0.0, "tilt": 0}, lidR=1.0, lidL=1.0, gaze=[0, 0],
                        mouth=S("closed line, 0.046 wide, ends 0.004 below the middle, no corner ticks; soft shadow dab under it instead of a black lip mark", kind="line", width=.046, curve=-.004, open=0),
                        extra="the tired version in `shrug-front` is the same with the eyes 0.65 open and thinner brows (0.009)", source="`point-front`; brows kept as in `front-hero`"),
        "smile": dict(browR={"raise": 0.0, "tilt": 0}, browL={"raise": 0.0, "tilt": 0}, lidR=1.0, lidL=1.0, gaze=[0, 0],
                      mouth=S("closed line, 0.066 wide, middle 0.006 below the ends; his left end is 0.003 higher and has a corner tick; black crescent under it, 0.026 wide", kind="line", width=.066, curve=.006, open=0),
                      extra="", source="`front-hero`, `thumbs-up`"),
        "bigSmile": dict(browR={"raise": 0.002, "tilt": 0}, browL={"raise": 0.002, "tilt": 0}, lidR=1.10, lidL=1.10, gaze=[0, 0],
                         mouth=S("open D shape, 0.074 wide, 0.020 high; flat top line, round bottom; one plain white band of teeth, no gaps, no tongue; ticks at both ends; left end 0.007 higher", kind="open", width=.074, curve=.010, open=.020),
                         extra="", source="`mug-smile`"),
        "focused": dict(browR={"raise": 0.003, "tilt": 16}, browL={"raise": 0.003, "tilt": 16}, lidR=1.0, lidL=1.0, gaze=[0, -0.003],
                        mouth=S("closed straight line, 0.048 wide, small tick at the near end", kind="line", width=.048, curve=.001, open=0),
                        extra="the inner brow ends rest on the frames; gaze follows the work (down for a laptop)", source="`walk-side`, `laptop-threequarter`"),
        "sceptical": dict(browR={"raise": -0.018, "tilt": -3}, browL={"raise": 0.010, "tilt": 30}, lidR=0.45, lidL=0.50, gaze=[0, 0],
                          mouth=S("closed frown, 0.041 wide, ends 0.0075 below the middle", kind="line", width=.041, curve=-.0075, open=0),
                          extra="right brow shows THROUGH the lens and touches the lid; left brow is an S curve above the frame; two short frown lines; a lower lid line appears", source="`skeptical`"),
        "surprised": dict(browR={"raise": 0.012, "tilt": -26}, browL={"raise": 0.012, "tilt": -26}, lidR=1.45, lidL=1.45, gaze=[0, 0],
                          mouth=S("open O, 0.038 wide, 0.037 high, centred 0.009 below the smile line; black inside, sliver of upper teeth, red tongue 0.024 wide", kind="open", width=.038, curve=0, open=.037),
                          extra="no upper lid line; whites are full circles 0.033 wide and 0.034 high; iris keeps its size; brows thin to 0.009 and leave the frames", source="`surprised`"),
        "frustrated": dict(browR={"raise": -0.002, "tilt": 14}, browL={"raise": 0.003, "tilt": 30}, lidR=0.75, lidL=1.0, gaze=[0.004, 0],
                           mouth=S("closed deep frown, 0.063 wide, ends 0.012 below the middle, line 0.0043 thick", kind="line", width=.063, curve=-.012, open=0),
                           extra="four short frown lines between the brows; lower lid lines; for a louder version use the open grimace in `bridge-crawl` (four-sided mouth, upper teeth, tongue #E8876C)",
                           source="`walk-threequarter`, `arms-crossed-side`"),
    },
}

HANDS = {
    "fingers": 4, "thumb": 1,
    "palm": {"length": .055, "width": .046, "thickness": .024}, "fingerDiameter": .011,
    "fingerLengths": {"index": .036, "middle": .040, "ring": .037, "little": .030}, "thumbSize": {"length": .038, "diameter": .012},
    "pointingIndexScale": 1.4, "fistSize": {"length": .055, "height": .070, "thickness": .045},
    "source": "stand-side hand (palm 43 px, fingers 10 px wide, 31 px long of 944), point-side index (89 px of 1650), walk-side fist (58 by 81 px outer of 948)",
    "shapes": {
        "relaxed": {"fingers": "together, curled 15 to 25° at the knuckles and again in the middle, so the tips point to the thigh; gaps are thin lines, only the lowest third is separate", "thumb": "separate, hangs in front, tip level with the first finger joints", "source": "`front-hero`, `stand-side`"},
        "point": {"fingers": "index straight and drawn 1.4 times its normal length with a round tip; the other three folded flat into the palm", "thumb": "folded across, over the middle finger", "source": "`point-side`, `point-front`, `monitor`"},
        "open": {"fingers": "straight, spread 10 to 15° apart (on the floor), or together and curled up 20° (shrug)", "thumb": "50 to 90° away from the palm", "source": "`bridge-crawl`, `shrug-front`"},
        "grip": {"fingers": "all four wrapped as four stacked sausages, tips showing on the far side of the prop", "thumb": "wraps the other way or lies along the prop", "source": "`net`, `mug-smile`, `cable`"},
        "fist": {"fingers": "folded, three or four stacked bars seen from the front", "thumb": "across the outside, pointing down", "source": "`walk-side`"},
        "thumbsUp": {"fingers": "fist with four stacked bars and one short knuckle dash on each", "thumb": "straight up, 0.053 long and 0.020 wide in the close-up, slight outward bend, one crease dash", "source": "`thumbs-up`"},
    },
}
