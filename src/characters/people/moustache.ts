import * as THREE from 'three';
import { surface } from '../../engine/kit.ts';
import { SurfaceProjector, mirrored } from '../../shapes/index.ts';
import { ribbon, strip, through, type P3 } from './form.ts';
import type { Turn } from './head.ts';
import type { MoustacheSheet, Sheet } from './sheet.ts';
import { H, JOINT, fromFront, seat } from './size.ts';

/** A combed moustache: two halves that part under the nose and lie on the upper lip, thick enough to show from the side. */
export class Moustache {
  readonly root = new THREE.Group();
  private readonly turn: Turn;
  private readonly parts: { mesh: THREE.Mesh; rest: THREE.BufferAttribute }[];

  constructor({ line, high, off, streaks }: MoustacheSheet, { hair: { tone } }: Sheet, face: THREE.BufferGeometry, turn: Turn) {
    this.turn = turn;
    const skin = new SurfaceProjector(face), wide = through(high), out = new THREE.Vector3();
    const path = line.map(([x, seen]): P3 => {
      const y = fromFront(seen, 0.095), on = skin.point(x * H, (y - JOINT.head[1]) * H);
      if (!on) throw new Error(`The moustache leaves the face at ${x}, ${seen}`);
      return [x, y, on.position.z / H + 0.001];
    });
    const half = ribbon({
      path, width: wide, thick: (t) => off * 2 * Math.min(1, 0.55 + t * 2, (1 - t) * 2.4 + 0.12), segments: 40, sides: 20,
      out: (at) => out.set(at.x * 0.9, 0.012, 0.055).normalize(),
    });
    const host = surface({ ...tone, region: 'hair', edge: 'medium', fold: 'none', shadowAt: -0.35, drops: 0.008 });
    const light = surface({ color: tone.light, region: 'hair', edge: 'none', fold: 'none', shadowAt: -1, receives: false, layer: 2 });
    const marks = streaks.map(([v, from, to, w]) => strip((k, side) => {
      const t = from + (to - from) * k;
      return half.on(t, v + (side * w * Math.sin(Math.PI * k) ** 0.75) / Math.max(0.003, wide(t)));
    }));
    this.parts = [half.geometry, ...marks].flatMap((g, i) => {
      const left = seat(g, JOINT.head);
      return [left, mirrored(left)].map((g) => ({ mesh: new THREE.Mesh(g, i ? light : host), rest: g.getAttribute('position').clone() as THREE.BufferAttribute }));
    });
    this.root.add(...this.parts.map((p) => p.mesh));
  }

  look(yaw: number): void { for (const { mesh, rest } of this.parts) this.turn(mesh.geometry, yaw, rest); }
}
