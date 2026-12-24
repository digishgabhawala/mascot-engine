import * as THREE from 'three';
import { lineScale, paintShadow, shadowPatch, surface, type JointName, type Side } from '../../engine/kit.ts';
import { Limb, SurfaceProjector, blend, block, cut, egg, inkLine, smoothShape, solid, stick, type Field, type Ring } from '../../shapes/index.ts';
import { gridMesh, sections, onSection, through, type Slice } from './form.ts';
import { BONE, H, JOINT, PALETTE, seat } from './size.ts';

type Joints = Record<JointName, THREE.Object3D>;

/** Shirt from hem to collar. The neckline is tilted: low in front, high at the back. */
const HEM = 0.3870, COLLAR = 0.7085;
const SHIRT: Slice[] = [
  { y: 0.3870, w: 0.1000, front: 0.0755, back: -0.0620, n: 2.5 },
  { y: 0.4020, w: 0.0980, front: 0.0745, back: -0.0610, n: 2.5 },
  { y: 0.4200, w: 0.0955, front: 0.0730, back: -0.0600, n: 2.5 },
  { y: 0.4400, w: 0.0965, front: 0.0755, back: -0.0610, n: 2.5 },
  { y: 0.5030, w: 0.0965, front: 0.0745, back: -0.0600, n: 2.5 },
  { y: 0.5430, w: 0.1000, front: 0.0730, back: -0.0650, n: 2.5 },
  { y: 0.6055, w: 0.1080, front: 0.0700, back: -0.0690, n: 2.5 },
  { y: 0.6370, w: 0.1150, front: 0.0630, back: -0.0680, n: 2.4 },
  { y: 0.6570, w: 0.1235, front: 0.0550, back: -0.0640, n: 2.3 },
  { y: 0.6680, w: 0.1270, front: 0.0490, back: -0.0580, n: 2.2 },
  { y: 0.6750, w: 0.1230, front: 0.0460, back: -0.0545, n: 2.1 },
  { y: 0.6850, w: 0.1000, front: 0.0440, back: -0.0505, n: 2 },
  { y: 0.6970, w: 0.0740, front: 0.0420, back: -0.0455, n: 2 },
  { y: 0.7085, w: 0.0530, front: 0.0410, back: -0.0415, n: 2 },
];
const shirtAt = sections(SHIRT);
const tiltAt = through([[0.64, 0], [0.675, 0.35], [COLLAR, 1]]);
/** A point of the shirt. `y` is the height at his sides; the collar dips in front and rises behind. */
function onShirt(y: number, degrees: number, out = 0): THREE.Vector3 {
  const p = onSection(shirtAt, y, degrees), c = Math.cos((degrees * Math.PI) / 180), tilt = tiltAt(y);
  p.y += tilt * (c > 0 ? -0.0225 * c : 0.0125 * -c);
  if (out) { const flat = new THREE.Vector3(p.x, 0, p.z * 1.4).normalize(); p.addScaledVector(flat, out); }
  return p;
}

export interface Body { limbs: Limb[] }

