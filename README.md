# Mascot engine

Draws cartoon mascot scenes from a JSON file to a PNG, entirely with code. No image model, and a graphics card is optional.

- `docs/DESIGN.md`: goal and decisions
- `docs/LOOK.md`: how lines and shadows work, and how to get clean ones
- `docs/LIBRARY.md`: which poses, props and places to build
- `src/characters/placeholder`: a plain dummy that uses every part of the engine. Read it before building a mascot.

## Start

Needs Node 22.18 or newer.

```sh
npm ci
npx playwright-core install chromium-headless-shell   # only if this browser is not installed yet
npm test
npm run typecheck
npm run dev                                           # viewer with a time slider
```

## Commands

```sh
npm run render -- scenes/stand.json
npm run turnaround -- placeholder
npm run sheet -- scenes/*.json
npm run props -- mug desk --angles 0,35,90
npm run compare -- scenes/stand.json refs/dev/front-hero.png --fit
```

| Command | What it makes |
|---|---|
| `render <scene>` | One scene, one PNG |
| `turnaround <mascot>` | Front, three-quarter, side and back. `--pose`, `--face`, `--angles front,45,70/55` (body 70°, head 55°) |
| `sheet <scenes...>` | Many scenes, labelled. Or `sheet --mascot placeholder --poses all`, `--faces all`, `--hands all` |
| `props [ids...]` | Props by themselves, all of them if none is named. `--angles 0,35,90`, `--with '{"color":"coral"}'`, or options per prop: `'controlBox{"control":"dial"}'` |
| `compare <scene> <image>` | Render, reference and a 50% overlay at the same height. `--fit` crops both to the figure first |

Useful with all of them:

| Option | Use |
|---|---|
| `-o file.png` | Where to write. Default: `out/`, which git ignores |
| `--cpu` | Draw in software. The default is `--gpu`; it stops with an error if there is none |
| `--crop x,y,w,h --zoom 4` | Look closely at joins and line ends |
| `--set key=value` | Change the scene without editing it: `--set camera.angle=side --set pose=walk --set t=0.25` |
| `--quality draft` | Almost three times faster in software. `fine` gives the smoothest lines |

Each run prints the time for building the scene, drawing it, and the whole command.

## Scene file

Only `mascot` is required. Mistakes are listed with their place, and an unknown name lists the names that exist.

```json
{
  "mascot": "placeholder",
  "pose": { "name": "hold", "joints": { "spine": [12, 0, 0], "head": [0, 20, 0] } },
  "face": { "name": "smile", "gaze": [0.003, 0] },
  "hands": { "L": "open" },
  "props": [{ "id": "mug", "hand": "R" }, { "id": "desk", "position": [0, 0, 0.55] }],
  "reach": { "handL": [0.21, 0.79, 0.33] },
  "backdrop": "room",
  "camera": { "angle": "three-quarter", "framing": "all" },
  "size": [1080, 1080],
  "t": 0
}
```

| Field | Meaning |
|---|---|
| `pose`, `face` | A name, or an object with `name` and the parts to change |
| `hands` | `relaxed`, `fist`, `point`, `open`, `grip`, `thumbsUp`. Default: what the pose says |
| `props` | Give `hand` to hold it, or `position` in metres. `rotation` in degrees, `scale`. More below |
| `reach` | Moves `handL`, `handR`, `footL` or `footR` to a point in metres by bending the limb. The pose decides which way the elbow points |
| `camera.angle` | `front`, `three-quarter`, `side`, `profile`, `back`, `three-quarter-back`, the first three also with `-right`, `profile-right`, or degrees towards the mascot's left |
| `camera.framing` | `full`, `waist`, `closeup`, `handL`, `handR`, or `all` to include props |
| `camera` also | `pitch` (12), `zoom` (1), `shift` ([0, 0], share of the picture), `lens` (18°, stay below 25°) |
| `headTurn` | Extra degrees of head turn. `side` sets 15 by itself: body at 70°, head at 55°, because a true profile hides the face |
| `position`, `turn` | Where the mascot stands, and degrees turned to their left |
| `backdrop` | A name, or `{ "id", "options", "seed" }` |
| `seed` | Whole number that decides everything left to chance: notes, charts, skyline. Default 1. A prop or backdrop may have its own |
| `background`, `size`, `lines` | Colour, pixels, and a factor for all line widths |
| `t` | Time in seconds. The same scene and `t` always give the same picture |

`src/engine/scene.ts` has every field with its limits.

### Props that stand, touch and vary

```json
"props": [
  { "id": "desk", "position": [0.05, 0, 0.86], "options": { "wood": "walnut", "width": 1.4 } },
  { "id": "mug", "on": "desk", "position": [-0.44, 0, -0.12] },
  { "id": "monitor", "on": "desk", "rotation": [0, 236, 0], "meet": { "to": "fingerL", "spot": [-0.75, 0] }, "options": { "design": "line" } }
]
```

