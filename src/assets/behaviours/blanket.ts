import * as THREE from 'three';
import { z } from '../../engine/kit.ts';
import { band, mesh, pen, tint, type P2 } from '../finish.ts';
import { TONE } from '../looks.ts';
import { behaviour } from './behaviour.ts';

/** The rolled arm that it lies on: the middle of the roll, and its radius. */
const roll: P2 = [0.352, 0.448], rr = 0.082;

export default behaviour({
  says: 'A striped blanket with a fringe, over the left arm of the armchair.',
  settings: z.strictObject({ look: z.string() }),
  looks: ['look'],
  create({ look: cloth }, { look }) {
    const root = new THREE.Group();
    // Lies over the roll and hangs down on both sides. Stripes across, and a fringe.
    const over = 0.0075, ring = (a: number): P2 => [roll[0] + (rr + over) * Math.cos(a), roll[1] + (rr + over) * Math.sin(a)], path: P2[] = [[0.268, 0.330], [0.266, 0.400], ...Array.from({ length: 15 }, (_, i) => ring(((186 - i * 14.5) * Math.PI) / 180)), [0.429, 0.385], [0.426, 0.300], [0.430, 0.215]];
    const curve = new THREE.SplineCurve(path.map(([x, y]) => new THREE.Vector2(x, y))), n = 60, z0 = -0.150, z1 = 0.130, wool = look(cloth);
    const p: number[] = [], index: number[] = [], m = 16, on = (u: number, v: number, lift = 0): THREE.Vector3 => {
      const q = curve.getPointAt(Math.min(1, Math.max(0, u))), t = curve.getTangentAt(Math.min(1, Math.max(0, u))), free = Math.max(0, u - 0.62) / 0.38, wave = 0.010 * free * Math.sin(v * 9.5);
      return new THREE.Vector3(q.x + wave + lift * -t.y, q.y + lift * t.x - 0.010 * free * Math.sin(v * 3.2), z0 + (z1 - z0) * v + 0.012 * Math.sin(u * 5));
    };
    const sides: [number, number][] = [[0, 1], [0.006, -1]]; // a thin closed cloth, so that it can cast a shadow
    for (const [lift, way] of sides) for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      p.push(...on(i / n, j / m, lift).toArray());
      if (i && j) { const first = way > 0 ? 0 : (n + 1) * (m + 1), c = first + i * (m + 1) + j, b = c - m - 1; index.push(...(way > 0 ? [b - 1, c, b, b - 1, c - 1, c] : [b - 1, b, c, b - 1, c, c - 1])); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    root.add(mesh(g, wool));
    const outOf = (u: number, v: number): THREE.Vector3 => on(u, v + 0.02).sub(on(u, v - 0.02)).cross(on(Math.min(1, u + 0.01), v).sub(on(Math.max(0, u - 0.01), v))).normalize();
    for (const [v, w, tone] of [[0.14, 0.026, TONE.coral[0]], [0.27, 0.010, TONE.yellow[0]], [0.73, 0.010, TONE.yellow[0]], [0.86, 0.026, TONE.coral[0]]] as const) {
      const way = Array.from({ length: 50 }, (_, i) => i / 49), pts = way.map((u) => on(u, v, 0.0062)), up = way.map((u) => outOf(u, v)), flip = up[25]!.y < 0 ? -1 : 1;
      root.add(band(pts, up.map((q) => q.multiplyScalar(flip)), w, tint(wool, tone)));
    }
    for (let j = 0; j < 12; j++) { const a = on(1, (j + 0.5) / 12, 0.003); root.add(pen(wool, [[a.x, a.y + 0.004, a.z], [a.x + 0.002, a.y - 0.014, a.z + 0.002], [a.x, a.y - 0.032, a.z + (j % 2 ? 0.004 : -0.003)]], { width: 0.0085, taper: [0, 0.25] }), pen(wool, [[a.x + 0.0005, a.y + 0.003, a.z], [a.x + 0.0025, a.y - 0.014, a.z + 0.002], [a.x + 0.0005, a.y - 0.029, a.z + (j % 2 ? 0.004 : -0.003)]], { width: 0.0040, taper: [0, 0.2], color: wool.options.color })); }
    return { root };
  },
});
