import * as THREE from 'three';
import type { Field } from '../../shapes/index.ts';

export type P3 = readonly [number, number, number];
export interface OnForm { at: THREE.Vector3; normal: THREE.Vector3 }

/** A mesh from a grid of points, with normals taken from the grid itself. `loop` joins the last column to the first. */
export function gridMesh(rows: number, columns: number, point: (row: number, column: number) => THREE.Vector3, { loop = false, flip = false } = {}): THREE.BufferGeometry {
  const position: number[] = [], index: number[] = [];
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) {
    const p = point(i, j);
    points.push(p);
    position.push(p.x, p.y, p.z);
  }
  const across = loop ? columns : columns - 1;
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < across; j++) {
    const a = i * columns + j, b = i * columns + ((j + 1) % columns), c = a + columns, d = b + columns;
    if (flip) index.push(a, c, b, b, c, d);
    else index.push(a, b, c, b, d, c);
  }
  // Area-weighted normals; points that coincide (poles, tips) share theirs.
  const normals = points.map(() => new THREE.Vector3());
  const u = new THREE.Vector3(), v = new THREE.Vector3();
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t]!, index[t + 1]!, index[t + 2]!];
    u.subVectors(points[b]!, points[a]!).cross(v.subVectors(points[c]!, points[a]!));
    for (const k of [a, b, c]) normals[k]!.add(u);
  }
  const shared = new Map<string, THREE.Vector3>();
  points.forEach((p, k) => {
    const key = `${p.x.toFixed(6)},${p.y.toFixed(6)},${p.z.toFixed(6)}`;
    const sum = shared.get(key);
    if (sum) sum.add(normals[k]!); else shared.set(key, normals[k]!.clone());
  });
  const normal = points.flatMap((p) => {
    const n = shared.get(`${p.x.toFixed(6)},${p.y.toFixed(6)},${p.z.toFixed(6)}`)!.clone().normalize();
    return [n.x, n.y, n.z];
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

/** Smooth interpolation through (x, y) pairs that never overshoots. */
export function through(points: readonly (readonly [number, number])[]): (x: number) => number {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const slope = xs.slice(1).map((x, i) => (ys[i + 1]! - ys[i]!) / (x - xs[i]!));
  const m = xs.map((_, i) => {
    const a = slope[i - 1], b = slope[i];
    if (a === undefined || b === undefined) return a ?? b ?? 0;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    if (x <= xs[0]!) return ys[0]!;
    if (x >= xs.at(-1)!) return ys.at(-1)!;
    let i = 0;
    while (x > xs[i + 1]!) i++;
    const h = xs[i + 1]! - xs[i]!, t = (x - xs[i]!) / h;
    return (2 * t ** 3 - 3 * t ** 2 + 1) * ys[i]! + (t ** 3 - 2 * t ** 2 + t) * h * m[i]!
      + (3 * t ** 2 - 2 * t ** 3) * ys[i + 1]! + (t ** 3 - t ** 2) * h * m[i + 1]!;
  };
}

/** A level slice of a body: height, half width, front and back, its middle, and how square it is (2 = ellipse). */
export interface Slice { y: number; w: number; front: number; back: number; x?: number; n?: number }

export interface Sections { w: (y: number) => number; x: (y: number) => number; front: (y: number) => number; back: (y: number) => number; n: (y: number) => number; low: number; high: number }
/** The same curve read from a table: a field asks for it hundreds of thousands of times. */
function tabled(f: (x: number) => number, low: number, high: number, n = 512): (x: number) => number {
  const t = Float64Array.from({ length: n + 1 }, (_, i) => f(low + ((high - low) * i) / n));
  return (x) => {
    const u = Math.max(0, Math.min(n, ((x - low) / (high - low)) * n)), i = Math.min(n - 1, Math.floor(u));
    return t[i]! + (t[i + 1]! - t[i]!) * (u - i);
  };
}

/** `soft`: evens out the numbers over this height, so the light does not show every slice. */
export function sections(slices: readonly Slice[], soft = 0): Sections {
  const s = [...slices].sort((a, b) => a.y - b.y);
  const pick = (f: (x: Slice) => number) => {
    const exact = through(s.map((x) => [x.y, f(x)] as const));
    if (!soft) return exact;
    const low = s[0]!.y, high = s.at(-1)!.y;
    const even = Array.from({ length: 121 }, (_, i): [number, number] => {
      const y = low + ((high - low) * i) / 120, reach = Math.min(soft, y - low, high - y);
      let sum = 0, total = 0;
      for (let k = -6; k <= 6; k++) { const w = 7 - Math.abs(k); sum += exact(y + (reach * k) / 6) * w; total += w; }
      return [y, sum / total];
    });
    return through(even);
  };
  return { w: pick((x) => x.w), x: pick((x) => x.x ?? 0), front: pick((x) => x.front), back: pick((x) => x.back), n: pick((x) => x.n ?? 2), low: s[0]!.y, high: s.at(-1)!.y };
}

/** Point of a slice at an angle in degrees: 0 = front, 90 = his left, 180 = back. */
export function onSection(s: Sections, y: number, degrees: number): THREE.Vector3 {
  const a = (degrees * Math.PI) / 180, e = 2 / s.n(y);
  const sin = Math.sin(a), cos = Math.cos(a);
  const front = s.front(y), back = s.back(y);
  return new THREE.Vector3(
    s.x(y) + Math.sign(sin) * Math.abs(sin) ** e * s.w(y), y, (front + back) / 2 + (Math.sign(cos) * Math.abs(cos) ** e * (front - back)) / 2);
}

/** A way over a form: degrees round it (0 = front, 90 = their left), height, and how far off it. For strands that are combed along a head. */
export const over = (slices: readonly Slice[], way: readonly (readonly [number, number, number?])[]): P3[] => {
  const form = sections(slices), middle = new THREE.Vector3();
  return way.map(([degrees, y, off = 0]) => { const p = onSection(form, y, degrees); return p.addScaledVector(middle.copy(p).sub(new THREE.Vector3(0, 0.84, 0.01)).normalize(), off).toArray(); });
};

/** The same body as a field, so that a nose or a shoulder can be blended into it. */
export function loft(slices: readonly Slice[], soft = 0): Field {
  const exact = sections(slices, soft), { low, high } = exact;
  const table = (f: (y: number) => number) => tabled(f, low, high);
  const s = { low, high, w: table(exact.w), x: table(exact.x), front: table(exact.front), back: table(exact.back), n: table(exact.n) };
  return (x, y, z) => {
    const h = Math.max(s.low, Math.min(s.high, y));
    const w = s.w(h), front = s.front(h), back = s.back(h), n = s.n(h);
    const d = (front - back) / 2, c = (front + back) / 2;
    const u = Math.abs(x - s.x(h)) / w, v = Math.abs(z - c) / d;
    const r = Math.max(1e-6, (u ** n + v ** n) ** (1 / n));
    const slope = Math.hypot((u / r) ** (n - 1) / w, (v / r) ** (n - 1) / d);
    const side = (r - 1) / slope;
    const end = Math.max(s.low - y, y - s.high);
    return end <= -0.02 ? side * 0.9 : side > 0 && end > 0 ? Math.hypot(side * 0.9, end) : Math.max(side * 0.9, end);
  };
}

export interface RibbonOptions {
  /** Centre line. */
  path: readonly P3[];
  /** Full width and thickness at t = 0 (root) to 1 (tip). */
  width: (t: number) => number;
  thick: (t: number) => number;
  /** Which way the broad side faces. */
  out: (at: THREE.Vector3, t: number) => THREE.Vector3;
  segments?: number;
  sides?: number;
}

export interface Ribbon {
  geometry: THREE.BufferGeometry;
  /** A place on the broad outer side: t along, v from -1 to 1 across. */
  on(t: number, v: number, lift?: number): OnForm;
  length: number;
}

/** A flattened tube along a curve: a lock of hair, an eyebrow. The width may run out to a point. */
export function ribbon({ path, width, thick, out, segments = 44, sides = 22 }: RibbonOptions): Ribbon {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  curve.arcLengthDivisions = 400;
  const frame = (t: number) => {
    const at = curve.getPointAt(t), along = curve.getTangentAt(t);
    const up = out(at, t).clone();
    up.addScaledVector(along, -up.dot(along)).normalize();
    return { at, along, up, side: along.clone().cross(up) };
  };
  const rows = Array.from({ length: segments + 1 }, (_, i) => frame(i / segments));
  const point = ({ at, up, side }: ReturnType<typeof frame>, t: number, a: number) => at.clone()
    .addScaledVector(side, (Math.cos(a) * width(t)) / 2).addScaledVector(up, (Math.sin(a) * thick(t)) / 2);
  // One extra row closes the root.
  const geometry = gridMesh(segments + 2, sides, (i, j) => (i === 0 ? rows[0]!.at.clone() : point(rows[i - 1]!, (i - 1) / segments, (j / sides) * Math.PI * 2)), { loop: true, flip: true });
  const alongs: number[] = [], across: number[] = [];
  for (let i = 0; i < segments + 2; i++) for (let j = 0; j < sides; j++) {
    alongs.push(Math.max(0, i - 1) / segments);
    across.push(Math.cos((j / sides) * Math.PI * 2));
  }
  geometry.userData = { along: alongs, across };
  return {
    geometry, length: curve.getLength(),
    on(t, v, lift = 0) {
      const f = frame(t), a = Math.acos(Math.max(-1, Math.min(1, v)));
      const w = Math.max(1e-6, width(t)), h = Math.max(1e-6, thick(t));
      const normal = f.side.clone().multiplyScalar(Math.cos(a) / w).addScaledVector(f.up, Math.sin(a) / h).normalize();
      return { at: point(f, t, a).addScaledVector(normal, lift), normal };
    },
  };
}

/** Sets one number per vertex, for the engine's `lineScale` and `shadowMask`. */
export function perVertex(geometry: THREE.BufferGeometry, name: 'lineScale' | 'shadowMask', value: (i: number) => number): void {
  geometry.setAttribute(name, new THREE.Float32BufferAttribute(Array.from({ length: geometry.getAttribute('position').count }, (_, i) => value(i)), 1));
}

/** A thin flat strip lying on a form: a light streak in the hair, a fold. A wide one needs more `lanes` to follow a round surface. */
export function strip(on: (s: number, side: number) => OnForm, steps = 24, lanes = 1): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], index: number[] = [], row = lanes + 1;
  for (let i = 0; i <= steps; i++) for (let j = 0; j <= lanes; j++) {
    const { at, normal: n } = on(i / steps, (2 * j) / lanes - 1);
    position.push(at.x, at.y, at.z);
    normal.push(n.x, n.y, n.z);
  }
  const p = (k: number) => new THREE.Vector3().fromArray(position, k * 3), q = (k: number) => new THREE.Vector3().fromArray(normal, k * 3);
  for (let i = 0; i < steps; i++) for (let j = 0; j < lanes; j++) {
    const a = i * row + j, b = a + 1, c = a + row, d = c + 1;
    for (const [e, f, g] of [[a, b, c], [b, d, c]] as const) {
      const face = p(f).sub(p(e)).cross(p(g).sub(p(e)));
      if (face.dot(q(e)) >= 0) index.push(e, f, g); else index.push(e, g, f);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

/**
 * Seams: the lines on a mesh where `side` changes sign, as unbroken, evened-out paths. A cut through
 * the cloth itself runs right round a sleeve, which a drawing from one side cannot.
 */
export function contour(geometry: THREE.BufferGeometry, side: (p: THREE.Vector3) => number, even = 4): OnForm[][] {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute, normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const index = geometry.index!.array, p = new THREE.Vector3();
  const value = Float64Array.from({ length: position.count }, (_, i) => side(p.fromBufferAttribute(position, i)));
  const next = new Map<string, string[]>(), edges = new Map<string, readonly [number, number]>();
  for (let t = 0; t < index.length; t += 3) {
    const crossed: string[] = [];
    for (const [i, j] of [[0, 1], [1, 2], [2, 0]] as const) {
      const a = Math.min(index[t + i]!, index[t + j]!), b = Math.max(index[t + i]!, index[t + j]!);
      if (value[a]! > 0 !== value[b]! > 0) { const key = `${a},${b}`; edges.set(key, [a, b]); crossed.push(key); }
    }
    if (crossed.length !== 2) continue;
    const [a, b] = crossed as [string, string];
    next.set(a, [...(next.get(a) ?? []), b]);
    next.set(b, [...(next.get(b) ?? []), a]);
  }
  const point = (key: string): OnForm => {
    const [a, b] = edges.get(key)!, w = value[a]! / (value[a]! - value[b]!);
    const mix = (from: THREE.BufferAttribute) => new THREE.Vector3().fromBufferAttribute(from, a).lerp(p.fromBufferAttribute(from, b), w);
    return { at: mix(position), normal: mix(normal).normalize() };
  };
  const paths: OnForm[][] = [], done = new Set<string>();
  const walk = (start: string): void => {
    const keys: string[] = [];
    for (let key: string | undefined = start; key; key = next.get(key)!.find((k) => !done.has(k))) { done.add(key); keys.push(key); }
    const closed = keys.length > 2 && next.get(keys.at(-1)!)!.includes(start);
    if (keys.length < 4) return;
    let path = keys.map(point);
    // The cut zigzags from triangle to triangle; a needle does not.
    for (let round = 0; round < even; round++) path = path.map((here, i) => {
      const n = path.length, a = path[closed ? (i + n - 1) % n : i - 1], b = path[closed ? (i + 1) % n : i + 1];
      return a && b ? { at: here.at.clone().multiplyScalar(2).add(a.at).add(b.at).divideScalar(4), normal: here.normal } : here;
    });
    paths.push(closed ? [...path, path[0]!] : path);
  };
  for (const [key, to] of next) if (to.length === 1 && !done.has(key)) walk(key);
  for (const key of next.keys()) if (!done.has(key)) walk(key);
  return paths;
}

/** 0 up to `from`, 1 from `to` on, with soft ends. Works both ways round. */
export const ease = (x: number, from: number, to: number): number => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
