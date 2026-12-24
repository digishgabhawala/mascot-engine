import * as THREE from 'three';
import type { Surface } from '../engine/surface.ts';
import { inkLine, type StrokeOptions } from './onSurface.ts';

export interface Ring {
  /** Metres along the limb from the first joint. May be negative to reach back into the body. */
  at: number;
  /** Radius, or [sideways, front-to-back] radii. */
  r: number | readonly [number, number];
  /** Moves the ring off the bone: [sideways, front-to-back]. */
  shift?: readonly [number, number];
}

export type LimbEnd = 'round' | 'flat' | 'open';

export interface LimbOptions {
  /**
   * The joint chain, for example [shoulder, elbow, wrist], or upwards: [hips, spine, chest] for a torso.
   * Each must sit straight below (or straight above) the one before.
   */
  joints: readonly THREE.Object3D[];
  /** Thickness along the limb. Values between rings are smoothly filled in. */
  rings: readonly Ring[];
  surface: Surface;
  /** How far before and after a joint the bend is spread, in metres. Default: 1.1 x the thickness there. */
  bend?: number;
  /**
   * 'round' closes the end with a dome. 'flat' closes it with a disc: right for a sleeve, trouser leg
   * or shirt hem, where the arm or leg comes out of a plain dark opening. 'open' leaves a real hole.
   */
  start?: LimbEnd;
  end?: LimbEnd;
  /** Extra radius in metres at an angle (radians, 0 = front, + towards +X) and distance: cloth folds. */
  wrinkle?: (angle: number, at: number) => number;
  /** Mesh fineness in metres along the limb, and number of sides. */
  step?: number;
  sides?: number;
}

/** A place inside a bend: direction and distance to the pivot, the hinge axis, and how far through (0..1). */
interface Bent { inward: THREE.Vector3; hinge: THREE.Vector3; room: number; along: number }

/**
 * A tube that follows a chain of joints and stays smooth however far they bend.
 *
 * It is modelled once as a straight limb along Y from the first joint ("rest space").
 * `update()` then lays it along the bent chain, turning each joint into an arc, so an elbow
 * keeps its thickness instead of collapsing. Flat shapes and pen lines made in rest space
 * can be added with `attach()` and bend with it.
 */
export class Limb {
  /** To use `paintShadow` or `lineScale` on `mesh.geometry`, do it while building the mascot, before the first pose. */
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, Surface>;
  /** Unbent copy, for projecting flat shapes and lines onto. */
  readonly rest: THREE.BufferGeometry;
  private readonly joints: readonly THREE.Object3D[];
  /** -1 for a limb that hangs down, 1 for one that stands up. */
  private readonly up: 1 | -1;
  private readonly options: LimbOptions;
  private readonly bend: number[];
  /** Bone lengths at rest, so a pose may stretch a bone. */
  private readonly lengths: number[];
  private readonly parts: { position: THREE.BufferAttribute; normal: THREE.BufferAttribute; restPosition: Float32Array; restNormal: Float32Array; geometry: THREE.BufferGeometry }[] = [];

  constructor(options: LimbOptions) {
    this.options = options;
    this.joints = options.joints;
    this.up = (options.joints[1]?.position.y ?? -1) > 0 ? 1 : -1;
    this.rest = tubeFromRings(options, this.up);
    const radius = ringReader(options.rings);
    let at = 0;
    this.lengths = options.joints.map((j, i) => (i ? j.position.length() : 0));
    this.bend = options.joints.map((j, i) => {
      if (i === 0) return 0;
      const length = j.position.length();
      if (Math.hypot(j.position.x, j.position.z) > 1e-4 * length || j.position.y * this.up < 0) throw new Error(`Limb: joint ${j.name || i} must sit straight above or below its parent (x = z = 0)`);
      at += length;
      const next = options.joints[i + 1]?.position.length() ?? Infinity;
      const r = radius(at);
      return Math.min(options.bend ?? 1.1 * Math.max(r.rx, r.rz), length * 0.49, next * 0.49);
    });
    this.mesh = new THREE.Mesh(this.rest.clone(), options.surface);
    this.mesh.frustumCulled = false;
    this.joints[0]!.add(this.mesh);
    this.track(this.mesh.geometry);
    this.update();
  }

