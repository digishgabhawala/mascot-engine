import * as THREE from 'three';
import { lineScale, shadowPatch, surface, type JointName, type Side, type Surface } from '../../engine/kit.ts';
import { SurfaceProjector, blend, inkLine, overlap, place, solid, type Field } from '../../shapes/index.ts';
import { contour, ease, loft, onSection, perVertex, sections, strip, through, type OnForm, type P3, type Slice } from './form.ts';
import { Garment, type Hinge } from './garment.ts';
import { H, JOINT, PALETTE, fromFront, seat } from './size.ts';

type P2 = readonly [number, number];
const RAD = Math.PI / 180;

/** The shirt is modelled with the arms this far out, so that neither a hanging nor a raised arm bends it much. */
const SPREAD = 40;
/** The neck opening dips in front and rises behind; the hem hangs a little lower in front. */
const HEM = 0.3830, COLLAR = 0.7085;
const dip = (z: number): number => (z > 0 ? 0.80 * (Math.sqrt(z * z + 2e-4) - 0.01414) : 0.30 * z);
/** Height on the trunk as listed below, before the neck was dipped. */
const upright = (y: number, z: number): number => y + dip(z) * ease(y + dip(z) * 0.6, 0.645, 0.705);
const hemAt = (x: number, z: number): number => HEM - 0.0085 * ease(z, 0.01, 0.075) * (1 - Math.min(1, Math.abs(x) / 0.105) ** 2);
/** How far down the arm the sleeve ends; `x` runs across the arm, outside positive. The outer side is shorter. */
const cuffAt = (x: number): number => 0.0945 - (x - 0.004) * 0.30;

const TRUNK: Slice[] = [
  { y: 0.3700, w: 0.1035, front: 0.0775, back: -0.0640 }, { y: 0.3900, w: 0.1005, front: 0.0755, back: -0.0620 },
  { y: 0.4080, w: 0.0972, front: 0.0745, back: -0.0605 }, { y: 0.4300, w: 0.0968, front: 0.0755, back: -0.0605 },
  { y: 0.4800, w: 0.0955, front: 0.0750, back: -0.0605 }, { y: 0.5300, w: 0.0982, front: 0.0745, back: -0.0645 },
  { y: 0.5780, w: 0.1035, front: 0.0725, back: -0.0690 }, { y: 0.6100, w: 0.1100, front: 0.0680, back: -0.0695 },
  { y: 0.6400, w: 0.1190, front: 0.0605, back: -0.0665 }, { y: 0.6570, w: 0.1225, front: 0.0550, back: -0.0630 },
  { y: 0.6700, w: 0.1165, front: 0.0505, back: -0.0585 }, { y: 0.6810, w: 0.1035, front: 0.0465, back: -0.0535 },
  { y: 0.6910, w: 0.0865, front: 0.0435, back: -0.0485 }, { y: 0.7000, w: 0.0700, front: 0.0420, back: -0.0450 }, { y: 0.7085, w: 0.0530, front: 0.0410, back: -0.0420 }, { y: 0.7280, w: 0.0440, front: 0.0400, back: -0.0400 },
].map((s) => ({ n: 2.35, ...s }));
const TRUNKS = sections(TRUNK), widthAt = TRUNKS.w;

/** The left sleeve on a straight arm: y down from the shoulder, outside towards +X. */
const SLEEVE: Slice[] = [
  { y: 0.0140, w: 0.0180, x: -0.0170, front: 0.0280, back: -0.0290 }, { y: 0, w: 0.0245, x: -0.0125, front: 0.0360, back: -0.0370 },
  { y: -0.0300, w: 0.0288, x: -0.0062, front: 0.0400, back: -0.0405 }, { y: -0.0700, w: 0.0325, x: 0.0022, front: 0.0415, back: -0.0420 },
  { y: -0.1300, w: 0.0345, x: 0.0085, front: 0.0425, back: -0.0430 },
];

function field(): Field {
  const trunk = loft(TRUNK), collar: Field = (_x, y) => y - COLLAR;
  const neck = overlap(trunk, collar, 0.003);
  const body = overlap((x, y, z) => neck(x, upright(y, z), z) * 0.85, (x, y, z) => hemAt(x, z) - y, 0.004);
  const sleeve = place(overlap(loft(SLEEVE), (x, y) => (-y - cuffAt(x)) * 0.95, 0.004), JOINT.shoulder, [0, 0, SPREAD]);
  return blend(0.022, body, (x, y, z) => sleeve(Math.abs(x), y, z));
}

