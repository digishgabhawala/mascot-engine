import * as THREE from 'three';
import { lineScale, paintShadow, shadowPatch, surface, type JointName, type Side } from '../../engine/kit.ts';
import { Limb, SurfaceProjector, blend, block, chain, cut, egg, inkLine, solid, stick, type Field, type Ring } from '../../shapes/index.ts';
import { gridMesh, perVertex, sections, onSection, through, type Slice } from './form.ts';
import { BONE, H, JOINT, PALETTE, fromFront, seat } from './size.ts';

type Joints = Record<JointName, THREE.Object3D>;

/** Shirt from hem to collar. The neckline is tilted: low in front, high at the back. */
const HEM = 0.3870, COLLAR = 0.7085;
const SHIRT: Slice[] = [
  { y: 0.3870, w: 0.1015, front: 0.0755, back: -0.0620, n: 2.5 },
  { y: 0.3960, w: 0.1010, front: 0.0750, back: -0.0615, n: 2.5 },
  { y: 0.4150, w: 0.0955, front: 0.0730, back: -0.0600, n: 2.5 },
  { y: 0.4340, w: 0.0985, front: 0.0745, back: -0.0608, n: 2.5 },
  { y: 0.4510, w: 0.0972, front: 0.0750, back: -0.0605, n: 2.5 },
  { y: 0.4660, w: 0.0988, front: 0.0750, back: -0.0605, n: 2.5 },
  { y: 0.4850, w: 0.0952, front: 0.0745, back: -0.0600, n: 2.5 },
  { y: 0.5030, w: 0.0958, front: 0.0745, back: -0.0600, n: 2.5 },
  { y: 0.5430, w: 0.0995, front: 0.0730, back: -0.0650, n: 2.5 },
  { y: 0.6055, w: 0.1080, front: 0.0700, back: -0.0690, n: 2.5 },
  { y: 0.6370, w: 0.1140, front: 0.0630, back: -0.0680, n: 2.4 },
  { y: 0.6560, w: 0.1235, front: 0.0540, back: -0.0650, n: 2.3 },
  // The slope from the neck runs on until it touches the round top of the sleeve (see `sleeve`), so the two meet without a step.
  { y: 0.6660, w: 0.1310, front: 0.0480, back: -0.0620, n: 2.15 },
  { y: 0.6732, w: 0.1310, front: 0.0455, back: -0.0590, n: 2.05 },
  { y: 0.6787, w: 0.1210, front: 0.0445, back: -0.0560, n: 2 },
  { y: 0.6870, w: 0.1010, front: 0.0440, back: -0.0505, n: 2 },
  { y: 0.6985, w: 0.0755, front: 0.0420, back: -0.0455, n: 2 },
  { y: 0.7085, w: 0.0530, front: 0.0410, back: -0.0415, n: 2 },
];
const shirtAt = sections(SHIRT);
const tiltAt = through([[0.64, 0], [0.675, 0.35], [COLLAR, 1]]);
/** A point of the shirt. `y` is the height at his sides; the collar dips in front and rises behind. */
function onShirt(y: number, degrees: number, out = 0): THREE.Vector3 {
  const p = onSection(shirtAt, y, degrees), c = Math.cos((degrees * Math.PI) / 180), tilt = tiltAt(y);
  p.y -= 0.008 * Math.max(0, c) * Math.max(0, 1 - (y - HEM) / 0.05) ** 2; // the hem hangs lower in front
  p.y += tilt * (c > 0 ? -0.0290 * c : 0.0125 * -c);
  if (out) { const flat = new THREE.Vector3(p.x, 0, p.z * 1.4).normalize(); p.addScaledVector(flat, out); }
  return p;
}

/** The outline follows these: the shade ends under the side line, just short of the edge. */
const FLANK: readonly (readonly [number, number])[] = Array.from({ length: 24 }, (_, i) => { const y = 0.388 + (0.178 * i) / 23; return [y, shirtAt.w(y) - 0.0028] as const; });
const HEMLINE: readonly (readonly [number, number])[] = [[0.0985, 0.3872], [0.084, 0.3772], [0.060, 0.3700], [0, 0.3655], [-0.060, 0.3700], [-0.084, 0.3772], [-0.0985, 0.3872]];
/** `paintShadow` by vertex number. */
function paintAt(geometry: THREE.BufferGeometry, value: (i: number, y: number) => number): void {
  const y = geometry.getAttribute('position');
  perVertex(geometry, 'shadowMask', (i) => value(i, y.getY(i)));
}
/** Points along a smooth curve through the given ones. */
const curved = (points: readonly (readonly [number, number])[], n = 24): [number, number][] =>
  new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((q) => [q.x, q.y]);

