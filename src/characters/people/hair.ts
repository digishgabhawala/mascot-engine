import * as THREE from 'three';
import { surface, type Surface } from '../../engine/kit.ts';
import { Brush, MIDDLE, STEPS } from './brush.ts';
import { buildCurls } from './curls.ts';
import { ease, gridMesh, onSection, perVertex, sections, strip, through, type Sections } from './form.ts';
import type { HairSheet, Lock, Points, Tuft } from './sheet.ts';
import { JOINT, fromFront, seat } from './size.ts';
import { wreath } from './wreath.ts';

/**
 * Hair: a cap with a drawn hairline, and large locks on top that make the outline.
 *
 * A lock is a flat brush stroke that always shows its broad side to the viewer, like the strokes of
 * a drawing. Each is given twice: as drawn from the front and as drawn from the side. In between,
 * its points glide from one place to the other. What differs between the two is mostly depth, which
 * neither drawing shows, so a turning head looks as if its hair simply turned with it.
 *
 * Thin strands part from the locks near their ends, and small tufts grow out of the cap. They give
 * the outline its many fine points, from every side.
 *
 * Heights of locks and hairline are as seen in a standard picture, so they can be compared with a
 * drawing; `fromFront` turns them into heights in space.
 */
const edgeAt = (edge: Points, degrees: number): number => {
  const d = ((degrees + 540) % 360) - 180;
  let i = 0;
  while (i < edge.length - 2 && d > edge[i + 1]![0]) i++;
  const [a, ya] = edge[i]!, [b, yb] = edge[i + 1]!;
  return fromFront(ya + ((yb - ya) * (d - a)) / (b - a), 0.01 + 0.088 * Math.cos((d * Math.PI) / 180));
};


export interface Hair {
  root: THREE.Group;
  /** Lays the locks as they look from this angle, in degrees round the head and above it. */
  look(yaw: number, pitch: number): void;
}

export function buildHair(sheet: HairSheet): Hair {
  const { lining = 0.06 } = sheet, root = new THREE.Group(), CAP = sections(sheet.cap), TOP = CAP.high, shadeLine = through(sheet.shade);
  const tones = { ...sheet.tone, lightWidth: 0.010, region: 'hair', edge: 0.0115, fold: 'none', shadowAt: -0.99, inside: 0.4, drops: 0.017 } as const;
  const plain = surface(tones);
  const light = surface({ color: sheet.tone.light, region: 'hair', edge: 'none', fold: 'none', shadowAt: -1, receives: false, layer: 2 });

  // Cap. Rows: up the inside, round the rim, then up the outside to the crown.
  const turns: number[] = [];
  for (let d = -180; d < 180; d += 1.5) turns.push(d);
  const outer = 30, rise = (i: number) => Math.sin((i / outer) * Math.PI / 2) ** 0.9;
  const cap = sheet.bald ? wreath(CAP, (d) => edgeAt(sheet.edge, d), sheet.bald) : gridMesh(outer + 6, turns.length, (i, j) => {
    const d = turns[j]!, edge = edgeAt(sheet.edge, d);
    if (i >= 5) return onSection(CAP, edge + (TOP - edge) * rise(i - 5), d);
    const y = [edge + lining, edge + lining / 2, edge + 0.004, edge + 0.0005, edge - 0.0006][i]!, k = [0.012, 0.011, 0.010, 0.006, 0.0025][i]!;
    const p = onSection(CAP, Math.max(edge, Math.min(TOP - 0.02, y)), d), to = new THREE.Vector3(0, 0, 0.01).sub(p).setY(0).normalize();
    return p.addScaledVector(to, k).setY(y);
  }, { loop: true });
  const pole = cap.getAttribute('normal'); // all of the top row is one point
  const point = cap.getAttribute('position'), last = pole.count - turns.length;
  if (!sheet.bald) for (let i = last; i < pole.count; i++) { pole.setXYZ(i, 0, 1, 0); point.setXYZ(i, 0, point.getY(last), 0.016); }
  // The lower part at the back and round the ears is in shadow, with a zigzag edge.
  const position = cap.getAttribute('position');
  perVertex(cap, 'shadowMask', (i) => {
    const d = Math.abs((Math.atan2(position.getX(i), position.getZ(i) - 0.01) * 180) / Math.PI);
    const y = position.getY(i);
    return 0.5 + (shadeLine(d + (y - 0.885) * 420) - y) * 30;
  });
  root.add(new THREE.Mesh(seat(cap, JOINT.head), plain));
  for (const [from, to, high, low, w] of sheet.streaks) {
    const s = strip((k, side) => {
      const half = (w / 2) * Math.sin(Math.PI * k) ** 0.75, d = from + (to - from) * k, y = high + (low - high) * k;
      const at = onSection(CAP, y, d + (side * half * 57.3) / 0.085);
      return { at, normal: at.clone().sub(MIDDLE).normalize() };
    });
    root.add(new THREE.Mesh(seat(s, JOINT.head), light));
  }

  if (sheet.curls) root.add(buildCurls(sheet.curls, CAP, (d) => edgeAt(sheet.edge, d), sheet.tone, plain));
  const strokes = sheet.locks.map((lock) => new Stroke(lock, plain, light));
  const tufts = new Tufts(sheet.tufts, CAP, plain, light);
  for (const s of [...strokes, tufts]) root.add(s.root);
  let seen = '';
  const look = (yaw: number, pitch: number): void => {
    // Small nods change nothing; seen from well above, the strokes lie down on the crown.
    const above = pitch > 20 ? Math.min(60, pitch) - 8.5 : 11.5, key = `${yaw} ${above}`;
    if (key === seen) return;
    seen = key;
    const turn = (yaw * Math.PI) / 180, up = (above * Math.PI) / 180;
    strokes.forEach((s) => s.look(turn, up));
    tufts.look(new THREE.Vector3(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up)));
  };
  look(0, 0);
  return { root, look };
}

