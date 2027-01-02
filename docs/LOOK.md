# The look

How a picture is made, why it is done this way, and how to get clean lines. All settings are in `src/engine/style.ts`.

## Rules
- Flat colour. A colour in the code is the same colour in the PNG, except on smoothed edge pixels.
- One hard shadow step: each surface has `color` and `shade`, nothing between. A surface may add `light`: a thin trim on the edges that face the light.
- Black lines whose width belongs to the mascot, not to the screen: 0.009 of its height for silhouettes and hems (`heavy`), 0.004 for face lines (`medium`), 0.0024 for seams and fingers (`fine`). A close-up has thicker lines in pixels, but they grow more slowly than the figure: full width for a full figure, about 72% of it for head and shoulders (`STYLE.closeUp`). Only the framing decides, so within one picture a width is the same everywhere.
- Outlines swell on the side away from the light and thin on the lit side, by 16% (`STYLE.lineSwell`).

## How lines are made
Lines are found in the finished picture, not modelled.

1. Draw all surfaces to an image of flat colours, plus an image that says which object and region each pixel belongs to, plus depth.
2. Mark the pixels where a line starts: an object ends, a region meets another, a part passes in front of another, or a sharp inward corner. Pen strokes lie on surfaces and are marked too.
3. Even out the width along each line, so it swells and thins like a pen line.
4. Grow each mark to its width with a distance search (jump flooding). Ends and corners are therefore round and joined.
5. Repeat with small sub-pixel shifts and average: 4 for a picture, 2 for each picture of a loop.

Step 4 only runs in small tiles that a line can reach, and a loop only redraws what changed since the picture before. Neither changes a single pixel; tests compare them with drawing everything. If you change how far a line reaches in `shaders.ts`, change `markFrag` in `near.ts` with it. See `docs/SPEED.md`.

### Tried
| Method | Result |
|---|---|
| Lines found in the picture | **Chosen.** No gaps at corners, no lines between same-coloured parts that overlap, inner lines and outline from one system, works for any shape |
| Enlarged black copy behind each mesh | Not built. Known problems for this look: gaps at hard edges, lines where a sleeve enters the shirt, and no inner lines, so a second method would be needed anyway |
| One drawing at 3x size, scaled down | Built first, dropped: nearly level lines showed small steps. 2x size with 4 shifted drawings is smoother and needs less memory |
| Lines of fixed screen width | Built first, dropped: in close-ups they were too thin next to the references |
| Whole outline outside the shape | Dropped as default: lines pinched where an arm nearly touches the body. Now 35% lies inside, and `inside` changes it per surface |
| Shadows from every part on every part | Dropped: it looked dirty. Now only parts with `casts`, on other regions, within 9 cm |

## Choosing lines
Every `surface()` belongs to a **region**, by default its colour. Surfaces of one region join with no line between them.

| Option | Line it controls | Default |
|---|---|---|
| `outline` | Around the whole object | `heavy` |
| `edge` | Where this region meets another. The heavier side wins | `medium` |
| `fold` | Where a part passes in front of the same region: arm over shirt | `heavy` |
| `crease` | In a sharp inward corner of the same region: between fingers, armpit | `none` |
| `inside` | Share of the line that covers the part itself. Use about 0.1 for thin parts | 0.35 |

- A line between two parts of one region starts when they are 1.2 cm apart in depth and is full at 3.5 cm.
- Fingers: give each its own `part` and a `seam` weight. Where two parts of a region meet there is a line whatever the depth, and `lineScale` thins only that line, so it can fade out at the knuckle while the outline stays whole.
- To force a line, give the part its own `region`. To force one at a fixed place, draw a `stroke`.
- `lineScale(geometry, fn)` changes widths per vertex: 0 at the tip of a lock of hair makes the outline run out to a point, 1.5 makes a heavier jaw line.

