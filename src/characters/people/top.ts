import * as THREE from 'three';
import { lineScale, shadowPatch, surface, type JointName, type Side, type Surface } from '../../engine/kit.ts';
import { Limb, SurfaceProjector, blend, cut, inkLine, overlap, place, solid, type Field } from '../../shapes/index.ts';
import { contour, ease, loft, onSection, perVertex, sections, strip, through, type OnForm, type P3, type Sections, type Slice } from './form.ts';
import { Garment, type Hinge } from './garment.ts';
import { hoodOf } from './hood.ts';
import { leavesOf } from './leaves.ts';
import { pouchOf } from './pouch.ts';
import type { Edge, Fold, P2, TopSheet } from './sheet.ts';
import { H, JOINT, fromFront, seat } from './size.ts';
import { Skirt } from './skirt.ts';

const RAD = Math.PI / 180;

/** A top is modelled with the arms this far out, so that neither a hanging nor a raised arm bends it much. */
const SPREAD = 40;
type Collar = TopSheet['collar'];
/** The neck opening dips in front and rises behind. */
const dip = (z: number, { front, back }: Collar): number => (z > 0 ? front * (Math.sqrt(z * z + 2e-4) - 0.01414) : back * z);
/** Height on the trunk as listed in the sheet, before the neck was dipped. */
const upright = (y: number, z: number, collar: Collar): number => y + dip(z, collar) * ease(y + dip(z, collar) * 0.6, 0.645, 0.705);
/** The hem hangs a little lower in front. */
const hemAt = (hem: number, x: number, z: number): number => hem - 0.0085 * ease(z, 0.01, 0.075) * (1 - Math.min(1, Math.abs(x) / 0.105) ** 2);
/** How far down the arm the sleeve ends; `x` runs across the arm, outside positive. The outer side is shorter. */
const cuffAt = (x: number, [at, slant]: P2): number => at - (x - 0.004) * slant;

/** What is worked out from the sheet once, for all steps below. */
interface Cut { sheet: TopSheet; trunk: readonly Slice[]; sections: Sections; hem: (x: number, z: number) => number }

function field({ sheet, trunk: slices, hem }: Cut): Field {
  const trunk = loft(slices), collar: Field = (_x, y) => y - sheet.collar.at;
  const neck = overlap(trunk, collar, 0.003);
  const body = overlap((x, y, z) => neck(x, upright(y, z, sheet.collar), z) * 0.85, (x, y, z) => hem(x, z) - y, 0.004);
  return opened(sheet, sheet.sleeve ? sleeved(body, sheet.sleeve, sheet.cuff!) : overlap(body, (x, y, z) => pastArmhole(Math.abs(x), y, z, sheet.armhole), 0.004));
}
function sleeved(body: Field, slices: readonly Slice[], cuff: P2): Field {
  const sleeve = place(overlap(loft(slices), (x, y) => (-y - cuffAt(x, cuff)) * 0.95, 0.004), JOINT.shoulder, [0, 0, SPREAD]);
  return blend(0.022, body, (x, y, z) => sleeve(Math.abs(x), y, z));
}
/** How far a place lies outside the line where a sleeve is set in. Below the armpit there is none. */
const pastArmhole = (x: number, y: number, z: number, armhole: number): number => x - armhole - (y - 0.605) * 0.25 + 0.05 * Math.abs(z + 0.02) ** 1.4 - 0.05 * ease(y, 0.600, 0.570);
/** Above a V-neck, in front. */
const aboveVee = (x: number, y: number, { at, slope }: NonNullable<TopSheet['vee']>): number => (y - at - slope * (Math.sqrt(x * x + 1.6e-5) - 0.004)) / Math.hypot(1, slope);
/** Takes away what is open in front. */
function opened({ open, vee }: TopSheet, body: Field): Field {
  const half = open && through(open);
  const inFront = (f: Field): Field => (x, y, z) => Math.max(f(x, y, z), -z);
  return half ? cut(body, inFront((x, y) => Math.abs(x) - half(y)), 0.004) : vee ? cut(body, inFront((x, y) => -aboveVee(x, y, vee)), 0.004) : body;
}