/** Metres from the hips to shares of his height, and back. */
const shares = (p: THREE.Vector3): P3 => [p.x / H, p.y / H + JOINT.hips[1], p.z / H];
const metres = ([x, y, z]: P3) => new THREE.Vector3(x, y - JOINT.hips[1], z).multiplyScalar(H);

/** Along the modelled arm and across it, from the shoulder. */
function onArm([x, y]: P3): { down: number; across: number } {
  const dx = Math.abs(x) - JOINT.shoulder[0], dy = y - JOINT.shoulder[1], sin = Math.sin(SPREAD * RAD), cos = Math.cos(SPREAD * RAD);
  return { down: dx * sin - dy * cos, across: dx * cos + dy * sin };
}

export function buildShirt(joints: Record<JointName, THREE.Object3D>): { update(): void } {
  const cloth = seat(solid(field(), { min: [-0.262, 0.365, -0.09], max: [0.262, 0.732, 0.095], cell: 0.0041 }), JOINT.hips);
  hemStraight(cloth);
  const hinges: Hinge[] = [];
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? 1 : -1, [sx, sy, sz] = JOINT.shoulder;
    const weight = (p: THREE.Vector3): number => {
      if (p.x * s <= 0) return 0;
      const at = shares(p), { down, across } = onArm(at);
      // The chest below the armpit stays where it is, or a raised arm would drag a bulge along.
      return ease(down, -0.042, 0.055) * ease(Math.hypot(across, at[2] - sz), 0.080, 0.046) * ease(Math.abs(at[0]), 0.092 - 0.05 * ease(at[1], 0.62, 0.66), 0.126 - 0.02 * ease(at[1], 0.62, 0.66));
    };
    hinges.push({
      joint: joints[`shoulder${side}`], pivot: metres([sx * s, sy, sz]),
      modelled: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), SPREAD * RAD * s),
      along: new THREE.Vector3(0, -1, 0),
      under: { neck: new THREE.Vector3(-0.90 * s, 0.44, 0), thick: (pointing) => H * (0.0001 + 0.0330 * ease(pointing.y, -0.96, -0.05) * ease(Math.abs(pointing.z), 0.90, 0.50)) },
      weight,
      // The shoulder takes the cloth above the armpit along, all the way from the neck.
      carry: (p) => { const [x, y] = shares(p); return p.x * s <= 0 ? 0 : Math.max(weight(p), ease(Math.abs(x), 0.045, 0.112) * ease(y, 0.590, 0.650)); },
    });
  }
  const bend = (name: 'chest' | 'spine', soft: number): Hinge => ({
    joint: joints[name], pivot: metres(JOINT[name]), weight: (p) => ease(shares(p)[1], JOINT[name][1] - soft, JOINT[name][1] + soft),
  });
  const shirt = new Garment(joints.hips, [...hinges, bend('chest', 0.055), bend('spine', 0.045)]);
  const green = surface({ color: PALETTE.shirt, shade: PALETTE.shirtShade, light: PALETTE.shirtLight, region: 'shirt', edge: 'none', fold: 'heavy', casts: true, shadowAt: 0.1 });

  // Always in shade: the inner side of the sleeves, and his sides below a slanted edge.
  const flank = through([[60, 0.36], [69.9, 0.36], [70, 0.566], [78, 0.548], [90, 0.512], [104, 0.488], [114, 0.492], [120, 0.470], [127, 0.430], [134, 0.36]]);
  const position = cloth.getAttribute('position'), normal = cloth.getAttribute('normal'), p = new THREE.Vector3();
  const sleeves: number[] = [], sides: number[] = [], bellies: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const at = shares(p.fromBufferAttribute(position, i)), s = Math.sign(at[0]) || 1, { down } = onArm(at);
    const inner = -normal.getX(i) * s * Math.cos(SPREAD * RAD) - normal.getY(i) * Math.sin(SPREAD * RAD);
    const around = Math.abs(Math.atan2(at[0], at[2] - 0.006) / RAD), side = (flank(around) - at[1]) * 50;
    sleeves.push(Math.min((inner - 0.50) * 2, (down - 0.045) * 30));
    sides.push(side - 40 * ease(Math.abs(at[0]), 0.108, 0.114));
    bellies.push(Math.min(sides[i]!, (86 - around) * 0.1));
  }
  perVertex(cloth, 'shadowMask', () => 0);
  const mask = cloth.getAttribute('shadowMask') as THREE.BufferAttribute;
  let last = NaN;
  // Bent far over, his sides turn up into the light and only the belly stays dark.
  const shadeSides = () => {
    const over = bentOver(joints);
    if (over === last) return;
    last = over;
    for (let i = 0; i < position.count; i++) mask.setX(i, 0.5 + Math.max(sleeves[i]!, sides[i]! + (bellies[i]! - sides[i]!) * over));
    mask.needsUpdate = true;
  };
  // Behind the armpit the back and the sleeve run side by side: one of the two lines is enough.
  lineScale(cloth, lineAt);
  shirt.add(new THREE.Mesh(cloth, green));
  drawSeams(shirt, cloth, green);
  drawFolds(shirt, joints, cloth, green);
  return { update: () => { shadeSides(); shirt.update(); } };
}

