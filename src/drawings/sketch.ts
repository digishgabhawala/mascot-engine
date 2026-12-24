import * as THREE from 'three';
import { surface } from '../engine/kit.ts';

export type P2 = readonly [number, number];
type Way = 'right' | 'up' | 'down';
/** Part of a drawing that appears by itself: when, which way, and from where to where. */
interface Piece { from: number; to: number; way: Way; low: number; high: number }
const along = (way: Way, x: number, y: number) => (way === 'right' ? x : way === 'up' ? y : -y);

/**
 * A flat drawing without outlines: what is on a screen, a board or a note. Metres, origin in the
 * middle, x to the right, y up, facing +Z. Shapes of one colour and layer become one mesh.
 */
export class Sketch {
  private readonly parts = new Map<string, { color: string; layer: number; position: number[]; piece: number[] }>();
  private readonly pieces: Piece[] = [];
  private piece = -1;
  private readonly meshes: { mesh: THREE.Mesh; all: Float32Array; piece: number[] }[] = [];

  /**
   * For drawings that draw themselves: what is added from here on grows `way` while the drawing goes
   * from `from` to `to` (0 = blank, 1 = finished). Call it without numbers for what is always there.
   */
  appear(from?: number, to = 1, way: Way = 'right'): this {
    this.piece = from === undefined ? -1 : this.pieces.push({ from, to, way, low: Infinity, high: -Infinity }) - 1;
    return this;
  }

  /** `layer`: higher covers lower. */
  poly(points: readonly P2[], color: string, layer = 1): this {
    const flat = points.map(([x, y]) => new THREE.Vector2(x, y));
    if (THREE.ShapeUtils.area(flat) < 0) flat.reverse();
    const out = this.part(color, layer), piece = this.pieces[this.piece];
    for (const t of THREE.ShapeUtils.triangulateShape(flat, [])) { for (const i of t) out.position.push(flat[i]!.x, flat[i]!.y, 0); out.piece.push(this.piece); }
    if (piece) for (const { x, y } of flat) { const d = along(piece.way, x, y); piece.low = Math.min(piece.low, d); piece.high = Math.max(piece.high, d); }
    return this;
  }

  disc(x: number, y: number, r: number, color: string, layer = 1): this { return this.poly(arc(x, y, r, 0, 360, 28).slice(0, -1), color, layer); }

  ring(x: number, y: number, r: number, thick: number, color: string, layer = 1): this { return this.line(arc(x, y, r, 0, 360, 36), thick, color, layer); }

  /** Rounded box around (x, y); `turn` in degrees. */
  box(x: number, y: number, w: number, h: number, color: string, { layer = 1, round = 0, turn = 0 } = {}): this {
    const r = Math.min(round, w / 2, h / 2), a = (turn * Math.PI) / 180, points: P2[] = [];
    for (const [cx, cy, from] of [[w / 2 - r, h / 2 - r, 0], [r - w / 2, h / 2 - r, 90], [r - w / 2, r - h / 2, 180], [w / 2 - r, r - h / 2, 270]] as const) {
      if (r) points.push(...arc(cx, cy, r, from, from + 90, 6)); else points.push([cx, cy]);
    }
    return this.poly(points.map(([px, py]) => [x + px * Math.cos(a) - py * Math.sin(a), y + px * Math.sin(a) + py * Math.cos(a)]), color, layer);
  }

  /** Thick line with round ends and corners. `smooth`: the points follow a curve, so the sides are drawn in one run. */
  line(points: readonly P2[], width: number, color: string, layer = 1, smooth = points.length > 16): this {
    const way = (i: number, k: number): P2 => {
      const [ax, ay] = points[Math.max(0, i)]!, [bx, by] = points[Math.min(points.length - 1, k)]!, long = Math.hypot(bx - ax, by - ay) || 1;
      return [((ay - by) / long) * width / 2, ((bx - ax) / long) * width / 2];
    };
    points.forEach(([x, y], i) => {
      if (!smooth || i === 0 || i === points.length - 1) this.disc(x, y, width / 2, color, layer);
      if (!i) return;
      const [bx, by] = points[i - 1]!, [px, py] = smooth ? way(i - 2, i) : way(i - 1, i), [nx, ny] = smooth ? way(i - 1, i + 1) : [px, py];
      this.poly([[bx - px, by - py], [x - nx, y - ny], [x + nx, y + ny], [bx + px, by + py]], color, layer);
    });
    return this;
  }

