import * as THREE from 'three';
import { shadowPatch, surface, type Ink, type LineWeight, type Surface } from '../../engine/kit.ts';
import { inkLine } from '../../shapes/index.ts';
import { mix } from './looks.ts';

// The last tenth of the work: what makes a clean model look drawn. Shapes for light and shadow that swell and run out
// to a point, pen lines that do the same, and small signs of how a thing is made. See docs/NEW-PROP.md.

export type P2 = readonly [number, number];
export type P3 = readonly [number, number, number];

/** A patch of another colour on `host`, without a line around it. Always above `host`, so give it a `layer` when patches overlap. */
export const tint = (host: Surface, color: string, layer = 1): Surface => {
  const { shade: _shade, ...rest } = host.options;
  return surface({ ...rest, color, region: host.line.region, shadowAt: -1, casts: false, receives: false, layer });
};
/** Light on `host`: 0.3 for wood and cloth, 0.6 for metal and glaze. */
export const lit = (host: Surface, amount = 0.38, layer = 1): Surface => tint(host, mix(host.options.color, '#ffffff', amount), layer);
/** Shadow on `host`, in its own shadow colour, so it joins the shadow the light makes. */
export const dim = (host: Surface, layer = 1): Surface => shadowPatch(host, layer);

const spline = (points: readonly P2[], steps: number): THREE.Vector2[] => (points.length < 3
  ? Array.from({ length: steps + 1 }, (_, i) => new THREE.Vector2(...points[0]!).lerp(new THREE.Vector2(...points[1]!), i / steps))
  : new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getSpacedPoints(steps));

/** A brush mark along `points`: `width` at its fullest (at `peak`, 0 to 1), running out to a point at both ends. */
export function swash(points: readonly P2[], width: number, { peak = 0.5, blunt = 0.75 } = {}): THREE.Shape {
  const n = 36, path = spline(points, n), left: THREE.Vector2[] = [], right: THREE.Vector2[] = [];
  path.forEach((p, i) => {
    const t = i / n, u = t < peak ? t / peak : (1 - t) / (1 - peak), half = (width / 2) * Math.sin((Math.PI / 2) * Math.min(1, Math.max(0, u))) ** blunt;
    const a = path[Math.max(0, i - 1)]!, b = path[Math.min(n, i + 1)]!, across = new THREE.Vector2(a.y - b.y, b.x - a.x).normalize();
    left.push(p.clone().addScaledVector(across, half));
    if (i && i < n) right.unshift(p.clone().addScaledVector(across, -half));
  });
  return new THREE.Shape([...left, ...right]);
}

/** The same along a circle, for the light on a ball, a dial or a rim. Degrees run against the clock from the right. */
export function sickle(r: number, from: number, to: number, width: number, at: P2 = [0, 0]): THREE.Shape {
  return swash(Array.from({ length: 13 }, (_, i): P2 => {
    const a = ((from + ((to - from) * i) / 12) * Math.PI) / 180;
    return [at[0] + r * Math.cos(a), at[1] + r * Math.sin(a)];
  }), width);
}

/** A flat shape on a flat face. It faces +Z; turn the group it is in. */
export function decal(shape: THREE.Shape, look: Surface, [x, y, z]: P3 = [0, 0, 0]): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), look);
  m.position.set(x, y, z);
  return m;
}

/** `towards`: the way out of the surface, one for all points or worked out for each. Leave it out for a line seen from all sides. */
type Out = P3 | ((at: THREE.Vector3) => THREE.Vector3);
const pathOf = (points: readonly P3[], out: Out, closed: boolean, straight: boolean) => {
  const v = points.map((p) => new THREE.Vector3(...p));
  if (closed && straight) v.push(v[0]!.clone());
  const curve = straight || v.length < 3 ? v.slice(1).reduce((c, b, i) => { c.add(new THREE.LineCurve3(v[i]!, b)); return c; }, new THREE.CurvePath<THREE.Vector3>()) : new THREE.CatmullRomCurve3(v, closed, 'centripetal');
  return curve.getSpacedPoints(Math.max(12, Math.ceil(curve.getLength() / 0.003))).map((at) => ({ at, normal: typeof out === 'function' ? out(at) : new THREE.Vector3(...out) }));
};

