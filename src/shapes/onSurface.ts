import * as THREE from 'three';
import { Ink, type Surface } from '../engine/surface.ts';
import { lineWidth, type LineWeight } from '../engine/style.ts';

/** No side of a triangle of a shape on a surface is longer, in metres, unless it is told so. */
export const FINE = 0.004;
/** Triangles that one projector may sort and look through, far more than any drawing on a sound part needs. */
const MOST = 1e8;
/** Triangles of one shape on a surface. The largest on his shirt has 112,000. */
const FULL = 300_000;

type P2 = readonly [number, number];
type P3 = readonly [number, number, number];

export interface ProjectorOptions {
  /**
   * 'flat': like a slide projector; undistorted from the front.
   * 'round': wraps around a vertical axis, so shapes keep their size on the sides of a head or arm.
   */
  kind?: 'flat' | 'round';
  /** The point that (0, 0) aims at, in the geometry's own coordinates. For 'round', a point on the axis. */
  origin?: P3;
  /** Degrees around Y of the side being drawn on: 0 = front (+Z), 90 = the mascot's left (+X), 180 = back. */
  facing?: number;
  /** For 'round': the radius at which a horizontal unit is a true metre. */
  radius?: number;
}

export interface StrokeOptions {
  host: Surface;
  /** 'heavy', 'medium', 'fine' (default) or a width in metres. */
  width?: LineWeight;
  /** Share of the length over which the line thins to nothing at the [start, end]. */
  taper?: P2;
  color?: string;
  layer?: number;
}

/**
 * Lays 2D drawings on a surface. Shapes and strokes are given in metres, x to the viewer's
 * right when looking straight at the surface, y up. The result is real geometry lying exactly
 * on the surface: always crisp, and correct from every side.
 *
 * Only the outermost surface is drawn on.
 */
export class SurfaceProjector {
  private readonly toLocal: THREE.Matrix4;
  private readonly toModel: THREE.Matrix4;
  private readonly corners: Float64Array; // u, v, depth, x, y, z, nx, ny, nz per corner, in local space
  private readonly bins = new Map<number, number[]>();
  private readonly bin: number;
  private readonly extent = new THREE.Box2();
  private looked = 0;

