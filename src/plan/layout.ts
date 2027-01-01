import * as THREE from 'three';
import { thingOf, type Thing } from '../check/solid.ts';
import { registry } from '../engine/registry.ts';
import { CELL, frameOf, grown, middleOf, moved, plotOf, restsOn, seen, shapeOf, shared, topOf, touch, wider, type Eye, type Frame, type Plot, type Shape, type Top } from './spots.ts';
import type { PlaceWord, Spot } from './words.ts';

// Where things go. Each thing has a region given by its words, tries the spots in it, and takes the best that
// is free: it touches nothing, stands with its whole foot, and hides neither his face, his work nor another thing.

/** Anything in the scene that takes up room. */
export interface Body {
  name: string; part: 'head' | 'hand' | 'arm' | 'body' | 'leg' | 'main' | 'thing';
  thing: Thing; plot: Plot; wide: Plot; shape: Shape;
  /** With a margin, for what should not be touched in the picture either. */
  clear?: Shape;
  /** Only for props: where it stands, how it is turned, and its flat top. */
  at: THREE.Vector3; yaw: number; top?: Top;
  /** The part of it that matters most. */
  heart?: THREE.Vector3;
  /** What it stands on. */
  on?: Body;
}
/** What is to be placed. */
export interface New { id: string; options: Record<string, unknown>; seed: number; scale?: number }

const RAD = Math.PI / 180;
/** Room between things, in cells. */
const GAP = 2;
/** How much of each may be hidden by something new, as a share of it. */
const HIDES: Record<Body['part'], number> = { head: 0.01, hand: 0.06, arm: 0.3, body: 0.35, leg: 0.8, main: 0.08, thing: 0.15 };

/** A prop by itself, turned, with its foot at the origin. */
export function propThing({ id, options, seed, scale = 1 }: New, yaw: number): { thing: Thing; top?: number; heart: THREE.Vector3 } {
  const def = registry.props.get(id)!, prop = def.create(def.options.parse(options) as never, seed), place = new THREE.Group();
  place.rotation.y = yaw * RAD;
  place.scale.setScalar(scale);
  place.add(prop.root);
  place.updateMatrixWorld(true);
  const thing = thingOf(id, [place]), heart = prop.contacts?.[def.recipe?.card.heart ?? '']?.at.getWorldPosition(new THREE.Vector3()) ?? thing.box.getCenter(new THREE.Vector3());
  return { thing, heart, ...(prop.top === undefined ? {} : { top: prop.top * scale }) };
}
export function bodyOf(eye: Eye, name: string, part: Body['part'], thing: Thing, { at = new THREE.Vector3(), yaw = 0, top, on, heart }: { at?: THREE.Vector3; yaw?: number; top?: number | undefined; on?: Body | undefined; heart?: THREE.Vector3 } = {}): Body {
  const plot = plotOf(thing);
  // Nothing is put under a table.
  if (top !== undefined) for (let i = 0; i < plot.low.length; i++) if (plot.high[i]! > -Infinity) plot.low[i] = Math.min(plot.low[i]!, at.y);
  const shape = shapeOf(eye, [thing]);
  return { name, part, thing, plot, wide: grown(plot, GAP), shape, ...(top === undefined && ['head', 'main', 'thing'].includes(part) ? { clear: wider(shape, 2) } : {}), at, yaw, ...(top === undefined ? {} : { top: topOf(thing, at.y + top) }), ...(on ? { on } : {}), ...(heart ? { heart } : {}) };
}

export interface Region {
  /** Spots to try, in metres, with what speaks against each: the lowest wins. */
  spots: [x: number, z: number, cost: number][];
  y: number; yaw: number;
  /** How much of it may be hidden, and how much of that by his head and body. */
  hidden?: number; behind?: number;
  /** Cells to keep free all round, more than usual. */
  gap?: number;
  on?: Body;
  /** Only the first spot without a collision counts: for furniture that belongs to him. */
  first?: boolean;
}
export interface Put { body: Body; cost: number }
export interface Wishes {
  /** What of the picture is to be used. */
  frame?: Frame | undefined;
  /** Or, where the picture grows with what is in it: from where to where it goes so far, and how wide it may be for nothing. */
  wide?: { left: number; right: number; free: number } | undefined;
  /** Spots that proved wrong. */
  taken?: readonly (readonly [number, number])[];
  /** What a spot costs for a reason of its own, or nothing where it will not do: told its outline, how many cells that moves, and where its heart then is. */
  judge?: ((shape: Shape, dx: number, dy: number, heart: readonly [number, number]) => number | undefined) | undefined;
  /** How much of it his left arm and hand may hide. */
  arm?: number | undefined;
}

