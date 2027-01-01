import * as THREE from 'three';
import { Surface } from '../engine/surface.ts';

/** The outer faces of one mesh in world space: nine numbers for each triangle. `glass`: only what shows its front side is drawn. */
export interface Faces { points: Float32Array; box: THREE.Box3; glass?: true }
/** One thing in the scene, such as his head or a desk. */
export interface Thing { name: string; faces: Faces[]; box: THREE.Box3 }

/** Reads the shapes below `roots` as they are now. Lines, drawings and shades lie on something else, so they do not count; `flat` keeps them, for walls, and `clear` what one can look through. */
export function thingOf(name: string, roots: readonly THREE.Object3D[], { skip, flat = false, clear = false }: { skip?: ReadonlySet<THREE.Object3D>; flat?: boolean; clear?: boolean } = {}): Thing {
  const faces: Faces[] = [], box = new THREE.Box3(), p = new THREE.Vector3();
  const walk = (n: THREE.Object3D): void => {
    if (!n.visible || skip?.has(n)) return;
    const { geometry, material } = n as THREE.Mesh;
    if (geometry && material instanceof Surface && (clear || (material.options.opacity ?? 1) === 1) && (flat || n.userData.glass || !material.options.layer)) {
      const at = geometry.getAttribute('position'), { index, drawRange } = geometry, from = drawRange.start, count = Math.min((index ?? at).count - from, drawRange.count);
      const points = new Float32Array(count * 3), own = new THREE.Box3();
      for (let i = 0; i < count; i++) {
        p.fromBufferAttribute(at, index ? index.getX(from + i) : from + i).applyMatrix4(n.matrixWorld);
        points[i * 3] = p.x; points[i * 3 + 1] = p.y; points[i * 3 + 2] = p.z;
        own.expandByPoint(p);
      }
      if (count) { faces.push({ points, box: own, ...(n.userData.glass ? { glass: true } : {}) }); box.union(own); }
    }
    n.children.forEach(walk);
  };
  roots.forEach(walk);
  return { name, faces, box };
}

/** Calls `hit` for each upright line of a grid that passes through a triangle, with the height where it does. Lines stand at whole numbers of `cell` from (x0, z0). */
export function drop({ points }: Faces, x0: number, z0: number, cell: number, nx: number, nz: number, hit: (column: number, y: number) => void): void {
  for (let t = 0; t < points.length; t += 9) {
    const ax = (points[t]! - x0) / cell, ay = points[t + 1]!, az = (points[t + 2]! - z0) / cell, bx = (points[t + 3]! - x0) / cell, by = points[t + 4]!, bz = (points[t + 5]! - z0) / cell, cx = (points[t + 6]! - x0) / cell, cy = points[t + 7]!, cz = (points[t + 8]! - z0) / cell;
    const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), right = Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx))), near = Math.max(0, Math.ceil(Math.min(az, bz, cz))), far = Math.min(nz - 1, Math.floor(Math.max(az, bz, cz)));
    if (left > right || near > far) continue;
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-9) continue; // seen from above it is a line
    for (let z = near; z <= far; z++) for (let x = left; x <= right; x++) {
      const v = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area, w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
      if (v >= 0 && w >= 0 && v + w <= 1) hit(z * nx + x, ay + v * (by - ay) + w * (cy - ay));
    }
  }
}

export interface Overlap {
  /** Side of the largest cube that is inside both, in metres: how thick the shared part is. */
  thick: number;
  /** Cubic metres. */
  volume: number;
  middle: THREE.Vector3;
}

