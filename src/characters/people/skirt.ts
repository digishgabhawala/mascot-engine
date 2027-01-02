import * as THREE from 'three';
import type { JointName, Surface } from '../../engine/kit.ts';
import { egg, inkLine } from '../../shapes/index.ts';
import { ease, onSection, through, type Sections } from './form.ts';
import type { TopSheet } from './sheet.ts';
import { BONE, H, JOINT } from './size.ts';

type V3 = THREE.Vector3;
/** Threads that are worked out: across and down. Each square between them is drawn as FINE x FINE smaller ones. */
const ACROSS = 25, ROWS = 15, FINE = 4;
const DOWN = new THREE.Vector3(0, -1, 0), v3 = (x = 0, y = 0, z = 0): V3 => new THREE.Vector3(x, y, z);
/** Half the thickness of a usual thigh with the cloth on it, by distance from the hip, and how far its middle lies inside the line of the bone. */
const THIGH = through([[0, 0.0525], [0.05, 0.0480], [0.10, 0.0435], [0.146, 0.0395]]), INSIDE = through([[0, 0.005], [0.04, 0.004], [0.10, -0.001], [0.146, -0.002]]);
/** The seat, which stays where it is when a thigh moves. */
const SEAT = [egg([0.050, 0.354, -0.004], [0.0480, 0.0420, 0.0600]), egg([-0.050, 0.354, -0.004], [0.0480, 0.0420, 0.0600]), egg([0, 0.383, 0.002], [0.0940, 0.0440, 0.0655])];

/**
 * Cloth below the hips. A thread hangs the way the earth pulls it until it meets the thigh, then lies along it and drops
 * over the knee; behind, a seated person sits on it. Between the legs it is stretched from one to the other.
 * It is worked out afresh from the pose alone, in the space of the hips of somebody who stands, in shares of the height.
 */
export class Skirt {
  private readonly joints: Record<JointName, THREE.Object3D>;
  private readonly panels: Panel[];
  /** How thick the thighs are, as a share of the usual. */
  private readonly thigh: number;
  private done = '';

  constructor(joints: Record<JointName, THREE.Object3D>, sheet: TopSheet, trunk: Sections, host: Surface) {
    this.joints = joints;
    this.thigh = sheet.skirt!.thigh;
    this.panels = ([1, -1] as const).map((face) => new Panel(joints.hips, sheet, trunk, host, face));
    this.update();
  }

  update(): void {
    const { hips, hipL, hipR } = this.joints, turns = [hips, hipL, hipR].map((j) => j.quaternion);
    const key = turns.map((q) => q.toArray().map((x) => x.toFixed(4)).join()).join(' ');
    if (key === this.done) return;
    this.done = key;
    const pull = DOWN.clone().applyQuaternion(hips.quaternion.clone().invert());
    const legs = [hipR, hipL].map((joint, i): Leg => {
      const along = DOWN.clone().applyQuaternion(joint.quaternion), raised = (Math.atan2(along.z, -along.y) * 180) / Math.PI, side = i ? 1 : -1;
      // Trousers are wider where a leg is bent, so the cloth keeps the full distance from a raised one.
      const bent = ease(Math.abs(raised), 12, 30), share = this.thigh + (1 - this.thigh) * bent;
      return { side, from: v3(side * JOINT.hip[0], JOINT.hip[1], JOINT.hip[2]), along, turn: new THREE.Quaternion().setFromUnitVectors(DOWN, along), raised, thick: (t) => THIGH(t) * share + 0.005 * bent * (1 - ease(t, 0.03, 0.07)), inside: (t) => INSIDE(t) * (1 - bent) };
    });
    for (const panel of this.panels) panel.hang(pull, legs);
  }
}

interface Leg { /** 1 = left. */ side: number; from: V3; along: V3; turn: THREE.Quaternion; /** Degrees to the front. */ raised: number;
  /** By distance from the hip: half its thickness, and how far its middle lies inside the line of the bone. */
  thick: (t: number) => number; inside: (t: number) => number }

class Panel {
  /** 1 = in front, -1 = behind. */
  private readonly face: 1 | -1;
  private readonly rest: V3[][];
  private readonly geometry = new THREE.BufferGeometry();
  private readonly lines: { geometry: THREE.BufferGeometry; at: readonly (readonly [number, number])[] }[] = [];

