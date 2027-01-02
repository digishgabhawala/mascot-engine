# Mascot engine

Draws cartoon mascot scenes from a JSON file, entirely with code: a picture, a set of slides, or a short loop. No image model, and a graphics card is optional.

- `docs/overview.html`: start here. How it all works, with pictures, diagrams and example files. Open it in a browser
- `asset.schema.json`: the contract of an asset file, with every word explained, for editors, programs and text models
- `docs/DESIGN.md`: goal and decisions
- `docs/LOOK.md`: how lines and shadows work, and how to get clean ones
- `docs/LIBRARY.md`: which poses, props and places to build
- `docs/SCENE-MENU.md`: everything a scene file may use, on one page
- `docs/PLANS.md`: a picture from a plan in words, for a text model or for you
- `docs/SPEED.md`: how long a picture or a loop takes, with and without a graphics card, and which browsers can save what
- `src/characters/people`: what Dev, Kabir, Meera, Rao and Tara share. Each of them is one sheet of data on it
- `src/characters/placeholder`: a plain dummy that uses every part of the engine. Read it before building a mascot.

## Start

Needs Node 22.18 or newer.

```sh
npm ci
npx playwright-core install chromium-headless-shell   # only if this browser is not installed yet
npm test
npm run typecheck
npm run dev                                           # viewer: time slider, Play, and Save as PNG, MP4 or PDF
npm run build                                         # the same page as plain files in dist/, for any web server
```

## Commands

```sh
npm run render -- scenes/stand.json
npm run turnaround -- placeholder
npm run sheet -- scenes/*.json
npm run props -- mug desk --angles 0,35,90
npm run compare -- scenes/stand.json refs/dev/front-hero.png --fit
npm run loop -- scenes/loop-coffee.json --gif --strip
npm run slides -- scenes/slides/tangle-to-launch.json
```

| Command | What it makes |
|---|---|
| `render <scene>` | One scene, one PNG |
| `turnaround <mascot>` | Front, three-quarter, side and back. `--pose`, `--face`, `--angles front,45,70/55` (body 70°, head 55°) |
| `sheet <scenes...>` | Many scenes, labelled. Or `sheet --mascot placeholder --poses all`, `--faces all`, `--hands all` |
| `props [ids...]` | Props by themselves, all of them if none is named. `--angles 0,35,90`, `--with '{"color":"coral"}'`, or options per prop: `'controlBox{"control":"dial"}'` |
| `compare <scene> <image>` | Render, reference and a 50% overlay at the same height. `--fit` crops both to the figure first |
| `loop <scene>` | A moving scene as MP4: 1080 x 1080, H.264, 24 pictures a second. `--gif` adds a GIF, `--strip` a strip. `--twos` draws 12 pictures a second and shows each twice, as many cartoons do, in half the time. Needs ffmpeg; name another one in `FFMPEG` |
| `strip <scene>` | Pictures of a moving scene side by side: `--every 3`, `--from 1 --to 2`. `--paths` lays them over each other and plots how fast head and hands move |
| `slides <list>` | Numbered PNGs and one PDF, 1080 x 1350 |
| `check <scenes...>` | What is wrong with scenes, measured from their geometry: no picture, no browser, under two seconds for a still scene and about four for a moving one. `--json` for programs. Ends with 1 if there are errors |
| `asset check [files...]` | The same for assets: mistakes in the file, floating, sunk or hidden parts, size, grip, contacts and the ways to use it, with every option. Without files, the whole library |
| `asset show <file>` | An asset from three sides, small, and with Dev. `--with '{"color":"blue"}'`, `--ways` for every way on its card |
| `asset import <file.glb>` | A free 3D model becomes an asset: its shape in `assets/meshes`, and a first recipe. `--id <name> --height <metres> --source "<name, licence, address>"`. See [`docs/ASSETS-MORE.md`](docs/ASSETS-MORE.md) |
| `asset sketch <files...>` | A thing described in a few parts, as a small text model can, becomes a recipe with places, grip and ways. `--guide` and `--schema` are what the model needs, `--json` is for programs. No model is asked |
| `draw "<words>" --model <name>` | A picture from words. An Ollama model picks the approved scene that says the same, using the one-line descriptions in `scenes/cards.json`, and changes only its backdrop, face and colours; `check` must pass, else the approved scene is used as it is. Prints the choice and what the library lacks as JSON. A new `lib-*` scene needs a card |
| `find "<words>"` | The assets that suit some words, each in one line with its ways, places and choices, and all poses, faces and places. `--schema` gives the JSON schema of a plan with these assets. No model is asked |
| `plan <plans...>` | A whole scene file from a plan in words, which says what is in the picture and has no numbers: [`docs/PLANS.md`](docs/PLANS.md). `check` must pass; if it cannot, it says in words what to change. `who` says who is in it, Dev if it is left out. The same plan and `--seed` always give the same scene. 40 plans are in `scenes/plans` |
| `menu` | One page with everything a scene may use, and five examples, for a text model. Made from the code; `-o docs/SCENE-MENU.md` brings the saved copy up to date |
| `moves` | The menu of named moves, as JSON |