/** How far he bends over: 0 = upright, 1 = on all fours. */
function bentOver(joints: Record<JointName, THREE.Object3D>): number {
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(joints.chest.quaternion).applyQuaternion(joints.spine.quaternion).applyQuaternion(joints.hips.quaternion);
  return ease(up.y, 0.80, 0.35);
}

function lineAt(at: THREE.Vector3): number {
  const [x, y, z] = shares(at), s = Math.abs(x);
  // In front of the armpit the fold grows out of the thin armhole seam, like one stroke of a pen.
  const start = 1 - 0.72 * ease(z, 0.000, 0.016) * ease(y, 0.588, 0.618) * ease(s, 0.080, 0.092);
  return start - 0.7 * ease(z, -0.005, -0.025) * ease(s, 0.128, 0.118) * ease(s, 0.075, 0.090) * ease(y, 0.530, 0.550) * ease(y, 0.640, 0.620);
}

/** The mesh rounds off the edge of the hem in steps. This puts the edge exactly on its curve, lit like the cloth above it. */
function hemStraight(cloth: THREE.BufferGeometry): void {
  const position = cloth.getAttribute('position'), normal = cloth.getAttribute('normal'), p = new THREE.Vector3(), n = new THREE.Vector3(), trunk = loft(TRUNK);
  for (let i = 0; i < position.count; i++) {
    let [x, y, z] = shares(p.fromBufferAttribute(position, i));
    const low = ease(y - hemAt(x, z), 0.012, 0.004);
    if (low <= 0 || Math.abs(x) > 0.125) continue;
    if (y - hemAt(x, z) < 0.0032) {
      const out = Math.hypot(x, z - 0.006), dx = x / out, dz = (z - 0.006) / out;
      if (trunk(x, y, z) > -0.0045) for (let k = 0; k < 12; k++) { const d = trunk(x, y, z); x -= dx * d; z -= dz * d; }
      y = hemAt(x, z);
      p.copy(metres([x, y, z]));
      position.setXYZ(i, p.x, p.y, p.z);
    }
    n.fromBufferAttribute(normal, i);
    const out = new THREE.Vector3(x / 0.10 ** 2, 0, (z - 0.006) / 0.068 ** 2).normalize();
    n.lerp(out, low).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}

function drawSeams(shirt: Garment, cloth: THREE.BufferGeometry, host: Surface): void {
  const seam = (side: (p: P3) => number, here: (p: P3) => boolean): void => {
    for (const path of contour(cloth, (p) => side(shares(p)), 14)) {
      const inside = path.map((p) => here(shares(p.at))), cut = inside.indexOf(false);
      // Where a seam runs out of sight it ends like a pen stroke, not with a stump.
      const runs = cut < 0 ? [path] : [...path.slice(cut), ...path.slice(0, cut)].reduce<OnForm[][]>((all, p, i) => {
        if (!inside[(i + cut) % path.length]) all.push([]); else all.at(-1)!.push(p);
        return all;
      }, [[]]);
      for (const run of runs) if (run.length > 6) shirt.add(inkLine(run, { host, width: 'fine', taper: cut < 0 ? [0, 0] : [0.22, 0.22] }));
    }
  };
  // Collar band: at an even distance from the neck opening, a little further in front, where it is seen from above.
  const rim = Array.from({ length: 72 }, (_, i): P3 => {
    const at = onSection(TRUNKS, COLLAR, i * 5);
    let y = COLLAR;
    for (let k = 0; k < 40; k++) y += (COLLAR - upright(y, at.z)) * 0.5;
    return [at.x, y, at.z];
  });
  seam(([x, y, z]) => Math.min(...rim.map(([a, b, c]) => Math.hypot(x - a, y - b, z - c))) - 0.0135 - 0.0045 * ease(z, -0.01, 0.035), ([, y]) => y > 0.63);
  // Stitches above the sleeve hem, and the armhole.
  seam((p) => { const { down, across } = onArm(p); return down - (cuffAt(across) - 0.0125); }, (p) => onArm(p).down > 0.05 && p[1] > 0.5);
  for (const s of [1, -1]) seam(([x, y, z]) => x * s - 0.1085 - (y - 0.605) * 0.25 + 0.05 * Math.abs(z + 0.02) ** 1.4, ([x, y]) => x * s > 0.02 && y > 0.580);
}

/** Smooth curve through points, for the outline of a fold. */
const curved = (points: readonly P2[], n = 24): P2[] => new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((q): P2 => [q.x, q.y]);
const EDGE = Array.from({ length: 24 }, (_, i): P2 => { const y = 0.388 + (0.158 * i) / 23; return [widthAt(y) - 0.0028, y]; });
const HEMLINE: readonly P2[] = [[0.0985, 0.3872], [0.084, 0.3772], [0.060, 0.3700], [0, 0.3655], [-0.060, 0.3700], [-0.084, 0.3772], [-0.0985, 0.3872]];

/** Drops what a drawing laid on from one side smears over the flanks: the painted shade takes over there. */
function facingOnly(geometry: THREE.BufferGeometry, side: 1 | -1, least = 0.34): THREE.BufferGeometry {
  const normal = geometry.getAttribute('normal'), index = geometry.index!.array, kept: number[] = [];
  for (let t = 0; t < index.length; t += 3) if ([0, 1, 2].every((k) => normal.getZ(index[t + k]!) * side > least)) kept.push(index[t]!, index[t + 1]!, index[t + 2]!);
  geometry.setIndex(kept);
  return lineScale(geometry, lineAt);
}

function drawFolds(shirt: Garment, joints: Record<JointName, THREE.Object3D>, cloth: THREE.BufferGeometry, host: Surface): void {
  const front = new SurfaceProjector(cloth), back = new SurfaceProjector(cloth, { facing: 180 });
  // Heights are as seen in the front picture, like those of the face; the cloth stands out most in the middle.
  const shape = (points: readonly P2[]) => new THREE.Shape(points.map(([x, y]) =>
    new THREE.Vector2(x * H, (fromFront(y, 0.073 * Math.max(0, 1 - Math.abs(x / 0.1) ** 2.5) ** 0.4) - JOINT.hips[1]) * H)));
  const fold = shadowPatch(host), lit = surface({ color: PALETTE.shirt, region: 'shirt', edge: 'none', shadowAt: -1, receives: false, layer: 2 });
  const lay = (on: SurfaceProjector, side: 1 | -1, points: readonly P2[], look: Surface) => { const mesh = on.shape(shape(points), look); facingOnly(mesh.geometry, side); shirt.add(mesh); };
  // Everything below a wide U that hangs from the armpits is in shade, with light folds on top.
  lay(front, 1, [
    ...curved([[-0.0935, 0.5460], [-0.0905, 0.5330], [-0.0830, 0.5040], [-0.0650, 0.4745], [-0.0410, 0.4530], [-0.0195, 0.4375]]),
    ...curved([[-0.0190, 0.4375], [0.0180, 0.4465], [0.0450, 0.4670], [0.0590, 0.4800]]), ...curved([[0.0480, 0.4590], [0.0660, 0.4800], [0.0800, 0.5040], [0.0890, 0.5330], [0.0935, 0.5460]]),
    ...[...EDGE].reverse(), ...curved(HEMLINE), ...EDGE.map(([x, y]): P2 => [-x, y]),
  ], fold);
  lay(front, 1, [
    ...curved([[-0.0840, 0.4375], [-0.0740, 0.4115], [-0.0500, 0.3915], [-0.0030, 0.3835], [0.0450, 0.3895], [0.0700, 0.4110], [0.0790, 0.4290]]),
    ...curved([[0.0780, 0.4285], [0.0540, 0.4130], [0.0250, 0.4045], [-0.0100, 0.4050]]), ...curved([[-0.0090, 0.4055], [0.0300, 0.4165], [0.0610, 0.4370], [0.0795, 0.4685]]),
    ...curved([[0.0785, 0.4675], [0.0360, 0.4425], [-0.0050, 0.4280], [-0.0420, 0.4390], [-0.0765, 0.4650]]), ...curved([[-0.0755, 0.4635], [-0.0580, 0.4400], [-0.0290, 0.4245]]), ...curved([[-0.0300, 0.4238], [-0.0600, 0.4280], [-0.0835, 0.4370]]),
  ], lit);
  for (const side of ['L', 'R'] as const) pulledFolds(shirt, joints, side, front, back, shadowPatch(host, 3));
  // Behind: two slanted wedges from the sides.
  for (const m of [-1, 1]) {
    const mesh = back.shape(shape(curved([[m * 0.0920, 0.500], [m * 0.070, 0.462], [m * 0.018, 0.436], [m * 0.055, 0.436], [m * 0.0920, 0.452]])), fold);
    facingOnly(mesh.geometry, -1);
    shirt.addFold(mesh, [mesh.geometry, mesh.geometry], () => 1 - bentOver(joints));
  }
}

/** Folds that the pose pulls into the cloth, each as [path from its root, half width]. For his left side, as seen from the front. */
const FROM_ARMPIT: readonly (readonly [readonly P2[], number])[] = [
  [[[0.1060, 0.5980], [0.0850, 0.5890], [0.0620, 0.5720], [0.0400, 0.5620]], 0.0062],
  [[[0.1050, 0.5880], [0.0890, 0.5620], [0.0720, 0.5320], [0.0510, 0.5110]], 0.0066],
];
const AT_WAIST: readonly (readonly [readonly P2[], number])[] = [
  [[[0.0915, 0.4700], [0.0740, 0.4600], [0.0520, 0.4580], [0.0300, 0.4640]], 0.0055],
  [[[0.0925, 0.4380], [0.0720, 0.4330], [0.0500, 0.4350]], 0.0050],
];

/** A raised arm drags folds from the armpit across the chest; a bent waist presses folds into the shorter side. */
function pulledFolds(shirt: Garment, joints: Record<JointName, THREE.Object3D>, side: Side, front: SurfaceProjector, back: SurfaceProjector, fold: Surface): void {
  const s = side === 'L' ? 1 : -1, KEYS = 6, shoulder = joints[`shoulder${side}`], e = new THREE.Euler();
  const raised = () => ease(new THREE.Vector3(0, -1, 0).applyQuaternion(shoulder.quaternion).y, -0.90, -0.40);
  const pressed = () => ease((e.setFromQuaternion(joints.spine.quaternion).z + e.setFromQuaternion(joints.chest.quaternion).z) * -s / RAD, 3, 13);
  const seen = ([x, y]: P2) => (fromFront(y, 0.073 * Math.max(0, 1 - Math.abs(x / 0.1) ** 2.5) ** 0.4) - JOINT.hips[1]) * H;
  for (const [folds, amount, on, flip] of [
    [FROM_ARMPIT, raised, front, s], [AT_WAIST, pressed, front, s], [FROM_ARMPIT, raised, back, -s], [AT_WAIST, pressed, back, -s],
  ] as const) for (const [path, wide] of folds) {
    const curve = new THREE.SplineCurve(path.map(([x, y]) => new THREE.Vector2(x, y)));
    const key = (amount: number) => strip((u, v) => {
      const k = 0.4 + 0.6 * amount, at = curve.getPointAt(u * k), along = curve.getTangentAt(u * k), leaf = Math.min(1, u / 0.22) ** 0.7 * (1 - Math.max(0, u - 0.22) / 0.78) ** 0.85;
      const half = wide * leaf * Math.min(1, 0.02 + 1.8 * amount) * v, p: P2 = [at.x - along.y * half, at.y + along.x * half];
      // At the very edge of the cloth the fold starts from the edge.
      let hit = on.point(p[0] * flip * H, seen(p));
      for (let x = p[0]; !hit && x > 0; x -= 0.001) hit = on.point(x * flip * H, seen(p));
      if (!hit) throw new Error(`A fold leaves the shirt at ${p.join(', ')}`);
      return { at: hit.position, normal: hit.normal } satisfies OnForm;
    }, 26, 5);
    const keys = Array.from({ length: KEYS }, (_, i) => key(i / (KEYS - 1)));
    const mesh = new THREE.Mesh(facingOnly(keys.at(-1)!.clone(), on === front ? 1 : -1, 0.2), fold);
    mesh.renderOrder = 3;
    shirt.addFold(mesh, keys, amount);
  }
}