  constructor(host: THREE.Object3D, sheet: TopSheet, trunk: Sections, surface: Surface, face: 1 | -1) {
    const { from, hem, slit, stitch } = sheet.skirt!;
    this.face = face;
    const degrees = (u: number, v: number) => (face > 0 ? 0 : 180) + u * (91 - (slit + 2) * ease(v, 0.30, 1));
    const high = (u: number, v: number) => from + (hem + 0.004 * u * u - from) * v;
    this.rest = Array.from({ length: ROWS }, (_, i) => Array.from({ length: ACROSS }, (_, j) => {
      const u = (2 * j) / (ACROSS - 1) - 1, v = i / (ROWS - 1), p = onSection(trunk, high(u, v), degrees(u, v));
      // It comes out from under the hem of the trunk.
      return p.multiply(v3(1, 1, 1).addScaledVector(v3(1, 0, 1), -0.03 + 0.04 * ease(v, 0.04, 0.22)));
    }));
    const rows = (ROWS - 1) * FINE + 1, columns = (ACROSS - 1) * FINE + 1, index: number[] = [], mask: number[] = [];
    const flank = through(sheet.flank), low = Math.min(...sheet.flank.map((f) => f[1])) + 0.006;
    for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) {
      const u = (2 * j) / (columns - 1) - 1, v = i / (rows - 1), around = 180 - Math.abs(180 - Math.abs(degrees(u, v)));
      // The dark flank of the trunk goes on, and folds rise from the hem like narrow leaves.
      const leaf = Math.max(...FOLDS.map(([at, lean, wide, tall]) => (wide * ease(v, 1 - tall, 1.25) - Math.abs(u - at - lean * (1 - v))) * 14));
      mask.push(0.5 + Math.max((flank(around) - Math.max(low, high(u, v))) * 50, leaf));
      if (i && j) {
        const d = i * columns + j, c = d - 1, b = d - columns, a = b - 1;
        index.push(a, c, b, b, c, d);
      }
    }
    this.geometry.setIndex(index);
    for (const name of ['position', 'normal']) this.geometry.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(rows * columns * 3), 3));
    this.geometry.setAttribute('shadowMask', new THREE.Float32BufferAttribute(mask, 1));
    const mesh = new THREE.Mesh(this.geometry, surface);
    mesh.name = 'hanging';
    mesh.frustumCulled = false;
    host.add(mesh);
    // Stitches along the hem and up the slits.
    const s = stitch / (from - hem), e = stitch / 0.16, path = [...range(0.16, 1 - s, 14).map((v) => [-1 + e, v] as const), ...range(-1 + e, 1 - e, 60).map((u) => [u, 1 - s] as const), ...range(1 - s, 0.16, 14).map((v) => [1 - e, v] as const)];
    const line = inkLine(path.map(([u, v], i) => ({ at: v3(u, v, i * 1e-3), normal: v3(0, 0, 1) })), { host: surface, width: 'fine', taper: [0.06, 0.06] });
    line.frustumCulled = false;
    host.add(line);
    this.lines.push({ geometry: line.geometry, at: path.slice(1).flatMap((p, i) => [path[i]!, p]) });
  }

  hang(pull: V3, legs: readonly Leg[]): void {
    const { rest, face } = this, swing = new THREE.Quaternion().setFromUnitVectors(DOWN, pull);
    const at = rest.map((row) => row.map((p) => p.clone()));
    const lengths = rest.map((row, i) => row.map((p, j) => (i ? p.distanceTo(rest[i - 1]![j]!) : 0)));
    for (let j = 0; j < ACROSS; j++) {
      const top = rest[0]![j]!, left = ease(top.x, -0.034, 0.034);
      const paths = legs.map(({ from, along, turn, raised, thick, inside }, k) => {
        if (k ? left === 0 : left === 1) return undefined;
        // The thigh is round: a thread beside it hangs past it, unless the thigh is raised and the cloth lies on it.
        const wide = thick(0.05), beside = Math.min(1, Math.max(0, (k ? top.x : -top.x) - JOINT.hip[0] + inside(0)) / wide), flat = ease(Math.abs(raised), 25, 60);
        const out = v3(0, 0, face).applyQuaternion(turn), towards = pull.dot(out), room = wide * (flat + (1 - flat) * Math.sqrt(1 - beside * beside));
        const gap = top.clone().sub(from).dot(out) - room, meets = gap <= 0 ? 0 : towards < -1e-3 ? gap / -towards : Infinity;
        // Seated, the cloth behind goes forward under the thighs.
        const under = face < 0 ? ease(raised, 38, 82) : 0;
        let gone = 0;
        return rest.map((row, i) => {
          const p = row[j]!;
          gone += lengths[i]![j]!;
          const q = p.clone().sub(top).applyQuaternion(swing).add(top);
          if (gone > meets) {
            const start = top.clone().addScaledVector(pull, meets), first = start.clone().sub(from).dot(along), over = Math.max(0, first + gone - meets - BONE.thigh);
            q.copy(start).addScaledVector(along, gone - meets - over).addScaledVector(pull, over).addScaledVector(out, Math.max(0, -gap) * ease(gone, 0, 0.03));
          }
          if (under > 0) q.lerp(p.clone().sub(from).applyQuaternion(turn).add(from), under * ease(i / (ROWS - 1), 0, 0.45));
          return q;
        });
      });
      for (let i = 1; i < ROWS; i++) {
        const [r, l] = [paths[0]?.[i], paths[1]?.[i]];
        at[i]![j]!.copy(r && l ? r.clone().lerp(l, left) : (r ?? l)!);
      }
    }
    // Evened out, kept off the legs, and no longer or shorter than it is.
    const step = v3(), middle = v3();
    const keepOff = (p: V3): void => {
      for (const { side, from, along, thick, inside } of legs) {
        const t = Math.max(0, Math.min(BONE.thigh, step.copy(p).sub(from).dot(along))), r = thick(t) + 0.001;
        const away = step.copy(p).sub(from).addScaledVector(along, -t), d = away.setX(away.x + side * inside(t)).length();
        if (d < r && d > 1e-5) p.addScaledVector(away, r / d - 1);
      }
      for (const part of SEAT) {
        const d = part(p.x, p.y, p.z), e = 0.001;
        if (d < 0) p.addScaledVector(step.set(part(p.x + e, p.y, p.z) - d, part(p.x, p.y + e, p.z) - d, part(p.x, p.y, p.z + e) - d).normalize(), -d);
      }
    };
    for (let round = 0; round < 8; round++) {
      for (let i = 1; i < ROWS; i++) for (let j = 0; j < ACROSS; j++) {
        const p = at[i]![j]!, a = at[i]![Math.max(0, j - 1)]!, b = at[i]![Math.min(ACROSS - 1, j + 1)]!;
        if (i > 1 && j && j < ACROSS - 1) p.lerp(middle.copy(a).add(b).multiplyScalar(0.5), 0.25);
        if (i > 1 && i < ROWS - 1) p.lerp(middle.copy(at[i - 1]![j]!).add(at[i + 1]![j]!).multiplyScalar(0.5), 0.2);
        keepOff(p);
        const before = at[i - 1]![j]!;
        step.copy(p).sub(before);
        p.copy(before).addScaledVector(step.normalize(), lengths[i]![j]!);
      }
    }
    for (let i = 1; i < ROWS; i++) at[i]!.forEach(keepOff);
    this.draw(at);
  }

  /** Lays the fine mesh through the threads. */
  private draw(at: V3[][]): void {
    const rows = (ROWS - 1) * FINE + 1, columns = (ACROSS - 1) * FINE + 1;
    const between = (a: V3, b: V3, c: V3, d: V3, t: number): V3 => v3(...(['x', 'y', 'z'] as const).map((k) =>
      0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
    const finer = (line: V3[]): V3[] => Array.from({ length: (line.length - 1) * FINE + 1 }, (_, i) => {
      const k = Math.min(line.length - 2, Math.floor(i / FINE)), pick = (n: number) => line[n] ?? (n < 0 ? line[0]!.clone().multiplyScalar(2).sub(line[1]!) : line.at(-1)!.clone().multiplyScalar(2).sub(line.at(-2)!));
      return between(pick(k - 1), line[k]!, line[k + 1]!, pick(k + 2), i / FINE - k);
    });
    const wide = at.map(finer), fine = Array.from({ length: columns }, (_, j) => finer(wide.map((row) => row[j]!)));
    const position = this.geometry.getAttribute('position'), normal = this.geometry.getAttribute('normal');
    for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) {
      const p = fine[j]![i]!, across = fine[Math.min(columns - 1, j + 1)]![i]!.clone().sub(fine[Math.max(0, j - 1)]![i]!), down = fine[j]![Math.min(rows - 1, i + 1)]!.clone().sub(fine[j]![Math.max(0, i - 1)]!);
      const n = down.cross(across).normalize();
      position.setXYZ(i * columns + j, p.x * H, (p.y - JOINT.hips[1]) * H, p.z * H);
      normal.setXYZ(i * columns + j, n.x, n.y, n.z);
    }
    for (const { geometry, at: places } of this.lines) {
      const to = geometry.getAttribute('position'), up = geometry.getAttribute('normal');
      places.forEach(([u, v], k) => {
        const n = Math.round(v * (rows - 1)) * columns, x = ((u + 1) / 2) * (columns - 1), j = Math.min(columns - 2, Math.floor(x)), t = x - j;
        for (const [target, source] of [[to, position], [up, normal]] as const) target.setXYZ(k, ...([0, 1, 2].map((c) => source.array[(n + j) * 3 + c]! * (1 - t) + source.array[(n + j + 1) * 3 + c]! * t) as [number, number, number]));
      });
      to.needsUpdate = up.needsUpdate = true;
      geometry.boundingBox = geometry.boundingSphere = null;
    }
    position.needsUpdate = normal.needsUpdate = true;
    this.geometry.boundingBox = this.geometry.boundingSphere = null;
  }
}

/** Shaded folds: place across (-1 to 1), how far they lean on their way up, half width at the hem, how far up they go. */
const FOLDS: readonly (readonly [number, number, number, number])[] = [[-0.50, -0.10, 0.085, 0.72], [0.06, 0.06, 0.060, 0.50], [0.50, 0.12, 0.095, 0.82]];

const range = (a: number, b: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
