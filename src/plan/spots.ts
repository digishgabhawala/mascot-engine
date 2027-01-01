import * as THREE from 'three';
import { drop, type Faces, type Thing } from '../check/solid.ts';

// Where is room? Things are compared on two grids: from above, with how low and how high they reach at each
// place, and as the camera sees them. Moving a thing then only shifts its grid, so many spots are tried quickly.

/** Side of a cell, in metres. */
export const CELL = 0.02;

interface Grid { x0: number; y0: number; w: number; h: number }
/** What a thing covers, seen from above: for each cell how low and how high it reaches there. */
export interface Plot extends Grid { low: Float32Array; high: Float32Array }
/** What a thing covers in the picture. `near`: how far its middle lies towards the camera. */
export interface Shape extends Grid { on: Uint8Array; count: number; near: number }

const gridOf = (min: readonly [number, number], max: readonly [number, number], more = 1): Grid => {
  const x0 = Math.floor(min[0] / CELL) - more, y0 = Math.floor(min[1] / CELL) - more;
  return { x0, y0, w: Math.ceil(max[0] / CELL) + more - x0 + 1, h: Math.ceil(max[1] / CELL) + more - y0 + 1 };
};
// Cells are met a little beside their middle, so that no line runs along an edge.
const OFF = 0.487;
const meet = (faces: readonly Faces[], { x0, y0, w, h }: Grid, hit: (column: number, y: number) => void): void => { for (const f of faces) drop(f, (x0 + OFF) * CELL, (y0 + OFF) * CELL, CELL, w, h, hit); };

export function plotOf({ faces, box }: Thing): Plot {
  const grid = gridOf([box.min.x, box.min.z], [box.max.x, box.max.z]), low = new Float32Array(grid.w * grid.h).fill(Infinity), high = new Float32Array(grid.w * grid.h).fill(-Infinity);
  meet(faces, grid, (i, y) => { if (y < low[i]!) low[i] = y; if (y > high[i]!) high[i] = y; });
  return { ...grid, low, high };
}
/** The same with a margin all round, so that things do not stand close together. */
export function grown(plot: Plot, cells: number): Plot {
  const w = plot.w + 2 * cells, h = plot.h + 2 * cells, low = new Float32Array(w * h).fill(Infinity), high = new Float32Array(w * h).fill(-Infinity);
  for (let y = 0; y < plot.h; y++) for (let x = 0; x < plot.w; x++) {
    const i = y * plot.w + x;
    if (plot.high[i] === -Infinity) continue;
    for (let dy = -cells; dy <= cells; dy++) for (let dx = -cells; dx <= cells; dx++) {
      if (dx * dx + dy * dy > cells * cells + 1) continue;
      const k = (y + cells + dy) * w + x + cells + dx;
      if (plot.low[i]! < low[k]!) low[k] = plot.low[i]!;
      if (plot.high[i]! > high[k]!) high[k] = plot.high[i]!;
    }
  }
  return { x0: plot.x0 - cells, y0: plot.y0 - cells, w, h, low, high };
}
/** Do they run into each other, with `a` moved by whole cells and lifted by `up`? */
export function touch(a: Plot, b: Plot, dx: number, dz: number, up = 0): boolean {
  const [ox, oy] = [a.x0 + dx - b.x0, a.y0 + dz - b.y0];
  for (let y = Math.max(0, -oy); y < Math.min(a.h, b.h - oy); y++) for (let x = Math.max(0, -ox); x < Math.min(a.w, b.w - ox); x++) {
    const i = y * a.w + x, k = (y + oy) * b.w + x + ox;
    if (a.high[i]! + up > b.low[k]! + 0.004 && a.low[i]! + up < b.high[k]! - 0.004) return true;
  }
  return false;
}

/** The flat part of a top at height `level` on which nothing of the thing itself stands, such as a bell. */
export interface Top extends Grid { free: Uint8Array; level: number }
export function topOf(thing: Thing, level: number): Top {
  const { low: _, high, ...grid } = plotOf(thing);
  return { ...grid, level, free: Uint8Array.from(high, (v) => (Math.abs(v - level) < 0.012 ? 1 : 0)) };
}
/** Does all of what reaches the ground there stand on the top, with a little room to its edge? */
export function restsOn(plot: Plot, top: Top, dx: number, dz: number, edge = 1): boolean {
  let least = Infinity;
  for (const v of plot.low) least = Math.min(least, v);
  for (let y = 0; y < plot.h; y++) for (let x = 0; x < plot.w; x++) {
    if (plot.low[y * plot.w + x]! > least + 0.015) continue;
    for (const [ex, ey] of [[-edge, 0], [edge, 0], [0, -edge], [0, edge]] as const) {
      const tx = x + plot.x0 + dx - top.x0 + ex, ty = y + plot.y0 + dz - top.y0 + ey;
      if (tx < 0 || ty < 0 || tx >= top.w || ty >= top.h || !top.free[ty * top.w + tx]) return false;
    }
  }
  return true;
}