| Field | Meaning |
|---|---|
| `on` | Stands on an earlier prop that has a flat top. `position` then counts from the middle of that top |
| `meet` | Brings the prop to the mascot, so that its contact point meets `handL`, `handR`, `fingerL`, `fingerR` or `seat` |
| `meet.at` | Which contact point, such as `keys` or `lever`. Default: the prop's first |
| `meet.spot` | Where on a larger area, `[right, up]`, each from -1 to 1. Default: the middle |
| `options` | What this prop lets you choose. A wrong option lists the right ones |

- A prop that meets a hand slides along the ground, or along the prop it stands on, and never leaves it. The hand then moves the rest of the way. A warning says so when the arm is too short.
- `rotation` is kept while a prop is brought to the hand, so turn it first.
- `npm run props -- <id>` shows what a prop looks like from several sides. Its options are at the top of its file.

**Places.** `office` and `homeDesk` both take `light` (`day`, `evening`) and `foreground` (`left`, `right`, `none`). `office` also takes `middle` and `clock`; `homeDesk` takes `wall`, `window`, `sillPlant`, `cupboard` and `shelf`. They arrange themselves around the mascot's head for every camera.

**Screens, boards and notes** show a drawing from `src/drawings`: `line`, `falling`, `bars`, `nodes`, `flow`, `notes`, `terminal` or `off`. The same design and seed always give the same picture.

The `scenes/lib-*.json` files are finished examples.

## Joint angles

Metres, Y up, the mascot faces +Z, and +X is the mascot's own **left**. Each joint is `[x, y, z]` in degrees, three.js Euler order `XYZ`, in its parent's frame. At rest all joint frames are parallel to the world and the arms hang straight down.

| Movement | Angle |
|---|---|
| Arm or leg swings forward | shoulder, hip: x negative |
| Elbow bends | x negative |
| Knee bends | x positive |
| Body or head leans forward | x positive |
| Turn to the mascot's left | y positive |
| Left arm or leg moves outward | z positive (right side: negative) |

To mirror a pose, swap L and R and change the sign of y and z; `mirrorPose()` does it. `handTwist` turns a hand about its own length: at 0 the thumb points forward and the palm faces the thigh. `forearmStretch` (1 to 1.2) makes a forearm longer.

`dev-spec.json` uses the same convention, so `readPoses(spec.poses)` returns poses that work as they are.

## Adding things

Add a file and it is found; there is no list to edit. The file default-exports one definition, or an array of them. Two files with the same id are an error.

Import from `engine/kit.ts` and `shapes/index.ts` only. Props and backdrops may also use `drawings/index.ts`, and a backdrop may use props.

### A pose: `src/poses/<any>.ts`

```ts
import { definePose } from '../engine/kit.ts';

export default definePose('wave', (t) => ({
  joints: { shoulderR: [0, 0, -120], elbowR: [-20, 0, -20 - 25 * Math.sin(t * 6)] },
  hands: { R: 'open' },
}));
```

A pose that does not move is just the object, without `(t) =>`. Faces work the same way in `src/faces` with `defineFace`; all face sizes are shares of the mascot's height.

The engine sets the lowest point of the body on the floor. For sitting or jumping, use `ground: false` and `offset: [x, y, z]`.

### A prop: `src/props/<id>.ts`

```ts
import * as THREE from 'three';
import { defineProp, surface } from '../engine/kit.ts';
import { lathe } from '../shapes/index.ts';

export default defineProp({
  id: 'torch',
  create() {
    const root = new THREE.Group();
    root.add(new THREE.Mesh(
      lathe([[0, 0], [0.016, 0], [0.016, 0.13], [0.028, 0.17], [0.028, 0.19], [0, 0.19]]),
      surface({ color: '#d8433b', shade: '#a32f2a' }),
    ));
    const grip = new THREE.Object3D(); // where the fist closes
    grip.position.y = 0.06;
    root.add(grip);
    return { root, grip };
  },
});
```

A prop may also have options, places to touch, and a top:

```ts
export default defineProp({
  id: 'sign',
  options: z.strictObject({ color: z.enum(['red', 'blue']).default('red') }),
  create({ color }, seed) {
    // ...
    return { root, contacts: { face: { at, area: [0.2, 0.1] } }, top: 0.5 };
  },
});
```

- `contacts`: `at` is an object inside `root`. Its +Z points out of the surface, +Y up along it. `area` is half the width and height that may be touched.
- `top`: height at which other props can stand on it.
- `follow(hands)`: for things that bend, such as a cable. Called after posing.
- `seed`: use `new Chance(seed)` for anything random, never `Math.random()`.
- The prop's front faces +Z and its lowest point is at y = 0.

In the hand, the grip's +Y points to the thumb side and +Z to the finger side. Turn the grip, not the prop, until it sits well.

### A backdrop: `src/backdrops/<id>.ts`

```ts
import * as THREE from 'three';
import { defineBackdrop, surface } from '../engine/kit.ts';

export default defineBackdrop({
  id: 'stage',
  background: '#f3e3c8',
  groundShadow: '#c9b592',
  create() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 10).rotateX(-Math.PI / 2).translate(0, 0, 2.5),
      surface({ color: '#e0cba6', shadowAt: -1, outline: 'none' }),
    );
    return floor;
  },
});
```

