import * as THREE from 'three';
import { describe, expect, test, vi } from 'vitest';
import { lifeOf } from '../src/engine/life.ts';
import { registry } from '../src/engine/registry.ts';
import { parseScene, type SceneInput } from '../src/engine/scene.ts';
import { buildStage } from '../src/engine/stage.ts';
import { clockAt, curve, readTrack } from '../src/engine/time.ts';
import { JOINT_NAMES } from '../src/engine/types.ts';
import { at, framesOf, loops, MM, places, small, stand } from './moving.ts';

test('every move on the menu has a scene that is checked, and says what it is for', () => {
  const used = [...Object.values(loops), ...Object.values(small)].flatMap((s) => (s.motion?.moves ?? []).map((m) => (typeof m === 'string' ? m : m.do)));
  expect([...registry.moves.keys()].filter((m) => !used.includes(m))).toEqual([]);
  for (const def of registry.moves.values()) expect(def.says.length, def.id).toBeGreaterThan(15);
});

test('eyes blink at uneven times that depend on the seed', () => {
  const blinks = (seed: number) => {
    const life = lifeOf({ strength: 0.6, seed, duration: 12, loop: true, sits: false, free: { L: true, R: true } }), found: number[] = [];
    let shut = false;
    for (let t = 0; t < 12; t += 1 / 48) { const now = (life(t).face?.lids ?? 1) < 0.35; if (now && !shut) found.push(t); shut = now; }
    return found;
  };
  const one = blinks(1), gaps = one.slice(1).map((t, i) => t - one[i]!);
  expect(one.length).toBeGreaterThan(3);
  expect(one).toEqual(blinks(1));
  expect(one).not.toEqual(blinks(5));
  expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(0.2);
});

test('without life, moves or tracks nothing moves, and it is the still picture', () => {
  const stage = buildStage(parseScene({ ...stand, motion: { life: 0 } })), quiet = buildStage(parseScene(stand)), then = places(stage, 0), later = places(stage, 1.7);
  quiet.setTime(0);
  for (const n of JOINT_NAMES) {
    expect(later[n].distanceTo(then[n]), n).toBeLessThan(1e-6);
    expect(then[n].distanceTo(quiet.character.joints[n].getWorldPosition(new THREE.Vector3())), n).toBeLessThan(10 * MM); // the knees are a touch softer
  }
});

test('the moves also work for another mascot', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  for (const def of registry.moves.values()) {
    const needs = def.needs === 'touch' ? { reach: { handR: [-0.16, 1.0, 0.28] as [number, number, number] } } : def.needs === 'drink' ? { props: [{ id: 'mug', hand: 'R' as const }] } : {};
    const stage = buildStage(parseScene({ mascot: 'placeholder', ...needs, motion: { duration: 5, moves: [def.id] } })), all = framesOf(stage).map((t) => places(stage, t));
    for (const [i, now] of all.entries()) for (const n of JOINT_NAMES) expect(now[n].distanceTo(all.at(i - 1)![n]), `${def.id}: ${n} at ${i}`).toBeLessThan(0.25);
  }
  warn.mockRestore();
});

describe('tracks', () => {
  const angleAt = (motion: object, t: number) => { const stage = buildStage(parseScene({ ...stand, motion: { life: 0, ...motion } } as SceneInput)); at(stage, t); return stage.moving!.now().pose.joints.head?.[1] ?? 0; };
  test('a change begins at its time, takes its time and then holds; a loop carries it over', () => {
    const motion = { duration: 4, joints: { head: [{ at: 1, to: [0, 10, 0], take: 1 }, { at: 3, to: [0, 0, 0] }] } };
    const rest = angleAt(motion, 0.9);
    expect(angleAt(motion, 1.5) - rest).toBeCloseTo(5, 1);
    expect(angleAt(motion, 2.5) - rest).toBeCloseTo(10, 5);
    expect(angleAt(motion, 3.6) - rest).toBeCloseTo(0, 5);
    const carried = { duration: 4, joints: { head: [{ at: 1, to: [0, 10, 0] }, { at: 3.8, to: [0, 0, 0], take: 0.4 }] } };
    expect(angleAt(carried, 0) - rest).toBeGreaterThan(1);
    expect(angleAt(carried, 0.3) - rest).toBeCloseTo(0, 5);
  });
  test('options, poses, faces and the camera can change', () => {
    const stage = buildStage(parseScene({
      ...stand, props: [{ id: 'monitor', options: { design: 'line' }, position: [0.8, 0, 0] }],
      motion: { duration: 4, face: [{ at: 1, to: 'neutral' }, { at: 3, to: 'smile' }], pose: [{ at: 0.5, to: 'walk' }, { at: 2.5, to: 'stand' }], props: { monitor: { drawn: [{ at: 1, to: 0, ease: 'cut' }, { at: 2, to: 1 }] } }, camera: { zoom: [{ at: 1, to: 1.2 }, { at: 3, to: 1 }] } },
    }));
    at(stage, 1.8);
    const now = stage.moving!.now();
    expect(now.options.get('monitor')?.drawn).toBe(0);
    expect(now.camera.zoom).toBeCloseTo(1.2, 5);
    expect(now.held).toBe(0);
  });
  test('curves rest at their ends and never pass their points', () => {
    const c = curve([[0, 0], [1, 1], [2, 0.2]]);
    for (let s = -1; s < 3; s += 0.01) { expect(c(s)).toBeGreaterThanOrEqual(0); expect(c(s)).toBeLessThanOrEqual(1); }
    expect(c(0.001)).toBeLessThan(0.0001);
    const clock = clockAt(1, 4, true);
    expect(readTrack([{ at: 0, to: 3, ease: 'cut' }], 1, clock)).toMatchObject({ to: 3 });
  });
});

test('what cannot be done is refused with a hint', () => {
  const build = (more: object) => () => buildStage(parseScene({ ...stand, ...more } as SceneInput));
  expect(build({ motion: { moves: ['fly'] } })).toThrow(/fly.*wave/s);
  expect(build({ motion: { moves: ['sip'] } })).toThrow(/"sip" needs a hand that holds something to drink/);
  expect(build({ motion: { moves: ['tap'] } })).toThrow(/"tap" needs a hand that touches/);
  expect(build({ motion: { duration: 2, moves: ['cheer', 'wave'] } })).toThrow(/need .* s together/);
  expect(build({ motion: { duration: 2, face: [{ at: 3, to: 'smile' }] } })).toThrow(/after the end/);
  expect(build({ props: [{ id: 'mug', hand: 'R' }], motion: { props: { mug: { color: [{ at: 1, to: 'blue' }] } } } })).toThrow(/"color" cannot change.*heat/s);
  expect(build({ motion: { props: { lamp: { on: [{ at: 1, to: 1 }] } } } })).toThrow(/no prop "lamp"/);
  expect(build({ motion: { joints: { head: [{ at: 1, to: [0, 0, 0] }, { at: 1, to: [0, 5, 0] }] } } })).toThrow(/later than the change before/);
});