/** The camera, for measuring: what is nearer to it looks larger, seen from `far` metres before the middle of the picture. */
export interface Eye { right: THREE.Vector3; up: THREE.Vector3; back: THREE.Vector3; middle: THREE.Vector3; far: number }
/** A point in the picture, in metres at the depth of its middle; the third number is how near it lies. */
export function seen({ right, up, back, middle, far }: Eye, p: THREE.Vector3): [number, number, number] {
  const x = p.dot(right), y = p.dot(up), near = p.dot(back) - middle.dot(back), k = far / Math.max(0.3, far - near), mx = middle.dot(right), my = middle.dot(up);
  return [mx + (x - mx) * k, my + (y - my) * k, near];
}
export interface Frame { left: number; right: number; low: number; high: number }
export function shapeOf(eye: Eye, things: readonly Thing[]): Shape {
  const p = new THREE.Vector3(), min: [number, number] = [Infinity, Infinity], max: [number, number] = [-Infinity, -Infinity];
  let near = 0, count = 0;
  const faces = things.flatMap((t) => t.faces).map(({ points }): Faces => {
    const flat = new Float32Array(points.length);
    for (let i = 0; i < points.length; i += 3) {
      const [x, y, d] = seen(eye, p.fromArray(points, i));
      flat[i] = x; flat[i + 1] = d; flat[i + 2] = y;
      near += d; count++;
      min[0] = Math.min(min[0], x); max[0] = Math.max(max[0], x); min[1] = Math.min(min[1], y); max[1] = Math.max(max[1], y);
    }
    return { points: flat, box: new THREE.Box3() };
  });
  if (!count) return { x0: 0, y0: 0, w: 1, h: 1, on: new Uint8Array(1), count: 0, near: 0 };
  const grid = gridOf(min, max), on = new Uint8Array(grid.w * grid.h);
  meet(faces, grid, (i) => { on[i] = 1; });
  return { ...grid, on, count: on.reduce((n, v) => n + v, 0), near: near / count };
}
/** How many cells both cover, with `a` moved. */
export function shared(a: Shape, b: Shape, dx: number, dy: number): number {
  const [ox, oy] = [a.x0 + dx - b.x0, a.y0 + dy - b.y0];
  let n = 0;
  for (let y = Math.max(0, -oy); y < Math.min(a.h, b.h - oy); y++) for (let x = Math.max(0, -ox); x < Math.min(a.w, b.w - ox); x++) n += a.on[y * a.w + x]! & b.on[(y + oy) * b.w + x + ox]!;
  return n;
}
/** The same with a margin all round. */
export function wider(shape: Shape, cells: number): Shape {
  const w = shape.w + 2 * cells, h = shape.h + 2 * cells, on = new Uint8Array(w * h);
  for (let y = 0; y < shape.h; y++) for (let x = 0; x < shape.w; x++) if (shape.on[y * shape.w + x]) for (let dy = 0; dy <= 2 * cells; dy++) on.fill(1, (y + dy) * w + x, (y + dy) * w + x + 2 * cells + 1);
  return { ...shape, x0: shape.x0 - cells, y0: shape.y0 - cells, w, h, on };
}
/** The middle third of what it covers, filled. */
export function middleOf({ x0, y0, w, h, near }: Shape): Shape {
  const wide = Math.max(1, Math.round(w / 3)), tall = Math.max(1, Math.round(h / 3));
  return { x0: x0 + Math.round((w - wide) / 2), y0: y0 + Math.round((h - tall) / 2), w: wide, h: tall, on: new Uint8Array(wide * tall).fill(1), count: wide * tall, near };
}
export const frameOf = ({ x0, y0, w, h }: Grid): Frame => ({ left: (x0 + 1) * CELL, right: (x0 + w - 1) * CELL, low: (y0 + 1) * CELL, high: (y0 + h - 1) * CELL });

/** A thing at another place. */
export const moved = ({ name, faces, box }: Thing, by: THREE.Vector3): Thing => ({
  name, box: box.clone().translate(by),
  faces: faces.map((f) => { const points = new Float32Array(f.points.length); for (let i = 0; i < points.length; i += 3) { points[i] = f.points[i]! + by.x; points[i + 1] = f.points[i + 1]! + by.y; points[i + 2] = f.points[i + 2]! + by.z; } return { ...f, points, box: f.box.clone().translate(by) }; }),
});