/** One lock with the strands that part from it. */
class Stroke {
  readonly root = new THREE.Group();
  private readonly lock: Lock;
  private readonly body: Brush;
  private readonly strands: readonly Brush[];

  constructor(lock: Lock, host: Surface, light: Surface) {
    this.lock = lock;
    this.body = new Brush(host, light, STEPS);
    this.strands = (lock.strands ?? []).map(() => new Brush(host, light, 20));
    this.root.add(this.body.root, ...this.strands.map((s) => s.root));
  }

  look(turn: number, above: number): void {
    const { front, side, width, over, under, strands = [], right = side, lies } = this.lock;
    const sin = Math.sin(turn), cos = Math.cos(turn);
    const k = sin ** 2, other = sin < 0 ? right : side;
    // Between the side and the back the sweep turns end-on; there it lies down behind the crown.
    const behind = Math.max(0, -cos), flat = Math.sin(Math.PI * behind) ** 2, low = 0.05 * flat;
    const viewer = new THREE.Vector3(sin * Math.cos(above), Math.sin(above), cos * Math.cos(above));
    const points = front.map(([x0, seen0, z0], i) => {
      const [z1, seen1, x1] = other[i]!;
      let x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k;
      // On the way to his right the two bunches pass each other; straight from place to place they would
      // cut through the head and fold up. There each point moves across the picture instead.
      if (sin < 0 && cos > 0 && !lies) {
        const across = x0 + (z1 - x0) * k, deep = z0 + (-x1 - z0) * k;
        x = across * cos + deep * sin;
        z = -across * sin + deep * cos;
      }
      const near = x * sin + z * cos;
      return new THREE.Vector3(x, fromFront(seen0 + (seen1 - seen0) * k - low, near), z).addScaledVector(viewer, over * (1 - flat));
    });
    // On their way from the back to the front, the flicks on his left are seen end-on; their inner lines would only be scribble.
    const quiet = Math.max(flat, right !== side && under === 1 && cos < 0 ? ease(-sin, 0.30, 0.55) * (1 - ease(-sin, 0.88, 0.97)) : 0);
    const { frame, wide, length } = this.body.draw(points, { ...this.lock, widest: width[0] + (width[1] - width[0]) * k }, viewer, quiet, ease(-sin, 0.1, 0.5));
    strands.forEach(([from, across, off, beyond, w], n) => {
      const path = Array.from({ length: 7 }, (_, i) => {
        const s = i / 6, t = from + (1 + beyond - from) * s, { at, along, side: out, up } = frame(Math.min(1, t));
        const v = across * (wide(Math.min(1, t)) / 2) * (1 - s ** 2) + off * s ** 2.2;
        return at.addScaledVector(along, Math.max(0, t - 1) * length).addScaledVector(out, v * under).addScaledVector(up, 0.003 * (1 - flat));
      });
      this.strands[n]!.draw(path, { widest: w * (1 - flat), narrow: 0.35, root: 0.3, under, shaded: 0.3, rim: [0.12, 0.92, 0.0034] }, viewer, quiet);
    });
  }
}

class Tufts {
  readonly root = new THREE.Group();
  private readonly brushes: readonly Brush[];
  private readonly paths: readonly (readonly THREE.Vector3[])[];
  private readonly widths: readonly number[];

  constructor(tufts: readonly Tuft[], cap: Sections, host: Surface, light: Surface) {
    this.widths = tufts.map((t) => t[5]);
    this.brushes = tufts.map(() => new Brush(host, light, 18));
    this.paths = tufts.map(([d0, y0, d1, y1, off]) => Array.from({ length: 6 }, (_, i) => {
      const s = i / 5, at = onSection(cap, y0 + (y1 - y0) * s, d0 + (d1 - d0) * s);
      return at.addScaledVector(at.clone().sub(MIDDLE).normalize(), -0.003 + (off + 0.003) * s ** 1.7);
    }));
    for (const b of this.brushes) this.root.add(b.root);
  }

  look(viewer: THREE.Vector3): void {
    this.brushes.forEach((b, i) => {
      const path = this.paths[i]!, out = path[3]!.clone().sub(MIDDLE).normalize();
      // The lower edge is the shaded one, seen from outside; it stays the same edge from everywhere.
      const under = path[5]!.clone().sub(path[0]!).cross(out).y > 0 ? -1 : 1;
      // Straight ahead of the viewer it is only a fine line; at the outline it is a point of its own.
      const facing = Math.max(0, out.dot(viewer));
      b.draw(path, { widest: this.widths[i]!, narrow: 0.32, root: 0.7, under, shaded: 0.34 * (1 - 0.5 * facing), rim: [0.10, 0.94, 0.0038 * (1 - 0.6 * facing)] }, viewer);
    });
  }
}
