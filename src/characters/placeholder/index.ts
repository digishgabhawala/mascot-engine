import * as THREE from 'three';
import {
  applyPose, createRig, defineCharacter, surface,
  type Character, type FaceState, type HandShape, type MouthShape, type Side,
} from '../../engine/kit.ts';
import {
  Limb, SurfaceProjector, blend, block, chain, egg, ellipse, mirrored, smoothShape, solid, stick, type Field,
} from '../../shapes/index.ts';

/** A plain dummy that proves the pipeline. It is not a mascot and should not grow into one. */
const PALETTE = {
  skin: '#c7d2de', skinShade: '#9aa8ba',
  shirt: '#e0913a', shirtShade: '#b46d24',
  trousers: '#4a5f8a', trousersShade: '#35466b',
  shoe: '#5a4a42', shoeShade: '#41342e',
  dark: '#1c1c22', white: '#ffffff', mouth: '#8c2f39', tongue: '#e07a7a',
};

const skin = () => surface({ color: PALETTE.skin, shade: PALETTE.skinShade, region: 'skin', edge: 'medium', crease: 'thin' });
const shirt = () => surface({ color: PALETTE.shirt, shade: PALETTE.shirtShade, region: 'shirt', edge: 'heavy', crease: 'medium' });
const trousers = () => surface({ color: PALETTE.trousers, shade: PALETTE.trousersShade, region: 'trousers', edge: 'heavy', crease: 'thin' });
const shoe = () => surface({ color: PALETTE.shoe, shade: PALETTE.shoeShade, region: 'shoe', edge: 'medium' });

type P3 = [number, number, number];

/** Left hand at rest: fingers down, palm towards the body (-X), thumb forward (+Z). */
function handGeometry(shape: HandShape): THREE.BufferGeometry {
  const closed = [72, 95, 75], loose = [55, 75, 50], easy = [14, 22, 18], straight = [2, 3, 2];
  const curl: Record<HandShape, number[][]> = {
    relaxed: [easy, easy.map((a) => a * 1.2), easy.map((a) => a * 1.4), easy.map((a) => a * 1.6)],
    open: [straight, straight, straight, straight],
    fist: [closed, closed, closed, closed],
    thumbsUp: [closed, closed, closed, closed],
    point: [straight, closed, closed, closed],
    grip: [loose, loose, loose, loose],
  };
  const spread = shape === 'open' ? 7 : 0;
  const lengths = [[0.034, 0.024, 0.017], [0.037, 0.026, 0.018], [0.034, 0.024, 0.017], [0.027, 0.02, 0.015]];
  const fingers: Field[] = curl[shape].map((angles, i) => {
    const z = 0.030 - i * 0.0195;
    let at: P3 = [0, -0.082, z];
    const points: P3[] = [[0, -0.055, z * 0.9], at];
    let bend = 0;
    angles.forEach((a, k) => {
      bend += (a * Math.PI) / 180;
      const lean = ((1.5 - i) * spread * Math.PI) / 180;
      const l = lengths[i]![k]!;
      at = [at[0] - Math.sin(bend) * l, at[1] - Math.cos(bend) * l * Math.cos(lean), at[2] + Math.cos(bend) * l * Math.sin(lean)];
      points.push(at);
    });
    return chain(points, [0.0115, 0.0112, 0.0108, 0.0102, 0.0092]);
  });
  const thumbs: Record<HandShape, P3[]> = {
    relaxed: [[-0.004, -0.022, 0.026], [-0.012, -0.052, 0.046], [-0.016, -0.080, 0.050]],
    open: [[-0.002, -0.022, 0.026], [-0.006, -0.042, 0.056], [-0.008, -0.058, 0.082]],
    fist: [[-0.008, -0.030, 0.030], [-0.040, -0.058, 0.044], [-0.052, -0.080, 0.020]],
    point: [[-0.008, -0.030, 0.030], [-0.040, -0.058, 0.040], [-0.054, -0.080, 0.010]],
    grip: [[-0.008, -0.026, 0.030], [-0.040, -0.044, 0.048], [-0.062, -0.066, 0.040]],
    thumbsUp: [[-0.008, -0.034, 0.028], [-0.014, -0.044, 0.062], [-0.012, -0.038, 0.094]],
  };
  const palm = blend(0.02, stick([0, 0.01, 0], [0, -0.03, 0], 0.027, 0.026), block([0, -0.052, 0], [0.034, 0.07, 0.082], 0.016));
  const between = Math.min; // a sharp valley between fingers is what makes the crease line
  const allFingers: Field = (x, y, z) => fingers.reduce((d, f) => between(d, f(x, y, z)), Infinity);
  const hand = blend(0.008, palm, allFingers);
  const thumb = chain(thumbs[shape], [0.015, 0.0125, 0.0105]);
  const field = blend(0.004, hand, thumb);
  return solid(field, { min: [-0.1, -0.2, -0.065], max: [0.035, 0.045, 0.115], cell: 0.0028 });
}