Useful with all of them:

| Option | Use |
|---|---|
| `-o file.png` | Where to write. Default: `out/`, which git ignores |
| `--cpu` | Draw in software. The default is `--gpu`; it stops with an error if there is none |
| `--crop x,y,w,h --zoom 4` | Look closely at joins and line ends |
| `--set key=value` | Change the scene without editing it: `--set camera.angle=side --set pose=walk --set t=0.25` |
| `--quality draft` | Draws in less than half the time without a graphics card. `fine` gives the smoothest lines. Loops use `film`, which looks like `normal` and takes half the time |

Each run prints the time for building the scene, drawing it, and the whole command.

## Checks

`check` looks at the file, at hands and what they should reach, joints, what things stand on, things that run through each other, and what the camera sees. A moving scene is checked at ten moments and at the end of every change. An **error** is clearly broken, a **warning** is worth a look:

```
scenes/new.json: 1 error
  error    overlap: the mug runs 4 cm into the laptop
           try: set props[3].position to [0.24, 0, -0.1]
```

The rules are in `src/check`, one file for each kind. `tests/broken` holds scenes with one fault each, `index.json` there says which. The approved `lib-*` and `loop-*` scenes must stay free of errors; if one is not, look at the check first.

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
| `hands` | `relaxed`, `fist`, `point`, `open`, `grip`, `cup`, `pen` (three fingertips round something thin), `thumbsUp`. Default: what the pose says |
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
| `motion` | Makes the scene move. See Movement |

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
- Some props are held in both hands: `book` and `net` with `held: true`, `balls` with `state: "juggled"`. Leave out `hand` and `position`; they go where his fists are.
- `npm run props -- <id>` shows what a prop looks like from several sides. Its options are in `assets/<id>.json`.

**Places.** `office`, `homeDesk`, `meetingRoom` and `studio` all take `light` (`day`, `evening`) and `foreground` (`left`, `right`, `none`). `office` also takes `middle` and `clock`; `homeDesk` takes `wall`, `window`, `sillPlant`, `cupboard` and `shelf`; `meetingRoom` takes `wall`, `screen`, `table` and `lamps`. `studio` has no room, only colour shapes: `mood` (`sand`, `coral`, `sky`, `lilac`, `butter`, `mist`) and `shape` (`sun`, `arch`, `hills`, `sweep`, `pebble`). They arrange themselves around the mascot's head for every camera.

**Screens, boards and notes** show a drawing from `src/drawings`: `line`, `falling`, `bars`, `nodes`, `flow`, `notes`, `terminal` or `off`, and on a `laptop` or `monitor` also `error`. The same design and seed always give the same picture.

The `scenes/lib-*.json` files are finished examples, `scenes/loop-*.json` the moving ones.

## Movement

A scene without `motion` is a still picture. With it, the still scene is where everything starts and returns to:

```json
"motion": {
  "duration": 4,
  "moves": ["tap"],
  "props": { "monitor": { "drawn": [{ "at": 1.9, "to": 0, "ease": "cut" }, { "at": 1.95, "to": 1, "take": 1.2 }] } }
}
```

