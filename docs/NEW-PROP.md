# How to add a prop

One file in `src/props/<id>.ts`. It is found by itself; there is no list to edit. The checklist at the end decides when it is done.

## 1. Decide, in five lines, before any code

- **What must be seen in one second?** One silhouette, two or three colours. Name the three parts that make it this thing (a book: thick cover, page edges, curved pages).
- **Size.** Metres. Dev is 1.75 tall, his fist 0.12 wide, a desk top is at 0.72 (0.61 when he sits). Things for the hand are drawn 1.5 times their real size.
- **How is it held or touched?** By a handle, a lower edge or an underside, as people do it. Never pinched in the middle of an edge.
- **What moves?** One number that a scene can run from 0 to 1, or in rounds.
- **Which way is the front?** +Z. The camera looks from only about 8° above, so tilt a dial or a page towards it; lying flat it cannot be seen. What flies or flows should go across the picture: coming straight at the viewer it looks like a stick.

## 2. Skeleton

```ts
import * as THREE from 'three';
import { defineProp, z } from '../engine/kit.ts';
import { SurfaceProjector, lathe } from '../shapes/index.ts';                  // also: extrude, tube, smoothShape
import { flow, group, lit, mesh, put, swash } from './parts/finish.ts';        // also: decal, dim, tint, pen, stitches, band, sickle, shapeOf, soft
import { footShadow, marker, solidOf } from './parts/looks.ts';                // also: slab, plate, mix, TONE

/** One line: what it is and how it stands. */
export default defineProp({
  id: 'bell',
  options: z.strictObject({
    color: z.enum(['yellow', 'steel']).default('yellow'),
    /** Say what the number means: -1 = far left, 1 = far right. */
    swing: z.number().min(-1).max(1).default(0),
  }),
  moving: ['swing'],
  create({ color, swing }) {
    const root = new THREE.Group(), line = { outline: 0.0110, edge: 0.0055, fold: 0.0055 };
    const metal = solidOf(color, 'bell', line), wood = solidOf('walnut', 'handle', line);
    const cup = lathe([[0, 0], ...flow([[0.075, 0], [0.062, 0.02], [0.045, 0.07], [0.012, 0.10]]), [0, 0.10]]);
    const bell = group(mesh(cup, metal), mesh(lathe(flow([[0, 0.09], [0.013, 0.095], [0.020, 0.16], [0.014, 0.182], [0, 0.186]])), wood));
    bell.add(new SurfaceProjector(cup).shape(swash([[-0.022, 0.076], [-0.032, 0.052], [-0.037, 0.028]], 0.012), lit(metal, 0.6))); // light, laid on from the front
    root.add(bell, footShadow([0.08, 0.07]));                      // darkens the ground, hidden while it is held
    const grip = put(new THREE.Object3D(), [0, 0.14, 0]);          // +Y = thumb side of the fist, +Z = where the fingers close
    bell.add(grip);
    const change = (now: { swing: number }) => { bell.rotation.z = now.swing * 0.4; };
    change({ swing });
    return { root, grip, change, contacts: { top: { at: marker(bell, [0, 0.186, 0], [-90, 0]) } } };
  },
});
```

The lowest point is at y = 0 and the middle at x = z = 0. `change` sets everything from `now` alone, so any moment can be drawn by itself. Build all parts once in `create`; `change` only moves, turns, scales, shows or hides them. Unused imports are errors.

## 3. Shapes

| For | Use |
|---|---|
| anything turned on a lathe: cup, wheel, foot, knob | `lathe([[radius, height], ...])`, bottom to top. Begin and end on the axis (radius 0): an open shell gives jagged lines. Pass round parts through `flow()`, or corners show in the outline |
| flat things with a thickness | `extrude(shape, depth, bevel)`, centred on z = 0; bevel 0.003 to 0.007, more gives stepped shadows |
| boxes, boards | `slab([w, h, d], [x, y, z], look)`, `plate(w, h, round)` for the shape |
| pipes, wires, legs | `tube(points, radius)`; the radius may be `(t) => ...`. The ends are half balls that reach one radius further than the last point |
| soft, grown-together shapes | `solid(field, options)` from `src/shapes/sdf.ts`: slow, so only when nothing else works |

## 4. Lines

