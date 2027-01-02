import * as THREE from 'three';
import { surface } from '../../engine/kit.ts';
import { SurfaceProjector } from '../../shapes/index.ts';
import { ease, gridMesh, type Sections } from './form.ts';
import type { PocketSheet, TopSheet } from './sheet.ts';
import { H, JOINT, seat } from './size.ts';

const ROWS = 30, ACROSS = 72, THICK = 0.0030;

/**
 * The front pocket of a hoodie: a cloth of its own, sewn on above and below. At its slanted sides it stands off,
 * so a hand goes in behind it. In the space of the hips, in metres.
 */
export function pouchOf({ low, corner, top, gape }: PocketSheet, { tone }: TopSheet, trunk: Sections): { mesh: THREE.Mesh; lines: THREE.LineSegments[] } {
  const half = (y: number): number => (y < corner[1] ? corner[0] : corner[0] + ((top[0] - corner[0]) * (y - corner[1])) / (top[1] - corner[1]));
  /** On the outside, `u` from side to side. */
  const at = (u: number, y: number, deep: number): THREE.Vector3 => {
    const x = u * half(y), w = trunk.w(y), n = trunk.n(y), d = (trunk.front(y) - trunk.back(y)) / 2, c = (trunk.front(y) + trunk.back(y)) / 2, k = Math.max(0, 1 - (Math.abs(x) / w) ** n) ** (1 / n);
    const open = Math.sin(Math.PI * Math.max(0, Math.min(1, (y - corner[1] + 0.012) / (top[1] - corner[1] + 0.012)))) ** 0.7;
    const out = new THREE.Vector3(Math.sign(x) * (Math.abs(x) / w) ** (n - 1) / w, 0, k ** (n - 1) / d).normalize();
    return new THREE.Vector3(x, y, c + d * k).addScaledVector(out, 0.0016 + gape * open * (0.30 + 0.70 * ease(Math.abs(u), 0.1, 0.9)) - deep);
  };
  const shape = gridMesh(ROWS + 1, ACROSS, (i, j) => {
    // Along the outside to one edge, and back on the inside.
    const y = low + ((top[1] - low) * i) / ROWS, front = j < ACROSS / 2, k = front ? j / (ACROSS / 2 - 1) : (ACROSS - 1 - j) / (ACROSS / 2 - 1);
    return at(2 * k - 1, y, front ? 0 : THICK);
  }, { loop: true });
  const host = surface({ ...tone, region: 'pocket', edge: 'medium', fold: 'none', shadowAt: 0.1, drops: 0.011 });
  const mesh = new THREE.Mesh(seat(shape, JOINT.hips), host), on = new SurfaceProjector(shape);
  const lines = [1, -1].map((side) => on.stroke([0.1, 0.5, 0.92].map((v) => { const y = corner[1] + (top[1] - corner[1]) * v; return [side * (half(y) - 0.0070) * H, (y - JOINT.hips[1]) * H] as const; }), { host, width: 0.0024 * H, taper: [0.1, 0.1] }));
  return { mesh, lines };
}