`"motion": {}` is enough for a loop that looks alive: breathing, blinking, small shifts of weight, head and eyes.

| Field | Meaning |
|---|---|
| `duration` | Seconds. Default 4 |
| `loop` | `true` (default): the end leads into the start without a jump |
| `life` | How lively he is when nothing else happens, 0 to 1. Default 0.6 |
| `moves` | Names from the menu below, or `{ "do": "wave", "at": 0.5, "times": 2, "take": 3, "strength": 0.8, "hand": "L" }`. Without `at` they follow one another, evenly spread |
| `pose`, `face`, `gaze`, `hands.L`, `hands.R` | Tracks, with the same values as in the still scene |
| `joints.<joint>` | Track of degrees **added** to the pose |
| `props.<id>.<option>` | Track of an option of that prop. A second mug is called `mug 2` |
| `camera` | Tracks for `angle`, `pitch`, `zoom` and `shift` |

A **track** is a list of changes: `{ "at": 1.5, "to": ..., "take": 0.5, "ease": "soft" }`. The change begins at `at`, takes `take` seconds, then holds until the next one. In a loop the last value carries over into the start, so end with the value you began with, or let the first change bring it back. `ease` is `soft` (default), `quick` (draws back, shoots past, settles), `spring`, `even` or `cut` (at once).

| Move | For | Needs |
|---|---|---|
| `idle` | shifts his weight, looks aside and comes back | |
| `wave` | hello, goodbye | a free hand |
| `nod` | yes, agreed | |
| `tap` | taps what he points at; a ripple shows on a screen | a hand that touches |
| `typing` | types in bursts | hands that touch, by `reach` or `meet` |
| `sip` | drinks, enjoys it | a cup in the hand |
| `untangle` | tugs at a cable | `holdCable` and the `cable` prop |
| `lever` | pulls a lever over and brings it back; the needle follows | a hand on the `lever` of a `controlBox` |
| `cheer` | crouches, throws the arms up, bounces | free hands |
| `walkOnSpot` | walks with long strides and stays in the place, as if the floor ran under him; pose `stroll` suits it | free hands |
| `juggle` | keeps the `balls` going: hands sink to catch and lift to throw, eyes and head follow | pose `juggle` and the `balls` prop, `juggled` |

| Prop | Options that can move |
|---|---|
| `monitor`, `laptop`, `whiteboard`, `phone` | `drawn` 0 to 1: the picture draws itself, in a chat bubble by bubble. All but `laptop` also `pulse` |
| `laptop` | `open` |
| `controlBox` | `value`, `needle` |
| `cable` | `pull` |
| `mug` | `heat`: how much steam rises. Steam moves by itself |
| `confetti` | falls by itself |
| `book` | `turn` 0 to 1: a page. `drawn`: the sketch in a `notebook` |
| `scales` | `tip` -1 to 1: which side is heavier |
| `dominoes` | `fall` 0 to 1; `raised`: how many stand again |
| `gear` | `turn` in rounds. A whole round loops, also for a train |
| `blocks` | `sway` -1 to 1; `lift`: the top block, in metres |
| `net` | `fall` in rounds, `swing` -1 to 1 |
| `balls` | juggled, they go round with the move `juggle`; without it, over still hands. `slip` 0 to 1: one goes wrong |
| `compass` | `needle` in degrees |
| `pipe` | `leak`, `patch` 0 to 1; `flow` and `valve` in rounds |
| `cctv` | `pan` and `tilt` in degrees; `on`: its red lamp |
| `toolbox`, `padlock`, `door` | `open` from 0 to 1 |
| `bucket` | `water` from 0 to 1 |
| `hourglass` | `run` from 0 to 1: the sand that is below |
| `sheet` | `done` from 0 to 1: one tick after another |
| `umbrella` | `open` from 0 (rolled up) to 1 |

Feet stay on the floor and hands stay on what they touch: they are fixed to that spot after everything else has moved, and only a move may lift them.