  /** Adds something made in rest space (a decal or stroke on `rest`) so that it bends too. */
  attach<T extends THREE.Mesh | THREE.LineSegments>(part: T): T {
    part.frustumCulled = false;
    this.joints[0]!.add(part);
    this.track(part.geometry);
    this.update();
    return part;
  }

  /**
   * A pen line round the limb at a distance along it, for example stitching a little before a hem.
   * The hem itself needs none: it gets the outline. `from`/`to` in degrees (0 = front) draw only a part.
   */
  ring(at: number, { from = -180, to = 180, ...line }: Omit<StrokeOptions, 'host'> & { from?: number; to?: number } = {}): THREE.LineSegments {
    const read = ringReader(this.options.rings);
    const steps = 96;
    const point = (where: number, angle: number) => {
      const c = read(where), extra = this.options.wrinkle?.(angle, where) ?? 0;
      return new THREE.Vector3(c.cx + Math.sin(angle) * (c.rx + extra), this.up * where, c.cz + Math.cos(angle) * (c.rz + extra));
    };
    const path = Array.from({ length: steps + 1 }, (_, i) => {
      const angle = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
      const here = point(at, angle);
      const around = point(at, angle + 0.02).sub(point(at, angle - 0.02));
      return { at: here, normal: around.cross(new THREE.Vector3(0, 1, 0)).normalize() };
    });
    return this.attach(inkLine(path, { host: this.mesh.material, ...line }));
  }