export interface Body { limbs: Limb[] }

export function buildBody(joints: Joints): Body {
  const limbs: Limb[] = [];
  const m = (rings: readonly Ring[]): Ring[] => rings.map((r) => ({
    at: r.at * H, r: typeof r.r === 'number' ? r.r * H : [r.r[0] * H, r.r[1] * H], ...(r.shift ? { shift: [r.shift[0] * H, r.shift[1] * H] as const } : {}),
  }));

  const green = { color: PALETTE.shirt, shade: PALETTE.shirtShade, fold: 'heavy', casts: true } as const;
  const shirt = surface({ ...green, region: 'shirt', edge: 'none', shadowAt: 0.1 });
  const sleeveCloth = surface({ ...green, region: 'sleeve', edge: 'fine', shadowAt: 0.1 });
  const skin = surface({ color: PALETTE.skin, shade: PALETTE.skinShade, region: 'skin', edge: 'heavy', inside: 0.25, shadowAt: -0.4 }); // almost all of its shade is painted
  const denim = surface({ color: PALETTE.trousers, shade: PALETTE.trousersShade, region: 'trousers', edge: 'heavy', shadowAt: -0.05 });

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
  // Shade carries on round his sides, below a slanted edge.
  const flankTop = through([[60, 0.36], [69.9, 0.36], [70, 0.566], [78, 0.548], [90, 0.512], [104, 0.488], [114, 0.492], [120, 0.470], [127, 0.430], [134, 0.36]]);
  const column = (i: number) => { const d = ((i % turns) / turns) * 360; return Math.min(d, 360 - d); };
  paintAt(cloth, (i, y) => 0.5 + (flankTop(column(i)) - (y / H + JOINT.hips[1])) * 50);
  const front = new SurfaceProjector(cloth), back = new SurfaceProjector(cloth, { facing: 180 });
  spine.attach(new THREE.Mesh(cloth, shirt));
  // Collar band: a seam at an even distance from the neckline, measured along the cloth.
  const seamAt = (d: number) => {
    const far = 0.0135 + 0.0058 * (1 - Math.exp(-4 * Math.sin((d * Math.PI) / 180) ** 2));
    let y = COLLAR, gone = 0;
    for (let last = onShirt(y, d); gone < far;) { y -= 0.0002; const next = onShirt(y, d); gone += next.distanceTo(last); last = next; }
    return y;
  };
  spine.attach(inkLine(Array.from({ length: 121 }, (_, i) => {
    const d = i * 3 - 180, y = seamAt(d), at = onShirt(y, d);
    const n = onShirt(y, d + 1).sub(onShirt(y, d - 1)).cross(onShirt(y + 0.002, d).sub(onShirt(y - 0.002, d))).normalize();
    return { at: at.sub(new THREE.Vector3(...JOINT.hips)).multiplyScalar(H), normal: n };
  }), { host: shirt, width: 'fine' }));
  // Heights of drawn shapes are as seen in the front picture, like those of the face; `deep` is how far the cloth stands out in the middle.
  const f = (points: readonly (readonly [number, number])[], deep = 0) => points.map(([x, y]) =>
    [x * H, ((deep ? fromFront(y, deep * Math.max(0, 1 - Math.abs(x / 0.1) ** 2.5) ** 0.4) : y) - JOINT.hips[1]) * H] as const);
  // Cloth folds: everything below a wide U that hangs from the armpits is in shade, with light folds on top.
  const fold = shadowPatch(shirt), lit = surface({ color: PALETTE.shirt, region: 'shirt', edge: 'none', shadowAt: -1, receives: false, layer: 2 });
  const shape = (points: readonly (readonly [number, number])[]) => new THREE.Shape(f(points, 0.073).map(([x, y]) => new THREE.Vector2(x, y)));
  spine.attach(front.shape(shape([
    ...curved([[-0.1000, 0.566], [-0.0930, 0.548], [-0.0840, 0.532], [-0.0690, 0.5245]]), ...curved([[-0.0905, 0.5375], [-0.0830, 0.5040], [-0.0650, 0.4745], [-0.0410, 0.4530], [-0.0195, 0.4375]]),
    ...curved([[-0.0190, 0.4375], [0.0180, 0.4465], [0.0450, 0.4670], [0.0590, 0.4800]]), ...curved([[0.0480, 0.4590], [0.0660, 0.4800], [0.0780, 0.5040]]),
    ...curved([[0.0765, 0.4945], [0.0850, 0.5150], [0.0880, 0.5335]]), ...curved([[0.0630, 0.5245], [0.0800, 0.5350], [0.0930, 0.548], [0.1000, 0.566]]),
    ...FLANK.map(([y, x]): [number, number] => [x, y]).reverse(), ...curved(HEMLINE), ...FLANK.map(([y, x]): [number, number] => [-x, y]),
  ]), fold));
  spine.attach(front.shape(shape([
    ...curved([[-0.0840, 0.4375], [-0.0740, 0.4115], [-0.0500, 0.3915], [-0.0030, 0.3835], [0.0450, 0.3895], [0.0700, 0.4110], [0.0790, 0.4290]]),
    ...curved([[0.0780, 0.4285], [0.0540, 0.4130], [0.0250, 0.4045], [-0.0100, 0.4050]]), ...curved([[-0.0090, 0.4055], [0.0300, 0.4165], [0.0610, 0.4370], [0.0795, 0.4685]]),
    ...curved([[0.0785, 0.4675], [0.0360, 0.4425], [-0.0050, 0.4280], [-0.0420, 0.4390], [-0.0765, 0.4650]]), ...curved([[-0.0755, 0.4635], [-0.0580, 0.4400], [-0.0290, 0.4245]]), ...curved([[-0.0300, 0.4238], [-0.0600, 0.4280], [-0.0835, 0.4370]]),
  ]), lit));
  // Behind: two slanted wedges from the sides.
  for (const m of [-1, 1]) spine.attach(back.shape(shape(curved([[m * 0.0920, 0.500], [m * 0.070, 0.462], [m * 0.018, 0.436], [m * 0.055, 0.436], [m * 0.0920, 0.452]])), fold));

  // Neck. It widens inside the collar, so the neckline is simply where the shirt ends. It is rooted
  // in the chest: when the head tips back, the wide part stays inside the shirt.
  const root = JOINT.chest[1], up = JOINT.neck[1] - root;
  const neck = new Limb({
    joints: [joints.chest, joints.neck, joints.head], surface: surface({ color: PALETTE.skin, shade: PALETTE.skinShade, region: 'skin', edge: 'heavy', shadowAt: 0.12 }),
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
    const stroke = curved([[m * 0.0270, 0.7230], [m * 0.0215, 0.7100], [m * 0.0165, 0.6900], [m * 0.0205, 0.7010], [m * 0.0270, 0.7130]]);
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
  joints.hips.add(new THREE.Mesh(hips, surface({ color: PALETTE.trousers, shade: PALETTE.trousersShade, region: 'trousers', edge: 'heavy', shadowAt: -0.4, receives: false })));
  const pelvis = new SurfaceProjector(hips), behind = new SurfaceProjector(hips, { facing: 180 });
  const pen = (on: SurfaceProjector, points: readonly (readonly [number, number])[], width: 'fine' | number, taper: readonly [number, number] = [0, 0]) =>
    joints.hips.add(on.stroke(f(curved(points), 0.062), { host: denim, width: typeof width === 'number' ? width * H : width, taper: [...taper] }));
  for (const m of [-1, 1]) {
    pen(pelvis, [[m * 0.0745, 0.378], [m * 0.0765, 0.364], [m * 0.0830, 0.353], [m * 0.0935, 0.344]], 0.0030);
    // Patch pockets behind.
    pen(behind, [[m * 0.030, 0.372], [m * 0.0295, 0.342], [m * 0.036, 0.331], [m * 0.054, 0.3265], [m * 0.072, 0.332], [m * 0.079, 0.344], [m * 0.0785, 0.372]], 0.0028);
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
    const sleeve = new Limb({
      joints: arm, surface: sleeveCloth, end: 'flat', step: 0.005, sides: 48,
      rings: own([
        { at: 0, r: [0.0258, 0.0338] }, { at: 0.012, r: [0.0264, 0.0358], shift: [0.0005, 0] },
        { at: 0.035, r: [0.0275, 0.0375], shift: [0.0020, 0] }, { at: 0.06, r: [0.0295, 0.0390], shift: [0.0040, 0] }, { at: 0.0935, r: [0.0320, 0.0405], shift: [0.0065, 0] },
      ]),
    });
    sleeve.ring((0.0935 - 0.012) * H);
    // Share of the way from the middle of a limb to its inner edge.
    const inner = (x: number, r: number, off = 0) => (-(x / H) * k + off) / r;
    paintShadow(sleeve.mesh.geometry, (at) => { const down = -at.y / H; return 0.5 + (inner(at.x, 0.030, 0.004) - 0.42 - 24 * Math.max(0, 0.060 - down)) * 4; });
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
      const down = -at.y / H, x = at.x / H + k * JOINT.hip[0], strip = (inner(at.x, 0.040 - 0.030 * down, 0.003) - 0.68 - 40 * Math.max(0, JOINT.hip[1] - down - creaseAt(x))) * 5;
      return 0.5 + Math.max(strip, underHem(x, JOINT.hip[1] - down, at.z / H + JOINT.hip[2]));
    });
    const cuff = new SurfaceProjector(leggings);
    legs.push(cuff);
    trouser.attach(cuff.stroke(curved([[k * 0.0200, -0.2700], [k * 0.0020, -0.2720], [k * -0.0180, -0.2820]]).map(([x, y]) => [x * H, y * H] as const), { host: denim, width: 0.0042 * H, taper: [0.4, 0.4] }));
    const bare = new Limb({
      joints: arm, surface: skin, step: 0.006, sides: 40,
      rings: own([
        { at: 0.045, r: [0.0225, 0.0265] }, { at: 0.110, r: [0.0255, 0.0265], shift: [0.001, 0] }, { at: 0.150, r: [0.0240, 0.0240], shift: [0.001, 0] }, { at: 0.164, r: [0.0240, 0.0236], shift: [0.001, 0] },
        { at: 0.198, r: [0.0258, 0.0240], shift: [0.0015, 0] }, { at: 0.222, r: [0.0245, 0.0228], shift: [0.001, 0] }, { at: 0.260, r: [0.0190, 0.0190] }, { at: 0.284, r: [0.0156, 0.0162] }, { at: 0.298, r: [0.0125, 0.0125] },
      ]),
    });
    // A strip of shade on the inner side with a nick at the elbow, and a band under the sleeve.
    const armR = through([[0, 0.025], [0.11, 0.0255], [0.164, 0.024], [0.198, 0.0258], [0.26, 0.019], [0.3, 0.014]]);
    paintShadow(bare.mesh.geometry, (at) => {
      const down = -at.y / H, strip = (inner(at.x, armR(down)) - 0.66 + 0.55 * Math.max(0, 1 - Math.abs(down - 0.150) / 0.008) - 6 * Math.max(0, down - 0.26)) * 4;
      return 0.5 + Math.max(strip, (0.1020 - down) * 60);
    });
    limbs.push(sleeve, trouser, bare);
    joints[`ankle${side}`].add(...shoe.map((g) => g.clone()));
  }
  // The crease runs over both legs and bridges the dip between them.
  const across = (x: number) => {
    const side = Math.max(0.0035, Math.abs(x)), hit = legs[0]!.point((side - JOINT.hip[0]) * H, (creaseAt(x) - JOINT.hip[1]) * H);
    return { at: new THREE.Vector3(x * H, (creaseAt(x) - JOINT.hips[1]) * H, (hit?.position.z ?? 0) + JOINT.hip[2] * H), normal: new THREE.Vector3(0, 0, 1) };
  };
  joints.hips.add(inkLine(Array.from({ length: 41 }, (_, i) => across(-0.036 + 0.0018 * i)), { host: denim, width: 0.0050 * H, taper: [0.5, 0.5] }));
  return { limbs };
}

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
    new THREE.Mesh(leather.scale(H, H, H), surface({ color: PALETTE.shoe, shade: PALETTE.shoeShade, region: 'shoe', edge: 'medium', shadowAt: 0.2 })),
    new THREE.Mesh(solid(sole, box).scale(H, H, H), surface({ color: PALETTE.sole, shade: PALETTE.soleShade, region: 'sole', edge: 'medium', shadowAt: 0.3 })),
  ];
}

export type { Side };
