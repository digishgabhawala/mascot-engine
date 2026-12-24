import * as THREE from 'three';

/**
 * Smooth blended solids. A `Field` gives the distance to a surface (below zero = inside).
 * Combine fields with `blend`, `cut` and friends, then turn the result into a mesh with `solid()`.
 * This is the tool for hands, heads, noses, ears and shoulders: parts flow into each other
 * with no seam, so no unwanted line can appear between them.
 */
export type Field = (x: number, y: number, z: number) => number;
type P = readonly [number, number, number];

export const ball = ([cx, cy, cz]: P, r: number): Field =>
  (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r;

/** Radii along x, y, z. The distance is approximate, which is fine for blending. */
export const egg = ([cx, cy, cz]: P, [rx, ry, rz]: P): Field => (x, y, z) => {
  const px = x - cx, py = y - cy, pz = z - cz;
  const k0 = Math.hypot(px / rx, py / ry, pz / rz);
  const k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};

/** A stick with round ends, radius `ra` at `a` and `rb` at `b`: fingers, noses, hair tufts. */
export const stick = (a: P, b: P, ra: number, rb = ra): Field => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const len2 = bx * bx + by * by + bz * bz || 1e-12;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / len2));
    return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
  };
};

/** Several sticks end to end through `points`. */
export const chain = (points: readonly P[], radii: readonly number[], soft = 0.004): Field =>
  blend(soft, ...points.slice(1).map((p, i) => stick(points[i]!, p, radii[i]!, radii[i + 1] ?? radii[i]!)));

/** `size` = full width, height, depth. `round` = corner radius. */
export const block = ([cx, cy, cz]: P, [w, h, d]: P, round = 0): Field => (x, y, z) => {
  const qx = Math.abs(x - cx) - w / 2 + round;
  const qy = Math.abs(y - cy) - h / 2 + round;
  const qz = Math.abs(z - cz) - d / 2 + round;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
};

const smin = (a: number, b: number, k: number): number => {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};

/** Joins fields; `soft` is the size of the fillet between them in metres. */
export const blend = (soft: number, ...fields: Field[]): Field => (x, y, z) => {
  let d = Infinity;
  for (const f of fields) d = d === Infinity ? f(x, y, z) : smin(d, f(x, y, z), soft);
  return d;
};
/** Removes `b` from `a`. */
export const cut = (a: Field, b: Field, soft = 0): Field => (x, y, z) => -smin(-a(x, y, z), b(x, y, z), soft);
/** Keeps only what is inside both. */
export const overlap = (a: Field, b: Field, soft = 0): Field => (x, y, z) => -smin(-a(x, y, z), -b(x, y, z), soft);
/** Moves and turns a field. Rotation is an ordinary three.js Euler in degrees. */
export const place = (f: Field, at: P, degrees: P = [0, 0, 0]): Field => {
  const r = Math.PI / 180;
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(degrees[0] * r, degrees[1] * r, degrees[2] * r)).invert().elements;
  return (x, y, z) => {
    const px = x - at[0], py = y - at[1], pz = z - at[2];
    return f(m[0]! * px + m[4]! * py + m[8]! * pz, m[1]! * px + m[5]! * py + m[9]! * pz, m[2]! * px + m[6]! * py + m[10]! * pz);
  };
};
/** The same field on both sides of x = 0. */
export const bothSides = (f: Field): Field => (x, y, z) => Math.min(f(x, y, z), f(-x, y, z));

export interface SolidOptions {
  /** Box that contains the whole shape. */
  min: P;
  max: P;
  /** Grid step in metres. Smaller = finer and slower: 0.003 for hands, 0.006 for a head. */
  cell: number;
}

/**
 * Turns a field into a smooth mesh (surface nets, then each vertex is slid onto the exact surface).
 *
 * A mesh made from one field is rounded everywhere, so a sharp valley inside it comes out ragged.
 * Where a crease line should show, as between fingers, pass a list: each field becomes its own mesh
 * and the valley is exactly where they meet. Blend every finger with the whole palm and the palm
 * stays seamless.
 */
export function solid(field: Field | readonly Field[], options: SolidOptions): THREE.BufferGeometry {
  if (typeof field === 'function') return mesh(field, options);
  const parts = field.map((f) => mesh(f, options));
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    g.setAttribute(name, new THREE.Float32BufferAttribute(parts.flatMap((p) => Array.from(p.getAttribute(name).array)), 3));
  }
  let first = 0;
  g.setIndex(parts.flatMap((p) => {
    const index = Array.from(p.index!.array, (i) => i + first);
    first += p.getAttribute('position').count;
    return index;
  }));
  return g;
}