export function buildBody(joints: Joints): Body {
  const limbs: Limb[] = [];
  const m = (rings: readonly Ring[]): Ring[] => rings.map((r) => ({
    at: r.at * H, r: typeof r.r === 'number' ? r.r * H : [r.r[0] * H, r.r[1] * H], ...(r.shift ? { shift: [r.shift[0] * H, r.shift[1] * H] as const } : {}),
  }));

  const green = { color: PALETTE.shirt, shade: PALETTE.shirtShade, fold: 'heavy', casts: true } as const;
  const shirt = surface({ ...green, region: 'shirt', edge: 'none', shadowAt: 0.1 });
  const sleeveCloth = surface({ ...green, region: 'sleeve', edge: 'fine', shadowAt: 0.1 });
  const skin = surface({ color: PALETTE.skin, shade: PALETTE.skinShade, region: 'skin', edge: 'heavy', crease: 'fine', inside: 0.25, shadowAt: 0.12 });
  const denim = surface({ color: PALETTE.trousers, shade: PALETTE.trousersShade, region: 'trousers', edge: 'heavy', shadowAt: 0.16 });

  // A plain tube carries the bending; the real shirt is laid on it and bends along.
  const spine = new Limb({
    joints: [joints.hips, joints.spine, joints.chest, joints.neck], surface: shirt, sides: 8, step: 0.1,
    rings: m([{ at: 0, r: 0.07 }, { at: 0.33, r: 0.07 }]),
  });
  spine.mesh.visible = false;
  limbs.push(spine);
  const heights: number[] = [HEM, HEM + 0.0004, HEM + 0.003];
  for (let y = HEM + 0.008; y < COLLAR; y += y > 0.64 ? 0.0025 : 0.006) heights.push(y);
  heights.push(COLLAR, COLLAR + 0.0004, COLLAR - 0.004);
  const turns = 96, last = heights.length;
  const cloth = seat(gridMesh(last + 1, turns, (i, j) => {
    if (i === 0) return new THREE.Vector3(0, HEM + 0.012, 0);
    return onShirt(heights[i - 1]!, (j / turns) * 360, i === last ? -0.007 : 0);
  }, { loop: true }), JOINT.hips);
  const front = new SurfaceProjector(cloth), back = new SurfaceProjector(cloth, { facing: 180 });
  spine.attach(new THREE.Mesh(cloth, shirt));
  // Collar band.
  spine.attach(inkLine(Array.from({ length: 121 }, (_, i) => {
    const d = i * 3 - 180, y = COLLAR - 0.0125, at = onShirt(y, d);
    const n = onShirt(y, d + 1).sub(onShirt(y, d - 1)).cross(onShirt(y + 0.002, d).sub(onShirt(y - 0.002, d))).normalize();
    return { at: at.sub(new THREE.Vector3(...JOINT.hips)).multiplyScalar(H), normal: n };
  }), { host: shirt, width: 'fine' }));
  const f = (points: readonly (readonly [number, number])[]) => points.map(([x, y]) => [x * H, (y - JOINT.hips[1]) * H] as const);
  // Cloth folds: a wide U that hangs from the armpits, with two wedges across it.
  const fold = shadowPatch(shirt);
  for (const shape of [
    [[-0.0905, 0.4835], [-0.070, 0.4495], [-0.040, 0.4315], [0.000, 0.4245], [0.040, 0.4305], [0.068, 0.4455], [0.088, 0.4755], [0.073, 0.4375], [0.045, 0.4165], [0.000, 0.4095], [-0.045, 0.4165], [-0.075, 0.4385]],
    [[-0.016, 0.4255], [0.020, 0.4375], [0.058, 0.4655], [0.036, 0.4415], [0.006, 0.4235]],
  ] as const) spine.attach(front.shape(smoothShape(f(shape)), fold));
  spine.attach(back.shape(smoothShape(f([[-0.088, 0.483], [-0.060, 0.441], [0.000, 0.428], [0.060, 0.441], [0.088, 0.483], [0.070, 0.430], [0.000, 0.414], [-0.070, 0.430]])), fold));

  // Neck. It widens inside the collar, so the neckline is simply where the shirt ends.
  const neck = new Limb({
    joints: [joints.neck, joints.head], surface: surface({ color: PALETTE.skin, shade: PALETTE.skinShade, region: 'skin', edge: 'heavy', shadowAt: 0.12 }),
    rings: m([{ at: -0.040, r: [0.0480, 0.0360] }, { at: -0.010, r: [0.0480, 0.0360] }, { at: 0.010, r: [0.0445, 0.0355], shift: [0, 0.001] }, { at: 0.030, r: [0.0400, 0.0335], shift: [0, 0.004] }, { at: 0.060, r: [0.0385, 0.032], shift: [0, 0.008] }, { at: 0.095, r: [0.0385, 0.032], shift: [0, 0.009] }]),
  });
  limbs.push(neck);
  const jaw = (at: THREE.Vector3) => (at.y / H + JOINT.neck[1]);
  const shadeFrom = through([[-0.03, 0.800], [0.000, 0.778], [0.020, 0.750], [0.036, 0.7235], [0.045, 0.7160]]);
  // Shade under the chin, and the heaviest line of the drawing where the chin crosses the neck.
  paintShadow(neck.mesh.geometry, (at) => 0.5 + (jaw(at) - shadeFrom(at.z / H) - Math.abs(at.x / H) * 0.15) * 60);
  lineScale(neck.mesh.geometry, (at, n) => 1 + 0.6 * Math.max(0, n.z) * Math.max(0, Math.min(1, (jaw(at) - 0.722) / 0.012)));

  // Seat of the trousers. The legs run into it.
  const seatShape = blend(0.03,
    egg([0, 0.383, 0.003], [0.0935, 0.042, 0.0635]),
    egg([0.050, 0.356, -0.006], [0.046, 0.040, 0.054]), egg([-0.050, 0.356, -0.006], [0.046, 0.040, 0.054]));
  const hips = seat(solid(seatShape, { min: [-0.11, 0.28, -0.08], max: [0.11, 0.44, 0.085], cell: 0.0042 }), JOINT.hips);
  paintShadow(hips, (at) => 0.5 + (at.y / H + JOINT.hips[1] - 0.3755) * 60);
  joints.hips.add(new THREE.Mesh(hips, denim));

  const shoe = shoes();
  for (const side of ['L', 'R'] as const) {
    const k = side === 'L' ? 1 : -1;
    const arm = [joints[`shoulder${side}`], joints[`elbow${side}`], joints[`wrist${side}`]];
    const leg = [joints[`hip${side}`], joints[`knee${side}`], joints[`ankle${side}`]];
    const own = (rings: readonly Ring[]) => m(rings.map((r) => ({ ...r, ...(r.shift ? { shift: [r.shift[0] * k, r.shift[1]] as const } : {}) })));
    const sleeve = new Limb({
      joints: arm, surface: sleeveCloth, end: 'flat', step: 0.005, sides: 48,
      rings: own([{ at: 0, r: [0.0255, 0.0345] }, { at: 0.03, r: [0.0265, 0.0370], shift: [0.0005, 0] }, { at: 0.06, r: [0.0285, 0.0385], shift: [0.002, 0] }, { at: 0.0935, r: [0.0305, 0.0400], shift: [0.004, 0] }]),
    });
    sleeve.ring((0.0935 - 0.012) * H);
    const trouser = new Limb({
      joints: leg, surface: denim, end: 'flat', bend: 0.055 * H,
      rings: own([
        { at: -0.004, r: [0.0445, 0.0530] }, { at: 0.0515, r: [0.0410, 0.0425], shift: [0.001, 0.001] }, { at: 0.1025, r: [0.0360, 0.0365], shift: [0.003, 0.001] },
        { at: 0.1475, r: [0.0320, 0.0330], shift: [0.004, -0.002] }, { at: 0.194, r: [0.0300, 0.0310], shift: [0.004, -0.006] }, { at: 0.240, r: [0.0285, 0.0290], shift: [0.004, -0.0075] },
        { at: 0.268, r: [0.0285, 0.0270], shift: [0.004, -0.007] }, { at: 0.2865, r: [0.0310, 0.0295], shift: [0.004, -0.006] },
      ]),
    });
    const bare = new Limb({
      joints: arm, surface: skin, step: 0.006,
      rings: m([
        { at: 0.045, r: [0.0225, 0.0265] }, { at: 0.110, r: [0.0235, 0.0265] }, { at: 0.160, r: [0.0222, 0.0240] }, { at: 0.200, r: [0.0236, 0.0238] },
        { at: 0.245, r: [0.0200, 0.0208] }, { at: 0.282, r: [0.0152, 0.0165] }, { at: 0.300, r: [0.0140, 0.0145] },
      ]),
    });
    limbs.push(sleeve, trouser, bare);
    joints[`ankle${side}`].add(...shoe.map((g) => g.clone()));
  }
  return { limbs };
}