  /** Call after the joints have moved. */
  update(): void {
    const at = this.frames();
    const p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), centre = new THREE.Vector3();
    for (const part of this.parts) {
      const { restPosition, restNormal, position, normal } = part;
      for (let i = 0; i < position.count; i++) {
        const bent = at(this.up * restPosition[i * 3 + 1]!, centre, q);
        p.set(restPosition[i * 3]!, 0, restPosition[i * 3 + 2]!).applyQuaternion(q);
        n.fromArray(restNormal, i * 3).applyQuaternion(q);
        if (bent) this.easeInside(p, n, bent);
        p.add(centre);
        position.setXYZ(i, p.x, p.y, p.z);
        normal.setXYZ(i, n.x, n.y, n.z);
      }
      position.needsUpdate = true;
      normal.needsUpdate = true;
      part.geometry.boundingBox = null;
      part.geometry.boundingSphere = null;
    }
  }

  /**
   * The inside of a tight bend. Points stop at the pivot instead of folding over it (the rest is
   * hidden where the two halves overlap), and the dimple this leaves at the sides is filled and
   * shaded flat, so an elbow or knee has one clean crease and no dark spot.
   */
  private easeInside(p: THREE.Vector3, n: THREE.Vector3, { inward, hinge, room, along }: Bent): void {
    const size = p.length(), towards = p.dot(inward);
    if (towards <= 0) return;
    if (towards > room) p.addScaledVector(inward, room - towards);
    if (size <= room) return;
    const near = Math.min(1, towards / room);
    const ease = Math.sin(Math.PI * along) * near * near * (3 - 2 * near) * Math.min(1, (size / room - 1) * 4);
    const fill = Math.min(1.5, size / Math.sqrt(size * size - (near * room) ** 2)) - 1;
    p.addScaledVector(hinge, p.dot(hinge) * fill * ease);
    n.addScaledVector(inward, -n.dot(inward) * ease).normalize();
  }

  private track(geometry: THREE.BufferGeometry): void {
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
    this.parts.push({
      geometry, position, normal,
      restPosition: Float32Array.from(position.array), restNormal: Float32Array.from(normal.array),
    });
  }

  /**
   * Returns a function: distance along the limb -> centre point and orientation there. Its result
   * describes the bend at that place, or is null where the limb is straight.
   */
  private frames(): (s: number, centre: THREE.Vector3, q: THREE.Quaternion) => Bent | null {
    const axis = new THREE.Vector3(0, this.up, 0);
    const joints = this.joints.map((_, i) => ({ s: 0, at: new THREE.Vector3(), q: new THREE.Quaternion(), bend: this.bend[i]! }));
    for (let i = 1; i < joints.length; i++) {
      const parent = joints[i - 1]!, here = joints[i]!, joint = this.joints[i]!;
      here.at.copy(joint.position).applyQuaternion(parent.q).add(parent.at);
      here.q.copy(parent.q).multiply(joint.quaternion);
      here.s = parent.s + joint.position.length();
    }
    const corners = joints.slice(1).map((here, i) => {
      const parent = joints[i]!;
      const from = axis.clone().applyQuaternion(parent.q);
      const to = axis.clone().applyQuaternion(here.q);
      const angle = from.angleTo(to);
      const hinge = from.clone().cross(to);
      if (hinge.lengthSq() < 1e-12) hinge.set(1, 0, 0).applyQuaternion(parent.q);
      hinge.normalize();
      const swing = new THREE.Quaternion().setFromAxisAngle(hinge, angle);
      const twist = swing.clone().multiply(parent.q).invert().multiply(here.q);
      const inward = hinge.clone().cross(from).normalize();
      return { from, angle, hinge, inward, twist, radius: angle > 1e-4 ? here.bend / Math.tan(angle / 2) : 0 };
    });
    const starts = this.lengths.map((_, i) => this.lengths.slice(0, i + 1).reduce((a, b) => a + b, 0));
    /** Distance on the unstretched limb -> distance on the limb as it is now. */
    const stretched = (s: number): number => {
      let i = 1;
      while (i < starts.length && s > starts[i]!) i++;
      if (s <= 0) return s;
      if (i >= starts.length) return joints.at(-1)!.s + s - starts.at(-1)!;
      return joints[i - 1]!.s + ((s - starts[i - 1]!) * (joints[i]!.s - joints[i - 1]!.s)) / this.lengths[i]!;
    };
    const none = new THREE.Quaternion(), turn = new THREE.Quaternion(), roll = new THREE.Quaternion();
    const bent: Bent = { inward: new THREE.Vector3(), hinge: new THREE.Vector3(), room: 0, along: 0 };
    return (rest, centre, q) => {
      const s = stretched(rest);
      let bone = 0;
      for (let i = 1; i < joints.length; i++) {
        const here = joints[i]!;
        if (s >= here.s + here.bend) { bone = i; continue; }
        if (s <= here.s - here.bend) break;
        const c = corners[i - 1]!;
        const t = (s - (here.s - here.bend)) / (2 * here.bend);
        centre.copy(here.at).addScaledVector(c.from, -here.bend);
        if (c.angle > 1e-4) centre.addScaledVector(c.from, c.radius * Math.sin(c.angle * t)).addScaledVector(c.inward, c.radius * (1 - Math.cos(c.angle * t)));
        else centre.addScaledVector(c.from, 2 * here.bend * t);
        turn.setFromAxisAngle(c.hinge, c.angle * t);
        roll.slerpQuaternions(none, c.twist, t);
        q.copy(turn).multiply(joints[i - 1]!.q).multiply(roll);
        if (c.angle <= 1e-4) return null;
        bent.inward.copy(c.inward).applyQuaternion(turn);
        bent.hinge.copy(c.hinge);
        bent.room = c.radius * 0.98;
        bent.along = t;
        return bent;
      }
      const b = joints[bone]!;
      q.copy(b.q);
      centre.copy(axis).applyQuaternion(b.q).multiplyScalar(s - b.s).add(b.at);
      return null;
    };
  }
}

/** Smooth interpolation through the rings that never overshoots (monotone cubic). */
function ringReader(rings: readonly Ring[]): (at: number) => { rx: number; rz: number; cx: number; cz: number } {
  const sorted = [...rings].sort((a, b) => a.at - b.at);
  if (sorted.length < 2) throw new Error('A limb needs at least two rings');
  const xs = sorted.map((r) => r.at);
  const read = (pick: (r: Ring) => number) => {
    const ys = sorted.map(pick);
    const slope = xs.slice(1).map((x, i) => (ys[i + 1]! - ys[i]!) / (x - xs[i]!));
    const m = xs.map((_, i) => {
      const a = slope[i - 1], b = slope[i];
      if (a === undefined || b === undefined) return a ?? b ?? 0;
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    });
    return (x: number): number => {
      if (x <= xs[0]!) return ys[0]!;
      if (x >= xs.at(-1)!) return ys.at(-1)!;
      let i = 0;
      while (x > xs[i + 1]!) i++;
      const h = xs[i + 1]! - xs[i]!, t = (x - xs[i]!) / h;
      return (2 * t ** 3 - 3 * t ** 2 + 1) * ys[i]! + (t ** 3 - 2 * t ** 2 + t) * h * m[i]!
        + (3 * t ** 2 - 2 * t ** 3) * ys[i + 1]! + (t ** 3 - t ** 2) * h * m[i + 1]!;
    };
  };
  const rx = read((r) => (typeof r.r === 'number' ? r.r : r.r[0]));
  const rz = read((r) => (typeof r.r === 'number' ? r.r : r.r[1]));
  const cx = read((r) => r.shift?.[0] ?? 0), cz = read((r) => r.shift?.[1] ?? 0);
  return (at) => ({ rx: rx(at), rz: rz(at), cx: cx(at), cz: cz(at) });
}