- `solidOf(tone, region, { outline, edge, fold, inside, shadowAt })`. Tones: steel, pale, slate, dark, oak, walnut, birch, red, blue, coral, yellow, cream, terracotta, leaf, cork, or a pair `['#light', '#shade']`. Parts with the **same region** have no line between them, parts with different regions do.
- Outline 0.0158 for furniture, 0.0105 to 0.0118 for things in the hand, 0.008 for a thing smaller than 0.12. `edge` and `fold` about half of it.
- Drawn detail: `pen(look, points, { out: [0, 0, 1], width: 0.0036 to 0.0045 })`. It thins out at both ends. `closed` for a ring.
- A pen line in another colour must stop short of the outline, or it breaks it. Where it has to run over the edge, use `band()`.
- Thin parts (a ring, a needle, a jet of water) are eaten by their outline. Give them all three: at least 0.011 thickness, an own outline of 0.0055 to 0.009, and `inside: 0.25`.
- Two parts of the same size, one behind the other, make bumps in the outline: make the hidden one 5% smaller.
- With a `size` option the drawn details grow with it, the outline hardly. Look at the smallest and the largest.

## 5. Light, shadow and small things

- The light comes from the upper left, a little in front. The engine draws one hard shadow step: `shadowAt` 0.1 = little shadow, 0.4 = much, -1 = none (faces with print, dials, screens).
- Add **one** light shape (`lit`) on the upper left and at most **one** shadow shape (`dim`) on the lower right: `decal(sickle(r, 100, 170, width), lit(look, 0.6), [x, y, z])` on round things, `decal(swash(points, width), ...)` on long ones. Lift them 0.0004 off the face: much further, and they get a line of their own.
- A `decal` is flat, so it needs a flat face. On anything round, lay the shape on with `new SurfaceProjector(geometry).shape(shape, look)`, as above; on a tube use `band()` along its path. Then look at 35°: a patch that floats shows there first.
- Where the engine already shades a side, a `dim` next to it shows as a second shadow when the thing turns. Leave it out.
- `lit`, `dim` and `tint` must be made from the look they lie **on**. From any other look they get a black line around them.
- Two or three signs of how it is made, no more: a hinge, a screw, `stitches`, page edges, a seam, a rim. Remove one if it looks busy at 200 pixels.
- Two things that must be told apart (a pipe and its water) need different colours for **every** colour option. Look at each once.
- No letters, digits or logos, and nothing that could be read as one when it is turned.

## 6. Touching points

`marker(parent, [x, y, z], [degrees around x, degrees around y])` points out of the surface along +Z: `[0, 0]` front, `[0, 90]` right side, `[0, -90]` left, `[-90, 0]` top, `[90, 0]` underside. Add `area: [half width, half height]` when anywhere on a patch will do. Put markers on the part that moves, so the hand goes with it. An unturned grip in the middle of a handle, or low on the rim of a disc, suits both hands: the fist closes round it and the rest stands above. Always look at it in his hand before you call it done. A prop held in **both** hands gets an option such as `held` and a `follow({ L, R })`, see `src/props/book.ts`.

## 7. Look at it

```sh
npm run props -- bell 'bell{"swing":1}' --angles 0,35,90 --cell 900      # finish
npm run props -- bell --angles 0,35,90 --cell 200                         # still clear when small? every colour?
npm run render -- scenes/my-scene.json                                    # in his hand
```

Look at the big picture, fix the **worst** thing, look again. Expect three rounds.

## Checklist

- [ ] Recognised at 200 pixels from the front, three-quarter and side.
- [ ] The outline is black and unbroken; no line doubles, no corners on round parts.
- [ ] One light shape, at most one shadow shape, no black line around either.
- [ ] Two or three small signs of how it is made.
- [ ] Beside the mug and the laptop at the same scale, line widths and size look right.
- [ ] Every touching point is on the surface, and Dev reaches it in a scene without a warning.
- [ ] Every `moving` option looks right at both ends and in the middle.
- [ ] One line each in `VARIANTS` and `MOVING` in `tests/props2.test.ts`; `npx tsc --noEmit` and `npx vitest run tests/props2.test.ts` pass.
- [ ] One row in the table of props in `docs/LIBRARY.md`, with size, options and the poses it needs.
