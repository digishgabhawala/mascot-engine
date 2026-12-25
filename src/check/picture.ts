import * as THREE from 'three';
import type { Thing } from './solid.ts';

/** Rows of the small picture. It is only used for counting, so it can be coarse. */
const ROWS = 240;
/** Each thing is also looked at beyond the edges, this many times as far. */
const WIDE = 2;

/** What the camera sees of each thing, in shares of the whole picture. */
export interface Seen {
  /** Its size if nothing stood before it, also beyond the edges. */
  whole: number;
  /** The part of `whole` that lies inside the picture. */
  inside: number;
  /** What can really be seen. */
  visible: number;
  /** How far it goes past each edge, as a share of the picture's width or height. */
  past: { left: number; right: number; top: number; bottom: number };
  /** Things in front of it, by how much of `whole` they hide. */
  hiddenBy: Map<string, number>;
}

/** A small picture of which thing is in front, for each point. `only` limits what is counted of a thing to some of its points in space. */
export function look(things: readonly Thing[], camera: THREE.PerspectiveCamera, only: Readonly<Record<string, (p: THREE.Vector3) => boolean>> = {}): Map<string, Seen> {
  const rows = ROWS * WIDE, columns = Math.round(ROWS * camera.aspect) * WIDE, size = rows * columns;
  const matrix = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), back = matrix.clone().invert();
  const depth = new Float32Array(size).fill(Infinity), front = new Int16Array(size).fill(-1);
  const own = things.map((thing, k) => {
    const alone = new Float32Array(size).fill(Infinity);
    for (const { points } of thing.faces) draw(points, matrix, alone, rows, columns);
    for (let i = 0; i < size; i++) if (alone[i]! < depth[i]!) { depth[i] = alone[i]!; front[i] = k; }
    return alone;
  });
  const total = size / WIDE ** 2, out = new Map<string, Seen>(), p = new THREE.Vector3();
  const [x0, x1, y0, y1] = [columns, columns, rows, rows].map((n, i) => (n / 2) * (1 + (i % 2 ? 1 : -1) / WIDE)) as [number, number, number, number];
  things.forEach(({ name }, k) => {
    const alone = own[k]!, wanted = only[name], hiddenBy = new Map<string, number>(), box = new THREE.Box2();
    let whole = 0, inside = 0, visible = 0;
    for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < columns; x++, i++) {
      if (alone[i] === Infinity) continue;
      if (wanted && !wanted(p.set(((x + 0.5) / columns * 2 - 1) * WIDE, ((y + 0.5) / rows * 2 - 1) * WIDE, alone[i]!).applyMatrix4(back))) continue;
      whole++;
      box.expandByPoint(new THREE.Vector2(x, y));
      if (x < x0 || x >= x1 || y < y0 || y >= y1) continue;
      inside++;
      if (front[i] === k) visible++;
      else hiddenBy.set(things[front[i]!]!.name, (hiddenBy.get(things[front[i]!]!.name) ?? 0) + 1);
    }
    for (const [n, v] of hiddenBy) hiddenBy.set(n, v / whole);
    const w = x1 - x0, h = y1 - y0;
    out.set(name, {
      whole: whole / total, inside: whole ? inside / whole : 0, visible: visible / total, hiddenBy,
      past: whole ? { left: Math.max(0, x0 - box.min.x) / w, right: Math.max(0, box.max.x + 1 - x1) / w, bottom: Math.max(0, y0 - box.min.y) / h, top: Math.max(0, box.max.y + 1 - y1) / h } : { left: 0, right: 0, top: 0, bottom: 0 },
    });
  });
  return out;
}

function draw(points: Float32Array, matrix: THREE.Matrix4, depth: Float32Array, rows: number, columns: number): void {
  const e = matrix.elements, s = new Float32Array(9);
  for (let t = 0; t < points.length; t += 9) {
    let behind = false;
    for (let k = 0; k < 9; k += 3) {
      const x = points[t + k]!, y = points[t + k + 1]!, z = points[t + k + 2]!, w = e[3]! * x + e[7]! * y + e[11]! * z + e[15]!;
      if (w <= 0.01) { behind = true; break; }
      s[k] = ((e[0]! * x + e[4]! * y + e[8]! * z + e[12]!) / w / WIDE + 1) * columns / 2 - 0.5;
      s[k + 1] = ((e[1]! * x + e[5]! * y + e[9]! * z + e[13]!) / w / WIDE + 1) * rows / 2 - 0.5;
      s[k + 2] = (e[2]! * x + e[6]! * y + e[10]! * z + e[14]!) / w;
    }
    if (behind) continue;
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = s as unknown as [number, number, number, number, number, number, number, number, number];
    const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), right = Math.min(columns - 1, Math.floor(Math.max(ax, bx, cx))), low = Math.max(0, Math.ceil(Math.min(ay, by, cy))), high = Math.min(rows - 1, Math.floor(Math.max(ay, by, cy)));
    if (left > right || low > high) continue;
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = low; y <= high; y++) for (let x = left; x <= right; x++) {
      const v = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area, w = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
      if (v < 0 || w < 0 || v + w > 1) continue;
      const z = az + v * (bz - az) + w * (cz - az), i = y * columns + x;
      if (z > -1 && z < 1 && z < depth[i]!) depth[i] = z;
    }
  }
}