/** Metres from the hips to shares of his height, and back. */
const shares = (p: THREE.Vector3): P3 => [p.x / H, p.y / H + JOINT.hips[1], p.z / H];
const metres = ([x, y, z]: P3) => new THREE.Vector3(x, y - JOINT.hips[1], z).multiplyScalar(H);

/** Along the modelled arm and across it, from the shoulder. */
function onArm([x, y]: P3): { down: number; across: number } {
  const dx = Math.abs(x) - JOINT.shoulder[0], dy = y - JOINT.shoulder[1], sin = Math.sin(SPREAD * RAD), cos = Math.cos(SPREAD * RAD);
  return { down: dx * sin - dy * cos, across: dx * cos + dy * sin };
}

/** The top as a cut. */
const cutOf = (sheet: TopSheet): Cut => { const trunk = sheet.trunk.map((s) => ({ n: 2.35, ...s })); return { sheet, trunk, sections: sections(trunk), hem: (x, z) => hemAt(sheet.hem, x, z) }; };

/** `under`: what is worn below it. */
export function buildTop(joints: Record<JointName, THREE.Object3D>, sheet: TopSheet, under: readonly TopSheet[] = []): { update(): void }[] {
  const cut = cutOf(sheet), deep = Math.max(...cut.trunk.map((s) => s.front));
  const cloth = seat(solid(field(cut), { min: [-0.262, Math.min(0.365, sheet.hem - 0.015), -0.09], max: [0.262, 0.732, Math.max(0.095, deep + 0.012)], cell: 0.0041 }), JOINT.hips);
  hemStraight(cloth, cut);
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
  // What lies over another cloth has an edge of its own, and a thin shadow below it.
  const host = surface({ ...sheet.tone, region: sheet.region, edge: under.length ? 'medium' : 'none', fold: 'heavy', casts: true, shadowAt: 0.1, ...(under.length ? { drops: 0.011 } : {}) });

  // Always in shade: the inner side of the sleeves, and his sides below a slanted edge.
  const flank = through(sheet.flank);
  const position = cloth.getAttribute('position'), normal = cloth.getAttribute('normal'), p = new THREE.Vector3();
  const sleeves: number[] = [], sides: number[] = [], bellies: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const at = shares(p.fromBufferAttribute(position, i)), s = Math.sign(at[0]) || 1, { down } = onArm(at);
    const inner = -normal.getX(i) * s * Math.cos(SPREAD * RAD) - normal.getY(i) * Math.sin(SPREAD * RAD);
    const around = Math.abs(Math.atan2(at[0], at[2] - 0.006) / RAD), side = (flank(around) - at[1]) * 50;
    sleeves.push(sheet.long || !sheet.sleeve ? -1 : Math.min((inner - 0.50) * 2, (down - 0.045) * 30));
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
  shirt.add(new THREE.Mesh(cloth, host));
  drawSeams(shirt, cloth, host, cut);
  drawFolds(shirt, joints, cloth, host, cut);
  if (sheet.stripes) drawStripes(shirt, cloth, sheet);
  if (sheet.leaves) for (const part of leavesOf(sheet.leaves, sheet, blend(0, ...[...under, sheet].map((s) => field(cutOf(s)))))) { seat(part.geometry, JOINT.hips); shirt.add(part); }
  if (sheet.pocket) { const { mesh, lines } = pouchOf(sheet.pocket, sheet, cut.sections); for (const part of [mesh, ...lines]) shirt.add(part); }
  if (sheet.hood) for (const part of hoodOf(sheet.hood, sheet)) { seat(part.geometry, JOINT.hips); shirt.add(part); }
  const sleeved = sheet.long ? (['L', 'R'] as const).flatMap((side) => longSleeve(joints, side, sheet.long!, host)) : [];
  return [{ update: () => { shadeSides(); shirt.update(); } }, ...sleeved, ...(sheet.skirt ? [new Skirt(joints, sheet, cut.sections, host)] : [])];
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
function hemStraight(cloth: THREE.BufferGeometry, { trunk: slices, hem }: Cut): void {
  const position = cloth.getAttribute('position'), normal = cloth.getAttribute('normal'), p = new THREE.Vector3(), n = new THREE.Vector3(), trunk = loft(slices);
  for (let i = 0; i < position.count; i++) {
    let [x, y, z] = shares(p.fromBufferAttribute(position, i));
    const low = ease(y - hem(x, z), 0.012, 0.004);
    if (low <= 0 || Math.abs(x) > 0.125) continue;
    if (y - hem(x, z) < 0.0032) {
      const out = Math.hypot(x, z - 0.006), dx = x / out, dz = (z - 0.006) / out;
      if (trunk(x, y, z) > -0.0045) for (let k = 0; k < 12; k++) { const d = trunk(x, y, z); x -= dx * d; z -= dz * d; }
      y = hem(x, z);
      p.copy(metres([x, y, z]));
      position.setXYZ(i, p.x, p.y, p.z);
    }
    n.fromBufferAttribute(normal, i);
    const out = new THREE.Vector3(x / 0.10 ** 2, 0, (z - 0.006) / 0.068 ** 2).normalize();
    n.lerp(out, low).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}

function drawSeams(shirt: Garment, cloth: THREE.BufferGeometry, host: Surface, { sheet: { collar, cuff, sleeve, long, armhole, ribs, waistband, vee, seams = [] }, sections: trunk, hem }: Cut): void {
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
  const { band } = collar;
  // Collar band: at an even distance from the neck opening, a little further in front, where it is seen from above.
  const rim = Array.from({ length: 72 }, (_, i): P3 => {
    const at = onSection(trunk, collar.at, i * 5);
    let y = collar.at;
    for (let k = 0; k < 40; k++) y += (collar.at - upright(y, at.z, collar)) * 0.5;
    return [at.x, y, at.z];
  });
  const from = (points: readonly P3[], [x, y, z]: P3) => Math.min(...points.map(([a, b, c]) => Math.hypot(x - a, y - b, z - c)));
  if (band) seam((p) => from(rim, p) - band[0] - band[1] * ease(p[2], -0.01, 0.035), ([, y]) => y > 0.63);
  if (vee) {
    // Round the neck, where the V meets the opening behind, and round each arm.
    const front = Array.from({ length: 81 }, (_, i): P3 => { const x = (i - 40) * 0.0014, y = vee.at + vee.slope * Math.abs(x), w = trunk.w(y), b = trunk.back(y); return [x, y, (trunk.front(y) + b) / 2 + ((trunk.front(y) - b) / 2) * Math.max(0, 1 - (Math.abs(x) / w) ** 2.35) ** (1 / 2.35)]; }).filter(([, y]) => y < collar.at);
    const neck = [...front, ...rim.filter(([, , z]) => z < 0.004)];
    seam((p) => from(neck, p) - vee.band, ([, y]) => y > vee.at - 0.03);
    for (const s of [1, -1]) seam(([x, y, z]) => pastArmhole(x * s, y, z, armhole) + vee.band, ([x, y]) => x * s > 0.02 && y > 0.560);
  }
  // Stitches above the sleeve hem, and the armhole.
  if (sleeve && !long) seam((p) => { const { down, across } = onArm(p); return down - (cuffAt(across, cuff!) - 0.0125); }, (p) => onArm(p).down > 0.05 && p[1] > 0.5);
  if (sleeve) for (const s of [1, -1]) seam(([x, y, z]) => x * s - armhole - (y - 0.605) * 0.25 + 0.05 * Math.abs(z + 0.02) ** 1.4, ([x, y]) => x * s > 0.02 && y > 0.580);
  if (ribs) {
    const band = (x: number, z: number) => hem(x, z) + ribs;
    seam(([x, y, z]) => y - band(x, z), ([x, y]) => y < 0.45 && Math.abs(x) < 0.13);
    for (let d = -174; d <= 180; d += 12) shirt.add(inkLine([0.12, 0.5, 0.88].map((k) => {
      const at = onSection(trunk, 0.39, d), y = hem(at.x, at.z) + ribs * k, on = onSection(trunk, y, d);
      return { at: metres([on.x, y, on.z]), normal: on.clone().setY(0).normalize() };
    }), { host, width: 'fine', taper: [0.3, 0.3] }));
  }
  if (waistband) seam(([x, y, z]) => y - hem(x, z) - waistband, ([x, y]) => y < 0.47 && Math.abs(x) < 0.13);
  const sides = { front: new SurfaceProjector(cloth), back: new SurfaceProjector(cloth, { facing: 180 }) };
  for (const { on, points, width, taper, straight, color } of seams) shirt.add(sides[on].stroke(points.map(([x, y]) => [x * H, seenOn(x, y, trunk)] as const), { host, width: width * H, ...(taper ? { taper } : {}), ...(straight ? { straight } : {}), ...(color ? { color, layer: 2 } : {}) }));
}

/** Metres over the hips of a height as seen in the front picture, like those of the face; the cloth stands out most in the middle. */
const seenOn = (x: number, y: number, trunk?: Sections): number =>
  (fromFront(y, (trunk ? trunk.front(y) : 0.073) * Math.max(0, 1 - Math.abs(x / 0.1) ** 2.5) ** 0.4) - JOINT.hips[1]) * H;

/** Level stripes on the front, each a little lower in the middle, as on a round body. */
function drawStripes(shirt: Garment, cloth: THREE.BufferGeometry, { region, stripes }: TopSheet): void {
  const { tone, from, to, every, high, half } = stripes!, front = new SurfaceProjector(cloth), look = surface({ ...tone, region, edge: 'none', fold: 'none', shadowAt: 0.1, layer: 1 });
  for (let y = from; y < to; y += every) {
    const line = (y: number) => Array.from({ length: 21 }, (_, i): P2 => { const x = ((i - 10) / 10) * half; return [x * H, seenOn(x, y + 0.006 * (x / half) ** 2)]; });
    shirt.add(front.shape(new THREE.Shape([...line(y), ...line(y + high).reverse()].map(([x, y]) => new THREE.Vector2(x, y))), look));
  }
}

/** The part of a sleeve that bends with the elbow. */
function longSleeve(joints: Record<JointName, THREE.Object3D>, side: Side, { rings, lines, ribs, turnUp }: NonNullable<TopSheet['long']>, host: Surface): Limb[] {
  const k = side === 'L' ? 1 : -1, size = (r: number) => r * H;
  const arm = [joints[`shoulder${side}`], joints[`elbow${side}`], joints[`wrist${side}`]];
  const limb = new Limb({
    joints: arm, surface: host, end: 'flat', step: 0.006, bend: 0.030 * H,
    rings: rings.map(({ at, r, shift: [x, z] = [0, 0] }) => ({ at: size(at), r: typeof r === 'number' ? size(r) : [size(r[0]), size(r[1])] as const, shift: [size(x) * k, size(z)] as const })),
  });
  // The shade on the inner side begins as a point below the armpit.
  const normal = limb.rest.getAttribute('normal'), position = limb.rest.getAttribute('position');
  perVertex(limb.mesh.geometry, 'shadowMask', (i) => 0.5 + (-normal.getX(i) * k - 0.5 - 0.6 * ease(-position.getY(i) / H, 0.135, 0.065)) * 2);
  for (const at of lines) limb.ring(size(at));
  if (ribs) for (let d = 0; d < 360; d += 30) limb.attach(new SurfaceProjector(limb.rest, { facing: d }).stroke([[0, -size(ribs[0])], [0, -size(ribs[1])]], { host, taper: [0.3, 0.3] }));
  if (!turnUp) return [limb];
  const last = rings.at(-1)!, grown = (r: number) => size(r + 0.0026);
  return [limb, new Limb({
    joints: arm, surface: surface({ ...turnUp.tone, region: 'turn-up', edge: 'heavy', shadowAt: -0.05 }), start: 'flat', end: 'flat', step: 0.006, bend: 0.030 * H,
    rings: [turnUp.from, last.at + 0.0012].map((at) => ({ at: size(at), r: typeof last.r === 'number' ? grown(last.r) : [grown(last.r[0]), grown(last.r[1])] as const, shift: [size(last.shift?.[0] ?? 0) * k, size(last.shift?.[1] ?? 0)] as const })),
  })];
}

/** Smooth curve through points, for the outline of a fold. */
const curved = (points: readonly P2[], n = 24): P2[] => new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n).map((q): P2 => [q.x, q.y]);
/** Drops what a drawing laid on from one side smears over the flanks: the painted shade takes over there. */
function facingOnly(geometry: THREE.BufferGeometry, side: 1 | -1, least = 0.34): THREE.BufferGeometry {
  const normal = geometry.getAttribute('normal'), index = geometry.index!.array, kept: number[] = [];
  for (let t = 0; t < index.length; t += 3) if ([0, 1, 2].every((k) => normal.getZ(index[t + k]!) * side > least)) kept.push(index[t]!, index[t + 1]!, index[t + 2]!);
  geometry.setIndex(kept);
  return lineScale(geometry, lineAt);
}

function drawFolds(shirt: Garment, joints: Record<JointName, THREE.Object3D>, cloth: THREE.BufferGeometry, host: Surface, { sheet, sections: { w } }: Cut): void {
  const on = { front: new SurfaceProjector(cloth), back: new SurfaceProjector(cloth, { facing: 180 }) };
  const shape = (points: readonly P2[]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x * H, seenOn(x, y))));
  const edge = ({ side, from, to }: Edge): P2[] => Array.from({ length: 24 }, (_, i): P2 => { const y = from + ((to - from) * i) / 23; return [side * (w(y) - 0.0028), y]; });
  const look = { shade: shadowPatch(host), lit: surface({ color: sheet.tone.color, region: sheet.region, edge: 'none', shadowAt: -1, receives: false, layer: 2 }) };
  const lay = (fold: Fold): void => {
    const mesh = on[fold.on].shape(shape(fold.curves.flatMap((c) => ('side' in c ? edge(c) : curved(c)))), look[fold.look]);
    facingOnly(mesh.geometry, fold.on === 'front' ? 1 : -1);
    if (fold.upright) shirt.addFold(mesh, [mesh.geometry, mesh.geometry], () => 1 - bentOver(joints)); else shirt.add(mesh);
  };
  sheet.folds.filter((f) => f.on === 'front').forEach(lay);
  for (const side of ['L', 'R'] as const) pulledFolds(shirt, joints, side, on.front, on.back, shadowPatch(host, 3));
  sheet.folds.filter((f) => f.on === 'back').forEach(lay);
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
  for (const [folds, amount, on, flip] of [
    [FROM_ARMPIT, raised, front, s], [AT_WAIST, pressed, front, s], [FROM_ARMPIT, raised, back, -s], [AT_WAIST, pressed, back, -s],
  ] as const) for (const [path, wide] of folds) {
    const curve = new THREE.SplineCurve(path.map(([x, y]) => new THREE.Vector2(x, y)));
    const key = (amount: number) => strip((u, v) => {
      const k = 0.4 + 0.6 * amount, at = curve.getPointAt(u * k), along = curve.getTangentAt(u * k), leaf = Math.min(1, u / 0.22) ** 0.7 * (1 - Math.max(0, u - 0.22) / 0.78) ** 0.85;
      const half = wide * leaf * Math.min(1, 0.02 + 1.8 * amount) * v, p: P2 = [at.x - along.y * half, at.y + along.x * half];
      // At the very edge of the cloth the fold starts from the edge.
      let hit = on.point(p[0] * flip * H, seenOn(...p));
      for (let x = p[0]; !hit && x > 0; x -= 0.001) hit = on.point(x * flip * H, seenOn(...p));
      if (!hit) throw new Error(`A fold leaves the shirt at ${p.join(', ')}`);
      return { at: hit.position, normal: hit.normal } satisfies OnForm;
    }, 26, 5);
    const keys = Array.from({ length: KEYS }, (_, i) => key(i / (KEYS - 1)));
    const mesh = new THREE.Mesh(facingOnly(keys.at(-1)!.clone(), on === front ? 1 : -1, 0.2), fold);
    mesh.renderOrder = 3;
    shirt.addFold(mesh, keys, amount);
  }
}