A mascot's drawing depends on the side it is seen from. While a scene moves, that side stays the one of the still picture, so lines do not jump when the head moves a little. Only a camera `angle` or `pitch` track changes it.

## Slides

```json
{
  "shared": { "mascot": "dev", "backdrop": { "id": "homeDesk", "options": { "wall": "cream" } }, "camera": { "framing": "waist", "zoom": 0.7 } },
  "slides": [{ "pose": "hold", "props": [{ "id": "mug", "hand": "R" }] }, { "pose": "holdCable", "camera": { "angle": 60 } }]
}
```

Each slide is a scene. It adds to `shared` or changes single fields of it. Keep place, wall colour, zoom and one or two prop colours the same, and leave the same area free for a title.

## Files made in the browser

The viewer's Save buttons and any app that contains the engine use one function. It draws on the user's own computer, in a worker, so nothing is uploaded and the page does not freeze.

```ts
import { makeFile } from './src/page/save.ts';

const control = new AbortController();
const file = await makeFile('mp4', scene, {
  onProgress: (share) => { bar.value = share; }, // 0 to 1
  signal: control.signal,                        // control.abort() cancels at once
});
video.src = URL.createObjectURL(file);           // a Blob
```

| Kind | Takes | Gives |
|---|---|---|
| `png` | a scene | the picture at its time `t` |
| `mp4` | a scene with `motion` | H.264, 24 pictures a second. More options: `twos`, `fps`, `size` |
| `pdf` | a slide list, or one scene | one page for each slide, without loss |

- `quality` works as on the command line.
- The promise is rejected with a message you can show: a mistake in the scene, or a browser without H.264. After `abort()` it is an `AbortError`.
- Needs a bundler that understands `new Worker(new URL('./worker.ts', import.meta.url))`, such as Vite.
- MP4 needs a page that comes over https or from `localhost`; browsers offer their video encoder nowhere else.
- `docs/SPEED.md` lists the browsers that were tried.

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

Import from `engine/kit.ts` and `shapes/index.ts` only. Behaviours and backdrops may also use `drawings/index.ts`, and a backdrop may use props: `asset('mug')`.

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

### A prop: `assets/<id>.json`

A prop is a recipe in JSON, without code: what it is, its options and a list of simple parts. [`docs/ASSETS.md`](docs/ASSETS.md) explains it with two complete examples.

```sh
npm run asset -- check assets/torch.json     # mistakes, floating or hidden parts, size, grip, contacts and the ways to use it
npm run asset -- show assets/torch.json      # three sides, small, and with Dev
```

What shapes cannot say, such as steam or a cable between two fists, is a behaviour: a small program in `src/assets/behaviours` that a recipe asks for by name.

```ts
export default behaviour({
  says: 'Steam over something hot.',                         // for people who write recipes
  settings: z.strictObject({ from: z.number(), heat: z.number().default(1) }),
  create({ from, heat }, { seed, look, part }) {             // `look` and `part` find looks and named groups of the recipe
    // ...
    return { root, change, live };
  },
});
```

- `change(settings)` shows other settings. It must set, not add, so that any moment can be drawn by itself.
- `follow(hands)`: for things that bend, such as a cable. Called after posing.
- `live(clock)`: for what moves by itself. `clock.rounds(3)` counts rounds of about 3 seconds that fit the loop exactly.
- `parts`: groups it makes, for a grip or contacts to be `in`. `solid`: a shape that later parts may lie `on`.
- Use `new Chance(seed)` for anything random, never `Math.random()`.

### A move: `src/moves/<name>.ts`

```ts
import { curve, defineMove } from '../engine/kit.ts';

export default defineMove({
  id: 'shrug', says: 'lifts both shoulders; for who knows, no idea', times: 1,
  length: () => 1.4,
  create({ strength: k, face }) {
    const up = curve([[0, 0], [0.12, -0.15], [0.45, 1], [0.8, 1], [1.4, 0]]), doubt = face('sceptical', 'skeptical');
    return (s) => ({
      joints: { shoulderL: [0, 0, 8 * k * up(s)], shoulderR: [0, 0, -8 * k * up(s)], head: [0, 0, 6 * k * up(s - 0.08)] },
      stretch: { neck: 1 - 0.05 * k * up(s) },
      ...(doubt ? { face: { to: doubt, share: Math.max(0, up(s)) } } : {}),
    });
  },
});
```