The floor is at y = 0 and the backdrop turns with the camera, so it is behind the mascot from every side.

A backdrop may have `options` like a prop. `create(options, { seed, view })` also gets `view.head(z)`, the circle hidden by the head at that depth, and `view.frame(z)`, the edges of the picture. Use them to keep strong lines away from the head. `quiet()` in `src/backdrops/parts/set.ts` tones a normal prop down for the background.

### A mascot: `src/characters/<id>/index.ts`

```ts
import * as THREE from 'three';
import { applyPose, createRig, defineCharacter, surface, type Side } from '../../engine/kit.ts';
import { Limb, SurfaceProjector, egg, ellipse, solid } from '../../shapes/index.ts';

function create() {
  const { root, joints } = createRig({
    hips: [0, 0.5, 0], spine: [0, 0.6, 0], chest: [0, 0.75, 0], neck: [0, 0.95, 0], head: [0, 1, 0],
    shoulder: [0.16, 0.9, 0], upperArm: 0.2, forearm: 0.18, hip: [0.08, 0.46, 0], thigh: 0.2, shin: 0.2,
  });
  const blue = surface({ color: '#5aa9e6', shade: '#3a7fb8' });

  // Limbs are tubes along a chain of joints. They bend with it.
  const limbs = [new Limb({
    joints: [joints.hips, joints.spine, joints.chest, joints.neck], surface: blue,
    rings: [{ at: 0, r: 0.15 }, { at: 0.3, r: 0.14 }, { at: 0.42, r: 0.08 }],
  })];
  const grips = { L: new THREE.Group(), R: new THREE.Group() };
  for (const side of ['L', 'R'] as Side[]) {
    limbs.push(
      new Limb({ joints: [joints[`shoulder${side}`], joints[`elbow${side}`], joints[`wrist${side}`]], surface: blue, rings: [{ at: 0, r: 0.05 }, { at: 0.42, r: 0.045 }] }),
      new Limb({ joints: [joints[`hip${side}`], joints[`knee${side}`], joints[`ankle${side}`]], surface: blue, rings: [{ at: 0, r: 0.07 }, { at: 0.4, r: 0.06 }] }),
    );
    grips[side].position.y = -0.05;
    grips[side].rotation.x = Math.PI / 2; // +Y to the thumb, +Z along the fingers
    joints[`wrist${side}`].add(grips[side]);
  }

  // Solids are smooth shapes blended from simple ones. Flat drawings are laid on them.
  const shape = solid(egg([0, 0.15, 0], [0.2, 0.18, 0.18]), { min: [-0.25, -0.1, -0.25], max: [0.25, 0.4, 0.25], cell: 0.008 });
  joints.head.add(new THREE.Mesh(shape, blue));
  const onFace = new SurfaceProjector(shape, { kind: 'round', origin: [0, 0.16, 0], radius: 0.18 });
  const eyes = [-0.07, 0.07].map((x) => onFace.shape(ellipse(0.02, 0.03), surface({ color: '#1c1c22', region: 'eye', layer: 1, shadowAt: -1 }), { at: [x, 0] }));
  joints.head.add(...eyes);

  return {
    id: 'blob', root, joints, grips,
    setPose(pose: Parameters<typeof applyPose>[1]) { applyPose(joints, pose); limbs.forEach((l) => l.update()); },
    setFace() { /* redraw brows, eyes and mouth from the FaceState */ },
    setHand() { /* swap the hand mesh */ },
  };
}

export default defineCharacter({ id: 'blob', create });
```

- `defineCharacter` also takes `poses` and `faces`: records of those that suit only this mascot. They win over shared ones with the same name, so two people can each have their own `stand`.
- `setView(view)` is optional. It is called after posing with the camera's direction as seen by body and head, so a mascot can move the nose line to the far side. It must depend on `view` only.
- `setPose` must set every joint, not only those in the pose. `applyPose` does this.
- To show the difference between two versions of one mascot, give them two folders and two ids.

## Shape helpers

| Helper | For |
|---|---|
| `Limb` | Arms, legs, sleeves, torso: a tube with `rings`, flat or round ends, `wrinkle`, `ring()` for stitching, `attach()` for drawings that bend with it |
| `solid(field)` | Heads, hands, shoes. Fields: `ball`, `egg`, `stick`, `chain`, `block`, joined with `blend`, `cut`, `overlap`, `place`, `bothSides`. Give a list of fields for separate fingers |
| `SurfaceProjector` | `shape()` lays a flat shape on a surface, `stroke()` a pen line, both crisp from every side |
| `lathe`, `tube`, `extrude`, `roundedBox` | Cups, cables, signs, boxes. `creases()` adds the edge lines of a box |
| `smoothShape`, `ellipse` | Outlines for `shape()` and `extrude()` |
| `mirrored`, `mirroredPart` | The other side of a geometry, or of a whole part |
| `lineScale`, `paintShadow`, `shadowPatch` | Thinner or thicker lines, and areas that are always in shadow. See `docs/LOOK.md` |
