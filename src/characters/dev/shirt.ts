import * as THREE from 'three';
import { lineScale, shadowPatch, surface, type JointName } from '../../engine/kit.ts';
import { SurfaceProjector, blend, inkLine, overlap, place, solid, type Field } from '../../shapes/index.ts';
import { contour, ease, loft, onSection, perVertex, sections, through, type P3, type Slice } from './form.ts';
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
  { y: 0.6400, w: 0.1215, front: 0.0605, back: -0.0665 }, { y: 0.6570, w: 0.1290, front: 0.0550, back: -0.0630 },
  { y: 0.6700, w: 0.1290, front: 0.0505, back: -0.0585 }, { y: 0.6810, w: 0.1140, front: 0.0465, back: -0.0535 },
  { y: 0.6910, w: 0.0900, front: 0.0435, back: -0.0485 }, { y: 0.7000, w: 0.0700, front: 0.0420, back: -0.0450 }, { y: 0.7085, w: 0.0530, front: 0.0410, back: -0.0420 }, { y: 0.7280, w: 0.0440, front: 0.0400, back: -0.0400 },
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

export function buildShirt(joints: Record<JointName, THREE.Object3D>): Garment {
  const cloth = seat(solid(field(), { min: [-0.262, 0.365, -0.09], max: [0.262, 0.732, 0.095], cell: 0.0041 }), JOINT.hips);
  const hinges: Hinge[] = [];
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? 1 : -1, [sx, sy, sz] = JOINT.shoulder;
    hinges.push({
      joint: joints[`shoulder${side}`], pivot: metres([sx * s, sy, sz]),
      modelled: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), SPREAD * RAD * s),
      weight: (p) => {
        if (p.x * s <= 0) return 0;
        const at = shares(p), { down, across } = onArm(at);
        // The chest below the armpit stays where it is, or a raised arm would drag a bulge along.
        return ease(down, -0.028, 0.050) * ease(Math.hypot(across, at[2] - sz), 0.080, 0.046) * ease(Math.abs(at[0]), 0.092 - 0.05 * ease(at[1], 0.62, 0.66), 0.126 - 0.02 * ease(at[1], 0.62, 0.66));
      },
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
  perVertex(cloth, 'shadowMask', (i) => {
    const at = shares(p.fromBufferAttribute(position, i)), s = Math.sign(at[0]) || 1, { down } = onArm(at);
    const inner = -normal.getX(i) * s * Math.cos(SPREAD * RAD) - normal.getY(i) * Math.sin(SPREAD * RAD);
    const side = (flank(Math.abs(Math.atan2(at[0], at[2] - 0.006) / RAD)) - at[1]) * 50;
    return 0.5 + Math.max(Math.min((inner - 0.50) * 2, (down - 0.045) * 30), side - 40 * ease(Math.abs(at[0]), 0.108, 0.114));
  });
  // Behind the armpit the back and the sleeve run side by side: one of the two lines is enough.
  lineScale(cloth, (at) => {
    const [x, y, z] = shares(at), s = Math.abs(x);
    return 1 - 0.7 * ease(z, -0.005, -0.025) * ease(s, 0.128, 0.118) * ease(s, 0.075, 0.090) * ease(y, 0.530, 0.550) * ease(y, 0.640, 0.620);
  });
  shirt.add(new THREE.Mesh(cloth, green));
  drawSeams(shirt, cloth, green);
  drawFolds(shirt, cloth, green);
  return shirt;
}