  /** Line that ends in a solid head. */
  arrow(points: readonly P2[], width: number, color: string, layer = 1, head = width * 2.4): this {
    const [x, y] = points.at(-1)!, [bx, by] = points.at(-2)!, long = Math.hypot(x - bx, y - by) || 1, ux = (x - bx) / long, uy = (y - by) / long;
    this.line([...points.slice(0, -1), [x - ux * head, y - uy * head]], width, color, layer);
    return this.poly([[x, y], [x - ux * head * 1.25 - uy * head * 0.75, y - uy * head * 1.25 + ux * head * 0.75], [x - ux * head * 1.25 + uy * head * 0.75, y - uy * head * 1.25 - ux * head * 0.75]], color, layer);
  }

  /** `region` joins the drawing with the sheet it lies on, so no line appears between them. */
  build(region = 'drawing'): THREE.Group {
    const root = new THREE.Group();
    for (const { color, layer, position, piece } of this.parts.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
      const mesh = new THREE.Mesh(g, surface({ color, region, layer, shadowAt: -1, edge: 'none', fold: 'none', outline: 'none' }));
      if (piece.some((p) => p >= 0)) this.meshes.push({ mesh, all: Float32Array.from(position), piece });
      root.add(mesh);
    }
    return root;
  }

  /** After `build`: shows the drawing half done. 0 = blank, 1 = finished, and on to 2 = wiped off again from where it began. */
  show(share: number): void {
    const cuts = this.pieces.map(({ from, to, low, high }) => {
      const wiping = share > 1, k = Math.max(0, Math.min(1, ((wiping ? share - 1 : share) - from) / (to - from)));
      return { at: low + (high - low) * k, wiping, whole: k >= 1, none: k <= 0 };
    });
    for (const { mesh, all, piece } of this.meshes) {
      const out: number[] = [];
      piece.forEach((p, t) => {
        const corners = [0, 3, 6].map((c): P2 => [all[t * 9 + c]!, all[t * 9 + c + 1]!]), cut = cuts[p];
        if (!cut || (cut.wiping ? cut.none : cut.whole)) { for (const [x, y] of corners) out.push(x, y, 0); return; }
        if (cut.wiping ? cut.whole : cut.none) return;
        // The corners on the visible side of the cut, and the points where it crosses the edges.
        const { way } = this.pieces[p]!, seen: P2[] = [], depth = corners.map(([x, y]) => (cut.at - along(way, x, y)) * (cut.wiping ? -1 : 1));
        corners.forEach((a, i) => {
          const j = (i + 1) % 3, b = corners[j]!, da = depth[i]!, db = depth[j]!;
          if (da >= 0) seen.push(a);
          if (da >= 0 !== db >= 0) { const w = da / (da - db); seen.push([a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w]); }
        });
        for (let i = 2; i < seen.length; i++) for (const [x, y] of [seen[0]!, seen[i - 1]!, seen[i]!]) out.push(x, y, 0);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(out.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
      mesh.geometry.dispose();
      mesh.geometry = g;
      mesh.visible = out.length > 0;
    }
  }

  private part(color: string, layer: number): { position: number[]; piece: number[] } {
    const key = `${color}/${layer}`;
    let found = this.parts.get(key);
    if (!found) this.parts.set(key, found = { color, layer, position: [], piece: [] });
    return found;
  }
}

export function arc(x: number, y: number, r: number, from: number, to: number, steps = 24): P2[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r] as const;
  });
}
