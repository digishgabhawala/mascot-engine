import * as THREE from 'three';
import { lineScale, paintShadow, shadowPatch, surface, type JointName, type Side } from '../../engine/kit.ts';
import { Limb, SurfaceProjector, blend, block, chain, cut, egg, inkLine, solid, stick, type Field, type Ring } from '../../shapes/index.ts';
import { ease, through } from './form.ts';
import { WRIST } from './hands.ts';
import { buildShirt } from './shirt.ts';
import { BONE, H, JOINT, PALETTE, fromFront, seat } from './size.ts';

type Joints = Record<JointName, THREE.Object3D>;

/** Points along a smooth curve through the given ones. */
const curved = (points: readonly (readonly [number, number])[], n = 24): [number, number][] =>
  new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((q) => [q.x, q.y]);

export interface Body { parts: { update(): void }[] }

export function buildBody(joints: Joints): Body {
  const limbs: Limb[] = [], extras: Body['parts'] = [];
  const m = (rings: readonly Ring[]): Ring[] => rings.map((r) => ({
    at: r.at * H, r: typeof r.r === 'number' ? r.r * H : [r.r[0] * H, r.r[1] * H], ...(r.shift ? { shift: [r.shift[0] * H, r.shift[1] * H] as const } : {}),
  }));

  const skin = surface({ color: PALETTE.skin, shade: PALETTE.skinShade, light: PALETTE.skinLight, region: 'skin', edge: 'heavy', inside: 0.2, shadowAt: 0.16, receives: false }); // the band under the sleeve is painted
  const denim = surface({ color: PALETTE.trousers, shade: PALETTE.trousersShade, light: PALETTE.trousersLight, region: 'trousers', edge: 'heavy', shadowAt: -0.05 });

  const shirt = buildShirt(joints);
  // Heights of drawn shapes are as seen in the front picture, like those of the face; `deep` is how far the cloth stands out in the middle.
  const f = (points: readonly (readonly [number, number])[], deep = 0) => points.map(([x, y]) =>
    [x * H, ((deep ? fromFront(y, deep * Math.max(0, 1 - Math.abs(x / 0.1) ** 2.5) ** 0.4) : y) - JOINT.hips[1]) * H] as const);

  // Neck. It widens inside the collar, so the neckline is simply where the shirt ends. It is rooted
  // in the chest: when the head tips back, the wide part stays inside the shirt.
  const root = JOINT.chest[1], up = JOINT.neck[1] - root;
  const neck = new Limb({
    joints: [joints.chest, joints.neck, joints.head], surface: surface({ color: PALETTE.skin, shade: PALETTE.skinShade, light: PALETTE.skinLight, region: 'skin', edge: 'heavy', shadowAt: 0.12 }),
    rings: m([{ at: up - 0.045, r: [0.0480, 0.0350] }, { at: up - 0.010, r: [0.0480, 0.0360] }, { at: up + 0.010, r: [0.0445, 0.0355], shift: [0, 0.001] }, { at: up + 0.030, r: [0.0400, 0.0335], shift: [0, 0.004] }, { at: up + 0.060, r: [0.0385, 0.032], shift: [0, 0.008] }, { at: up + 0.095, r: [0.0385, 0.032], shift: [0, 0.009] }]),
  });
  limbs.push(neck);
  const jaw = (at: THREE.Vector3) => at.y / H + root;
  const shadeFrom = through([[-0.03, 0.800], [0.000, 0.778], [0.020, 0.742], [0.032, 0.7180], [0.045, 0.7090]]);
  // Shade under the chin, and the heaviest line of the drawing where the chin crosses the neck.
  paintShadow(neck.mesh.geometry, (at) => 0.5 + (jaw(at) - shadeFrom(at.z / H) - Math.abs(at.x / H) * 0.15) * 60);
  lineScale(neck.mesh.geometry, (at, n) => 1 + 0.6 * Math.max(0, n.z) * Math.max(0, Math.min(1, (jaw(at) - 0.722) / 0.012)));

  // Two soft strokes down to the collar bones.
  const throat = new SurfaceProjector(neck.rest);
  for (const m of [-1, 1]) {
    const stroke = curved([[m * 0.0300, 0.7420], [m * 0.0232, 0.7180], [m * 0.0160, 0.6880], [m * 0.0215, 0.7030], [m * 0.0300, 0.7240]]);
    neck.attach(throat.shape(new THREE.Shape(stroke.map(([x, y]) => new THREE.Vector2(x * H, (y - root) * H))), shadowPatch(neck.mesh.material)));
  }

  // Seat of the trousers. The legs run into it.
  const seatShape = blend(0.018,
    egg([0, 0.383, 0.003], [0.0945, 0.042, 0.0635]), egg([0, 0.354, 0.002], [0.018, 0.034, 0.050]),
    egg([0.050, 0.354, -0.004], [0.0465, 0.040, 0.0555]), egg([-0.050, 0.354, -0.004], [0.0465, 0.040, 0.0555]));
  const hips = seat(solid(seatShape, { min: [-0.11, 0.28, -0.08], max: [0.11, 0.44, 0.085], cell: 0.0042 }), JOINT.hips);
  // The shirt drops a shadow on it, a little lower in front, like the hem. Seat and legs lie in one another, so both get the same.
  const underHem = (x: number, y: number, z: number) => (y - (0.372 - 0.0135 * Math.max(0, Math.min(1, z / 0.03)) * (1 - Math.min(1, Math.abs(x) / 0.1) ** 2))) * 60;
  paintShadow(hips, (at) => 0.5 + underHem(at.x / H, at.y / H + JOINT.hips[1], at.z / H));
  joints.hips.add(new THREE.Mesh(hips, surface({ color: PALETTE.trousers, shade: PALETTE.trousersShade, light: PALETTE.trousersLight, region: 'trousers', edge: 'heavy', shadowAt: -0.4, receives: false })));
  const pelvis = new SurfaceProjector(hips), behind = new SurfaceProjector(hips, { facing: 180 });
  const pen = (on: SurfaceProjector, points: readonly (readonly [number, number])[], width: 'fine' | number, taper: readonly [number, number] = [0, 0]) =>
    joints.hips.add(on.stroke(f(curved(points), 0.062), { host: denim, width: typeof width === 'number' ? width * H : width, taper: [...taper] }));
  for (const m of [-1, 1]) {
    pen(pelvis, [[m * 0.0745, 0.378], [m * 0.0765, 0.364], [m * 0.0830, 0.353], [m * 0.0935, 0.344]], 0.0030);
    // Patch pockets behind, each with a hem along the top.
    pen(behind, [[m * 0.0300, 0.3660], [m * 0.0300, 0.3400], [m * 0.0350, 0.3290], [m * 0.0535, 0.3240], [m * 0.0725, 0.3290], [m * 0.0785, 0.3400], [m * 0.0795, 0.3660]], 0.0028);
    pen(behind, [[m * 0.0300, 0.3660], [m * 0.0545, 0.3655], [m * 0.0795, 0.3660]], 0.0028);
  }
  pen(pelvis, [[-0.0112, 0.372], [-0.0112, 0.346], [-0.0100, 0.337], [-0.0070, 0.3300]], 0.0030, [0, 0.25]);
  pen(pelvis, [[0.0092, 0.372], [0.0086, 0.342], [0.0060, 0.3300]], 0.0030, [0, 0.25]);
  pen(behind, [[0, 0.374], [0, 0.345], [0, 0.324]], 0.0030);

  /** Height of the crease across the crotch, where the shade on the inner legs begins. */
  const creaseAt = (x: number) => 0.3180 + 0.0085 * Math.min(1, Math.abs(x) / 0.036) ** 1.6;
  const legs: SurfaceProjector[] = [];
  const shoe = shoes();
  for (const side of ['L', 'R'] as const) {
    const k = side === 'L' ? 1 : -1;
    const arm = [joints[`shoulder${side}`], joints[`elbow${side}`], joints[`wrist${side}`]];
    const leg = [joints[`hip${side}`], joints[`knee${side}`], joints[`ankle${side}`]];
    const own = (rings: readonly Ring[]) => m(rings.map((r) => ({ ...r, ...(r.shift ? { shift: [r.shift[0] * k, r.shift[1]] as const } : {}) })));
    // Share of the way from the middle of a limb to its inner edge.
    const inner = (x: number, r: number, off = 0) => (-(x / H) * k + off) / r;
    const trouser = new Limb({
      joints: leg, surface: denim, end: 'flat', bend: 0.055 * H,
      rings: own([
        // Up here the two legs run into each other, so the crotch is a clean point.
        { at: -0.004, r: [0.0495, 0.0530], shift: [-0.0060, 0] }, { at: 0.028, r: [0.0492, 0.0480], shift: [-0.0058, 0] }, { at: 0.040, r: [0.0470, 0.0455], shift: [-0.0040, 0] }, { at: 0.0515, r: [0.0443, 0.0432], shift: [-0.0017, 0.001] }, { at: 0.1025, r: [0.0396, 0.0380], shift: [0.0012, 0.001] },
        { at: 0.1475, r: [0.0350, 0.0350], shift: [0.004, -0.002] }, { at: 0.194, r: [0.0335, 0.0335], shift: [0.004, -0.005] }, { at: 0.246, r: [0.0325, 0.0320], shift: [0.004, -0.0065] },
        { at: 0.266, r: [0.0330, 0.0320], shift: [0.004, -0.0065] }, { at: 0.2780, r: [0.0358, 0.0340], shift: [0.004, -0.0065] }, { at: 0.2900, r: [0.0338, 0.0325], shift: [0.004, -0.006] }, { at: 0.3030, r: [0.0345, 0.0330], shift: [0.004, -0.0055] },
      ]),
    });
    // The cuff rides up over the instep and hangs lower at the heel and the inner side.
    const leggings = trouser.rest.clone(), spot = leggings.getAttribute('position');
    for (let i = 0; i < spot.count; i++) {
      const low = Math.max(0, Math.min(1, (-spot.getY(i) / H - 0.225) / 0.075)), towards = (spot.getZ(i) * 0.80 + spot.getX(i) * k * 0.60) / (0.034 * H);
      spot.setY(i, spot.getY(i) + 0.0095 * H * towards * low * low * (3 - 2 * low));
    }
    leggings.computeVertexNormals();
    trouser.mesh.visible = false;
    trouser.attach(new THREE.Mesh(leggings, denim));
    paintShadow(leggings, (at) => {
      // The toes mostly point outwards and the leg turns with them, so what lies on the inside is a little behind.
      const down = -at.y / H, x = at.x / H + k * JOINT.hip[0], strip = (inner(at.x * 0.92 + at.z * k * 0.39, 0.040 - 0.030 * down, 0.003) - 0.68 - 0.60 * ease(JOINT.hip[1] - down, creaseAt(0) - 0.060, creaseAt(0) + 0.002)) * 5;
      return 0.5 + Math.max(strip, underHem(x, JOINT.hip[1] - down, at.z / H + JOINT.hip[2]));
    });
    const cuff = new SurfaceProjector(leggings);
    legs.push(cuff);
    trouser.attach(cuff.stroke(curved([[k * 0.0200, -0.2700], [k * 0.0020, -0.2720], [k * -0.0180, -0.2820]]).map(([x, y]) => [x * H, y * H] as const), { host: denim, width: 0.0042 * H, taper: [0.4, 0.4] }));
    // One fold on the thigh grows out of the shade on its inner side and goes with the leg, so it stays whole in a wide stance.
    const fold = curved(FOLD).map(([x, y]) => new THREE.Vector2(k * (x - JOINT.hip[0]) * H, (y - JOINT.hip[1]) * H));
    trouser.attach(cuff.shape(new THREE.Shape(fold), shadowPatch(denim)));
    const bare = new Limb({
      joints: arm, surface: skin, step: 0.006, sides: 40, bend: 0.017 * H,
      rings: own([
        // The elbow is a bone, not a bend in a hose: narrower across, and it stands out behind. The forearm is fullest just below it.
        { at: 0.066, r: 0.013 }, { at: 0.082, r: [0.0225, 0.0250] }, { at: 0.110, r: [0.0255, 0.0262], shift: [0.001, 0] }, { at: 0.142, r: [0.0236, 0.0232], shift: [0.001, 0] }, { at: 0.164, r: [0.0236, 0.0250], shift: [0.001, -0.0022] },
        { at: 0.192, r: [0.0264, 0.0252], shift: [0.0020, 0.0006] }, { at: 0.218, r: [0.0246, 0.0232], shift: [0.001, 0.0006] }, { at: 0.256, r: [0.0180, 0.0179] }, { at: 0.282, r: 0.0152 }, { at: 0.292, r: WRIST }, { at: 0.299, r: 0.0133 }, { at: 0.304, r: 0.0092 },
      ]),
    });
    // A strip of shade on the inner side, and a band under the sleeve.
    const armR = through([[0, 0.025], [0.11, 0.0255], [0.164, 0.024], [0.198, 0.0258], [0.26, 0.019], [0.3, 0.014]]);
    paintShadow(bare.mesh.geometry, (at) => {
      const down = -at.y / H, strip = (inner(at.x, armR(down)) - 0.66 - 0.75 * ease(down, 0.205, 0.285)) * 4;
      return 0.5 + Math.max(strip, (0.1020 - down) * 60);
    });
    // One small crease in the crook of the elbow.
    const crook = bare.attach(new SurfaceProjector(bare.rest).stroke(curved([[k * -0.0205, -0.1570], [k * -0.0140, -0.1615], [k * -0.0050, -0.1625]]).map(([x, y]) => [x * H, y * H] as const), { host: skin, width: 0.0034 * H, taper: [0.15, 0.7] }));
    limbs.push(trouser, bare);
    extras.push({ update: () => { crook.visible = Math.abs(arm[1]!.rotation.x) < 1.1; } }); // folded away in a tight bend
    joints[`ankle${side}`].add(...shoe.map((g) => g.clone()));
  }
  // The crease runs over both legs and bridges the dip between them. It belongs to legs that stand close: as they part the cloth
  // pulls smooth, and the line thins out before the thighs could cover half of it.
  const across = (x: number) => {
    const side = Math.max(0.0035, Math.abs(x)), hit = legs[0]!.point((side - JOINT.hip[0]) * H, (creaseAt(x) - JOINT.hip[1]) * H);
    return { at: new THREE.Vector3(x * H, (creaseAt(x) - JOINT.hips[1]) * H, (hit?.position.z ?? 0) + JOINT.hip[2] * H), normal: new THREE.Vector3(0, 0, 1) };
  };
  const crease = inkLine(Array.from({ length: 41 }, (_, i) => across(-0.036 + 0.0018 * i)), { host: denim, width: 0.0050 * H, taper: [0.5, 0.5] });
  const width = crease.geometry.getAttribute('width'), full = Float32Array.from(width.array), thigh = { L: new THREE.Vector3(), R: new THREE.Vector3() };
  joints.hips.add(crease);
  extras.push({ update: () => {
    for (const side of ['L', 'R'] as const) thigh[side].set(0, -1, 0).applyQuaternion(joints[`hip${side}`].quaternion);
    const apart = (thigh.L.angleTo(thigh.R) * 180) / Math.PI, share = 1 - ease(apart, 11, 17);
    crease.visible = share > 0.02;
    for (let i = 0; i < full.length; i++) width.setX(i, full[i]! * share);
    width.needsUpdate = true;
  } });
  return { parts: [shirt, ...limbs, ...extras] };
}

