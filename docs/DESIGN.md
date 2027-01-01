# Mascot engine: design

## Goal
Draw brand mascots entirely with code: first still images, then slides, then short loops.
No image model is used when a picture is made, and a GPU is optional.
The first mascot is Dev. He must be recognisable and charming, not pixel-identical to the old renders.

## Decisions
1. **Three.js + TypeScript.** One 3D mascot gives every angle, and depth sorts out hands and props.
2. **Cartoon look.** Flat colour, one hard shadow step, thick black outlines, no realistic lighting.
3. **A picture is one moment of a scene.** Drawing is a pure function of `(scene, time)`. No `Date.now()`, no unseeded random.
4. **Scenes are data.** A JSON file names the mascot, pose, face, props, backdrop and camera. A text model can fill it in from a menu.
5. **Slow work happens once.** Building a mascot, pose or prop takes many render-look-fix rounds. Making a post takes none.
6. **Runs in a browser.** The engine has no Node dependency, so the user's own browser can draw. Headless Chromium is only one way to run it.
7. **Movement is added to the still scene.** Life, moves and tracks each say what they add at time `t`. Hands and feet are then put back on what they touch. So every still scene can move, and no frame depends on the one before.
8. **No outside art.** Models are built by our own code: no downloaded meshes, textures or logos.

## Conventions
- Metres, Y up, the mascot faces +Z, feet at y = 0. Dev is 1.75 m tall.
- `left` and `right` are the mascot's own. Joint rotations are in degrees, in pose files.
- Rest pose: standing, arms relaxed at the sides.
- Joints: `hips, spine, chest, neck, head, shoulderL/R, elbowL/R, wristL/R, hipL/R, kneeL/R, ankleL/R`.

## Main parts
| Part | Job |
|---|---|
| `src/engine` | Toon material, outlines, cameras, scene building, drawing at time `t` |
| `src/characters/<id>` | One mascot: shapes, palette, joints, faces, hand shapes, grip points |
| `src/poses` | Named poses as joint angles, blendable for animation |
| `src/moves` | Named moves: what is added to the pose, second by second |
| `assets/*.json` | Props as recipes: card with the ways to use it, options and parts. See [`ASSETS.md`](ASSETS.md) |
| `assets/meshes/*.json` | Shapes of free 3D models, written by `asset import`; the card of the asset names maker and licence |
| `src/sketch` | Turns a description in a few parts, as a small text model writes it, into a recipe |
| `src/assets` | Reads, checks and builds recipes; behaviours for what shapes cannot say |
| `src/backdrops` | Places |
| `scenes/*.json` | Example and test scenes |
| `tools/` | Command line: scene to PNG, MP4, GIF or slides, contact sheets and strips, comparison with a reference |

## Contract every mascot meets
```ts
interface Character {
  id: string;
  root: THREE.Object3D;
  joints: Record<JointName, THREE.Object3D>;
  setPose(pose: Pose): void;
  setFace(face: FaceState): void;               // brows, eyes, gaze, lids, mouth
  setHand(side: 'L' | 'R', shape: HandShape): void; // relaxed, fist, point, open, cup, grip, pen, thumbsUp
  grips: { L: THREE.Object3D; R: THREE.Object3D };  // where a held prop attaches
}
```

## Proof poses
Standing, pointing, holding a tangled cable, crawling. If these four look good, the rest is mostly adding to the library.