/** The best free spot of a region. */
export function place(eye: Eye, bodies: readonly Body[], item: New, { spots, y, yaw, hidden = 0.25, behind = hidden, gap = 0, on, first = false }: Region, { frame, wide, taken = [], judge, arm = 1 }: Wishes = {}): Put | undefined {
  if (!spots.length) return undefined;
  const { thing, top, heart: core } = propThing(item, yaw), flat = plotOf(thing), room = gap ? grown(flat, gap) : flat, mid = thing.box.getCenter(new THREE.Vector3());
  // Seen from the middle of the region; from there it only shifts.
  const from = new THREE.Vector3(spots.reduce((s, p) => s + p[0], 0) / spots.length, y, spots.reduce((s, p) => s + p[1], 0) / spots.length);
  const shape = shapeOf(eye, [moved(thing, from)]), middle = seen(eye, mid.clone().add(from)), own = frameOf(shape), heart = middleOf(shape), under = new Set<Body>();
  for (let b = on; b; b = b.on) under.add(b);
  const others = bodies.filter((b) => !under.has(b));
  let best: { x: number; z: number; cost: number } | undefined;
  for (const [x, z, want] of [...spots].sort((a, b) => a[2] - b[2])) {
    if (best && want >= best.cost) break;
    if (taken.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 0.1)) continue;
    const dx = Math.round(x / CELL), dz = Math.round(z / CELL);
    if (on && !restsOn(flat, on.top!, dx, dz)) continue;
    if (others.some((b) => touch(room, b.wide, dx, dz, y))) continue;
    const now = seen(eye, mid.clone().add(new THREE.Vector3(x, y, z))), sx = Math.round((now[0] - middle[0]) / CELL), sy = Math.round((now[1] - middle[1]) / CELL), near = shape.near + now[2] - middle[2];
    const fee = judge?.(shape, sx, sy, seen(eye, core.clone().add(new THREE.Vector3(x, y, z))).slice(0, 2) as [number, number]) ?? (judge ? undefined : 0);
    if (fee === undefined) continue;
    let cost = want + fee, covered = 0, heartless = 0, byHim = 0, byArm = 0, crossed = 0, bad = false;
    for (const b of others) {
      const both = shared(shape, b.shape, sx, sy);
      // Two of a kind, one before the other, look like one.
      if (!first && b.name.replace(/ \d+$/, '') === item.id && shared(shape, b.shape, sx, sy)) { bad = true; break; }
      // Outlines that only just meet look like one thing: clearly beside, or clearly behind.
      if (b.clear && both < 0.1 * Math.min(shape.count, b.shape.count) && shared(shape, b.clear, sx, sy)) cost += 0.15;
      if (!both) continue;
      if (near > b.shape.near) { const share = both / b.shape.count; if (share > HIDES[b.part] && !first) { bad = true; break; } cost += share * (b.part === 'leg' ? 0.05 : b.part === 'thing' ? 1.5 : 0.4); } else { covered += both / shape.count; heartless += shared(heart, b.shape, sx, sy) / heart.count; if (b.part === 'head' || b.part === 'body') byHim += both / shape.count; if (b.name === 'left arm' || b.name === 'left hand') byArm += both / shape.count; if (b.part === 'arm' || b.part === 'hand') crossed += both / shape.count; }
    }
    if (bad || ((covered > hidden || byHim > behind || byArm > arm) && !first)) continue;
    // What is hollow, such as a bent pipe, shows little of itself in its middle, but that is where one looks.
    // An arm across it is worse than his back before it, but for a table that is where his hand may rest.
    cost += covered * 1.5 + heartless * 0.6 + (crossed > 0.03 && top === undefined ? 0.4 : 0);
    if (frame) cost += 1.2 * (Math.max(0, frame.left - own.left - sx * CELL) + Math.max(0, own.right + sx * CELL - frame.right) + Math.max(0, frame.low - own.low - sy * CELL) + Math.max(0, own.high + sy * CELL - frame.high));
    if (wide) cost += 1.2 * Math.max(0, Math.max(wide.right, own.right + sx * CELL) - Math.min(wide.left, own.left + sx * CELL) - Math.max(wide.free, wide.right - wide.left));
    if (!best || cost < best.cost) best = { x, z, cost };
    if (first) break;
  }
  if (!best) return undefined;
  const at = new THREE.Vector3(best.x, y, best.z);
  return { body: bodyOf(eye, item.id, 'thing', moved(thing, at), { at, yaw, top, on, heart: core.clone().add(at) }), cost: best.cost };
}

