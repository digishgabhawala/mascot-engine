import * as THREE from 'three';
import { expect } from 'vitest';
import { look, type Seen } from '../src/check/picture.ts';
import { shotOf, type Shot } from '../src/check/shot.ts';
import { meeterAt } from '../src/engine/meet.ts';
import { parseScene, type SceneInput } from '../src/engine/scene.ts';
import { buildStage } from '../src/engine/stage.ts';
import { makeScene } from '../src/plan/scene.ts';
import type { Plan } from '../src/plan/words.ts';

// What the picture of a plan shows, measured.

export type XY = [x: number, y: number];
export interface View {
  scene: SceneInput; shot: Shot; seen: Map<string, Seen>;
  /** Of a point in space: 0, 0 is the lower left corner of the picture, 1, 1 the upper right one. */
  at(p: THREE.Vector3): XY;
  /** Where its outline lies in the picture. */
  box(name: string): { left: number; right: number; low: number; high: number };
  /** Where his left finger or hand is, and the way it shows. */
  arm(): { tip: XY; from: XY };
}
export const madeOf = (plan: Plan): SceneInput => { const { scene, mistakes } = makeScene(plan); expect(mistakes).toEqual([]); return scene!; };
export function viewOf(scene: SceneInput): View {
  const spec = parseScene(scene), stage = buildStage(spec), shot = shotOf(spec, stage, {}), { camera, character } = stage;
  const at = (p: THREE.Vector3): XY => { const q = p.clone().project(camera); return [q.x / 2 + 0.5, q.y / 2 + 0.5]; };
  const things = [...Object.values(shot.parts), ...shot.items.map((i) => i.thing)];
  return {
    scene, shot, seen: look(things, camera), at,
    box(name) {
      const out = { left: Infinity, right: -Infinity, low: Infinity, high: -Infinity }, p = new THREE.Vector3();
      for (const { points } of things.find((t) => t.name === name)!.faces) for (let i = 0; i < points.length; i += 3) { const [x, y] = at(p.fromArray(points, i)); out.left = Math.min(out.left, x); out.right = Math.max(out.right, x); out.low = Math.min(out.low, y); out.high = Math.max(out.high, y); }
      return out;
    },
    arm: () => ({ tip: at(meeterAt(character, 'fingerL')), from: at(character.joints.wristL.getWorldPosition(new THREE.Vector3())) }),
  };
}
export const viewed = (plan: Plan): View => viewOf(madeOf(plan));
/** The share of a thing that can be seen: not cut by an edge and not behind something. */
export const shownOf = ({ seen }: View, name: string): number => { const s = seen.get(name)!; return s.visible / s.whole; };
/** How far a line from `from` through `tip` passes beside `goal`, in shares of the picture. */
export const misses = ({ tip, from }: { tip: XY; from: XY }, goal: XY): number => {
  const [dx, dy] = [tip[0] - from[0], tip[1] - from[1]], [gx, gy] = [goal[0] - tip[0], goal[1] - tip[1]], long = Math.hypot(dx, dy), ahead = (gx * dx + gy * dy) / long;
  return ahead < 0 ? Math.hypot(gx, gy) : Math.abs(gx * dy - gy * dx) / long;
};
