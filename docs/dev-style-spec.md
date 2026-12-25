# Dev: style spec

Everything needed to build Dev in 3D without guessing. The same numbers are in `docs/dev-spec.json`; the tables here are generated from it.

**Read this first**
- **Unit.** All lengths are fractions of his total height **H**, from the highest hair tip to the bottom of the sole, outline included. Multiply by 1.75 for metres.
- **Axes.** Y up, Dev faces +Z, **+X is his left** (the right side of a front picture). Ground is y = 0. This matches `docs/DESIGN.md`.
- **Fill and outer.** A "fill" edge is where the colour stops; an "outer" edge includes the black line. **Build meshes to the fill numbers** and let the outline grow outwards. Points are fill unless they say outer.
- **Image names** are files in `refs/dev` or `refs/scenes`. "Inferred" means the drawing does not show it and the value was chosen.

**The references are not all independent.** `arms-crossed-front`, `shrug-front`, `skeptical`, `surprised` and the upper half of `walk-threequarter` are edits of `front-hero` (their hair lines overlap it 95 to 99%, or 74% for the re-tinted `skeptical`). `turnaround-3` is `turnaround-1` flipped. So there is one front, one back, one near-profile, and several looser drawings.

---

## 1. Proportions

Dev is about **3.5 heads tall**: a big head (0.289 H including hair) on a slim body. The shirt ends at 0.38 H, the crotch is at 0.32 H, and the fingertips reach 0.27 H.

### Landmarks
Points off the centre line are given once, on his left; mirror them for his right. Front points from the brow to the chin are measured from the middle of the face, because `front-hero` draws the head 0.0035 to one side of the body.

<!-- table:landmarks -->
| Landmark | Front x, y (`front-hero`) | Side z, y (`turnaround-1`) | Back x, y (`turnaround-2`) | Note |
|---|---|---|---|---|
| hairTop | +0.026, 1.000 | +0.034, 1.000 | +0.025, 1.000 | outer; tip of the cowlick |
| hairCrown | -0.011, 0.997 |  |  | outer; top of the hair mass |
| hairline | +0.030, 0.918 |  |  | top of the bare forehead |
| browCentre | +0.043, 0.868 |  |  | middle of the brow bar |
| glassesCentre | +0.039, 0.834 | +0.078, 0.841 |  | lens centre; the side value is the near lens as drawn, but build the lens plane at z = 0.106 |
| eyeCentre | +0.035, 0.836 |  |  | centre of the white |
| earTop | +0.088, 0.847 | -0.018, 0.853 |  |  |
| earBottom | +0.076, 0.795 | -0.004, 0.799 |  |  |
| earOuter | +0.104, 0.828 |  | +0.099, 0.824 | outer |
| noseBottom | -0.000, 0.788 |  |  | outer edge of the nose line |
| mouthCentre | +0.002, 0.772 |  |  | smile line |
| chin | +0.002, 0.725 | +0.072, 0.732 |  | skin edge |
| chinOuter | +0.002, 0.712 | +0.072, 0.724 |  | outer; thick chin line |
| neckSide | +0.035, 0.714 |  | +0.035, 0.728 |  |
| collarFront | -0.001, 0.675 | +0.033, 0.690 |  | skin edge; the black neckline is 7 px below |
| shoulderSeamTop | +0.131, 0.673 | -0.023, 0.683 | +0.127, 0.670 | corner of the silhouette |
| shoulderJoint | +0.127, 0.650 |  |  | inferred, for the rig |
| armpit | +0.105, 0.588 |  |  | where sleeve and body lines meet |
| sleeveEndOuter | +0.167, 0.569 |  | +0.161, 0.573 |  |
| sleeveEndInner | +0.113, 0.545 |  | +0.110, 0.557 |  |
| elbow | +0.146, 0.490 | -0.025, 0.497 | +0.135, 0.482 | level of the crease marks |
| wrist | +0.157, 0.370 | -0.001, 0.378 | +0.147, 0.382 | narrowest point |
| thumbTip | +0.127, 0.308 |  |  |  |
| fingertips | +0.134, 0.280 |  |  |  |
| fingertipsOuter | +0.134, 0.270 | +0.009, 0.281 | +0.121, 0.278 | outer |
| hemSide | +0.098, 0.392 |  | +0.095, 0.402 |  |
| hemCentre | +0.000, 0.374 |  | +0.000, 0.387 |  |
| crotch | +0.000, 0.324 |  | +0.000, 0.320 | fold line; the gap opens at y 685 |
| hipJoint | +0.054, 0.347 |  |  | inferred, for the rig |
| knee | +0.059, 0.206 | -0.004, 0.205 |  | inferred: midway between hip and ankle; trousers show no knee |
| trouserCuff | +0.053, 0.063 | -0.011, 0.051 | +0.054, 0.049 | bottom edge |
| ankle | +0.058, 0.059 | -0.011, 0.082 |  | inferred, for the rig |
| shoeToeOuter | +0.147, 0.016 |  | +0.114, 0.030 | outer |
| shoeHeelInner | +0.027, 0.043 |  |  | outer |
| sole | +0.106, 0.000 | +0.020, 0.000 |  | outer |
| browFront |  | +0.098, 0.871 |  | face plane |
| noseTip |  | +0.115, 0.807 |  |  |
| noseBase |  | +0.102, 0.795 |  | under the nose |
| upperLip |  | +0.096, 0.783 |  |  |
| mouthCorner |  | +0.065, 0.782 |  |  |
| chinFront |  | +0.091, 0.748 |  |  |
| jawCorner |  | -0.001, 0.797 |  | jaw line starts at the ear lobe |
| earFront |  | -0.001, 0.826 |  |  |
| earBack |  | -0.033, 0.834 |  |  |
| hairBack |  | -0.079, 0.860 |  |  |
| napeTip |  | -0.043, 0.747 |  | outer |
| neckFront |  | +0.038, 0.725 |  |  |
| neckBack |  | -0.024, 0.725 |  |  |
| collarBack |  | -0.035, 0.717 | +0.000, 0.709 | top of the shirt |
| chestFront |  | +0.072, 0.582 |  |  |
| back |  | -0.069, 0.602 |  |  |
| sleeveEndFront |  | +0.016, 0.567 |  |  |
| sleeveEndBack |  | -0.062, 0.569 |  |  |
| hemFront |  | +0.074, 0.394 |  |  |
| hemBack |  | -0.061, 0.398 |  |  |
| shoeToe |  | +0.086, 0.027 |  | near shoe, outer |
| shoeHeel |  | -0.044, 0.033 |  | outer |
| napeTipCentre |  |  | -0.003, 0.741 |  |
| collarSeam |  |  | +0.000, 0.694 |  |
| backPocketTop |  |  | +0.055, 0.369 | centre of the pocket |
| backPocketBottom |  |  | +0.055, 0.324 |  |
<!-- /table -->

