import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, test, vi } from 'vitest';
import { meeterAt, type Meeter } from '../src/engine/meet.ts';
import { parseScene, type SceneInput } from '../src/engine/scene.ts';
import { buildStage, type BuiltStage } from '../src/engine/stage.ts';
import { JOINT_NAMES, type JointName, type Side } from '../src/engine/types.ts';

// What must hold for anything that moves. The test files that use this run side by side.
export const FPS = 24, MM = 0.001;
export const stand: SceneInput = { mascot: 'dev', pose: 'stand', face: 'smile', seed: 2 };

/** The example loops. */
export const loops: Record<string, SceneInput> = Object.fromEntries(readdirSync(new URL('../scenes', import.meta.url)).filter((f) => f.startsWith('loop-'))
  .map((f) => [f.replace('.json', ''), JSON.parse(readFileSync(new URL(`../scenes/${f}`, import.meta.url), 'utf8'))]));
/** A small scene for life alone, and for each move the loops do not use. */
export const small: Record<string, SceneInput> = {
  alive: { ...stand, motion: { duration: 5, life: 1 } },
  idle: { ...stand, motion: { duration: 4, moves: ['idle'] } },
  nod: { ...stand, motion: { duration: 3, moves: ['nod'] } },
  cheer: { ...stand, props: [{ id: 'confetti' }], motion: { duration: 4, moves: ['cheer'] } },
  walk: { ...stand, motion: { duration: 3, moves: ['walkOnSpot'] } },
};

export const at = (stage: BuiltStage, t: number): void => { stage.setTime(t); stage.scene.updateMatrixWorld(true); };
export type Places = Record<JointName, THREE.Vector3>;
export const placesNow = (stage: BuiltStage): Places => Object.fromEntries(JOINT_NAMES.map((n) => [n, stage.character.joints[n].getWorldPosition(new THREE.Vector3())])) as Places;
export const places = (stage: BuiltStage, t: number): Places => { at(stage, t); return placesNow(stage); };
export const framesOf = (stage: BuiltStage): number[] => Array.from({ length: Math.round(stage.moving!.duration * FPS) }, (_, i) => i / FPS);

/** Everything that can be seen of a moment, as text. */
const print = (stage: BuiltStage, t: number): string => {
  at(stage, t);
  const parts: string[] = [];
  stage.scene.traverseVisible((n) => { if ((n as THREE.Mesh).isMesh) parts.push(n.matrixWorld.elements.map((v) => v.toFixed(6)).join()); });
  const { face, hands, camera, options } = stage.moving!.now();
  return JSON.stringify([parts, face, hands, camera, [...options]]);
};

/** Goes through a scene once, picture by picture, and notes all that is checked. */
function walkThrough(scene: SceneInput) {
  const spec = parseScene(scene), warn = vi.spyOn(console, 'warn').mockImplementation(() => {}), stage = buildStage(spec), { character } = stage, { contacts, now } = stage.moving!;
  // A foot that glides over the floor rests on it too, as long as it is not lifted.
  const rests = (who: `${'hand' | 'foot'}${Side}`) => { const by = now().limbs[who]?.by ?? [0, 0, 0]; return who.startsWith('foot') ? Math.abs(by[1]) < 1e-6 : !by.some((v) => Math.abs(v) > 1e-6); };
  const touching: [`${'hand' | 'foot'}${Side}`, () => THREE.Vector3][] = [];
  for (const side of ['L', 'R'] as const) {
    const who = `hand${side}` as const, meets = spec.props.map((p) => p.meet && (typeof p.meet === 'string' ? p.meet : p.meet.to)).find((m) => m?.endsWith(side)) as Meeter | undefined;
    if (contacts.touches(who)) touching.push([who, () => (meets ? meeterAt(character, meets) : character.grips[side].getWorldPosition(new THREE.Vector3()))]);
  }
  const times = framesOf(stage), way = () => character.joints.head.getWorldQuaternion(new THREE.Quaternion());
  const still = buildStage(parseScene({ ...scene, motion: undefined })).character;
  still.root.updateWorldMatrix(true, true);
  for (const side of ['L', 'R'] as const) {
    // As points that belong to the foot, from the still scene: the heel while the toes are up, else the ball.
    const who = `foot${side}` as const, ankle = character.joints[`ankle${side}`], [ball, heel] = [0, -1].map((turn) => still.joints[`ankle${side}`].worldToLocal(contacts.spot(who, { turn: [turn, 0, 0] })));
    touching.push([who, () => ankle.localToWorld(((now().limbs[who]?.turn?.[0] ?? 0) < 0 ? heel! : ball!).clone())]);
  }
  at(stage, 0);
  const start = way(), p = new THREE.Vector3();
  const frames = times.map((t) => {
    at(stage, t);
    let floor = Infinity;
    for (const n of ['ankleL', 'ankleR'] as const) character.joints[n].traverse((m) => {
      if (!(m as THREE.Mesh).isMesh) return;
      const g = (m as THREE.Mesh).geometry.getAttribute('position');
      for (let i = 0; i < g.count; i += 7) floor = Math.min(floor, m.localToWorld(p.fromBufferAttribute(g, i)).y);
    });
    return {
      t, joints: placesNow(stage), floor, headTurn: THREE.MathUtils.radToDeg(way().angleTo(start)),
      off: touching.filter(([who]) => rests(who)).map(([who, where]) => [who, where().distanceTo(contacts.spot(who, who.startsWith('foot') ? now().limbs[who] : {}))] as const),
    };
  });
  const warnings = warn.mock.calls.map((c) => String(c[0]));
  warn.mockRestore();
  return { stage, spec, frames, warnings };
}

