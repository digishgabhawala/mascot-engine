import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Box with rounded edges, centred on the origin. */
export const roundedBox = (w: number, h: number, d: number, radius: number): THREE.BufferGeometry =>
  new RoundedBoxGeometry(w, h, d, 6, Math.min(radius, w / 2, h / 2, d / 2));

/**
 * Turns an outline around the Y axis: mugs, plant pots, bowls, lamp shades.
 * `profile` is [radius, height] from bottom to top. `smooth` rounds the corners between points.
 */
export function lathe(profile: readonly (readonly [number, number])[], { smooth = false, segments = 64 } = {}): THREE.BufferGeometry {
  let points = profile.map(([r, y]) => new THREE.Vector2(r, y));
  if (smooth) points = new THREE.SplineCurve(points).getPoints(profile.length * 12).map((p) => p.setX(Math.max(0, p.x)));
  return new THREE.LatheGeometry(points, segments);
}

/** A `lathe` with one outline for each step of the way round, all with as many points: crowns, umbrellas, bottle caps. The first looks to the front, the next ones follow to the right. */
export function unevenLathe(profiles: readonly (readonly (readonly [number, number])[])[]): THREE.BufferGeometry {
  const sides = profiles.length, rows = profiles[0]!.length, g = lathe(profiles[0]!, { segments: sides }), at = g.getAttribute('position');
  for (let i = 0; i <= sides; i++) {
    const turn = (i / sides) * Math.PI * 2;
    profiles[i % sides]!.forEach(([r, y], j) => at.setXYZ(i * rows + j, r * Math.sin(turn), y, r * Math.cos(turn)));
  }
  g.computeVertexNormals();
  // The last row of points lies on the first: both get the same normal, or a seam shows.
  const out = g.getAttribute('normal'), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let j = 0; j < rows; j++) {
    const end = sides * rows + j;
    a.fromBufferAttribute(out, j).add(b.fromBufferAttribute(out, end)).normalize();
    out.setXYZ(j, a.x, a.y, a.z);
    out.setXYZ(end, a.x, a.y, a.z);
  }
  return g;
}

type Point = readonly [number, number, number];

/** Round tube through points: cables, handles, glasses. `radius` may change along the way (0..1). */
export function tube(
  points: readonly Point[] | THREE.Curve<THREE.Vector3>,
  radius: number | ((along: number) => number),
  { closed = false, segments = 0, sides = 16 } = {},
): THREE.BufferGeometry {
  const curve = points instanceof THREE.Curve ? points
    : new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');
  const steps = segments || Math.max(24, (points instanceof THREE.Curve ? 8 : points.length) * 12);
  const frames = curve.computeFrenetFrames(steps, closed);
  const position: number[] = [], normal: number[] = [], index: number[] = [];
  const radiusAt = typeof radius === 'number' ? () => radius : radius;
  const n = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const at = curve.getPointAt(i / steps);
    const r = radiusAt(i / steps);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      n.copy(frames.normals[i]!).multiplyScalar(-Math.cos(a)).addScaledVector(frames.binormals[i]!, Math.sin(a));
      position.push(at.x + n.x * r, at.y + n.y * r, at.z + n.z * r);
      normal.push(n.x, n.y, n.z);
      if (i && j) {
        const c = i * (sides + 1) + j, a0 = c - sides - 2, b0 = c - sides - 1;
        index.push(a0, c - 1, b0, c - 1, c, b0);
      }
    }
  }
  if (!closed) {
    // Round caps, so a tube end is never an open hole.
    for (const end of [0, 1] as const) {
      const at = curve.getPointAt(end), r = radiusAt(end), i = end * steps;
      const out = curve.getTangentAt(end).multiplyScalar(end ? 1 : -1);
      const base = position.length / 3, rings = 5;
      for (let k = 0; k <= rings; k++) {
        const lift = (k / rings) * Math.PI / 2;
        for (let j = 0; j <= sides; j++) {
          const a = (j / sides) * Math.PI * 2;
          n.copy(frames.normals[i]!).multiplyScalar(-Math.cos(a)).addScaledVector(frames.binormals[i]!, Math.sin(a))
            .multiplyScalar(Math.cos(lift)).addScaledVector(out, Math.sin(lift));
          position.push(at.x + n.x * r, at.y + n.y * r, at.z + n.z * r);
          normal.push(n.x, n.y, n.z);
          if (k && j) {
            const c = base + k * (sides + 1) + j, a0 = c - sides - 2, b0 = c - sides - 1;
            if (end) index.push(a0, c - 1, b0, c - 1, c, b0);
            else index.push(a0, b0, c - 1, c - 1, b0, c);
          }
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

/** Gives a flat outline thickness along Z, centred, with an optional rounded edge. */
export function extrude(shape: THREE.Shape, depth: number, bevel = 0): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(1e-5, depth - 2 * bevel), curveSegments: 24,
    bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 4,
  });
  g.translate(0, 0, -depth / 2 + bevel);
  return g;
}

/** Closed smooth outline through points, for `extrude` and for flat shapes on a surface. */
export function smoothShape(points: readonly (readonly [number, number])[], perPoint = 12): THREE.Shape {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal');
  return new THREE.Shape(curve.getPoints(points.length * perPoint).slice(0, -1).map((p) => new THREE.Vector2(p.x, p.y)));
}

/** Ellipse outline; `turn` in degrees. */
export function ellipse(rx: number, ry = rx, turn = 0): THREE.Shape {
  const s = new THREE.Shape();
  s.absellipse(0, 0, rx, ry, 0, Math.PI * 2, false, (turn * Math.PI) / 180);
  return s;
}

/** The mirror image of a geometry across x = 0, with faces still pointing outwards. */
export function mirrored(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geometry.clone();
  for (const name of ['position', 'normal']) {
    const a = g.getAttribute(name);
    if (a) for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  if (g.userData.lines) return g;
  if (g.index) {
    const a = g.index;
    for (let i = 0; i < a.count; i += 3) { const t = a.getX(i); a.setX(i, a.getX(i + 1)); a.setX(i + 1, t); }
  } else {
    for (const a of Object.values(g.attributes)) {
      const size = a.itemSize, array = a.array;
      for (let i = 0; i < a.count; i += 3) for (let c = 0; c < size; c++) {
        const p = i * size + c, q = p + size, t = array[p]!;
        array[p] = array[q]!; array[q] = t;
      }
    }
  }
  return g;
}

/** Mirror image of a whole part (meshes, lines and their placing). Materials are shared. */
export function mirroredPart<T extends THREE.Object3D>(part: T): T {
  const copy = part.clone(true);
  copy.traverse((n) => {
    n.position.x *= -1;
    n.quaternion.set(n.quaternion.x, -n.quaternion.y, -n.quaternion.z, n.quaternion.w);
    const mesh = n as unknown as THREE.Mesh;
    if (mesh.geometry) mesh.geometry = mirrored(mesh.geometry);
  });
  return copy;
}