/** Ground directions of the picture: to its right, and towards the viewer. */
export const ground = (angle: number) => ({ right: new THREE.Vector3(Math.cos(angle * RAD), 0, -Math.sin(angle * RAD)), near: new THREE.Vector3(Math.sin(angle * RAD), 0, Math.cos(angle * RAD)) });
const steps = (from: number, to: number, by = 0.04): number[] => Array.from({ length: Math.max(1, Math.floor((to - from) / by + 1e-6) + 1) }, (_, i) => from + i * by);

/** Turned to the viewer, and a little towards the middle; or to him, as far as its front can still be read. */
export function yawOf(faces: 'viewer' | 'him' | undefined, angle: number, x: number, z: number, aside: number, turn = 20): number {
  if (faces !== 'him') return Math.round(angle - Math.sign(Math.round(aside * 10)) * turn);
  const off = ((Math.atan2(-x, -z) / RAD - angle + 540) % 360) - 180;
  return Math.round(angle + Math.max(-40, Math.min(40, off)));
}

/** Spots on a top, as the picture shows it. */
export function onTop(base: Body, at: Spot | undefined, angle: number, faces: 'viewer' | 'him' | undefined, hands: readonly THREE.Vector3[]): Region {
  const top = base.top!, { right, near } = ground(angle), cells: [number, number][] = [];
  for (let y = 0; y < top.h; y += 2) for (let x = 0; x < top.w; x += 2) if (top.free[y * top.w + x]) cells.push([(top.x0 + x) * CELL, (top.y0 + y) * CELL]);
  const along = cells.map(([x, z]) => [x * right.x + z * right.z, x * near.x + z * near.z] as const), range = (k: 0 | 1) => { const v = along.map((c) => c[k]); return [Math.min(...v), Math.max(...v)] as const; };
  const [u0, u1] = range(0), [d0, d1] = range(1), cu = (u0 + u1) / 2, cd = (d0 + d1) / 2, hu = (u1 - u0) / 2, hd = (d1 - d0) / 2;
  const spots = cells.flatMap(([x, z], i): Region['spots'] => {
    const u = (along[i]![0] - cu) / hu, d = (along[i]![1] - cd) / hd;
    if (at === 'left' ? u > -0.15 : at === 'right' ? u < 0.15 : at === 'front' ? d < 0.1 : at === 'back' ? d > -0.05 : at === 'middle' ? Math.abs(u) > 0.4 : false) return [];
    const cost = at === 'near his hand' ? Math.min(...hands.map((h) => Math.hypot(h.x - x, h.z - z))) : at === 'left' || at === 'right' ? Math.abs(Math.abs(u) - 0.6) * hu + Math.abs(d) * hd * 0.4 : at === 'front' || at === 'back' ? Math.abs(Math.abs(d) - 0.6) * hd + Math.abs(u) * hu * 0.4 : Math.hypot(u * hu, d * hd) * (at ? 1 : 0.3);
    return [[x, z, cost]];
  });
  const side = at === 'left' ? -1 : at === 'right' ? 1 : 0, mid = cells.length ? cells.reduce((s, c) => [s[0] + c[0] / cells.length, s[1] + c[1] / cells.length], [0, 0]) : [0, 0];
  return { spots, y: top.level, yaw: yawOf(faces, angle, mid[0]! + right.x * side * hu * 0.6, mid[1]! + right.z * side * hu * 0.6, side, 8), on: base };
}