export function checkMoving(name: string, scene: SceneInput): void {
  describe(name, () => {
    let walk: ReturnType<typeof walkThrough> | undefined;
    const walked = () => (walk ??= walkThrough(scene));

    test('looks the same at the same time, whatever was shown before', () => {
      const { stage } = walked(), times = [0, 0.7, 1.3, 2.2], first = times.map((t) => print(stage, t));
      expect(new Set(first).size).toBe(times.length);
      expect([...times].reverse().map((t) => print(stage, t)).reverse()).toEqual(first);
      expect(print(buildStage(parseScene(scene)), 1.3)).toBe(first[2]);
    });

    test('ends as it begins, in place and in speed', () => {
      const { stage } = walked(), { duration } = stage.moving!, dt = 0.002;
      const [before, start, after] = [places(stage, duration - dt), places(stage, 0), places(stage, dt)];
      for (const n of JOINT_NAMES) {
        const into = start[n].clone().sub(before[n]).divideScalar(dt), out = after[n].clone().sub(start[n]).divideScalar(dt);
        expect(into.distanceTo(out), `${n}: m/s`).toBeLessThan(0.06);
      }
      expect(print(stage, duration)).toBe(print(stage, 0));
    });

    test('no joint jumps from one picture to the next', () => {
      const { frames } = walked(), calm: readonly JointName[] = ['hips', 'spine', 'chest', 'neck', 'head'];
      // 0.2 m in a 24th of a second is 4.8 m/s: a fast throw of the arms. The body itself is much slower.
      frames.forEach(({ t, joints }, i) => {
        const last = frames.at(i - 1)!.joints;
        for (const n of JOINT_NAMES) expect(joints[n].distanceTo(last[n]), `${n} at ${t.toFixed(2)} s`).toBeLessThan(calm.includes(n) ? 0.045 : 0.2);
      });
    });

    test('hands and feet stay within 5 mm of what they touch', () => {
      const { frames, spec, warnings } = walked();
      for (const { t, off } of frames) for (const [who, far] of off) expect(far, `${who} at ${t.toFixed(2)} s`).toBeLessThan(5 * MM);
      expect(frames.reduce((s, f) => s + f.off.length, 0)).toBeGreaterThanOrEqual(frames.length);
      if (!spec.props.some((p) => p.meet === 'seat')) {
        const low = frames.map((f) => f.floor);
        expect(Math.min(...low), 'lowest point of the shoes').toBeGreaterThan(-5 * MM);
        expect(Math.max(...low), 'one foot is always down').toBeLessThan(5 * MM);
      }
      expect(warnings).toEqual([]);
    });

    test('the head turns less than 15 degrees', () => {
      const most = Math.max(...walked().frames.map((f) => f.headTurn));
      expect(most).toBeLessThan(15);
      expect(most).toBeGreaterThan(0.3);
    });
  });
}
