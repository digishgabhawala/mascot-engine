import * as THREE from 'three';
import { meeterAt } from '../engine/meet.ts';
import { readJoint } from '../engine/pose.ts';
import type { Character, Vec3 } from '../engine/types.ts';
import { CELL, seen, type Eye, type Shape } from './spots.ts';

// How he points: his whole arm turns about the shoulder, as the picture shows it, until the line of his finger
// meets the heart of the thing. So the pose keeps its look, whatever the height of the thing.

export type XY = readonly [number, number];
export interface Arm {
  shoulder: XY; wrist: XY; tip: XY;
  /** What the arm and the hand cover in the picture, and a little ahead of the finger: it does not touch what it shows. */
  cells: readonly XY[];
  /** The angles of the shoulder after a turn of so many degrees, counted against the clock. */
  turned(degrees: number): Vec3;
}
const RAD = Math.PI / 180;
/** Further the arm does not go without looking broken. */
const UP = 50, DOWN = -65;
/** Room between his finger and the thing. */
const AIR = 0.08;
const cross = (a: XY, b: XY): number => a[0] * b[1] - a[1] * b[0], from = (a: XY, b: XY): XY => [b[0] - a[0], b[1] - a[1]];

/** His left arm as it is, seen by `eye`. `shapes`: what it covers. */
export function armOf(character: Character, eye: Eye, shapes: readonly Shape[]): Arm {
  const { joints } = character, at = (p: THREE.Vector3): XY => { const [x, y] = seen(eye, p); return [x, y]; }, joint = joints.shoulderL, around = joint.parent!.getWorldQuaternion(new THREE.Quaternion()), own = joint.quaternion.clone(), back = eye.back.clone();
  const cells = shapes.flatMap(({ x0, y0, w, on }): XY[] => [...on].flatMap((v, i): XY[] => (v ? [[(x0 + (i % w)) * CELL, (y0 + Math.floor(i / w)) * CELL]] : [])));
  const shoulder = at(joint.getWorldPosition(new THREE.Vector3())), wrist = at(joints.wristL.getWorldPosition(new THREE.Vector3())), tip = at(meeterAt(character, 'fingerL')), [dx, dy] = from(wrist, tip), long = Math.hypot(dx, dy);
  for (let ahead = CELL; ahead <= AIR; ahead += CELL) for (const aside of [-CELL, 0, CELL]) cells.push([tip[0] + (dx * ahead - dy * aside) / long, tip[1] + (dy * ahead + dx * aside) / long]);
  return {
    shoulder, wrist, tip, cells,
    turned(degrees) {
      const turn = new THREE.Quaternion().setFromAxisAngle(back, degrees * RAD), made = new THREE.Object3D();
      made.quaternion.copy(around.clone().invert().multiply(turn).multiply(around).multiply(own));
      return readJoint(made).map((v) => Math.round(v * 10) / 10) as Vec3;
    },
  };
}

/** How far the arm must turn so that the finger shows at `goal`, and by how many degrees more than it can. Nothing where the goal is nearer than his fingertip. */
export function aimAt({ shoulder, wrist, tip }: Arm, goal: XY): { turn: number; missed: number } | undefined {
  const way = from(wrist, tip), long = Math.hypot(...way), to = from(shoulder, goal), far = Math.hypot(...to), off = cross(way, from(shoulder, wrist)) / long;
  // The line of the finger passes beside the shoulder by `off`, and keeps doing so while the arm turns.
  if (far < Math.hypot(...from(shoulder, tip))) return undefined;
  const wanted = (Math.atan2(to[1], to[0]) - Math.asin(off / far) - Math.atan2(way[1], way[0])) / RAD, turn = ((wanted + 540) % 360) - 180, kept = Math.max(DOWN, Math.min(UP, turn));
  return { turn: kept, missed: Math.abs(turn - kept) };
}

/** How many cells of a shape the arm covers after this turn, with the shape moved by whole cells. */
export function covers({ shoulder: [x, y], cells }: Arm, turn: number, { x0, y0, w, h, on }: Shape, dx: number, dy: number): number {
  const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD), hit = new Set<number>();
  for (const [px, py] of cells) {
    const u = px - x, v = py - y, i = Math.round((x + u * c - v * s) / CELL) - dx - x0, k = Math.round((y + u * s + v * c) / CELL) - dy - y0;
    if (i >= 0 && k >= 0 && i < w && k < h && on[k * w + i]) hit.add(k * w + i);
  }
  return hit.size;
}