Side depths are measured from a vertical line through the middle of the torso (x = 104 px in `turnaround-1`). His shoulders and arms hang slightly behind that line.

### Skeleton
Rest pose: arms and legs straight down. Mirror x for the right side. `tip`, `toe` and `heel` are end points for checking reach and floor contact, not joints; all other names are the joints in `docs/DESIGN.md`.

<!-- table:skeleton -->
| Joint | Parent | x | y | z | y in metres |
|---|---|---|---|---|---|
| `hips` | root | 0.000 | 0.363 | 0.000 | 0.635 |
| `spine` | hips | 0.000 | 0.427 | 0.000 | 0.747 |
| `chest` | spine | 0.000 | 0.534 | 0.000 | 0.935 |
| `neck` | chest | 0.000 | 0.700 | -0.005 | 1.225 |
| `head` | neck | 0.000 | 0.760 | -0.005 | 1.330 |
| `shoulderL` | chest | 0.127 | 0.650 | -0.022 | 1.137 |
| `elbowL` | shoulderL | 0.127 | 0.484 | -0.022 | 0.847 |
| `wristL` | elbowL | 0.127 | 0.354 | -0.022 | 0.619 |
| `tipL` | wristL | 0.127 | 0.255 | -0.022 | 0.446 |
| `hipL` | hips | 0.054 | 0.347 | 0.000 | 0.607 |
| `kneeL` | hipL | 0.054 | 0.206 | 0.000 | 0.360 |
| `ankleL` | kneeL | 0.054 | 0.059 | 0.000 | 0.103 |
| `toeL` | ankleL | 0.054 | 0.012 | 0.095 | 0.021 |
| `heelL` | ankleL | 0.054 | 0.005 | -0.034 | 0.009 |
<!-- /table -->

Bone lengths: upper arm 0.166, forearm 0.130, hand 0.099, thigh 0.141, shin 0.147, shoe 0.129. The forearm measures 0.121 in `front-hero`, where the bent elbow shortens it; 0.130 is the length that fits the standing, walking (both), shrugging, mug and thumbs-up drawings.

### Cross-sections for the body
Half width comes from `front-hero`, depth from `turnaround-1` at the same height. All are fill edges. Use ellipses, slightly squared for the torso.

**Torso (shirt)**
<!-- table:section-torso -->
| y | centre x | half width | z front | z back |
|---|---|---|---|---|
| 0.661 | 0.000 | 0.139 | +0.050 | -0.061 |
| 0.641 | 0.000 | 0.121 | +0.058 | -0.067 |
| 0.603 | 0.000 | 0.107 | +0.071 | -0.069 |
| 0.542 | 0.000 | 0.099 | +0.072 | -0.065 |
| 0.503 | 0.000 | 0.095 | +0.074 | -0.059 |
| 0.443 | 0.000 | 0.096 | +0.075 | -0.061 |
| 0.417 | 0.000 | 0.094 | +0.072 | -0.059 |
| 0.393 | 0.000 | 0.099 | +0.074 | -0.061 |
<!-- /table -->

The first two rows include the shoulder caps. Below the armpit he is nearly a straight tube: 0.21 wide at the chest, 0.19 at the waist, 0.20 at the hem.

**Leg (one, trousers)**
<!-- table:section-leg -->
| y | centre x | half width | z front | z back |
|---|---|---|---|---|
| 0.300 | 0.053 | 0.041 | +0.038 | -0.043 |
| 0.250 | 0.057 | 0.036 | +0.034 | -0.038 |
| 0.206 | 0.058 | 0.032 | +0.027 | -0.038 |
| 0.160 | 0.057 | 0.030 | +0.021 | -0.041 |
| 0.115 | 0.057 | 0.028 | +0.017 | -0.040 |
| 0.088 | 0.058 | 0.028 | +0.014 | -0.038 |
| 0.069 | 0.058 | 0.030 | +0.020 | -0.038 |
<!-- /table -->

**Arm (hanging, skin only)**
<!-- table:section-arm -->
| y | centre x | half width | z front | z back |
|---|---|---|---|---|
| 0.538 | 0.136 | 0.024 | +0.001 | -0.052 |
| 0.491 | 0.144 | 0.022 | -0.003 | -0.050 |
| 0.449 | 0.147 | 0.024 | +0.003 | -0.044 |
| 0.406 | 0.152 | 0.019 | +0.011 | -0.030 |
| 0.372 | 0.154 | 0.014 | +0.014 | -0.020 |
<!-- /table -->

The forearm is almost as wide as the upper arm and narrows only in its last third.

**Sleeve**
<!-- table:section-sleeve -->
| y | centre x | half width | z front | z back |
|---|---|---|---|---|
| 0.620 | 0.133 | 0.021 | +0.013 | -0.062 |
| 0.569 | 0.138 | 0.029 | +0.016 | -0.064 |
<!-- /table -->

The sleeve is wider front to back (0.079) than side to side (0.059), so there is a visible gap around the arm.

### How far the references disagree
<!-- table:heights -->
| Height above ground (y) | front-hero | turnaround-0 | point-front | turnaround-1 | stand-side | turnaround-2 | Spread |
|---|---|---|---|---|---|---|---|
| chin, outer | 0.712 | 0.713 | 0.707 | 0.724 | 0.726 |  | 0.019 |
| lens centre | 0.834 | 0.838 | 0.837 | 0.841 | 0.835 |  | 0.008 |
| neckline, front | 0.675 | 0.676 | 0.676 | 0.690 | 0.681 |  | 0.015 |
| elbow crease | 0.490 | 0.490 |  | 0.497 | 0.484 | 0.482 | 0.015 |
| hem, front centre | 0.374 | 0.378 | 0.375 | 0.394 | 0.379 | 0.387 | 0.019 |
| crotch fold | 0.324 | 0.326 | 0.321 |  |  | 0.320 | 0.006 |
| fingertips, outer | 0.270 | 0.275 |  | 0.281 | 0.268 | 0.278 | 0.013 |
| trouser cuff | 0.063 | 0.064 | 0.059 | 0.051 | 0.057 | 0.049 | 0.014 |
<!-- /table -->

<!-- table:widths -->
| Width | front-hero | turnaround-0 | point-front | turnaround-1 | stand-side | turnaround-2 | Spread |
|---|---|---|---|---|---|---|---|
| hair, tip to tip | 0.227 | 0.225 | 0.242 |  |  | 0.219 | 0.023 |
| ear to ear, outer | 0.207 | 0.205 | 0.208 |  |  | 0.202 | 0.006 |
| sleeve to sleeve, outer | 0.355 | 0.351 |  |  |  | 0.342 | 0.013 |
| hem, outer | 0.217 | 0.215 |  |  |  | 0.207 | 0.010 |
| body depth at the belly, outer |  |  |  | 0.157 | 0.186 |  | 0.029 |
<!-- /table -->

