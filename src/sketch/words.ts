import { z } from 'zod';
import { TONE, type Tone } from '../assets/looks.ts';

// The words of a sketch: a thing in a few parts, as a small language model can describe it. It says what sits on what; the program works out the places.

export const SHAPES = ['box', 'cylinder', 'cone', 'ball', 'dome', 'canopy', 'cup', 'ring', 'disc', 'arch', 'hook', 'band', 'bow'] as const;
export const SIDES = ['ground', 'top', 'bottom', 'front', 'back', 'left', 'right', 'inside', 'around'] as const;
const COLORS = Object.keys(TONE) as [Tone, ...Tone[]];
/** Metres. What is thinner than can be drawn is made a little thicker, so 0 is no mistake. */
const size = z.number().min(0).max(3), share = z.number().min(-1).max(1), name = z.string().max(40), text = z.string().min(1).max(200);

const part = z.strictObject({
  name: name.min(1), shape: z.enum(SHAPES), color: z.enum(COLORS), width: size, height: size, depth: size,
  side: z.enum(SIDES), of: name,
  right: share.optional(), up: share.optional(), taper: z.number().min(0).max(2).optional(), tilt: z.number().min(-170).max(170).optional(), copies: z.enum(['one', 'pair']).optional(),
});
export const sketchSchema = z.strictObject({ what: text, when: text, words: z.array(name.min(1)).min(1).max(10), held_by: name, parts: z.array(part).min(1).max(14) });
export type Sketch = z.output<typeof sketchSchema>;
export type SketchPart = Sketch['parts'][number];
export type Shape = (typeof SHAPES)[number];
export type Side = (typeof SIDES)[number];

/** For a model that answers in a given form. */
export const jsonSchema = (): object => z.toJSONSchema(sketchSchema, { io: 'input' });

/** What a model must know, besides the schema. */
export const GUIDE = `Describe a thing for a cartoon as a few simple parts. A program draws it. Give no places, only what sits on what. Lengths are metres.

Answer with one JSON object: what (one sentence), when (what it can stand for), words (up to 6 to find it by), held_by, parts.

Each part has a name, shape, color, width, height, depth, and side and of: where it touches an EARLIER part. The first part has side "ground", of "".
side: top, bottom, front, back, left, right = on that side of the other part. inside = in a cup, ring or arch. around = wrapped round it.
right, up: -1 to 1, move it along that side; 0 = middle. tilt: degrees, it leans to the right with everything on it. copies "pair": a second one, mirrored on the left.

Shapes:
- box. ball. disc: a flat round plate that faces the viewer, depth = how thick.
- cylinder: taper = how wide the top is, 1 as the foot, 0.6 narrower. cone: ends in a point, or in a narrow top with taper.
- dome: half a ball, flat below. canopy: the cloth of an umbrella; give it side "top" of its pole.
- cup: an open vessel, taper = how wide its FOOT is.
- ring: a hoop that faces the viewer, depth = how thick.
- arch: a bent rod, both ends touch the other part: a handle. width = between the ends, height = how far it stands off, depth = how thick.
- hook: a rod like the letter J, its straight end touches the other part, its bend is free. depth = how thick.
- band: a stripe round a part, side "around". height = how broad, up = where. Broader than wide: it runs over the top.
- bow: a ribbon tied in two loops with a knot.

Cylinders, cones, domes, cups, arches and hooks point away from the part they touch: on the left they point left.

color: ${COLORS.join(', ')}.
held_by: the name of the part a hand closes round, 0.03 to 0.05 thick, or "" when nobody holds it.

Use 3 to 9 parts. Make the two or three parts by which one knows the thing large and clear. Parts that touch need different colors. Nothing thinner than 0.014.

Example, a table fan:
{"what": "Table fan.", "when": "heat, fresh air", "words": ["fan", "wind"], "held_by": "", "parts": [
{"name": "foot", "shape": "cylinder", "color": "slate", "width": 0.22, "height": 0.03, "depth": 0.22, "side": "ground", "of": "", "taper": 0.85},
{"name": "neck", "shape": "cylinder", "color": "steel", "width": 0.03, "height": 0.16, "depth": 0.03, "side": "top", "of": "foot"},
{"name": "motor", "shape": "ball", "color": "blue", "width": 0.1, "height": 0.1, "depth": 0.12, "side": "top", "of": "neck"},
{"name": "guard", "shape": "ring", "color": "blue", "width": 0.32, "height": 0.32, "depth": 0.02, "side": "front", "of": "motor"},
{"name": "blades", "shape": "disc", "color": "pale", "width": 0.27, "height": 0.27, "depth": 0.014, "side": "inside", "of": "guard"},
{"name": "hub", "shape": "disc", "color": "coral", "width": 0.07, "height": 0.07, "depth": 0.03, "side": "front", "of": "blades"}]}

Example, a hammer:
{"what": "Hammer.", "when": "building, fixing", "words": ["tool", "build"], "held_by": "handle", "parts": [
{"name": "handle", "shape": "cylinder", "color": "oak", "width": 0.04, "height": 0.3, "depth": 0.04, "side": "ground", "of": ""},
{"name": "head", "shape": "box", "color": "steel", "width": 0.09, "height": 0.07, "depth": 0.07, "side": "top", "of": "handle"},
{"name": "face", "shape": "cylinder", "color": "slate", "width": 0.08, "height": 0.04, "depth": 0.08, "side": "right", "of": "head"},
{"name": "claw", "shape": "cone", "color": "slate", "width": 0.06, "height": 0.09, "depth": 0.06, "side": "left", "of": "head"}]}
`;