/** So far from his middle his showing arm begins. */
const SHOULDER = 0.26;
/** Spots on the ground, or on the wall. One region for each side of him that will do. */
export function onGround(word: PlaceWord, { size, top, yaw: own }: { size: THREE.Vector3; top: boolean; yaw?: number }, angle: number, { at, likes, faces, wall = -1, body, table, ends = false }: { at?: Spot | undefined; likes?: 'left' | 'right' | undefined; faces?: 'viewer' | 'him' | undefined; wall?: number; body: THREE.Vector3; table?: THREE.Box3 | undefined; ends?: boolean }): Region[] {
  const { right, near } = ground(angle), spot = (u: number, d: number, cost: number): [number, number, number] => [body.x + right.x * u + near.x * d, body.z + right.z * u + near.z * d, cost], half = Math.max(size.x, size.z * 0.6) / 2;
  if (word === 'in front of him') {
    // His own front, not the viewer's: that is where his hands are. Furniture comes as close as his body lets it.
    // `ends`: in the picture it ends where his showing arm begins, so he stands at that end of it.
    const along = (z: number): number => (ends ? body.x + (SHOULDER - z * right.z) / right.x - size.x / 2 : 0.05);
    if (top) return [{ spots: steps(size.z / 2 + 0.02, size.z / 2 + 0.7, 0.02).map((z) => [along(z), z, z]), y: 0, yaw: 0, first: true }];
    const spots = steps(-0.6, 0.6).flatMap((x) => steps(0.3, 1).map((z): [number, number, number] => [x, z, Math.abs(z - 0.55) + Math.abs(x) * 0.5]));
    return [{ spots, y: 0, yaw: own ?? yawOf(faces, angle, 0, 0.6, 0) }];
  }
  const sides = ([1, -1] as const).filter((s) => (at === 'left' ? s < 0 : at === 'right' ? s > 0 : true));
  return sides.flatMap((s): Region | Region[] => {
    // `likes`: the side that would be nicer.
    const more = likes === (s > 0 ? 'left' : 'right') ? 0.3 : 0, away = (from: number, to: number, depths: number[], cost: (u: number, d: number) => number) => steps(from, to).flatMap((u) => depths.map((d) => spot(s * u, d, cost(u, d) + more)));
    const turned = (d: number) => { const [x, z] = spot(s * (0.4 + half), d, 0); return own ?? yawOf(faces, angle, x, z, s, size.x > 1 ? 12 : 20); };
    if (word === 'on the wall') return [0.1, 0.25].map((hidden, i) => ({ spots: away(0, i ? 2.2 : 1.5, [wall], (u) => u * 0.5 + i * 0.5), y: 0, yaw: Math.round(angle), hidden }));
    // Big things stand behind small ones, and behind his arm. A low one is lost behind a table, so it does that only where nothing else is free.
    if (word === 'behind him') return (size.y > 0.9 ? [0.3] : [0.1, 0.3]).map((hidden, i) => ({ spots: away(0, 1.5, steps(-1.5, -0.45, 0.08), (u, d) => u * 0.35 + Math.abs(d + 0.7) * 0.3 + i * 0.5), y: 0, yaw: turned(-0.7), hidden, gap: 2 }));
    const deep = size.y > 0.9 ? -0.15 : 0.08;
    const beside: Region = { spots: away(0.16, 1.7, steps(-0.5, 0.4), (u, d) => u * 0.6 + Math.abs(d - deep) * 0.4), y: 0, yaw: turned(deep), behind: 0.04, gap: 3 };
    if (!table || size.y > 0.6 * table.max.y) return beside;
    // Low things may also stand before the table he is at, so that the picture need not grow.
    const edge = Math.max(...[table.min.x, table.max.x].map((x) => (x - body.x) * near.x + (table.max.z - body.z) * near.z));
    return [beside, { ...beside, spots: away(0.16, 0.8, steps(0.44, edge + size.z), (u, d) => 0.2 + u * 0.3 + d * 0.25) }];
  });
}