  constructor(geometry: THREE.BufferGeometry, { kind = 'flat', origin = [0, 0, 0], facing = 0, radius = 0.1 }: ProjectorOptions = {}) {
    this.toModel = new THREE.Matrix4().makeRotationY((facing * Math.PI) / 180).setPosition(...origin);
    this.toLocal = this.toModel.clone().invert();
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const position = g.getAttribute('position'), normal = g.getAttribute('normal');
    const n = position.count;
    this.corners = new Float64Array(n * 9);
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    let area = 0;
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(this.toLocal);
      q.fromBufferAttribute(normal, i).transformDirection(this.toLocal);
      const [u, v, depth] = kind === 'flat' ? [p.x, p.y, p.z] : [Math.atan2(p.x, p.z) * radius, p.y, Math.hypot(p.x, p.z)];
      this.corners.set([u, v, depth, p.x, p.y, p.z, q.x, q.y, q.z], i * 9);
    }
    const c = this.corners;
    const facingOut: number[] = [];
    const lap = Math.PI * 2 * radius;
    for (let t = 0; t < n; t += 3) {
      const a = t * 9, b = a + 9, d = b + 9;
      if (kind === 'round' && Math.max(c[a]!, c[b]!, c[d]!) - Math.min(c[a]!, c[b]!, c[d]!) > lap / 2) continue; // straight behind
      const twice = (c[b]! - c[a]!) * (c[d + 1]! - c[a + 1]!) - (c[d]! - c[a]!) * (c[b + 1]! - c[a + 1]!);
      if (twice > 1e-14) { facingOut.push(t); area += twice / 2; for (const i of [a, b, d]) this.extent.expandByPoint(new THREE.Vector2(c[i]!, c[i + 1]!)); }
    }
    this.bin = Math.max(1e-4, Math.sqrt(area / Math.max(1, facingOut.length)) * 2);
    for (const t of facingOut) {
      const a = t * 9, b = a + 9, d = b + 9;
      // A sliver across the whole part would lie in millions of squares.
      this.look((Math.max(c[a]!, c[b]!, c[d]!) - Math.min(c[a]!, c[b]!, c[d]!)) / this.bin * (Math.max(c[a + 1]!, c[b + 1]!, c[d + 1]!) - Math.min(c[a + 1]!, c[b + 1]!, c[d + 1]!)) / this.bin * 20);
      for (let i = Math.floor(Math.min(c[a]!, c[b]!, c[d]!) / this.bin); i <= Math.floor(Math.max(c[a]!, c[b]!, c[d]!) / this.bin); i++) {
        for (let j = Math.floor(Math.min(c[a + 1]!, c[b + 1]!, c[d + 1]!) / this.bin); j <= Math.floor(Math.max(c[a + 1]!, c[b + 1]!, c[d + 1]!) / this.bin); j++) {
          const key = i * 1e6 + j;
          const list = this.bins.get(key);
          if (list) list.push(t); else this.bins.set(key, [t]);
        }
      }
    }
  }

  private look(triangles: number): void { if ((this.looked += triangles) > MOST) throw new Error('The surface is too fine or too uneven to draw on'); }
  /** How far the surface goes, as seen from the side it is drawn on. */
  get reach(): string { const { min, max } = this.extent, at = (p: THREE.Vector2): string => `[${p.toArray().map((v) => Math.round(v * 1000) / 1000 + 0).join(', ')}]`; return `from this side the surface reaches from ${at(min)} to ${at(max)}`; }

  /** The surface point under (x, y), or null when the surface does not reach there. */
  point(x: number, y: number): { position: THREE.Vector3; normal: THREE.Vector3 } | null {
    const c = this.corners;
    let bestDepth = -Infinity, best: [number, number, number, number] | null = null;
    const near = this.bins.get(Math.floor(x / this.bin) * 1e6 + Math.floor(y / this.bin)) ?? [];
    this.look(near.length);
    for (const t of near) {
      const a = t * 9, b = a + 9, d = b + 9;
      const area = (c[b]! - c[a]!) * (c[d + 1]! - c[a + 1]!) - (c[d]! - c[a]!) * (c[b + 1]! - c[a + 1]!);
      const wb = ((x - c[a]!) * (c[d + 1]! - c[a + 1]!) - (c[d]! - c[a]!) * (y - c[a + 1]!)) / area;
      const wd = ((c[b]! - c[a]!) * (y - c[a + 1]!) - (x - c[a]!) * (c[b + 1]! - c[a + 1]!)) / area;
      const wa = 1 - wb - wd;
      if (wa < -1e-6 || wb < -1e-6 || wd < -1e-6) continue;
      const depth = wa * c[a + 2]! + wb * c[b + 2]! + wd * c[d + 2]!;
      if (depth > bestDepth) { bestDepth = depth; best = [a, wa, wb, wd]; }
    }
    if (!best) return null;
    const [a, wa, wb, wd] = best;
    const mix = (o: number) => wa * c[a + o]! + wb * c[a + 9 + o]! + wd * c[a + 18 + o]!;
    return {
      position: new THREE.Vector3(mix(3), mix(4), mix(5)).applyMatrix4(this.toModel),
      normal: new THREE.Vector3(mix(6), mix(7), mix(8)).transformDirection(this.toModel),
    };
  }

  /**
   * A filled flat shape on the surface. Give the surface a `layer` so it lies on top. With its own
   * `region` it gets a line around it (weight `edge`); with the host's region it is just a patch of colour.
   */
  shape(shape: THREE.Shape, surface: Surface, { at = [0, 0] as P2, turn = 0, scale = [1, 1] as P2, fineness = FINE } = {}): THREE.Mesh<THREE.BufferGeometry, Surface> {
    if (!surface.options.layer) throw new Error('A shape on a surface needs `layer: 1` or higher in its surface()');
    const flat = new THREE.ShapeGeometry(shape, 32);
    const r = (turn * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
    const source = flat.getAttribute('position');
    const points: P2[] = [];
    for (let i = 0; i < source.count; i++) {
      const x = source.getX(i) * scale[0], y = source.getY(i) * scale[1];
      points.push([at[0] + x * cos - y * sin, at[1] + x * sin + y * cos]);
    }
    let triangles = Array.from(flat.index!.array);
    if (scale[0] * scale[1] < 0) for (let i = 0; i < triangles.length; i += 3) [triangles[i], triangles[i + 1]] = [triangles[i + 1]!, triangles[i]!];
    triangles = refine(points, triangles, fineness);

    const position: number[] = [], normal: number[] = [];
    const missing = new Set<number>();
    points.forEach(([x, y], i) => {
      const hit = this.point(x, y);
      if (!hit) missing.add(i);
      position.push(hit?.position.x ?? 0, hit?.position.y ?? 0, hit?.position.z ?? 0);
      normal.push(hit?.normal.x ?? 0, hit?.normal.y ?? 0, hit?.normal.z ?? 1);
    });
    if (missing.size === points.length) throw new Error(`A shape at (${at[0]}, ${at[1]}) misses the surface completely; ${this.reach}`);
    const index: number[] = [];
    for (let i = 0; i < triangles.length; i += 3) {
      if (!missing.has(triangles[i]!) && !missing.has(triangles[i + 1]!) && !missing.has(triangles[i + 2]!)) index.push(triangles[i]!, triangles[i + 1]!, triangles[i + 2]!);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setIndex(index);
    const mesh = new THREE.Mesh(g, surface);
    mesh.renderOrder = surface.options.layer;
    return mesh;
  }

  /** A pen line on the surface through `points`, smoothed unless `straight`. */
  stroke(points: readonly P2[], options: StrokeOptions & { closed?: boolean; straight?: boolean }): THREE.LineSegments<THREE.BufferGeometry, Ink> {
    const path = flatPath(points, options.closed ?? false, options.straight ?? false);
    const hits = path.map(([x, y]) => this.point(x, y));
    if (hits.every((h) => !h)) throw new Error(`A stroke starting at (${points[0]![0]}, ${points[0]![1]}) misses the surface completely; ${this.reach}`);
    return inkLine(hits.map((h) => (h ? { at: h.position, normal: h.normal } : null)), options);
  }
}

/** A pen line through points in space. `null` breaks the line. */
export function inkLine(path: readonly ({ at: THREE.Vector3; normal: THREE.Vector3 } | null)[], { host, width = 'fine', taper = [0, 0], color, layer }: StrokeOptions): THREE.LineSegments<THREE.BufferGeometry, Ink> {
  const full = lineWidth(width);
  let total = 0;
  const along = path.map((p, i) => {
    const before = path[i - 1];
    if (p && before) total += p.at.distanceTo(before.at);
    return total;
  });
  const widthAt = (i: number) => {
    const t = total ? along[i]! / total : 0.5;
    const ramp = Math.min(taper[0] ? t / taper[0] : 1, taper[1] ? (1 - t) / taper[1] : 1, 1);
    return full * Math.sqrt(Math.max(0, ramp)) * (0.35 + 0.65 * Math.max(0, ramp));
  };
  const position: number[] = [], normal: number[] = [], widths: number[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    if (!a || !b) continue;
    position.push(a.at.x, a.at.y, a.at.z, b.at.x, b.at.y, b.at.z);
    normal.push(a.normal.x, a.normal.y, a.normal.z, b.normal.x, b.normal.y, b.normal.z);
    widths.push(widthAt(i - 1), widthAt(i));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('width', new THREE.Float32BufferAttribute(widths, 1));
  g.userData = { widest: full, lines: true };
  return new THREE.LineSegments(g, new Ink(host, color, layer));
}

/** Pen lines along the hard edges of a boxy geometry (laptop, desk, book). */
export function creases(geometry: THREE.BufferGeometry, host: Surface, { angle = 40, width = 'fine' as LineWeight } = {}): THREE.LineSegments<THREE.BufferGeometry, Ink> {
  const edges = new THREE.EdgesGeometry(geometry, angle);
  const count = edges.getAttribute('position').count;
  edges.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3)); // zero = no side
  edges.setAttribute('width', new THREE.Float32BufferAttribute(new Array<number>(count).fill(lineWidth(width)), 1));
  edges.userData = { widest: lineWidth(width), lines: true };
  return new THREE.LineSegments(edges as THREE.BufferGeometry, new Ink(host));
}

