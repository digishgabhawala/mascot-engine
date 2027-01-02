import * as THREE from 'three';
import { surface } from '../../engine/kit.ts';
import type { Field } from '../../shapes/index.ts';
import { gridMesh, type P3 } from './form.ts';
import type { LeavesSheet, TopSheet } from './sheet.ts';

/** Steps from behind to the front, and points round the thin section. */
const ALONG = 44, ACROSS = 26;

/** A collar folded over, in two halves with a point each, in the space of somebody who stands, in shares of the height. It lies on `cloth` wherever that is. */
export function leavesOf({ fold, edge, thick, tone, region = 'collar' }: LeavesSheet, top: TopSheet, cloth: Field): THREE.Mesh[] {
  const curve = (points: readonly P3[]) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const inner = curve(fold), outer = curve(edge), slope = new THREE.Vector3(), e = 0.0015;
  const onCloth = (p: THREE.Vector3, room: number): THREE.Vector3 => {
    for (let k = 0; k < 4; k++) {
      const d = cloth(p.x, p.y, p.z);
      if (d >= room) break;
      slope.set(cloth(p.x + e, p.y, p.z) - d, cloth(p.x, p.y + e, p.z) - d, cloth(p.x, p.y, p.z + e) - d).normalize();
      p.addScaledVector(slope, room - d);
    }
    return p;
  };
  /** Its middle, from the fold (0) to the edge (1). */
  const middle = (u: number, v: number): THREE.Vector3 => {
    const a = inner.getPointAt(u), b = outer.getPointAt(u), p = a.clone().lerp(b, v), swell = Math.sin(Math.PI * v) * 0.16 * a.distanceTo(b);
    p.add(new THREE.Vector3(p.x, 0, p.z - 0.006).normalize().multiplyScalar(swell)).setY(p.y + swell * 0.6);
    return onCloth(p, thick * (0.55 + 0.3 * v));
  };
  const half = (side: 1 | -1) => {
    const rows = Array.from({ length: ALONG + 1 }, (_, i) => {
      const u = i / ALONG, line = Array.from({ length: ACROSS / 2 + 1 }, (_, j) => middle(u, j / (ACROSS / 2)));
      return line;
    });
    const way = (i: number, j: number): THREE.Vector3 => {
      const along = rows[Math.min(ALONG, i + 1)]![j]!.clone().sub(rows[Math.max(0, i - 1)]![j]!), down = rows[i]![Math.min(ACROSS / 2, j + 1)]!.clone().sub(rows[i]![Math.max(0, j - 1)]!);
      return down.cross(along).normalize();
    };
    const shape = gridMesh(ALONG + 3, ACROSS, (row, j) => {
      // The ends are closed: all points of the first and the last row lie on the middle line.
      const i = Math.max(0, Math.min(ALONG, row - 1)), turn = (j / ACROSS) * Math.PI * 2, k = (1 - Math.cos(turn)) / 2, at = Math.min(ACROSS / 2 - 1e-6, k * (ACROSS / 2)), n = Math.floor(at);
      const p = rows[i]![n]!.clone().lerp(rows[i]![n + 1]!, at - n), closed = row === 0 || row === ALONG + 2 ? 0 : 1;
      return p.addScaledVector(way(i, n), (Math.sin(turn) * thick * closed) / 2).setX(Math.max(row < 2 ? 0 : -1, p.x) * side);
    }, { loop: true, flip: side < 0 });
    return new THREE.Mesh(shape, host);
  };
  const look = tone ?? top.tone, host = surface({ ...look, region, edge: 'medium', fold: 'medium', shadowAt: 0.1, drops: 0.010 });
  return [half(1), half(-1)];
}