It returns what it **adds** at second `s`; `src/engine/moment.ts` lists everything it can add. It must begin and end with nothing added, and at rest: `curve()` rests at its first and last point and never passes a point. Draw back a little first, go past the goal, and let head and hands come 0.05 to 0.1 s after the body. Use `by` and `turn` in `limbs` to lift a hand or foot from its place; everything else leaves it there.

Judge it with `npm run strip`: every second picture for shape, `--paths` for arcs and speed. Then add a small scene for it to `tests/moving.ts`; that checks the seam, the contacts and jumps.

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

### A person: `src/characters/<id>/sheet.ts`

Five people share one skeleton, hands, poses, faces and way of drawing, in `src/characters/people`. What differs is a `Sheet`: data only, about 130 lines. Every field is explained in `people/sheet.ts`.

| Id | Who | Height |
|---|---|---|
| `dev` | Developer: glasses, green T-shirt | 1 |
| `kabir` | Operations engineer, about 30: beard, maroon hoodie | 1 |
| `meera` | Founder, mid 30s: long hair, mustard kurta | 0.97 |
| `rao` | Customer, a shop owner of about 60: grey moustache, knitted vest | 1.04 |
| `tara` | Designer, mid 20s: bob, red glasses, denim jacket | 0.93 |

```ts
import { definePerson } from '../people/person.ts';
import { MEERA } from './sheet.ts';

export default definePerson(MEERA);
```

| Field | Says |
|---|---|
| `about`, `height` | Who it is in a few words, for the scene menu and the plan guide. Height as a share of Dev's: one scale for the whole body |
| `skin`, `head`, `face` | Slices of the skull from chin to crown, nose, ears, eyes, brows, mouth, lips, and `lines` for an older face. Judge these first, with the hair hidden: a new person is known by them |
| `hair` | The cap close to the head and its edge, then any of: `locks` and `tufts` (Dev), `curls` (Kabir), `fall` for hair that hangs (Meera, and Tara's bob), `bald` for a bare crown (Rao) |
| `glasses`, `beard`, `moustache` | Leave them out if there are none. `tone` gives glasses a coloured frame |
| `top` | Slices of the trunk, which also give the build; sleeves, collar, folds and seams. If it has them: `hood`, `pocket` across the belly, `skirt` below the hips, `vee` neck, `leaves` of a folded collar, `stripes` |
| `over` | A second top worn over the first, a little wider all round: a jacket that hangs `open`, a vest without sleeves |
| `trousers`, `shoes` | Legs, seat and turn-up; one of three kinds of shoe |
| `poses`, `faces` | Their own `stand` and `smile`; the rest is shared |

- Start from the sheet of the nearest person, not from nothing. All numbers in it are shares of the same height; only `height` makes somebody small or tall, so write a sheet as if they were as tall as Dev.
- Poses, grips and furniture are tuned to Dev. For somebody smaller or taller the engine puts hips on the chair, feet on the floor, and hands where they meet the prop. That was tried from 0.93 to 1.04.
- `fall` and `skirt` are worked out from the pose alone: they hang the way the earth pulls them and are kept off neck, shoulders, trunk and thighs, so they need nothing for a new pose.
- `npm test` runs over everybody with a sheet, and checks the approved scenes with each of them. Look too: `npm run turnaround -- <id>`, then `npm run sheet -- scenes/lib-*.json --set mascot=<id>`.

### A mascot of another kind: `src/characters/<id>/index.ts`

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
- `lips: [x, y, z]` in the space of the head is optional: where a cup meets the mouth. Without it the engine finds the front of the face above the chin.
- `setPose` must set every joint, not only those in the pose. `applyPose` does this.
- `followJoints()` is optional, for joints that also move: a person's shoulder rises with the arm. The engine calls it while it bends an arm towards something, so that the hand still arrives exactly.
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