function tubeFromRings({ rings, start = 'round', end = 'round', wrinkle, step = 0.008, sides = 40 }: LimbOptions, up: 1 | -1): THREE.BufferGeometry {
  const read = ringReader(rings);
  const first = Math.min(...rings.map((r) => r.at)), last = Math.max(...rings.map((r) => r.at));
  // Each row: distance along the limb and a scale that shrinks to zero over a dome.
  const rows: { at: number; scale: number; read: number }[] = [];
  const domeSteps = 10;
  if (start === 'round') {
    const r = Math.min(read(first).rx, read(first).rz);
    for (let i = 0; i < domeSteps; i++) {
      const a = (i / domeSteps) * Math.PI / 2;
      rows.push({ at: first - r * Math.cos(a), scale: Math.sin(a), read: first });
    }
  }
  const count = Math.max(2, Math.ceil((last - first) / step));
  for (let i = 0; i <= count; i++) rows.push({ at: first + ((last - first) * i) / count, scale: 1, read: first + ((last - first) * i) / count });
  if (end === 'round') {
    const r = Math.min(read(last).rx, read(last).rz);
    for (let i = domeSteps - 1; i >= 0; i--) {
      const a = (i / domeSteps) * Math.PI / 2;
      rows.push({ at: last + r * Math.cos(a), scale: Math.sin(a), read: last });
    }
  }
  const point = (row: number, side: number, out: THREE.Vector3): THREE.Vector3 => {
    const { at, scale, read: where } = rows[row]!;
    const angle = (side / sides) * Math.PI * 2;
    const c = read(where);
    const extra = wrinkle ? wrinkle(Math.atan2(Math.sin(angle), Math.cos(angle)), where) : 0;
    return out.set(c.cx + Math.sin(angle) * (c.rx + extra) * scale, up * at, c.cz + Math.cos(angle) * (c.rz + extra) * scale);
  };
  const position: number[] = [], normal: number[] = [], index: number[] = [];
  const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < rows.length; i++) for (let j = 0; j <= sides; j++) {
    point(i, j, p);
    if (rows[i]!.scale === 0) normal.push(0, i === 0 ? -up : up, 0);
    else {
      point(i, j + 0.5, a).sub(point(i, j - 0.5, b));
      point(Math.min(i + 1, rows.length - 1), j, c).sub(point(Math.max(i - 1, 0), j, d));
      const n = c.cross(a).multiplyScalar(-up).normalize();
      normal.push(n.x, n.y, n.z);
    }
    position.push(p.x, p.y, p.z);
    if (i && j) {
      const v = i * (sides + 1) + j, u = v - sides - 1;
      if (up < 0) index.push(u - 1, v - 1, u, u, v - 1, v);
      else index.push(u - 1, u, v - 1, u, v, v - 1);
    }
  }
  for (const [cap, row, out] of [[start, 0, -up], [end, rows.length - 1, up]] as const) {
    if (cap !== 'flat') continue;
    const middle = position.length / 3;
    const c = read(rows[row]!.read);
    position.push(c.cx, up * rows[row]!.at, c.cz);
    normal.push(0, out, 0);
    for (let j = 0; j <= sides; j++) {
      point(row, j, p);
      position.push(p.x, p.y, p.z);
      normal.push(0, out, 0);
      if (j) index.push(middle, ...(out > 0 ? [middle + j, middle + j + 1] : [middle + j + 1, middle + j]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}