function flatPath(points: readonly P2[], closed: boolean, straight: boolean): P2[] {
  const v = points.map(([x, y]) => new THREE.Vector3(x, y, 0));
  let path: THREE.Vector3[];
  if (straight || v.length < 3) {
    path = [];
    const all = closed ? [...v, v[0]!] : v;
    all.slice(1).forEach((b, i) => {
      const a = all[i]!, n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.003));
      for (let k = i ? 1 : 0; k <= n; k++) path.push(a.clone().lerp(b, k / n));
    });
  } else {
    const curve = new THREE.CatmullRomCurve3(v, closed, 'centripetal');
    path = curve.getSpacedPoints(Math.max(16, Math.ceil(curve.getLength() / 0.002)));
  }
  return path.map((p) => [p.x, p.y]);
}

/** Splits triangles until no side is longer than `max`, without leaving cracks. */
function refine(points: P2[], triangles: number[], max: number): number[] {
  for (let round = 0; round < 12; round++) {
    const middle = new Map<number, number>();
    const split = (a: number, b: number): number => {
      const [ax, ay] = points[a]!, [bx, by] = points[b]!;
      if (Math.hypot(ax - bx, ay - by) <= max) return -1;
      const key = Math.min(a, b) * 67108864 + Math.max(a, b);
      let m = middle.get(key);
      if (m === undefined) { m = points.length; points.push([(ax + bx) / 2, (ay + by) / 2]); middle.set(key, m); }
      return m;
    };
    const out: number[] = [];
    for (let i = 0; i < triangles.length; i += 3) {
      let a = triangles[i]!, b = triangles[i + 1]!, c = triangles[i + 2]!;
      let ab = split(a, b), bc = split(b, c), ca = split(c, a);
      const n = +(ab >= 0) + +(bc >= 0) + +(ca >= 0);
      if (n === 0) out.push(a, b, c);
      else if (n === 3) out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else {
        // Turn the triangle so that with one split it is on ab, and with two the whole side is ca.
        while (n === 1 ? ab < 0 : ca >= 0) { [a, b, c] = [b, c, a]; [ab, bc, ca] = [bc, ca, ab]; }
        if (n === 1) out.push(a, ab, c, ab, b, c);
        else out.push(ab, b, bc, a, ab, bc, a, bc, c);
      }
    }
    if (!middle.size) return triangles;
    if (out.length > FULL * 3) throw new Error('a shape is too large to be laid on a surface; use a smaller one');
    triangles = out;
  }
  return triangles;
}
