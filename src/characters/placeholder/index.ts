import * as THREE from 'three';
import {
  applyPose, createRig, defineCharacter, lineScale, paintShadow, surface,
  type Character, type FaceState, type HandShape, type Side, type ViewAngles,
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

const skin = () => surface({ color: PALETTE.skin, shade: PALETTE.skinShade, region: 'skin', edge: 'medium', crease: 'fine', inside: 0.1 });
const shirt = (crease: 'medium' | 'none' = 'none') => surface({ color: PALETTE.shirt, shade: PALETTE.shirtShade, region: 'shirt', edge: 'heavy', crease, casts: true });
const trousers = (shadowAt?: number) => surface({
  color: PALETTE.trousers, shade: PALETTE.trousersShade, region: 'trousers', edge: 'heavy', crease: 'fine', ...(shadowAt === undefined ? {} : { shadowAt }),
});
const shoe = () => surface({ color: PALETTE.shoe, shade: PALETTE.shoeShade, region: 'shoe', edge: 'medium' });

type P3 = [number, number, number];

/** Left hand at rest: fingers down, palm towards the body (-X), thumb forward (+Z). */
function handGeometry(shape: HandShape): THREE.BufferGeometry {
  const closed = [72, 95, 75], loose = [55, 75, 50], easy = [14, 22, 18], straight = [2, 3, 2];
  const curl: Record<HandShape, number[][]> = {
    relaxed: [easy, easy.map((a) => a * 1.2), easy.map((a) => a * 1.4), easy.map((a) => a * 1.6)],
    open: [straight, straight, straight, straight],
    cup: [easy, easy, easy, easy],
    fist: [closed, closed, closed, closed],
    thumbsUp: [closed, closed, closed, closed],
    point: [straight, closed, closed, closed],
    grip: [loose, loose, loose, loose],
    pen: [[45, 40, 15], loose, closed, closed],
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
    cup: [[-0.006, -0.022, 0.026], [-0.024, -0.042, 0.052], [-0.040, -0.056, 0.066]],
    fist: [[-0.008, -0.030, 0.030], [-0.040, -0.058, 0.044], [-0.052, -0.080, 0.020]],
    point: [[-0.008, -0.030, 0.030], [-0.040, -0.058, 0.040], [-0.054, -0.080, 0.010]],
    grip: [[-0.008, -0.026, 0.030], [-0.040, -0.044, 0.048], [-0.062, -0.066, 0.040]],
    pen: [[-0.006, -0.022, 0.028], [-0.030, -0.054, 0.056], [-0.056, -0.092, 0.050]],
    thumbsUp: [[-0.008, -0.034, 0.028], [-0.014, -0.044, 0.062], [-0.012, -0.038, 0.094]],
  };
  const palm = blend(0.02, stick([0, 0.02, 0], [0, -0.03, 0], 0.027, 0.026), block([0, -0.052, 0], [0.034, 0.07, 0.082], 0.016));
  const thumb = chain(thumbs[shape], [0.015, 0.0125, 0.0105]);
  // One mesh per finger, each blended with the whole palm: seamless palm, clean lines between fingers.
  return solid([...fingers.map((f) => blend(0.01, palm, f)), blend(0.012, palm, thumb)], { min: [-0.1, -0.2, -0.065], max: [0.035, 0.055, 0.115], cell: 0.0028 });
}

/** Rest height of the figure, for the face sizes that are given as shares of it. */
const HEIGHT = 1.75;

function create(): Character {
  const { root, joints } = createRig({
    hips: [0, 0.93, 0], spine: [0, 1.03, 0], chest: [0, 1.19, 0], neck: [0, 1.41, 0], head: [0, 1.5, 0],
    shoulder: [0.17, 1.315, 0], upperArm: 0.27, forearm: 0.24,
    hip: [0.085, 0.87, 0], thigh: 0.4, shin: 0.385,
  });

  // One tube through the spine, so the body bends without a seam.
  const torso = new Limb({
    joints: [joints.hips, joints.spine, joints.chest, joints.neck], surface: shirt(), start: 'flat', sides: 64,
    rings: [
      { at: -0.05, r: [0.180, 0.134] }, { at: 0.08, r: [0.170, 0.122] }, { at: 0.26, r: [0.182, 0.124] },
      { at: 0.35, r: [0.186, 0.116] }, { at: 0.40, r: [0.150, 0.096] }, { at: 0.435, r: [0.080, 0.078] },
    ],
  });
  torso.ring(-0.03);
  const neck = new Limb({ joints: [joints.neck, joints.head], surface: skin(), rings: [{ at: -0.06, r: 0.058 }, { at: 0.12, r: 0.052 }] });
  const limbs: Limb[] = [torso, neck];
  const pelvis = new THREE.Mesh(
    solid(blend(0.05, egg([0, -0.01, 0], [0.156, 0.09, 0.108]), egg([0.085, -0.06, 0], [0.088, 0.09, 0.094]), egg([-0.085, -0.06, 0], [0.088, 0.09, 0.094])),
      { min: [-0.2, -0.2, -0.15], max: [0.2, 0.14, 0.15], cell: 0.008 }), trousers(1)); // only its underside shows: always in shadow
  joints.hips.add(pelvis);

  const hands: Record<Side, THREE.Mesh> = { L: new THREE.Mesh(undefined, skin()), R: new THREE.Mesh(undefined, skin()) };
  const grips: Record<Side, THREE.Object3D> = { L: new THREE.Group(), R: new THREE.Group() };
  const shoeShape = solid(
    blend(0.03, egg([0, -0.035, 0], [0.047, 0.045, 0.06]), egg([0, -0.055, 0.09], [0.050, 0.034, 0.075])),
    { min: [-0.08, -0.1, -0.09], max: [0.08, 0.03, 0.19], cell: 0.005 });

  for (const side of ['L', 'R'] as const) {
    const arm = [joints[`shoulder${side}`], joints[`elbow${side}`], joints[`wrist${side}`]];
    const leg = [joints[`hip${side}`], joints[`knee${side}`], joints[`ankle${side}`]];
    const sleeve = new Limb({ joints: arm, surface: shirt('medium'), end: 'flat', rings: [{ at: 0, r: [0.058, 0.066] }, { at: 0.07, r: [0.064, 0.072] }, { at: 0.19, r: [0.068, 0.072] }] });
    sleeve.ring(0.172);
    const trouser = new Limb({ joints: leg, surface: trousers(), end: 'flat', bend: 0.09, rings: [{ at: 0.01, r: [0.083, 0.088] }, { at: 0.2, r: 0.08 }, { at: 0.4, r: 0.067 }, { at: 0.75, r: 0.062 }] });
    // The shade under the shirt hem is painted on, so it is there from every side.
    paintShadow(trouser.mesh.geometry, (at) => 0.5 + (at.y + 0.03) * 20);
    limbs.push(
      sleeve, trouser,
      new Limb({ joints: arm, surface: skin(), rings: [{ at: 0.02, r: 0.047 }, { at: 0.2, r: 0.045 }, { at: 0.33, r: 0.044 }, { at: 0.51, r: 0.028 }] }),
      new Limb({ joints: leg.slice(1), surface: skin(), rings: [{ at: 0.2, r: 0.038 }, { at: 0.39, r: 0.034 }] }),
    );
    joints[`ankle${side}`].add(new THREE.Mesh(shoeShape, shoe()));
    joints[`wrist${side}`].add(hands[side], grips[side]);
    // Hand space at rest: fingers -Y, thumb +Z. Grip space: +Y thumb side, +Z finger side.
    grips[side].position.set(side === 'L' ? -0.031 : 0.031, -0.086, 0);
    grips[side].rotation.x = Math.PI / 2;
  }

  const headShape = solid(
    blend(0.05, egg([0, 0.13, 0], [0.118, 0.135, 0.125]), egg([0, 0.045, 0.022], [0.083, 0.075, 0.085])),
    { min: [-0.17, -0.06, -0.16], max: [0.17, 0.3, 0.18], cell: 0.006 });
  // A thicker line under the jaw: the weight is part of the model, so it stays there from every side.
  lineScale(headShape, (at, normal) => 1 + 0.55 * Math.max(0, -normal.y) * (at.y < 0.08 ? 1 : 0));
  // A region of its own, so that the chin always has a line and can shade the neck.
  const head = new THREE.Mesh(headShape, surface({ color: PALETTE.skin, shade: PALETTE.skinShade, region: 'head', edge: 'medium', casts: true }));
  joints.head.add(head);
  // Ears are a separate region, so they get a line of their own against the head.
  const ear = solid(egg([0.122, 0.112, -0.004], [0.018, 0.036, 0.025]), { min: [0.09, 0.06, -0.045], max: [0.15, 0.16, 0.035], cell: 0.004 });
  const earSkin = surface({ color: PALETTE.skin, shade: PALETTE.skinShade, region: 'ear', edge: 'medium' });
  joints.head.add(new THREE.Mesh(ear, earSkin), new THREE.Mesh(mirrored(ear), earSkin));
  // Face drawings: x to the mascot's left, y = 0 at eye height, in metres.
  const onFace = new SurfaceProjector(headShape, { kind: 'round', origin: [0, 0.135, 0], radius: 0.12 });
  const face = new THREE.Group(), nose = new THREE.Group();
  joints.head.add(face, nose);
  const clear = (g: THREE.Group): void => {
    g.traverse((n) => { (n as THREE.Mesh).geometry?.dispose(); });
    g.clear();
  };

  const setFace = (state: FaceState): void => {
    clear(face);
    const white = surface({ color: PALETTE.white, region: 'eye', edge: 'medium', shadowAt: -1, layer: 1 });
    const black = surface({ color: PALETTE.dark, region: 'eye', shadowAt: -1, layer: 2 });
    const line = head.material;
    for (const side of ['L', 'R'] as const) {
      const m = side === 'L' ? 1 : -1;
      const open = side === 'L' ? state.lidL : state.lidR, brow = side === 'L' ? state.browL : state.browR;
      if (open > 0.12) {
        const wide = 0.024 * Math.min(1.15, Math.max(1, open)), high = 0.029 * open;
        face.add(onFace.shape(ellipse(wide, high), white, { at: [0.045 * m, 0] }));
        const ry = Math.min(0.012, high * 0.9), room = [wide - 0.012, high - ry] as const;
        const [gx, gy] = [0, 1].map((i) => Math.max(-room[i as 0]!, Math.min(room[i as 0]!, state.gaze[i as 0]! * HEIGHT))) as [number, number];
        face.add(onFace.shape(ellipse(0.011, ry), black, { at: [0.045 * m + gx, gy] }));
      } else {
        face.add(onFace.stroke([[0.022 * m, 0], [0.045 * m, -0.008], [0.068 * m, 0]], { host: line, width: 'medium' }));
      }
      const y = 0.050 + brow.raise * HEIGHT, slope = Math.tan((brow.tilt * Math.PI) / 180);
      const at = (x: number, up: number): [number, number] => [x * m, y + up + (x - 0.045) * slope];
      face.add(onFace.stroke([at(0.022, 0), at(0.045, 0.004), at(0.070, -0.002)], { host: line, width: 0.011, taper: [0, 0.5] }));
    }
    const { kind, width, curve, open } = state.mouth;
    const w = (width * HEIGHT) / 2, c = curve * HEIGHT, h = open * HEIGHT;
    const bow = (drop: number, [from, to] = [-1, 1]): [number, number][] =>
      Array.from({ length: 7 }, (_, i) => { const x = from! + ((to! - from!) * i) / 6; return [x * w, -0.083 + c / 2 - (1 - x * x) * (c + drop)]; });
    if (kind === 'open') {
      const inside = surface({ color: PALETTE.mouth, region: 'mouth', edge: 'medium', shadowAt: -1, layer: 1 });
      // Without a curve it is a round "oh", with one a grin.
      const lower = bow(h, [1, -1]).slice(1, -1), upper = bow(0);
      const hole = Math.abs(curve) < 0.001 ? ellipse(w, h / 2) : smoothShape([...upper, ...lower].map(([x, y]) => [x, y + 0.083 + h / 2]));
      face.add(onFace.shape(hole, inside, { at: [0, -0.083] }));
    } else face.add(onFace.stroke(bow(0), { host: line, width: 'medium', taper: [0.15, 0.15] }));
  };

  /** The nose is one drawn line that bulges to the side the head is turned to, as cartoonists do. */
  const setView = (view: ViewAngles): void => {
    clear(nose);
    const way = view.head > 4 ? -1 : 1; // seen from its left, the far side is its right
    nose.add(onFace.stroke([[0, -0.012], [0.013 * way, -0.040], [0.004 * way, -0.047], [-0.004 * way, -0.045]], { host: head.material, width: 'medium', taper: [0.4, 0.1] }));
  };

  const shapes = new Map<HandShape, Record<Side, THREE.BufferGeometry>>();
  return {
    id: 'placeholder', root, joints, grips, setFace, setView,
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