## Choosing shadows
- The light is fixed to the camera, 35° above it and 15° to the left of the picture. The limit is `shadowAt` (0.4): higher means more shadow, -1 none, 1 always.
- `casts: true` lets a part shade nearby parts of other regions: sleeve on arm, jaw on neck.
- `drops: 0.017` gives a thin even shadow, that many metres wide, on parts of other regions just behind: a fringe on a forehead, glasses on a cheek, a sleeve on an arm. It is found in the picture, so its edge stays crisp in a close-up where a cast shadow shows steps. Prefer it for anything that lies close.
- `paintShadow(geometry, fn)` makes an area always shadow, for example a band under a hem. Let `fn` change gradually through 0.5, or the edge follows the triangles.
- `shadowPatch(host)` with `projector.shape()` is a shadow with a drawn outline, for example a cloth fold.

## Light trim
- `light: '#ffdfb0'` on a surface draws a strip of that colour along the edges towards the top left (`STYLE.trimFrom`), wherever something well behind the shape begins. It keeps one width (`lightWidth`, default `STYLE.trimWidth`) and runs out to points where the edge turns away. Part of it lies under the outline.
- It is found in the picture, like the lines, so it needs no modelling. It never covers shadow, pen strokes or anything lying on the surface.

## Getting clean results
- Look at full size, then at `--zoom 4` on every join. Small sheets hide faults.
- Overlap parts of the same region well. If two surfaces run almost level with each other, the line between them flickers in and out. Move one, or draw a seam there.
- Use the same `inside` for an arm and its hand, or the outline steps at the wrist.
- A sleeve follows only where the arm points (`along` in `garment.ts`), never its turn about its own length. That turn wrings the cloth at the shoulder, and the arm looks dislocated.
- Do not draw a heavy stroke along a hem. The hem already has an outline, and two lines make bumps at the corners.
- A part that `casts` must be a closed shape. Parts hidden inside clothes should not cast, because only the first one the light meets counts.
- Make fingers as separate fields in one `solid([...])` call. One blended field gives ragged lines between them.
- Shape cloth with `wrinkle` only gently. Draw folds with strokes and shadow patches; they stay clean from every side.

## Backgrounds
- Everything behind the mascot is quieter than the mascot: thin coloured lines or none, colours mixed towards the wall or sky. `quiet()` does this to a normal prop, so near and far share one drawing style.
- Keep strong lines and dark shapes out of the circle `view.head(z)`. The lightest or warmest part of the background belongs there.
- Furniture stands clear of the picture's edge or runs well out of it. Something that only just touches the edge, or another object, looks like a mistake.
- White steam or light in front of skin looks like a mark on it. Leave it out or move it.

## People side by side
What makes two people look drawn by the same hand, and still different:
- The same for all: line widths, direction of the light, size of the head, whites and pupils of the eyes, light streaks and a shaded edge on every lock of hair, folds as narrow leaves.
- Different for each: shape of skull and jaw, brows, nose, size and slant of the eyes, mouth, and the outline of hair and build. Compare them as black shapes, and with the hair hidden.
- Darker skin needs a light trim that stands off further, or the face goes flat: 1.3 times as bright as the skin on Kabir, 1.1 times on Dev.
- Age is a few thin lines in the colour of the shade at eyes and cheeks, grey brows, and a longer face. Black lines there make a caricature.
- Hair that is one dark area looks empty beside Dev's. Give every strand on top two or three lights of different length, and lay one or two thin strands across the wide ones.

Cloth that lies on other cloth:
- It needs a `region` of its own, or no line is drawn between the two: the pocket on Kabir's hoodie, the jacket over Tara's top.
- A hand in a pocket is hidden by a cloth that stands off at its openings. The cuff goes in and no skin shows; a hand against a drawn pocket looks like a stub. Elbows stand out, so that the arm is clear of the body.
- An open sheet seen from its edge turns into one thick black line. Let it curve round the body, so that some of its width shows from every side.

## Known weak spots
- Inside of a knee bent beyond about 130°: a dot about 2 pixels wide can show.
- Where a hem meets a raised thigh, a small nub can show.
- Where a wide line turns into a thin one at a T-shaped meeting, the step is smoothed but can still be seen when enlarged.
- The edge between light and shadow can jump slightly where two meshes of one region meet, such as arm and hand.
- Software and GPU pictures differ in a few edge pixels. Within one mode the picture is always the same.
