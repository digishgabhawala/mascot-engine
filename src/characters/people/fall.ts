import * as THREE from 'three';
import { surface, type JointName } from '../../engine/kit.ts';
import { Brush } from './brush.ts';
import { ease, loft } from './form.ts';
import type { FallSheet, Sheet } from './sheet.ts';
import { H, HEAD_SCALE, JOINT } from './size.ts';

/** Free points along a strand, points along its drawn line, and along its outline. */
const KNOTS = 15, POINTS = 60, STEPS = 80;
/** Strands turn to the viewer round this line in the middle of neck and head. */
const MIDDLE = new THREE.Vector3(0, 0.78, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

interface Strand {
  /** At rest: place, how much of it goes with the head, and how long the piece before it is. */
  knots: { at: THREE.Vector3; head: number; length: number }[];
  /** Height at rest of each drawn point: waves are counted from it, so they never run along a moving strand. */
  heights: number[];
  /** The first knot that hangs freely. */
  free: number;
  /** It ends at the nape, so it belongs to the head. */
  short: boolean;
  brush: Brush;
  sheet: FallSheet['strands'][number];
}

/**
 * Hair that falls over a shoulder. Near the root a strand goes with the head, further down with the chest, and its end
 * hangs the way the earth pulls it. Whatever it would run into (neck, jaw, shoulder, chest, arm) pushes it out.
 * All is worked out from the pose alone, so a pose always looks the same, whatever came before it.
 */
export class Fall {
  private readonly strands: Strand[];
  private readonly joints: Record<JointName, THREE.Object3D>;
  private readonly wave: FallSheet['wave'];
  private readonly trunk: (p: THREE.Vector3) => number;
  private readonly jaw: (p: THREE.Vector3) => number;
  /** From the chest, as last told. */
  private seen = new THREE.Vector3(0, 0.2, 1).normalize();
  private done = '';

  constructor(joints: Record<JointName, THREE.Object3D>, fall: FallSheet, sheet: Sheet) {
    this.joints = joints;
    this.wave = fall.wave;
    const host = surface({ ...sheet.hair.tone, lightWidth: 0.010, region: 'hair', edge: 0.0115, fold: 'none', shadowAt: -0.99, inside: 0.4, drops: 0.017 });
    const light = surface({ color: sheet.hair.tone.light, region: 'hair', edge: 'none', fold: 'none', shadowAt: -1, receives: false, layer: 2 });
    const trunk = loft(sheet.top.trunk.map((s) => ({ n: 2.35, ...s }))), skull = loft(sheet.head.skull);
    this.trunk = (p) => trunk(p.x, p.y, p.z);
    this.jaw = (p) => skull(p.x, p.y, p.z);
    this.strands = fall.strands.map((strand) => {
      const curve = new THREE.CatmullRomCurve3(strand.path.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
      const places = curve.getSpacedPoints(KNOTS - 1), knots = places.map((at, i) => ({ at, head: ease(at.y, 0.690, 0.780), length: i ? at.distanceTo(places[i - 1]!) : 0 }));
      const free = knots.findIndex((k) => k.head < 0.5), line = new THREE.CatmullRomCurve3(places, false, 'centripetal');
      const brush = new Brush(host, light, STEPS, { joint: JOINT.chest, middle: MIDDLE, lean: strand.lean ?? 0.45 });
      const short = free < 0 || free > KNOTS - 4;
      (short ? joints.head : joints.chest).add(brush.root);
      brush.root.name = 'hanging';
      brush.root.matrixAutoUpdate = !short;
      return { knots, short, free: free < 0 ? KNOTS : free, heights: Array.from({ length: POINTS }, (_, i) => line.getPoint(i / (POINTS - 1)).y), brush, sheet: strand };
    });
  }

  /** From where he is seen, in the space of the chest or of any part above it: `from` is the joint whose space it is. */
  look(yaw: number, pitch: number): void {
    const a = (yaw * Math.PI) / 180, b = (pitch * Math.PI) / 180;
    this.seen.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).applyQuaternion(this.joints.head.quaternion).applyQuaternion(this.joints.neck.quaternion);
    this.update();
  }

  update(): void {
    const { joints } = this, { neck, head, chest, spine, hips, shoulderL, shoulderR } = joints;
    const round = (v: THREE.Vector3 | THREE.Quaternion) => v.toArray().map((x) => x.toFixed(4)).join();
    for (const j of [neck, head]) j.updateMatrix();
    const fromHead = neck.matrix.clone().multiply(head.matrix), pull = DOWN.clone().applyQuaternion(chest.quaternion.clone().premultiply(spine.quaternion).premultiply(hips.quaternion).invert());
    const arms = [shoulderL, shoulderR].map((j) => ({ from: this.share(j.position), along: DOWN.clone().applyQuaternion(j.quaternion) }));
    const key = [round(neck.quaternion), round(head.quaternion), round(pull), round(this.seen), ...arms.map((a) => round(a.along))].join(' ');
    if (key === this.done) return;
    this.done = key;

    const scale = new THREE.Vector3(...HEAD_SCALE), joint = new THREE.Vector3(...JOINT.head), back = fromHead.clone().invert();
    const onHead = (p: THREE.Vector3) => this.share(p.clone().sub(joint).multiply(scale).multiplyScalar(H).applyMatrix4(fromHead));
    const inHead = (p: THREE.Vector3) => p.clone().sub(new THREE.Vector3(...JOINT.chest)).multiplyScalar(H).applyMatrix4(back).divideScalar(H).divide(scale).add(joint);
    const nape = this.share(neck.position), skull = onHead(joint.clone().setY(0.80));
    // Cloth and skin it may not enter: how deep a point is in, and the way out.
    const out = (p: THREE.Vector3, field: (p: THREE.Vector3) => number, room: number): void => {
      const d = field(p);
      if (d >= room) return;
      const e = 0.002, slope = new THREE.Vector3(...([[e, 0, 0], [0, e, 0], [0, 0, e]] as const).map(([x, y, z]) => field(p.clone().add(new THREE.Vector3(x, y, z))) - d)).normalize();
      p.addScaledVector(slope, room - d);
    };
    const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number) => (p: THREE.Vector3): number => {
      const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq()));
      return p.distanceTo(ab.multiplyScalar(t).add(a)) - r;
    };
    const solids = [
      rod(nape, skull, 0.041), ...arms.map(({ from, along }) => rod(from, from.clone().addScaledVector(along, 0.15), 0.040)),
      (p: THREE.Vector3) => this.jaw(inHead(p)), this.trunk,
    ];
    const swing = new THREE.Quaternion().setFromUnitVectors(DOWN, pull);

    for (const { knots, free, short, heights, brush, sheet } of this.strands) {
      if (short) brush.root.matrix.copy(back); // all is worked out in the space of the chest
      const at = knots.map(({ at, head: share }) => at.clone().lerp(onHead(at), share));
      // The free end hangs from the shoulder.
      const pivot = at[free]?.clone(), rest = knots[free]?.at;
      for (let i = free + 1; i < KNOTS; i++) at[i]!.copy(knots[i]!.at).sub(rest!).applyQuaternion(swing).add(pivot!);
      const loose = knots.findIndex((k) => k.head < 0.98);
      if (loose > 0) for (let round = 0; round < 6; round++) {
        if (round) for (let i = loose; i < KNOTS - 1; i++) at[i]!.lerp(at[i - 1]!.clone().add(at[i + 1]!).multiplyScalar(0.5), 0.15);
        for (let i = loose; i < KNOTS; i++) {
          for (const s of solids) out(at[i]!, s, 0.0110);
          if (i > free) { const step = at[i]!.clone().sub(at[i - 1]!); at[i]!.copy(at[i - 1]!).addScaledVector(step.normalize(), knots[i]!.length); }
        }
      }
      const line = new THREE.CatmullRomCurve3(at, false, 'centripetal'), points = heights.map((_, i) => line.getPoint(i / (POINTS - 1)));
      const { size, length, from } = this.wave;
      brush.draw(points.map((p, i) => {
        const along = points[Math.min(POINTS - 1, i + 1)]!.clone().sub(points[Math.max(0, i - 1)]!).normalize(), down = from - heights[i]!;
        const side = along.cross(this.seen).normalize(), swell = ease(down, 0, 0.10) * size;
        return p.clone().addScaledVector(side, swell * Math.sin((down / length + (sheet.phase ?? 0)) * Math.PI * 2)).addScaledVector(this.seen, sheet.over);
      }), { ...sheet, widest: sheet.width }, this.seen);
    }
  }

  /** A place in the chest's space, in metres, as a share of the height of somebody who stands. */
  private share(p: THREE.Vector3): THREE.Vector3 { return p.clone().divideScalar(H).add(new THREE.Vector3(...JOINT.chest)); }
}