function mesh(field: Field, { min, max, cell }: SolidOptions): THREE.BufferGeometry {
  const n = [0, 1, 2].map((i) => Math.max(2, Math.ceil((max[i]! - min[i]!) / cell) + 1)) as [number, number, number];
  const [nx, ny, nz] = n;
  if (nx * ny * nz > 12e6) throw new Error(`solid(): grid ${n.join('x')} is too large; use a bigger cell or a tighter box`);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const value = new Float32Array(nx * ny * nz);

  // Blocks far from the surface get their centre value, which skips most of the grid.
  const B = 4;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const mid = field(min[0] + (i0 + B / 2) * cell, min[1] + (j0 + B / 2) * cell, min[2] + (k0 + B / 2) * cell);
    const far = Math.abs(mid) > cell * B * 1.8;
    for (let k = k0; k < Math.min(k0 + B, nz); k++) for (let j = j0; j < Math.min(j0 + B, ny); j++) for (let i = i0; i < Math.min(i0 + B, nx); i++) {
      value[at(i, j, k)] = far ? mid : field(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
    }
  }

  const vertexOf = new Int32Array(nx * ny * nz).fill(-1);
  const position: number[] = [];
  const corner = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1] as const);
  const edges: [number, number][] = [];
  for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit]);
  const v = new Float64Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0;
    for (let c = 0; c < 8; c++) {
      v[c] = value[at(i + corner[c]![0], j + corner[c]![1], k + corner[c]![2])]!;
      if (v[c]! < 0) inside++;
    }
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, count = 0;
    for (const [a, b] of edges) {
      if (v[a]! < 0 === v[b]! < 0) continue;
      const t = v[a]! / (v[a]! - v[b]!);
      sx += corner[a]![0] + (corner[b]![0] - corner[a]![0]) * t;
      sy += corner[a]![1] + (corner[b]![1] - corner[a]![1]) * t;
      sz += corner[a]![2] + (corner[b]![2] - corner[a]![2]) * t;
      count++;
    }
    vertexOf[at(i, j, k)] = position.length / 3;
    position.push(min[0] + (i + sx / count) * cell, min[1] + (j + sy / count) * cell, min[2] + (k + sz / count) * cell);
  }
  if (!position.length) throw new Error('solid(): the box holds no surface; check min and max');

  const index: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return; // surface leaves the box
    if (flip) index.push(a, c, b, b, c, d);
    else index.push(a, b, c, b, d, c);
  };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const here = value[at(i, j, k)]! < 0;
    if (j && k && here !== value[at(i + 1, j, k)]! < 0) quad(vertexOf[at(i, j - 1, k - 1)]!, vertexOf[at(i, j, k - 1)]!, vertexOf[at(i, j - 1, k)]!, vertexOf[at(i, j, k)]!, !here);
    if (i && k && here !== value[at(i, j + 1, k)]! < 0) quad(vertexOf[at(i - 1, j, k - 1)]!, vertexOf[at(i - 1, j, k)]!, vertexOf[at(i, j, k - 1)]!, vertexOf[at(i, j, k)]!, !here);
    if (i && j && here !== value[at(i, j, k + 1)]! < 0) quad(vertexOf[at(i - 1, j - 1, k)]!, vertexOf[at(i, j - 1, k)]!, vertexOf[at(i - 1, j, k)]!, vertexOf[at(i, j, k)]!, !here);
  }

  const normal = new Float32Array(position.length);
  const h = cell * 0.25;
  for (let p = 0; p < position.length; p += 3) {
    let [x, y, z] = [position[p]!, position[p + 1]!, position[p + 2]!];
    let gx = 0, gy = 0, gz = 0;
    for (let pass = 0; pass < 3; pass++) {
      gx = field(x + h, y, z) - field(x - h, y, z);
      gy = field(x, y + h, z) - field(x, y - h, z);
      gz = field(x, y, z + h) - field(x, y, z - h);
      const g2 = gx * gx + gy * gy + gz * gz || 1e-18;
      if (pass === 2) break;
      const move = Math.max(-cell, Math.min(cell, field(x, y, z))) * 2 * h / g2;
      const reach = Math.min(1, cell / (Math.abs(move) * Math.sqrt(g2) || 1e-18));
      x -= gx * move * reach; y -= gy * move * reach; z -= gz * move * reach;
    }
    const g = Math.hypot(gx, gy, gz) || 1;
    position[p] = x; position[p + 1] = y; position[p + 2] = z;
    normal[p] = gx / g; normal[p + 1] = gy / g; normal[p + 2] = gz / g;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}