**Camera.** `front-hero` is seen from about **12° above**. The slope of the shoe soles gives 12°; the hem, which sags 0.018 from side to middle, gives at most 15°. Compare 3D renders at 12° and with a long lens (25° field of view or less).

---

## 2. Palette

<!-- table:palette -->
| Part | Base | Shadow | Light | Source |
|---|---|---|---|---|
| skin | `#FAC28F` | `#D38663` | `#FFDCA7` | front-hero; median of 20 images #FCC18C, shadow #D58763 |
| hair | `#362D25` | `#1E1915` | `#675545` | front-hero; medians #372D26, #231B17, #5D4B3B |
| shirt | `#439A59` | `#347348` | `#81D480` | front-hero; medians #459A59, #377649 |
| trousers | `#5C5B5B` | `#454344` |  | front-hero; medians #5D5D5D, #454244 |
| shoes | `#474648` | `#383738` |  | front-hero |
| sole | `#444444` | `#343334` |  | front-hero; stand-side has a lighter #5B5A5A |
| line | `#010101` |  |  | front-hero |
| glasses | `#010101` |  | `#FFFEFF` | front-hero; the light is a thin ring inside the frame |
| eyeWhite | `#FEFEFE` |  |  | front-hero |
| iris | `#010101` |  | `#453C33` | front-hero; the light is a crescent in the lower half |
| mouthInside | `#010101` |  |  | surprised |
| tongue | `#CE4345` |  |  | surprised; cable #D05A53, bridge-crawl #E8876C |
| teeth | `#FEFEFE` |  |  | mug-smile |
<!-- /table -->

- **One shadow step only.** Shadow covers about 15% of the skin, 21% of the shirt, 27% of trousers and shoes and 48% of the hair (`front-hero`). On the forearm it is a strip 16% of the arm's width, on the inner side.
- **Light colours are optional trim**: a thin strip on the tops of the shoulders and sleeves and on the outer arms. `stand-side` leaves it out and still reads as Dev. The hair streaks are not optional.
- **Shadows that toon lighting will not make by itself.** Paint these bands or add thin meshes: under the chin 0.015, under the hem 0.008, under the sleeve 0.0065, under the fringe 0.005, under the glasses 0.0035.
- **Light direction** is a choice, not a measurement, because the drawings put shadow on both inner sides. Use one light fixed to the camera, 35° above it and 15° to the image left.

---

## 3. Line weights

<!-- table:lines -->
| Line | Canonical weight | mm at 1.75 m | Measured | Where |
|---|---|---|---|---|
| silhouette | 0.0090 | 16 | front-hero 0.0086, stand-side 0.0101, turnaround-0 0.0095, turnaround-1 0.0088, turnaround-2 0.0099, mug-smile 0.0072, thumbs-up 0.0088 | outer edge of the body and of every separate limb |
| chin | 0.0140 | 24 | front-hero 0.0143, stand-side 0.0078, turnaround-1 0.0086, mug-smile 0.0113, thumbs-up 0.0142 | underside of the jaw, front view; 0.008 in side view |
| garmentEdge | 0.0090 | 16 | front-hero 0.0091, stand-side 0.0094, turnaround-0 0.0095, turnaround-1 0.0099, turnaround-2 0.0100, mug-smile 0.0071 | sleeve end, shirt hem, neckline, trouser cuff |
| seam | 0.0024 | 4 | front-hero 0.0024, stand-side 0.0023 | armhole, stitching, collar band, fly, pocket |
| finger | 0.0025 | 4 | front-hero 0.0019, stand-side 0.0036 | lines between fingers when the hand is closed or relaxed |
| glassesFrame | 0.0070 | 12 | front-hero 0.0080, stand-side 0.0078, turnaround-0 0.0071, turnaround-1 0.0079, mug-smile 0.0069, thumbs-up 0.0070 | ring; thicker (0.009) where it meets the arm |
| glassesBridge | 0.0095 | 17 | front-hero 0.0095, mug-smile 0.0076, thumbs-up 0.0063 |  |
| glassesArm | 0.0098 | 17 | stand-side 0.0097, turnaround-1 0.0102 | side view |
| upperLid | 0.0042 | 7 | front-hero 0.0041, mug-smile 0.0044, thumbs-up 0.0044 |  |
| nose | 0.0042 | 7 | front-hero 0.0040 |  |
| mouth | 0.0038 | 7 | front-hero 0.0037, stand-side 0.0051, mug-smile 0.0034, thumbs-up 0.0037 | tapers to a point at the ends |
<!-- /table -->

- **Lines scale with Dev, not with the screen.** At 1.8 times the size, the silhouette is 14.5 px in `thumbs-up` and 12.4 px in `mug-smile`, against 8.6 px in `front-hero`. Set the outline in world units.
- There are really three weights: **heavy 0.009** (silhouette, garment edges, glasses), **medium 0.004** (lids, nose, mouth) and **fine 0.0024** (seams, folds, fingers).
- Medium and fine lines taper to a point at their free ends. Heavy lines do not.
- Every limb that overlaps the body has a full heavy outline, so arms stay readable in front of the shirt.

---

## 4. Head

**Skull and face cross-sections.** Half width is skin between the ears; z back is hair above y = 0.80 and the jaw line below it.
<!-- table:section-head -->
| y | centre x | half width | z front | z back |
|---|---|---|---|---|
| 0.918 | 0.000 | 0.072 | +0.096 | -0.075 |
| 0.871 | 0.000 | 0.075 | +0.096 | -0.079 |
| 0.833 | 0.000 | 0.071 | +0.095 | -0.071 |
| 0.808 | 0.000 | 0.067 | +0.096 | -0.055 |
| 0.795 | 0.000 | 0.065 | +0.096 | -0.001 |
| 0.782 | 0.000 | 0.062 | +0.096 | +0.000 |
| 0.769 | 0.000 | 0.058 | +0.095 | +0.004 |
| 0.756 | 0.000 | 0.049 | +0.092 | +0.013 |
| 0.744 | 0.000 | 0.036 | +0.091 | +0.031 |
| 0.731 | 0.000 | 0.022 | +0.085 | +0.058 |
<!-- /table -->

- **Face outline.** Cheeks run almost straight down from the glasses (half width 0.067 at y = 0.81) to y = 0.77, then straight lines at about 45° cut in to a **flat chin 0.045 wide** at y = 0.725. It is a long wedge, not an oval. `head.outlineFront` in the JSON has the points.
- **Jaw from the side.** Starts at the ear lobe (z = 0, y = 0.797), sweeps down and forward to the chin (z = 0.09, y = 0.735). No separate jaw corner.
- **Ears.** Big: 0.052 tall, 0.031 deep, centred at y = 0.821 and z = -0.017. They stick out 0.032 from the head and show fully from the front. Inside: one curved line, one hook-shaped line and a shadow patch.
- **Neck.** 0.073 wide and 0.062 deep (fill), leaning forward about 15°. Two faint muscle lines.