function drawSeams(shirt: Garment, cloth: THREE.BufferGeometry, host: ReturnType<typeof surface>): void {
  const seam = (side: (p: P3) => number, here: (p: P3) => boolean): void => {
    for (const path of contour(cloth, (p) => side(shares(p)), 14)) {
      const kept = path.map((p) => (here(shares(p.at)) ? p : null));
      if (kept.filter((p) => p).length > 6) shirt.add(inkLine(kept, { host, width: 'fine' }));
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
  for (const s of [1, -1]) seam(([x, y, z]) => x * s - 0.1085 - (y - 0.605) * 0.25 + 0.05 * Math.abs(z + 0.02) ** 1.4, ([x, y]) => x * s > 0.02 && y > 0.602);
}

/** Smooth curve through points, for the outline of a fold. */
const curved = (points: readonly P2[], n = 24): P2[] => new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((q): P2 => [q.x, q.y]);
const EDGE = Array.from({ length: 24 }, (_, i): P2 => { const y = 0.388 + (0.178 * i) / 23; return [widthAt(y) - 0.0028, y]; });
const HEMLINE: readonly P2[] = [[0.0985, 0.3872], [0.084, 0.3772], [0.060, 0.3700], [0, 0.3655], [-0.060, 0.3700], [-0.084, 0.3772], [-0.0985, 0.3872]];

function drawFolds(shirt: Garment, cloth: THREE.BufferGeometry, host: ReturnType<typeof surface>): void {
  const front = new SurfaceProjector(cloth), back = new SurfaceProjector(cloth, { facing: 180 });
  // Heights are as seen in the front picture, like those of the face; the cloth stands out most in the middle.
  const shape = (points: readonly P2[]) => new THREE.Shape(points.map(([x, y]) =>
    new THREE.Vector2(x * H, (fromFront(y, 0.073 * Math.max(0, 1 - Math.abs(x / 0.1) ** 2.5) ** 0.4) - JOINT.hips[1]) * H)));
  const fold = shadowPatch(host), lit = surface({ color: PALETTE.shirt, region: 'shirt', edge: 'none', shadowAt: -1, receives: false, layer: 2 });
  // Everything below a wide U that hangs from the armpits is in shade, with light folds on top.
  shirt.add(front.shape(shape([
    ...curved([[-0.1000, 0.566], [-0.0930, 0.548], [-0.0840, 0.532], [-0.0690, 0.5245]]), ...curved([[-0.0905, 0.5375], [-0.0830, 0.5040], [-0.0650, 0.4745], [-0.0410, 0.4530], [-0.0195, 0.4375]]),
    ...curved([[-0.0190, 0.4375], [0.0180, 0.4465], [0.0450, 0.4670], [0.0590, 0.4800]]), ...curved([[0.0480, 0.4590], [0.0660, 0.4800], [0.0780, 0.5040]]),
    ...curved([[0.0765, 0.4945], [0.0850, 0.5150], [0.0880, 0.5335]]), ...curved([[0.0630, 0.5245], [0.0800, 0.5350], [0.0930, 0.548], [0.1000, 0.566]]),
    ...[...EDGE].reverse(), ...curved(HEMLINE), ...EDGE.map(([x, y]): P2 => [-x, y]),
  ]), fold));
  shirt.add(front.shape(shape([
    ...curved([[-0.0840, 0.4375], [-0.0740, 0.4115], [-0.0500, 0.3915], [-0.0030, 0.3835], [0.0450, 0.3895], [0.0700, 0.4110], [0.0790, 0.4290]]),
    ...curved([[0.0780, 0.4285], [0.0540, 0.4130], [0.0250, 0.4045], [-0.0100, 0.4050]]), ...curved([[-0.0090, 0.4055], [0.0300, 0.4165], [0.0610, 0.4370], [0.0795, 0.4685]]),
    ...curved([[0.0785, 0.4675], [0.0360, 0.4425], [-0.0050, 0.4280], [-0.0420, 0.4390], [-0.0765, 0.4650]]), ...curved([[-0.0755, 0.4635], [-0.0580, 0.4400], [-0.0290, 0.4245]]), ...curved([[-0.0300, 0.4238], [-0.0600, 0.4280], [-0.0835, 0.4370]]),
  ]), lit));
  // Behind: two slanted wedges from the sides.
  for (const m of [-1, 1]) shirt.add(back.shape(shape(curved([[m * 0.0920, 0.500], [m * 0.070, 0.462], [m * 0.018, 0.436], [m * 0.055, 0.436], [m * 0.0920, 0.452]])), fold));
}
