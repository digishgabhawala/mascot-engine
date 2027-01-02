import * as THREE from 'three';
import type { Surface } from '../../engine/kit.ts';
import { inkLine } from '../../shapes/index.ts';
import { strip, type OnForm, type P3 } from './form.ts';
import type { Lock } from './sheet.ts';
import { H, JOINT } from './size.ts';

/** Middle of the head: hair lies round it. */
export const MIDDLE = new THREE.Vector3(0, 0.885, 0.01);
/** Points along a lock and round its section. */
export const STEPS = 36;
const ROUND = 10;

/** How a brush stroke is drawn along its curve. */
export type Paint = Pick<Lock, 'narrow' | 'root' | 'under' | 'shaded' | 'rim' | 'streaks'> & { widest: number };

/** One brush stroke that shows its broad side to the viewer. Its points are worked out afresh for every angle; which point is joined to which never changes. */
export class Brush {
  readonly root = new THREE.Group();
  private readonly shape = new THREE.BufferGeometry();
  private readonly host: Surface;
  private readonly light: Surface;
  private readonly steps: number;
  private readonly lie: { joint: THREE.Vector3; middle: THREE.Vector3; lean: number };

  /** `joint`: its root hangs there. `lean`: how much it turns from the viewer towards its true lie, away from `middle`. */
  constructor(host: Surface, light: Surface, steps: number, { joint = JOINT.head as P3, middle = MIDDLE, lean = 0.25 } = {}) {
    this.host = host;
    this.light = light;
    this.steps = steps;
    this.lie = { joint: new THREE.Vector3(...joint), middle, lean };
    const index: number[] = [];
    for (let i = 0; i < steps; i++) for (let j = 0; j < ROUND; j++) {
      const a = i * ROUND + j, b = i * ROUND + ((j + 1) % ROUND), c = a + ROUND, d = b + ROUND;
      index.push(a, c, b, b, c, d);
    }
    for (let j = 1; j < ROUND - 1; j++) index.push(0, j, j + 1); // closes the root
    this.shape.setIndex(index);
    for (const [name, size] of [['position', 3], ['normal', 3], ['lineScale', 1], ['shadowMask', 1]] as const) {
      this.shape.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array((steps + 1) * ROUND * size), size));
    }
    const mesh = new THREE.Mesh(this.shape, host);
    mesh.frustumCulled = false;
    this.root.add(mesh);
  }

  /** `flat`: 0 to 1, how far its lines have faded. `far`: 0 to 1, how much its other edge needs a line too. */
  draw(points: readonly THREE.Vector3[], { widest, narrow = 0.45, root: atRoot = 0.55, under, shaded = 0.35, rim, streaks = [] }: Paint, viewer: THREE.Vector3, flat = 0, far = 0) {
    const { shape, steps, lie: { joint, middle, lean } } = this;
    const curve = new THREE.CatmullRomCurve3([...points], false, 'centripetal');
    curve.arcLengthDivisions = Math.max(120, points.length * 4);
    const length = curve.getLength();
    const wide = (t: number): number => {
      const swell = atRoot + (1 - atRoot) * Math.sin(Math.min(1, t / Math.max(0.2, narrow)) * Math.PI / 2);
      const run = Math.max(0, (t - narrow) / (1 - narrow));
      return widest * swell * Math.max(0.004, 1 - run ** 1.3);
    };
    const frame = (t: number) => {
      const at = curve.getPointAt(t), along = curve.getTangentAt(t);
      // Faces the viewer, with a little of its true lie so that a lock pointing at him does not twist.
      const up = at.clone().sub(middle).normalize().multiplyScalar(lean).add(viewer);
      up.addScaledVector(along, -up.dot(along)).normalize();
      return { at, along, up, side: along.clone().cross(up) };
    };
    const put = ({ at, up, side: s }: ReturnType<typeof frame>, w: number, v: number, dome: number): OnForm => ({
      at: at.clone().addScaledVector(s, (v * w) / 2).addScaledVector(up, dome * w * 0.07),
      normal: up.clone().addScaledVector(s, v * 0.3).normalize(),
    });
    const metres = ({ at, normal }: OnForm): OnForm => ({ at: at.sub(joint).multiplyScalar(H), normal });

    const position = shape.getAttribute('position'), normal = shape.getAttribute('normal'), scale = shape.getAttribute('lineScale'), shadow = shape.getAttribute('shadowMask');
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, f = frame(t), w = wide(t), band = 2 * shaded * Math.sin(Math.PI * Math.min(1, 0.05 + t * 0.97)) ** 0.8;
      for (let j = 0; j < ROUND; j++) {
        const a = (j / ROUND) * Math.PI * 2, v = Math.cos(a), n = i * ROUND + j;
        const { at, normal: out } = metres(put(f, w, v, Math.sin(a)));
        position.setXYZ(n, at.x, at.y, at.z);
        normal.setXYZ(n, Math.sin(a) < -0.01 ? -out.x : out.x, Math.sin(a) < -0.01 ? -out.y : out.y, Math.sin(a) < -0.01 ? -out.z : out.z);
        scale.setX(n, Math.min(1, ((1 - t) * length) / 0.034)); // the outline runs out to a point
        shadow.setX(n, 0.5 + (v * under - (1 - band)) * 3);
      }
    }
    for (const a of [position, normal, scale, shadow]) a.needsUpdate = true;
    shape.computeBoundingSphere();
    shape.computeBoundingBox();

    for (const old of this.root.children.slice(1)) { (old as THREE.Mesh).geometry.dispose(); old.removeFromParent(); }
    const on = (t: number, v: number) => put(frame(t), wide(t), v, Math.sqrt(Math.max(0, 1 - v * v)));
    for (const [v, from, to, w] of streaks) {
      this.root.add(new THREE.Mesh(strip((s, edge) => {
        const t = from + (to - from) * s, half = (w / 2) * (1 - flat) * Math.sin(Math.PI * s) ** 0.75;
        return metres(on(t, v * under + (edge * half * 2) / Math.max(0.004, wide(t))));
      }, 20), this.light));
    }
    if (rim) {
      const [from, to, w] = rim;
      const pen = (a: number, b: number, v: number, thick: number, taper: readonly [number, number]) =>
        this.root.add(inkLine(Array.from({ length: 29 }, (_, i) => metres(on(a + ((b - a) * i) / 28, v))), { host: this.host, width: thick * H * (1 - flat), taper, layer: 16 }));
      pen(from, to, 0.93 * under, w, [0.25, 0.45]);
      if (far > 0) pen(0.55, 0.985, -0.93 * under, w * 0.8 * far, [0.5, 0.5]); // sets the tip off where it lies over other hair
    }
    return { frame, wide, length };
  }
}