const mouthPaths: Record<MouthShape, [number, number][]> = {
  flat: [[-0.03, 0], [0, 0], [0.03, 0]],
  smile: [[-0.038, 0.010], [-0.02, -0.004], [0, -0.008], [0.02, -0.004], [0.038, 0.010]],
  frown: [[-0.034, -0.008], [-0.018, 0.004], [0, 0.007], [0.018, 0.004], [0.034, -0.008]],
  smirk: [[-0.030, -0.002], [0, -0.005], [0.022, 0.002], [0.036, 0.013]],
  grin: [[-0.042, 0.008], [0, 0.003], [0.042, 0.008], [0.028, -0.016], [0, -0.025], [-0.028, -0.016]],
  open: [[-0.030, 0.006], [0, 0.008], [0.030, 0.006], [0.022, -0.020], [0, -0.030], [-0.022, -0.020]],
  o: [[-0.014, 0], [0, 0.017], [0.014, 0], [0, -0.019]],
};

function create(): Character {
  const { root, joints } = createRig({
    hips: [0, 0.93, 0], spine: [0, 1.03, 0], chest: [0, 1.19, 0], neck: [0, 1.42, 0], head: [0, 1.49, 0],
    shoulder: [0.185, 1.345, 0], upperArm: 0.27, forearm: 0.24,
    hip: [0.085, 0.87, 0], thigh: 0.4, shin: 0.385,
  });

  const limbs: Limb[] = [
    new Limb({ // torso: one tube through the spine, so it bends without a seam
      joints: [joints.hips, joints.spine, joints.chest, joints.neck], surface: shirt(), start: 'open', end: 'round', sides: 64,
      rings: [
        { at: -0.03, r: [0.172, 0.122] }, { at: 0.08, r: [0.163, 0.114] }, { at: 0.26, r: [0.178, 0.122] },
        { at: 0.40, r: [0.186, 0.112] }, { at: 0.455, r: [0.135, 0.088] }, { at: 0.49, r: [0.075, 0.070] }, 
      ],
    }),
    new Limb({ joints: [joints.neck, joints.head], surface: skin(), rings: [{ at: -0.06, r: 0.056 }, { at: 0.09, r: 0.054 }] }),
  ];
  const pelvis = new THREE.Mesh(
    solid(blend(0.05, egg([0, 0, 0], [0.158, 0.1, 0.11]), egg([0.085, -0.06, 0], [0.088, 0.09, 0.094]), egg([-0.085, -0.06, 0], [0.088, 0.09, 0.094])),
      { min: [-0.2, -0.2, -0.15], max: [0.2, 0.14, 0.15], cell: 0.008 }), trousers());
  joints.hips.add(pelvis);

  const hands: Record<Side, THREE.Mesh> = { L: new THREE.Mesh(undefined, skin()), R: new THREE.Mesh(undefined, skin()) };
  const grips: Record<Side, THREE.Object3D> = { L: new THREE.Group(), R: new THREE.Group() };
  const shoeShape = solid(
    blend(0.03, egg([0, -0.035, 0], [0.047, 0.045, 0.06]), egg([0, -0.055, 0.09], [0.050, 0.034, 0.075])),
    { min: [-0.08, -0.1, -0.09], max: [0.08, 0.03, 0.19], cell: 0.005 });

  for (const side of ['L', 'R'] as const) {
    const arm = [joints[`shoulder${side}`], joints[`elbow${side}`], joints[`wrist${side}`]];
    const leg = [joints[`hip${side}`], joints[`knee${side}`], joints[`ankle${side}`]];
    limbs.push(
      new Limb({ joints: arm, surface: skin(), rings: [{ at: 0.02, r: 0.047 }, { at: 0.2, r: 0.045 }, { at: 0.33, r: 0.044 }, { at: 0.51, r: 0.028 }] }),
      new Limb({ joints: arm, surface: shirt(), end: 'open', rings: [{ at: 0, r: [0.066, 0.076] }, { at: 0.08, r: [0.066, 0.074] }, { at: 0.19, r: [0.068, 0.072] }] }),
      new Limb({ joints: leg, surface: trousers(), end: 'open', bend: 0.09, rings: [{ at: 0.01, r: [0.083, 0.088] }, { at: 0.2, r: 0.08 }, { at: 0.4, r: 0.067 }, { at: 0.75, r: 0.062 }] }),
      new Limb({ joints: leg.slice(1), surface: skin(), rings: [{ at: 0.2, r: 0.038 }, { at: 0.39, r: 0.034 }] }),
    );
    joints[`ankle${side}`].add(new THREE.Mesh(shoeShape, shoe()));
    joints[`wrist${side}`].add(hands[side], grips[side]);
    // Hand space at rest: fingers -Y, thumb +Z. Grip space: +Y thumb side, +Z finger side.
    grips[side].position.set(side === 'L' ? -0.031 : 0.031, -0.086, 0);
    grips[side].rotation.x = Math.PI / 2;
  }

  const headShape = solid(
    blend(0.02,
      blend(0.05, egg([0, 0.13, 0], [0.118, 0.135, 0.125]), egg([0, 0.045, 0.022], [0.083, 0.075, 0.085])),
      stick([0, 0.115, 0.115], [0, 0.082, 0.140], 0.008, 0.015),
      egg([0.122, 0.105, -0.005], [0.018, 0.034, 0.024]), egg([-0.122, 0.105, -0.005], [0.018, 0.034, 0.024])),
    { min: [-0.17, -0.06, -0.16], max: [0.17, 0.3, 0.18], cell: 0.006 });
  const head = new THREE.Mesh(headShape, surface({ color: PALETTE.skin, shade: PALETTE.skinShade, region: 'skin', edge: 'medium', shadowAt: -0.1 }));
  joints.head.add(head);
  // y = 0 is eye height. The nose is part of the head, so face shapes flow over it.
  const onFace = new SurfaceProjector(headShape, { kind: 'round', origin: [0, 0.135, 0], radius: 0.12 });
  const face = new THREE.Group();
  joints.head.add(face);

  const setFace = (state: FaceState): void => {
    face.traverse((n) => (n as THREE.Mesh).geometry?.dispose());
    face.clear();
    const white = surface({ color: PALETTE.white, region: 'eye', edge: 'medium', shadowAt: -1, layer: 1 });
    const black = surface({ color: PALETTE.dark, region: 'eye', shadowAt: -1, layer: 2 });
    const line = head.material;
    for (const side of ['L', 'R'] as const) {
      const m = side === 'L' ? 1 : -1;
      const open = Math.max(0, 1 - state.lids[side]) * state.eyes;
      if (open > 0.12) {
        face.add(onFace.shape(ellipse(0.024 * state.eyes, 0.029 * open), white, { at: [0.045 * m, 0] }));
        const ry = Math.min(0.012, 0.029 * open * 0.9);
        const reach = Math.max(0, 0.029 * open - ry);
        face.add(onFace.shape(ellipse(0.011, ry), black, { at: [0.045 * m + state.gaze[0] * 0.012, Math.max(-reach, Math.min(reach, state.gaze[1] * 0.014))] }));
      } else {
        face.add(onFace.stroke([[0.022 * m, 0], [0.045 * m, -0.008], [0.068 * m, 0]], { host: line, painted: 0.005 }));
      }
      const { raise, tilt } = state.brows[side];
      const y = 0.050 + raise * 0.014;
      face.add(onFace.stroke([[0.022 * m, y - tilt * 0.012], [0.045 * m, y + 0.005], [0.070 * m, y - 0.002 + tilt * 0.006]], { host: line, painted: 0.011, taper: [0, 0.5] }));
    }
    const path = mouthPaths[state.mouth].map(([x, y]) => [x, y - 0.083] as [number, number]);
    if (['grin', 'open', 'o'].includes(state.mouth)) {
      const fill = state.mouth === 'grin' ? PALETTE.white : PALETTE.mouth;
      face.add(onFace.shape(smoothShape(path), surface({ color: fill, region: 'mouth', edge: 'medium', shadowAt: -1, layer: 1 })));
    } else face.add(onFace.stroke(path, { host: line, painted: 0.006, taper: [0.15, 0.15] }));
  };

  const shapes = new Map<HandShape, Record<Side, THREE.BufferGeometry>>();
  return {
    id: 'placeholder', root, joints, grips, setFace,
    setPose(pose) {
      applyPose(joints, pose);
      limbs.forEach((l) => l.update());
    },
    setHand(side, shape) {
      let pair = shapes.get(shape);
      if (!pair) { const L = handGeometry(shape); pair = { L, R: mirrored(L) }; shapes.set(shape, pair); }
      hands[side].geometry = pair[side];
    },
  };
}

export default defineCharacter({ id: 'placeholder', create });