/** What two things share, on a grid of small cubes. `moved` shifts `b` first. */
export function overlap(a: Thing, b: Thing, moved = new THREE.Vector3()): Overlap | undefined {
  const other = b.box.clone().translate(moved), space = a.box.clone().intersect(other);
  if (space.isEmpty()) return undefined;
  const size = space.getSize(new THREE.Vector3()), cell = Math.max(0.005, Math.max(size.x, size.y, size.z) / 90);
  if (Math.min(size.x, size.y, size.z) < 0.003) return undefined;
  const [nx, ny, nz] = [size.x, size.y, size.z].map((s) => Math.ceil(s / cell)) as [number, number, number];
  // A little off the round numbers, so that no line runs along an edge.
  const from = space.min.clone().add(new THREE.Vector3(0.4871, 0.5, 0.4637).multiplyScalar(cell));
  const inside = (thing: Thing, shift: THREE.Vector3): Uint8Array => {
    const full = new Uint8Array(nx * ny * nz), turns = new Uint8Array(nx * nz * (ny + 1)), at = from.clone().sub(shift);
    for (const f of thing.faces) {
      if (!f.box.intersectsBox(space.clone().translate(shift.clone().negate()))) continue;
      const seen = new Set<number>();
      // Going up a line, each face changes between outside and inside.
      drop(f, at.x, at.z, cell, nx, nz, (column, y) => { seen.add(column); turns[column * (ny + 1) + Math.max(0, Math.min(ny, Math.ceil((y - at.y) / cell)))]! ^= 1; });
      for (const column of seen) {
        const first = column * (ny + 1);
        let odd = 0;
        for (let y = 0; y <= ny; y++) odd ^= turns[first + y]!;
        // A shape with a hole has no inside along this line.
        let on = 0;
        for (let y = 0; y < ny; y++) { on ^= turns[first + y]!; if (on && !odd) full[column * ny + y] = 1; }
        turns.fill(0, first, first + ny + 1);
      }
    }
    return full;
  };
  const one = inside(a, new THREE.Vector3()), two = inside(b, moved), cube = new Uint8Array(one.length), middle = new THREE.Vector3();
  let most = 0, count = 0;
  for (let z = 0, i = 0; z < nz; z++) for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++, i++) {
    if (!one[i] || !two[i]) continue;
    count++;
    middle.add(new THREE.Vector3(x, y, z));
    const dx = ny, dz = nx * ny;
    cube[i] = x && y && z ? 1 + Math.min(cube[i - 1]!, cube[i - dx]!, cube[i - dz]!, cube[i - 1 - dx]!, cube[i - 1 - dz]!, cube[i - dx - dz]!, cube[i - 1 - dx - dz]!) : 1;
    most = Math.max(most, cube[i]!);
  }
  return count ? { thick: most * cell, volume: count * cell ** 3, middle: middle.multiplyScalar(cell / count).add(from) } : undefined;
}

/** All heights at which an upright line through (x, z) meets the thing. */
export function heightsAt(thing: Thing, x: number, z: number): number[] {
  const out: number[] = [];
  for (const f of thing.faces) if (x >= f.box.min.x && x <= f.box.max.x && z >= f.box.min.z && z <= f.box.max.z) drop(f, x, z, 1, 1, 1, (_, y) => out.push(y));
  return out;
}

/** Do all three lie farther than `far` from `p`, on the same side? */
const beyond = (a: number, b: number, c: number, p: number, far: number): boolean => (a > p ? a - p > far && b - p > far && c - p > far : p - a > far && p - b > far && p - c > far);
/** The point of a thing's surface that is nearest to `p`. */
export function nearestOn({ faces }: Thing, p: THREE.Vector3): THREE.Vector3 {
  const triangle = new THREE.Triangle(), spot = new THREE.Vector3(), best = new THREE.Vector3(Infinity, 0, 0);
  let far = Infinity;
  for (const { points, box } of faces) {
    if (box.distanceToPoint(p) >= far) continue;
    for (let i = 0; i < points.length; i += 9) {
      if (beyond(points[i]!, points[i + 3]!, points[i + 6]!, p.x, far) || beyond(points[i + 1]!, points[i + 4]!, points[i + 7]!, p.y, far) || beyond(points[i + 2]!, points[i + 5]!, points[i + 8]!, p.z, far)) continue;
      triangle.a.fromArray(points, i); triangle.b.fromArray(points, i + 3); triangle.c.fromArray(points, i + 6);
      const d = triangle.closestPointToPoint(p, spot).distanceTo(p);
      if (d < far) { far = d; best.copy(spot); }
    }
  }
  return best;
}

/** How deep a sheet without thickness, such as the canopy of an umbrella, goes through `a`; `overlap` sees only what has an inside. `low` is the lowest height at which it does. */
export function sheetIn(a: Thing, b: Thing): { deep: number; low: number } | undefined {
  const space = a.box.clone().intersect(b.box), at: THREE.Vector3[] = [], n = 14;
  if (space.isEmpty()) return undefined;
  const size = space.getSize(new THREE.Vector3()), heights = (f: Faces, x: number, z: number) => heightsAt({ name: '', faces: [f], box: f.box }, x, z);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = space.min.x + (size.x * (i + 0.487)) / n, z = space.min.z + (size.z * (j + 0.464)) / n;
    const sheet = b.faces.flatMap((f) => { const y = heights(f, x, z); return y.length % 2 ? y : []; }).filter((y) => y > space.min.y - 1e-4 && y < space.max.y + 1e-4);
    if (!sheet.length) continue;
    const solid = a.faces.map((f) => heights(f, x, z)).filter((y) => y.length % 2 === 0);
    for (const y of sheet) if (solid.some((s) => s.filter((v) => v > y).length % 2)) at.push(new THREE.Vector3(x, y, z));
  }
  return at.length ? { deep: Math.max(...at.map((p) => nearestOn(a, p).distanceTo(p))), low: Math.min(...at.map((p) => p.y)) } : undefined;
}