**Nose**
- *Side:* a wedge from the bridge (y = 0.85) to the tip at y = 0.807, z = 0.115. It projects 0.018 past the face. Rounded tip, flat underside, one small nostril mark.
- *Front:* never a full outline. One medium line starts under the glasses at y = 0.82, runs down **one side only**, hooks under the tip at y = 0.789 and stops, with a tiny tick for the other nostril. Total width 0.031. A shadow patch sits under it.
- *Three-quarter:* the same hook on the **far** side, the side he is turned towards (`walk-side`, `laptop-threequarter`, `walk-threequarter`). Seen straight on, it is on his right.

**Glasses**
- Two nearly round lenses: inner radius 0.026 wide by 0.0235 high, frame 0.007 thick. Centres at x = ±0.039, y = 0.834. One outer ring is 0.066 wide, just under half the width of the face.
- Bridge: a short arch 0.015 wide and 0.0095 thick at y = 0.842, above the middle of the lens.
- Arms: straight bars 0.010 thick at y = 0.849, from the outer edge of the lens to the top of the ear.
- Lens plane at z = 0.106. The tint is `#FCCA98`, almost skin. A thin white ring (0.0016) runs just inside the frame. A pale streak on the far lens appears in side views only.

**Eyes**
- White: 0.032 wide by 0.025 high, centred at x = ±0.036, y = 0.836, so slightly nose-side of the lens centre. Flat almond top, round bottom, **no lower line** in a relaxed face.
- Iris and pupil are one black ellipse, 0.019 wide and 0.021 high, with a dark brown crescent `#453C33` in its lower half and one white dot (radius 0.003) at the upper left **of the picture on both eyes**.
- Upper lid: a medium arch that runs a little past the white on the outer side.

**Brows.** Heavy black bars 0.012 thick, from x = 0.014 to 0.065, blunt inside and tapering to 0.004 outside. In a relaxed face their lower edge **touches and merges with the frames**. Top edge at y = 0.872.

**Mouth.** Line at y = 0.772, 0.066 wide, middle 0.006 below the ends. A small black crescent for the lower lip at y = 0.760, 0.027 wide. The smile is slightly lopsided: his left end is higher and has a tick.

---

## 5. Hair

The most recognisable part. Build it as **one cap plus separate locks**.

**The idea.** All hair starts from a parting above his **left** eye (x = +0.038, y = 0.925). Most of it sweeps up and over to **his right** in long curved strands and ends in flicks. A smaller bunch falls to his left and back. One lock, **the fang**, drops from the parting and points at the bridge of the glasses. His forehead is bare to the left of the fang and half covered to the right.

**Cap.** Half width 0.088, top at y = 0.985, z from +0.095 to -0.080. At the back it narrows to a point on the neck at y = 0.74. The back edge as seen from the side is `hair.backEdgeSide` in the JSON.

**Fringe edge from the front**, from his right temple to his left: (-0.068, 0.880), (-0.045, 0.885), (-0.025, 0.901), **fang tip (-0.016, 0.877)**, (0.002, 0.904), (0.016, 0.917), (0.045, 0.918), (0.058, 0.901), (0.061, 0.880), (0.067, 0.857).

**Locks.** Each is a curved, flattened spike: widest at the root, half as thick as it is wide, ending in a sharp point. The outline makes the last 0.02 to 0.03 solid black, which is correct. Hair x values are measured from the body axis, not the face centre; the 0.0035 between them is under half an outline, so ignore it.

<!-- table:locks -->
| Lock | What it is | Root (x, y, z) | Tip (x, y, z) | Base width | Bend | Tip as drawn |
|---|---|---|---|---|---|---|
| A1 | main flick, right | (-0.050, 0.940, +0.040) | (-0.112, 0.955, +0.055) | 0.045 | runs outward and slightly down, then the last third curls up | front x -0.115, y 0.955; back x -0.109, y 0.955 |
| A2 | main flick, forward twin | (-0.030, 0.945, +0.070) | (-0.045, 0.974, +0.132) | 0.042 | same shape, pointing forward | side z +0.136, y 0.975 |
| B1 | upper flick, right | (-0.035, 0.965, +0.020) | (-0.085, 0.975, +0.020) | 0.030 | short, hooks up at the end | front x -0.085, y 0.975; back x -0.080, y 0.975 |
| B2 | upper flick, forward twin | (-0.015, 0.965, +0.050) | (-0.030, 0.992, +0.097) | 0.030 | short, hooks up at the end | side z +0.098, y 0.994 |
| C | crown edge | (+0.010, 0.982, +0.000) | (-0.047, 0.987, -0.008) | 0.040 | lies flat on the crown, blunt tip | front x -0.048, y 0.988; back x -0.048, y 0.985; side z -0.009, y 0.992 |
| D | cowlick | (+0.052, 0.950, +0.012) | (+0.026, 0.999, +0.034) | 0.040 | tallest spike; bends back over towards his right | front x +0.026, y 0.999; back x +0.025, y 0.999; side z +0.034, y 1.000 |
| E | small spike | (+0.075, 0.950, -0.042) | (+0.070, 0.977, -0.041) | 0.014 | thin and nearly straight up | front x +0.070, y 0.977; back x +0.069, y 0.975; side z -0.041, y 0.982 |
| F1 | outer tuft, left | (+0.070, 0.955, -0.020) | (+0.104, 0.928, -0.020) | 0.034 | arches up, out and down | front x +0.105, y 0.928; back x +0.103, y 0.929 |
| F2 | outer tuft, back twin | (+0.020, 0.955, -0.055) | (+0.022, 0.925, -0.099) | 0.034 | arches up, back and down | side z -0.099, y 0.923 |
| G1 | side lock, left | (+0.078, 0.930, -0.010) | (+0.109, 0.880, -0.015) | 0.045 | falls down and out, ends in a point | front x +0.111, y 0.880; back x +0.107, y 0.880 |
| G2 | side lock, back twin | (+0.015, 0.930, -0.065) | (+0.015, 0.874, -0.098) | 0.045 | falls down and back, ends in a point | side z -0.098, y 0.874 |
| H1 | low wing, right | (-0.075, 0.930, +0.035) | (-0.110, 0.888, +0.025) | 0.040 | falls down and out | front x -0.112, y 0.888; back x -0.107, y 0.889 |
| H2 | low wing, forward twin | (-0.045, 0.935, +0.080) | (-0.042, 0.887, +0.124) | 0.040 | falls forward and down over the right brow | side z +0.126, y 0.887 |
| I | forelock (the fang) | (+0.012, 0.925, +0.088) | (-0.015, 0.877, +0.106) | 0.026 | falls from the parting, narrows to a point above the nose | front x -0.015, y 0.877 |
| J | sideburns, both sides | (+0.073, 0.880, +0.015) | (+0.072, 0.820, +0.010) | 0.020 | flat wedge in front of the ear | side z +0.010, y 0.820 |
| K | nape points: one large, two small | (+0.000, 0.790, -0.030) | (+0.000, 0.742, -0.043) | 0.050 | V shape on the neck, small points at x = +0.013 and -0.014 | back x -0.003, y 0.741; side z -0.043, y 0.747 |
<!-- /table -->