/** Slip-on: dark upper on a flat sole, toe to the front. Ankle at the origin. */
function shoes(): THREE.Mesh[] {
  const floor = -(JOINT.hip[1] - BONE.thigh - BONE.shin), top = floor + 0.0115;
  const upper: Field = cut(
    blend(0.022,
      stick([0, 0.010, -0.007], [0, -0.022, -0.010], 0.0235, 0.0270),
      egg([0, floor + 0.0135, 0.052], [0.0270, 0.0235, 0.0345]),
      stick([0, -0.020, 0.008], [0, floor + 0.020, 0.050], 0.021, 0.0165)),
    block([0, top - 0.05, 0], [0.3, 0.1, 0.4]), 0.0015);
  const flat = (x: number, z: number) => {
    // Outline of the sole from above: two circles joined.
    const a = -0.0125, b = 0.0560, t = Math.max(0, Math.min(1, (z - a) / (b - a)));
    return Math.hypot(x, z - (a + (b - a) * t)) - (0.0262 + 0.0030 * t);
  };
  const sole: Field = (x, y, z) => {
    const d = flat(x, z), e = Math.abs(y - (floor + top) / 2) - (top - floor) / 2;
    const r = 0.0025;
    return Math.min(Math.max(d + r, e + r), 0) + Math.hypot(Math.max(d + r, 0), Math.max(e + r, 0)) - r;
  };
  const box = { min: [-0.04, floor - 0.006, -0.05], max: [0.04, 0.042, 0.096], cell: 0.0026 } as const;
  return [
    new THREE.Mesh(solid(upper, box).scale(H, H, H), surface({ color: PALETTE.shoe, shade: PALETTE.shoeShade, region: 'shoe', edge: 'medium', shadowAt: 0.2 })),
    new THREE.Mesh(solid(sole, box).scale(H, H, H), surface({ color: PALETTE.sole, shade: PALETTE.soleShade, region: 'sole', edge: 'medium', shadowAt: 0.3 })),
  ];
}

export type { Side };