/** The fold on a thigh, outwards and down: distance from the middle and height, there along the upper edge and back along the lower one. */
const FOLD: readonly (readonly [number, number])[] = [[0.0060, 0.3080], [0.0200, 0.2960], [0.0340, 0.2820], [0.0460, 0.2660], [0.0310, 0.2760], [0.0180, 0.2850], [0.0060, 0.2900]];

/** Slip-on: dark upper on a flat sole, toe to the front. Ankle at the origin. */
function shoes(): THREE.Mesh[] {
  const floor = -(JOINT.hip[1] - BONE.thigh - BONE.shin), top = floor + 0.0115;
  const flat = (x: number, z: number) => {
    // Outline of the sole from above: two circles joined.
    const a = -0.0125, b = 0.0660, t = Math.max(0, Math.min(1, (z - a) / (b - a)));
    return Math.hypot(x, z - (a + (b - a) * t)) - (0.0272 + 0.0026 * t);
  };
  // The low rim of the upper follows the sole all the way round, so the line between them stays even.
  const rand: Field = (x, y, z) => {
    const r = 0.007, d = flat(x, z) + 0.0024 + r, e = Math.abs(y - top) - 0.011 + r;
    return Math.min(Math.max(d, e), 0) + Math.hypot(Math.max(d, 0), Math.max(e, 0)) - r;
  };
  const upper: Field = cut(
    blend(0.016,
      stick([0, -0.009, -0.007], [0, -0.024, -0.011], 0.0222, 0.0226),
      chain([[0, -0.017, 0.002], [0, floor + 0.0200, 0.040], [0, floor + 0.0155, 0.066]], [0.0215, 0.0185, 0.0165], 0.006),
      rand,
      egg([0, floor + 0.0125, 0.064], [0.0275, 0.0200, 0.0315])),
    block([0, top - 0.05, 0], [0.3, 0.1, 0.4]), 0.0015);
  const sole: Field = (x, y, z) => {
    const d = flat(x, z), e = Math.abs(y - (floor + top) / 2) - (top - floor) / 2;
    const r = 0.0025;
    return Math.min(Math.max(d + r, e + r), 0) + Math.hypot(Math.max(d + r, 0), Math.max(e + r, 0)) - r;
  };
  const box = { min: [-0.04, floor - 0.006, -0.05], max: [0.04, 0.042, 0.104], cell: 0.0026 } as const;
  const leather = solid(upper, box);
  // The heel lies in the shade of the trouser leg.
  paintShadow(leather, (at) => 0.5 + (0.017 - at.z - 0.9 * Math.max(0, at.y - floor - 0.022)) * 60);
  return [
    new THREE.Mesh(leather.scale(H, H, H), surface({ color: PALETTE.shoe, shade: PALETTE.shoeShade, light: PALETTE.shoeLight, region: 'shoe', edge: 'medium', shadowAt: 0.2 })),
    new THREE.Mesh(solid(sole, box).scale(H, H, H), surface({ color: PALETTE.sole, shade: PALETTE.soleShade, region: 'sole', edge: 'medium', shadowAt: 0.3 })),
  ];
}

export type { Side };