**Why some locks have twins.** The front, back and side drawings show the *same* tips at the same heights. A single 3D lock would have to stick out diagonally by 0.17 to satisfy both views, and would look like a horn from three-quarter. So each big tip is two locks: one gives the front and back silhouette, its twin gives the side silhouette. Each hides against the dark mass in the other view.

**Side view.** The mass leans forward: A2 and B2 reach out over the forehead, H2 hangs in front of the brow, F2 and G2 stick out at the back. In front of the ear is a flat sideburn wedge down to y = 0.82. The nape forms a pointed tail.

**Back view.** Mirror of the front silhouette. Upper two thirds in base brown, lower third in shadow brown, with a zigzag edge between y = 0.88 and 0.85. The neck edge is one large point and two small ones.

**Tones and streaks**
- Shadow brown on the under and inner half of each lock, on the sideburns and on the whole lower back.
- 6 to 8 light streaks (`#675545`), each 0.05 to 0.10 long and 0.004 wide, tapered at both ends. They follow the sweep: long ones on the crown, short ones on the left bunch.
- Black gaps between big locks, widest where they meet at the parting.

**Disagreements.** The fringe is a single fang in `front-hero`, `mug-smile` and `thumbs-up`, but three to five choppy points in `laptop-side`, `laptop-threequarter` and `scales`. **Canonical: the single fang.** The sideburn is a point in `turnaround-1` and a square block in `stand-side`, `cable` and `point-side`. **Canonical: a short wedge**, because the square block can look like part of the glasses.

---

## 6. Hands

**Four fingers and a thumb.** No nails, no knuckle wrinkles beyond a short dash, no palm detail beyond one crease. Fingers are thickest at the knuckle, a little wider at the joints than between them, and run out to a round tip. The wrist is narrower than the hand, the knuckles lie on an arch (middle finger furthest out), and the ball of the thumb and the outer edge of the palm show as two soft bulges.

| Part | Size |
|---|---|
| Palm | 0.055 long, 0.046 wide, 0.024 thick |
| Fingers | diameter 0.011; index 0.036, middle 0.040, ring 0.037, little 0.030 long |
| Thumb | 0.038 long, 0.012 diameter |
| Fist | 0.055 long, 0.070 high, 0.045 thick |

<!-- table:hands -->
| Shape | Fingers | Thumb | Seen in |
|---|---|---|---|
| `relaxed` | together, curled 15 to 25° at the knuckles and again in the middle, so the tips point to the thigh; gaps are thin lines, only the lowest third is separate | separate, hangs in front, tip level with the first finger joints | `front-hero`, `stand-side` |
| `point` | index straight and drawn 1.4 times its normal length with a round tip; the other three folded flat into the palm | folded across, over the middle finger | `point-side`, `point-front`, `monitor` |
| `open` | straight, spread 10 to 15° apart (on the floor), or together and curled up 20° (shrug) | 50 to 90° away from the palm | `bridge-crawl`, `shrug-front` |
| `grip` | all four wrapped as four stacked sausages, tips showing on the far side of the prop | wraps the other way or lies along the prop | `net`, `mug-smile`, `cable` |
| `fist` | folded, three or four stacked bars seen from the front | across the outside, pointing down | `walk-side` |
| `pen` | first finger and thumb meet on the pen, the middle finger supports it from below, the other two curl under | tip against the pen, opposite the first finger | not in the old pictures |
| `thumbsUp` | fist with four stacked bars and one short knuckle dash on each | straight up, 0.053 long and 0.020 wide in the close-up, slight outward bend, one crease dash | `thumbs-up` |
<!-- /table -->

- When fingers are together, separate them with **fine lines**. Use heavy outlines only where background shows between them.
- Keep fingers thick. With a 0.009 outline on each side, thinner ones turn into black lines.
- The references miscount: relaxed hands in `front-hero` show three fingers, and `shrug-front` shows five plus a thumb. **Canonical: four plus thumb**, as in `stand-side`, `bridge-crawl`, `thumbs-up`, `net` and `mug-smile`.

---

## 7. Clothes

**T-shirt.** Plain green, no print.
- Crew neck: heavy black neckline, then a fine line 0.012 below it for the collar band.
- Neckline front at y = 0.675, back at 0.709, so it tilts forward and shows some neck shadow.
- Fine armhole line from the shoulder corner (±0.131, 0.673) to the armpit (±0.105, 0.588).
- Sleeves end at y = 0.57 outside and 0.545 inside, just past halfway from shoulder to elbow. One fine stitch line 0.012 above the edge.
- Hem at y = 0.392 at the sides and 0.374 in front. Loose, untucked, flared 0.005 past the waist, with two or three small bumps in the side outline above it.
- Folds: painted shadow shapes, no black lines except two or three short fine strokes at each armpit. Front: a wide U hanging from the armpits with its lowest point at y = 0.43, with two slanted wedges across it. Side: a slanted wedge from the arm to the hip.

**Trousers.** Straight, slim, dark grey. No belt; the shirt covers the waistband.
- Front: one curved line per pocket, two fine lines for the fly (y = 0.365 to 0.332), one shallow crease 0.07 wide at the crotch.
- Back: two U-shaped patch pockets, centres at x = ±0.055, 0.048 wide, y = 0.370 to 0.324, and a short centre seam.
- Cuffs: end at y = 0.063, flared 0.004, with one slanted crease line at y = 0.083.
- Shadow strip down the inside of each leg, about 15% of its width.

**Shoes.** Dark grey slip-ons, one tone darker than the trousers. No laces, no logo.
- 0.129 long and 0.055 wide; round toe 0.035 high.
- Sole: a band 0.011 high, separated by one medium line.
- Toes point **35° outwards** in front and back views, about 5° in side views.

---

## 8. Expressions

Changes are from the smile in `front-hero`. *Raise* moves the middle of the brow up. *Tilt* turns it: **positive drops the inner end** (angry), negative lifts it (worried). *Eye open* 1.00 is the smile. *Gaze* moves the iris; x is towards his left. Brows and eyes were measured with `tools/measure/faces.py`, mouths from enlarged crops.