/** A pen line in space that thins out at both ends, unless `taper` says otherwise. */
export function pen(host: Surface, points: readonly P3[], { out = [0, 0, 0] as Out, width = 'fine' as LineWeight, taper = [0.35, 0.35] as P2, color = undefined as string | undefined, closed = false, straight = false } = {}): THREE.LineSegments<THREE.BufferGeometry, Ink> {
  return inkLine(pathOf(points, out, closed, straight), { host, width, taper, ...(color ? { color } : {}) });
}

/** A row of stitches: short dashes, a little apart. */
export function stitches(host: Surface, points: readonly P3[], { out = [0, 0, 0] as Out, long = 0.011, gap = 0.008, width = 0.0034 as LineWeight, color = undefined as string | undefined, closed = false } = {}): THREE.LineSegments<THREE.BufferGeometry, Ink> {
  let gone = 0;
  const path = pathOf(points, out, closed, false), dashes = path.map((p, i) => { gone += i ? p.at.distanceTo(path[i - 1]!.at) : 0; return gone % (long + gap) < long ? p : null; });
  return inkLine(dashes, { host, width, color: color ?? mix(host.options.color, '#000000', 0.55) });
}

/** Turns a mesh or a group by degrees around x, y, z and puts it somewhere, in one line. */
export function put<T extends THREE.Object3D>(o: T, [x, y, z]: P3, [rx, ry, rz]: P3 = [0, 0, 0]): T {
  const r = Math.PI / 180;
  o.position.set(x, y, z);
  o.rotation.set(rx * r, ry * r, rz * r);
  return o;
}
export const mesh = (geometry: THREE.BufferGeometry, look: Surface): THREE.Mesh => new THREE.Mesh(geometry, look);
export const group = (...parts: THREE.Object3D[]): THREE.Group => { const g = new THREE.Group(); if (parts.length) g.add(...parts); return g; };
export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
/** Slow at both ends. */
export const soft = (v: number): number => { const t = clamp01(v); return t * t * (3 - 2 * t); };

/** Points along a smooth curve through `points`. Use it for the round parts of a `lathe` or `Shape`, so that no corners show in the outline. */
export const flow = (points: readonly P2[], steps = 24): P2[] => spline(points, steps).map((p) => [p.x, p.y] as const);
export const shapeOf = (points: readonly P2[]): THREE.Shape => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));

/**
 * A thin strip of colour along a path on a curved surface: threads, wrinkles, printed lines. Unlike a coloured `pen`
 * line it never breaks the black outline where it runs over the edge of the shape. `out` is the way out of the surface at each point.
 */
export function band(path: readonly THREE.Vector3[], out: readonly THREE.Vector3[], width: number | ((share: number) => number), look: Surface): THREE.Mesh {
  const position: number[] = [], normal: number[] = [], index: number[] = [], along = new THREE.Vector3(), across = new THREE.Vector3(), n = path.length - 1;
  path.forEach((p, i) => {
    along.subVectors(path[Math.min(n, i + 1)]!, path[Math.max(0, i - 1)]!);
    across.crossVectors(out[i]!, along).normalize().multiplyScalar((typeof width === 'number' ? width : width(i / n)) / 2);
    position.push(p.x + across.x, p.y + across.y, p.z + across.z, p.x - across.x, p.y - across.y, p.z - across.z);
    normal.push(...out[i]!.toArray(), ...out[i]!.toArray());
    if (i) { const c = i * 2; index.push(c - 2, c - 1, c, c, c - 1, c + 1); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return new THREE.Mesh(g, look);
}