<!-- table:expressions -->
| Face | Right brow: raise, tilt | Left brow: raise, tilt | Eye open R / L | Gaze x, y | Mouth | Also | Source |
|---|---|---|---|---|---|---|---|
| **neutral** | +0.000, +0° | +0.000, +0° | 1.00 / 1.00 | +0.000, +0.000 | closed line, 0.046 wide, ends 0.004 below the middle, no corner ticks; soft shadow dab under it instead of a black lip mark | the tired version in `shrug-front` is the same with the eyes 0.65 open and thinner brows (0.009) | `point-front`; brows kept as in `front-hero` |
| **smile** | +0.000, +0° | +0.000, +0° | 1.00 / 1.00 | +0.000, +0.000 | closed line, 0.066 wide, middle 0.006 below the ends; his left end is 0.003 higher and has a corner tick; black crescent under it, 0.026 wide |  | `front-hero`, `thumbs-up` |
| **bigSmile** | +0.002, +0° | +0.002, +0° | 1.10 / 1.10 | +0.000, +0.000 | open D shape, 0.074 wide, 0.020 high; flat top line, round bottom; one plain white band of teeth, no gaps, no tongue; ticks at both ends; left end 0.007 higher |  | `mug-smile` |
| **focused** | +0.003, +16° | +0.003, +16° | 1.00 / 1.00 | +0.000, -0.003 | closed straight line, 0.048 wide, small tick at the near end | the inner brow ends rest on the frames; gaze follows the work (down for a laptop) | `walk-side`, `laptop-threequarter` |
| **sceptical** | -0.018, -3° | +0.010, +30° | 0.45 / 0.50 | +0.000, +0.000 | closed frown, 0.041 wide, ends 0.0075 below the middle | right brow shows THROUGH the lens and touches the lid; left brow is an S curve above the frame; two short frown lines; a lower lid line appears | `skeptical` |
| **surprised** | +0.012, -26° | +0.012, -26° | 1.45 / 1.45 | +0.000, +0.000 | open O, 0.038 wide, 0.037 high, centred 0.009 below the smile line; black inside, sliver of upper teeth, red tongue 0.024 wide | no upper lid line; whites are full circles 0.033 wide and 0.034 high; iris keeps its size; brows thin to 0.009 and leave the frames | `surprised` |
| **frustrated** | -0.002, +14° | +0.003, +30° | 0.75 / 1.00 | +0.004, +0.000 | closed deep frown, 0.063 wide, ends 0.012 below the middle, line 0.0043 thick | four short frown lines between the brows; lower lid lines; for a louder version use the open grimace in `bridge-crawl` (four-sided mouth, upper teeth, tongue #E8876C) | `walk-threequarter`, `arms-crossed-side` |
<!-- /table -->

- Upper lid: slide the arch down to the eye-open value and let it cut the top of the iris. Sceptical and frustrated also get a lower lid line; tired does not.
- Keep the iris the same size in every face. Surprise comes from more white around it.
- `skeptical` draws the eyes slightly crossed (irises 0.008 towards the nose). **Canonical: straight.** It looks like an error.
- Tired or doubtful: neutral with eyes 0.65 open, as in `shrug-front`.
- The nose, ears and chin do not move, even with the mouth wide open.

---

## 9. Poses

**Convention**
- Rotations are `(x, y, z)` in degrees for `joint.rotation.set(x, y, z)` with the default Three.js order `'XYZ'`, in the parent's frame. In the rest pose every joint frame is parallel to the world.
- **x negative** swings an arm or leg forward and bends the elbow. **x positive** bends the knee and leans the body or head forward.
- **y positive** turns towards his left. On an upper arm that hangs down it twists the arm, which decides where a bent forearm points.
- **z positive** moves a left arm or leg away from the body. For the right side it is negative.
- To mirror a pose, swap L and R and change the sign of y and z.
- **Hand twist** turns the hand mesh about its own long axis (Euler y) inside the wrist. At 0 the thumb points forward and the palm faces the thigh.
- **Hips height** puts the lowest contact on y = 0. The rest value is 0.363.

**How these were found.** Joints were marked on each reference, the skeleton above was fitted to them, and the angles were rounded and cleaned by hand. "Mean error" is the average distance between model and drawing as a fraction of H; 0.010 is 1.75 cm. Angles are estimates, good to about ±10°. Depth cannot be seen from the front, so forward and backward angles in the front-view poses are the least certain.

<!-- table:poses -->
| Pose | Joint rotations (x, y, z) in degrees | Hand shape and twist | Hips height | Fitted to |
|---|---|---|---|---|
| **stand** | `shoulderL` (-10, 0, 6), `elbowL` (-10, 0, 0), `wristL` (5, 0, -15), `shoulderR` (-10, 0, -6), `elbowR` (-10, 0, 0), `wristR` (5, 0, 15), `ankleL` (0, 35, 0), `ankleR` (0, -35, 0) | L relaxed, twist -50; R relaxed, twist 50 | 0.363 | `front-hero`, camera yaw 0°, pitch 0°, mean error 0.004 |
| **walk** | `hips` (5, -15, 0), `chest` (0, 35, 0), `head` (0, -5, 0), `shoulderL` (30, 0, 5), `elbowL` (-10, 0, 0), `shoulderR` (-30, 0, -5), `elbowR` (-25, 0, 0), `hipL` (-35, 0, 0), `kneeL` (5, 0, 0), `hipR` (30, 0, 0), `kneeR` (10, 0, 0) | L relaxed, twist -20; R fist, twist -25 | 0.347 | `walk-side`, camera yaw 48°, pitch 2°, mean error 0.012 |
| **armsCrossed** | `shoulderL` (-45, -55, -15), `elbowL` (-80, 0, 0), `wristL` (-15, 0, -30), `shoulderR` (-40, 60, 15), `elbowR` (-90, 0, 0), `wristR` (-25, 0, 10), `ankleL` (0, 35, 0), `ankleR` (0, -35, 0) | L relaxed, twist 35; R open, twist -35 | 0.363 | `arms-crossed-front`, camera yaw 0°, pitch 0°, mean error 0.018; forearm length L x1.15, R x1.1 |
| **point** | `shoulderL` (-110, 0, 5), `elbowL` (-5, 0, 10), `wristL` (-35, 0, 35), `shoulderR` (25, 75, 0), `elbowR` (-40, 0, 0), `ankleL` (0, 35, 0), `ankleR` (0, -35, 0) | L point, twist -140; R relaxed, twist 25 | 0.363 | `point-front`, camera yaw 0°, pitch 0°, mean error 0.014 |
| **shrug** | `shoulderL` (-15, 65, 15), `elbowL` (-135, 0, 0), `wristL` (30, 0, 15), `shoulderR` (-15, -65, -15), `elbowR` (-135, 0, 0), `wristR` (30, 0, -15), `ankleL` (0, 35, 0), `ankleR` (0, -35, 0), `head` (0, 0, 5) | L open, twist 85; R open, twist -85 | 0.363 | `shrug-front`, camera yaw 0°, pitch 0°, mean error 0.007 |
| **thumbsUp** | `shoulderL` (-10, 0, 6), `elbowL` (-10, 0, 0), `wristL` (5, 0, -15), `shoulderR` (-25, 5, -25), `elbowR` (-95, 0, 0), `wristR` (5, 0, -5), `ankleL` (0, 35, 0), `ankleR` (0, -35, 0) | L relaxed, twist -50; R thumbsUp, twist -25 | 0.363 | `thumbs-up`, camera yaw 0°, pitch 0°, mean error 0.003 |
| **holdMug** | `shoulderL` (-10, 0, 6), `elbowL` (-10, 0, 0), `wristL` (5, 0, -15), `shoulderR` (-40, 65, 10), `elbowR` (-95, 0, 0), `wristR` (20, 0, -20), `ankleL` (0, 35, 0), `ankleR` (0, -35, 0) | L relaxed, twist -50; R grip, twist -25 | 0.363 | `mug-smile`, camera yaw 0°, pitch 0°, mean error 0.003 |
| **typing** | `spine` (10, 0, 0), `chest` (5, 0, 0), `head` (5, 0, 0), `shoulderL` (-35, -20, 0), `elbowL` (-75, 0, 0), `wristL` (5, 0, 0), `shoulderR` (-35, 20, 0), `elbowR` (-75, 0, 0), `wristR` (5, 0, 0), `hipL` (-85, 0, 0), `hipR` (-85, 0, 0), `kneeL` (85, 0, 0), `kneeR` (85, 0, 0) | L open, twist -85; R open, twist 85 | 0.234 | `laptop-side`, camera yaw 67°, pitch 7°, mean error 0.029; forearm length L x1.15, R x1.15 |
| **holdCable** | `hips` (10, 0, 0), `spine` (5, 0, 0), `head` (10, 0, 0), `shoulderL` (-40, -30, 0), `elbowL` (-60, 0, 0), `wristL` (-10, 0, 0), `shoulderR` (-40, 5, 0), `elbowR` (-75, 0, 0), `wristR` (10, 0, 0), `hipL` (-15, 0, 0), `hipR` (-15, 0, 0), `ankleL` (5, 0, 0), `ankleR` (5, 0, 0) | L grip, twist -45; R grip, twist 35 | 0.362 | `cable`, camera yaw 62°, pitch 8°, mean error 0.018; forearm length L x1.15, R x1.05 |
| **crawl** | `hips` (55, 0, -10), `spine` (10, 0, 0), `chest` (30, 20, 25), `neck` (-40, 0, 0), `head` (-35, 0, 0), `shoulderL` (-105, 0, 10), `elbowL` (-10, 0, 0), `wristL` (-30, 0, 0), `shoulderR` (-110, 0, 25), `elbowR` (-10, 0, 0), `wristR` (-55, 0, 0), `hipL` (-50, 0, 0), `kneeL` (75, 0, 0), `ankleL` (-40, 0, 0), `hipR` (-100, 0, 0), `kneeR` (95, 0, 0), `ankleR` (-45, 0, 0) | L open, twist -60; R open, twist 125 | 0.287 | `bridge-crawl`, camera yaw 45°, pitch 2°, mean error 0.020 |
| **crawlFlat** | `hips` (83, 0, 0), `spine` (5, 0, 0), `chest` (5, 0, 0), `neck` (-40, 0, 0), `head` (-35, 0, 0), `shoulderL` (-93, 0, 5), `elbowL` (0, 0, 0), `wristL` (-80, 0, 0), `shoulderR` (-93, 0, -5), `elbowR` (0, 0, 0), `wristR` (-80, 0, 0), `hipL` (-88, 0, 0), `kneeL` (80, 0, 0), `ankleL` (-25, 0, 0), `hipR` (-128, 0, 0), `kneeR` (105, 0, 0), `ankleR` (0, 0, 0) | L open, twist -85; R open, twist 85 | 0.295 | no reference; tuned so hands and toes touch a level floor |
<!-- /table -->

Notes
- **walk.** The 35° chest turn matches the drawing, which shows more chest than a real walk. For loops use 15 to 20°.
- **armsCrossed.** His right forearm lies against the shirt, his left forearm in front of it. The right hand rests on the left upper arm with its fingers up; the left hand is tucked away and can be hidden. Wrists are at z = 0.107 and 0.140, just clear of the chest.
- **point.** Points up, forward and to his left. For a flat sideways point as in `point-side`, use `shoulderL` (-90, 0, 0) with everything else in that arm at 0, and turn the head towards the camera. The right hand is hidden behind his back, so its angles are inferred.
- **thumbsUp.** The fist points at the viewer and only the thumb points up.
- **holdMug.** Forearm across the chest, hand in front of the middle of the body, mug on his left side of the hand.
- **typing, holdCable.** Legs are hidden by the desk, so leg angles are inferred. The near forearm is drawn too long in both.
- **crawl.** Hands and feet, **not knees**. The bridge sags, so his hands are about 0.09 higher than his feet. The back is arched and the head is lifted to look at the viewer.

---

## 10. What makes him Dev

### Keep at all costs
1. **The hair silhouette**: high, swept to his right, pointed flicks, a tall cowlick on top, and the fang over the forehead.
2. **Big round black glasses**, each lens nearly half the width of the face, with thick frames.
3. **The brows**: heavy black bars sitting on the frames. They carry the expression.
4. **Big head on a slim body**, 3.5 heads tall, with a long wedge face, flat chin and large ears.
5. **Heavy black outline, flat colour, one hard shadow step.**
6. **The colours**: plain green T-shirt, dark grey trousers, darker shoes, near-black brown hair.
7. **The eyes**: large black iris with one white dot, plenty of white around it, a strong upper lid and a small lopsided smile.

### Can be simplified
Fold shapes, stitch lines, neck muscle lines, the inside of the ears, the light trim, the white ring in the lenses, back pockets, the leg side seam, the number of hair streaks, and the two small nape points.

### Hard in 3D, and what to do
| Problem | Suggested solution |
|---|---|
| **Hair tips are the same in front and side views.** One lock cannot do both. | Twin locks (section 5). Check at yaw 0, 45, 90 and 180 that no tip looks like a horn. |
| **Side views are not true profiles.** The nose is in profile, but the near lens is still 0.57 to 0.65 of its front width, so the glasses are seen at 50 to 55°, not 90° (`turnaround-1`, `stand-side`). | Never shoot a true profile. For a "side" picture turn the body 70° and the head 55 to 60°. Also angle each lens back by 10° so the near eye stays visible. |
| **The nose has one line, on one side.** An outline pass draws nothing in front of the same skin colour. | A real wedge for the profile, plus a separate hook-shaped line mesh. Put it on the far side: flip it when the head turns more than about 5° from the camera. |
| **Brows and frames merge, but brows sit behind the lenses in depth.** | Put brows at z = 0.100 and lenses at 0.106, with no gap in height. For sceptical, let the low brow show through the lens. Do not give brows an outline of their own. |
| **Eyes slide inside the frames** when the head turns, because face and lens are apart. | Keep that gap at 0.012 or less. Draw eyes as flat shapes on the face surface. At more than 45° of head turn, move the irises 0.004 towards the camera. |
| **Chin line is heavier (0.014) than other outlines (0.009).** | Allow a thickness factor per vertex or per mesh, 1.5 under the jaw. The chin shadow on the neck hides any gap. |
| **Lines with no geometry**: armholes, stitches, fly, pockets, fingers. | Thin dark tubes or flat strips lying on the surface, 0.0024 wide, tapered. Do not rely on edge detection. |
| **Fold and cast shadows are designed shapes.** | Paint them as vertex colours or a mask the toon shader reads as "always shadow". Do not model cloth. |
| **Forearms change length**: 10 to 16% longer when crossed, and up to 30% longer at the laptop. | Let a pose scale the forearm by 1.0 to 1.2. Beyond that, move the prop closer instead. |
| **Feet are splayed from the front and straight from the side.** | Toe-out belongs to the pose: 35° for front and back, 5° for side. At 35° the shoe is 0.119 across (drawn 0.120), and with the 12° camera its sole slopes as drawn. |
| **Thin parts vanish under thick outlines** (fingers, hair tips, small spike). | Taper the outline to zero at sharp points. Keep nothing thinner than 0.010 apart from hair tips. |

### Main disagreements and the choice made
| Topic | References say | Canonical | Why |
|---|---|---|---|
| Head height | 0.289 front, 0.275 side | **0.289** | `front-hero` wins, and most pictures are front or three-quarter. In side shots the chin will sit 0.012 lower than drawn. |
| Body depth | 0.157 `turnaround-1`, 0.186 `stand-side` | **0.157** | `stand-side` is turned towards the viewer, so part of its width is chest. |
| Forearm length | 0.115 to 0.13 standing; about 0.15 to 0.22 crossed, typing and with the cable | **0.130** | Fits six drawings without stretching. |
| Hem height | 0.374 front, 0.387 back, 0.394 side | **0.374 front, 0.392 sides** | The camera pitch explains most of it. |
| Fringe | one fang, or three to five points | **one fang** | It is in `front-hero`, and it is the most recognisable detail. |
| Outline weight | 0.0072 to 0.0101 | **0.0090** | Middle of the full-body range. `front-hero` alone gives 0.0086. |
| Shirt green | `#439A59` to `#489C5F`; `thumbs-up` `#539653` | **`#439A59`** | `front-hero`. `thumbs-up` is clearly more yellow. |
| Colour cast | `skeptical` is tinted blue with navy lines (`#071E5A`); `laptop-threequarter` has cyan edges | **ignore both** | These are scene effects. |
| Lines on closed hands | 0.0019 front, 0.0036 side | **0.0025** | In between; it survives at small sizes. |
| Finger count | three, four or five | **four plus thumb** | Clear majority where the hand is fully visible. |
| Feet | splayed or straight | **depends on the view** | See the table above. |

### Not measurable from these references
- **His right profile.** `turnaround-3` is a flipped copy of the left one, so nothing shows the hair on his right side. The locks above follow from the front and back views.
- **The top of the head** and a pure profile. No image shows either.
- **Knees and hips** under the trousers, and the **exact elbow and shoulder centres**. Inferred.
- **Depth of front-view poses** (crossed arms, pointing, shrug, mug, thumbs-up). Estimated.
- **Shoe width and sole pattern from above.** The width is inferred from the front view.
- **Light direction.** The drawings are not consistent with a single light.

---

## 11. Scoring checklist

For comparing two builds fairly.

**Set-up.** Render both with the same script: plain white background, 1024 × 1024, Dev 936 px tall, 25° field of view or less, camera pitch 12°. Views: *front* (yaw 0), *side* (body 70°, head 55°), *back* (180), *three-quarter* (45). Judge each item in one sitting, with the reference beside both builds and the builds labelled only A and B. Score 0 to 3: **0** wrong or missing, **1** recognisable but clearly off, **2** good with a visible flaw, **3** matches. Yes/no items score 3 or 0.

| # | Item | How to judge | Reference | Weight |
|---|---|---|---|---|
| 1 | Hair silhouette, front | Fill Dev with black. Count the 8 tips (A1, B1, C, D, E, F1, G1, H1) that are within 0.02 of their place: 8 = 3, 6 = 2, 4 = 1 | `front-hero` | 3 |
| 2 | Hair from side, back and three-quarter | Sweeps forward, tail at the nape, no horn-like locks at 45° | `turnaround-1`, `turnaround-2`, `scales` | 3 |
| 3 | Fang and bare forehead | Fang tip within 0.01 of (-0.016, 0.877), and forehead bare to his left (0 to 3) | `front-hero` | 2 |
| 4 | Proportions | Chin, neckline, hem, crotch, fingertips and cuff heights: all within 0.01 = 3, within 0.02 = 2, within 0.04 = 1 | section 1 | 3 |
| 5 | Face shape | Wedge with a flat chin, ears of the right size and height | `front-hero` | 2 |
| 6 | Glasses | Round, lens 0.066 wide, frame 0.007, bridge above centre, arms reach the ears | `front-hero`, `turnaround-1` | 3 |
| 7 | Eyes and brows | Iris size, one white dot, upper lid, brows resting on the frames | `front-hero` | 3 |
| 8 | Nose | One-sided hook from the front, far side at three-quarter, wedge from the side | `front-hero`, `walk-side` | 1 |
| 9 | Colours | Sample 8 base colours: every channel within 8 of the palette = 3, within 16 = 2, within 32 = 1 | section 2 | 2 |
| 10 | One hard shadow step | **Yes/no:** no gradients or shine, and exactly one shadow tone per material (hair also has streaks) | `front-hero` | 2 |
| 11 | Line weights | Silhouette 0.008 to 0.010 of H, three clear weights, no broken or doubled lines | section 3 | 3 |
| 12 | Hands | Four fingers and thumb, readable at 1024 px in relaxed, point, grip and open | section 6 | 2 |
| 13 | Clothes | Collar band, sleeve length, hem, pockets, shoes with a sole band | `front-hero`, `turnaround-2` | 1 |
| 14 | Expressions | Show 7 faces without labels. Number named correctly by someone who has not seen this page: 7 = 3, 5 = 2, 3 = 1 | section 8 | 3 |
| 15 | Proof poses | Standing, pointing, cable, crawling: no cut-through limbs, hands reach their props, reads at a glance | section 9 | 3 |
| 16 | Is it Dev? | **Yes/no:** at 128 px, next to `front-hero`, a person says it is the same character | `front-hero` | 4 |

Best possible score: **120** (3 × the sum of the weights, 40). A build that fails item 16 does not win, whatever its total.

---

## Reproduce or change the numbers
```
PY=/Users/sthira/workspace/personal-productivity-tools/comfyui-env/bin/python
$PY tools/measure/make_spec.py    # writes dev-spec.json and refreshes the tables above
$PY tools/measure/overlay.py      # draws the spec over the references, in out/measure
$PY tools/measure/canon_poses.py  # scores the poses and draws the skeleton over the references
```
Pixel measurements and choices are in `tools/measure/spec_data.py`, poses in `canon_poses.py`, faces and hands in `expressions.py`. Do not edit the generated tables by hand.
