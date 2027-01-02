import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { checkScene } from '../src/check/index.ts';
import { shotOf } from '../src/check/shot.ts';
import { parseScene, type SceneInput } from '../src/engine/scene.ts';
import { buildStage } from '../src/engine/stage.ts';
import { makeScene, withOne } from '../src/plan/scene.ts';
import type { Plan, Spot } from '../src/plan/words.ts';

const made = (plan: Plan, seed = 1): SceneInput => { const { scene, mistakes } = makeScene(plan, seed); expect(mistakes).toEqual([]); return scene!; };
const prop = (scene: SceneInput, id: string) => scene.props!.find((p) => p.id === id)!;
const errors = (scene: SceneInput) => checkScene(scene).filter((f) => f.level === 'error').map((f) => f.problem);
const read = (file: string): SceneInput => JSON.parse(readFileSync(file, 'utf8')) as SceneInput;

describe('the rules', () => {
  test('one Dev used again and again is checked like a new one', () => {
    const files = ['lib-late-fix', 'try-toolbox', 'lib-catch', 'lib-rising'].map((f) => read(`scenes/${f}.json`)), fresh = files.map(checkScene);
    expect(withOne('dev', () => [...files, ...files].map(checkScene))).toEqual([...fresh, ...fresh]);
  });

  test('what he does decides pose, hands and camera: a way alone is the approved scene', () => {
    const scene = made({ does: { asset: 'mug', way: 'held', choices: { color: 'yellow', steam: true } }, face: 'smile', backdrop: 'homeDesk' }), approved = read('scenes/lib-coffee.json');
    expect([scene.pose, scene.props, scene.camera]).toEqual([approved.pose, approved.props, approved.camera]);
  });

  test('the same plan and seed give the same scene, another seed another room', () => {
    const plan: Plan = { does: { asset: 'monitor', way: 'its screen touched' }, things: [{ asset: 'mug', on: 'desk', at: 'left' }], backdrop: 'office' };
    expect(made(plan, 3)).toEqual(made(plan, 3));
    expect(made(plan, 4)).not.toEqual(made(plan, 3));
  });

  test('left, right, front and back are meant as they are seen in the picture', () => {
    // The camera stands at his right, so the picture's right is the far end of the desk.
    const at = (spot: Spot) => { const p = prop(made({ does: { asset: 'controlBox', way: 'its lever moved' }, things: [{ asset: 'mug', on: 'desk', at: spot }] }), 'mug').position!, a = (-40 * Math.PI) / 180; return { right: p[0] * Math.cos(a) - p[2] * Math.sin(a), near: p[0] * Math.sin(a) + p[2] * Math.cos(a) }; };
    expect(at('right').right).toBeGreaterThan(0.15);
    expect(at('front').near).toBeGreaterThan(at('back').near + 0.1);
  });

  test('what the way brings along is not brought twice: its choices are taken over', () => {
    const scene = made({ does: { asset: 'cable', way: 'untangled on a desk' }, things: [{ asset: 'desk', choices: { wood: 'walnut', legs: 'drawers' } }] });
    expect(scene.props!.filter((p) => p.id === 'desk')).toHaveLength(1);
    expect(prop(scene, 'desk').options).toMatchObject({ wood: 'walnut', legs: 'drawers', width: 1.4 });
  });

  test('a counter in front of him takes the place of the desk', () => {
    const scene = made({ does: { asset: 'scales', way: 'one pan lifted' }, things: [{ asset: 'counter', place: 'in front of him', choices: { bell: true } }] });
    expect(scene.props!.map((p) => p.id)).toEqual(['counter', 'scales']);
    expect(prop(scene, 'scales').on).toBe('counter');
    // Its edge is where that of the desk was, as in the approved scene: what stands there does not hang over.
    expect(prop(scene, 'counter').position).toEqual(prop(read('scenes/try-counter.json'), 'counter').position);
    expect(checkScene(scene)).toEqual([]);
  });

  test('what belongs on a table gets one', () => {
    const scene = made({ does: { pose: 'thinks' }, things: [{ asset: 'clock', place: 'beside him' }] });
    expect(scene.props!.map((p) => p.id)).toEqual(['desk', 'clock']);
    expect(prop(scene, 'clock').on).toBe('desk');
  });

  test('what he points at lies where his arm points', () => {
    expect(prop(made({ does: { pose: 'points' }, things: [{ asset: 'serverRack' }] }), 'serverRack').position![0]).toBeGreaterThan(0.4);
  });

  test('things stand on things, in any order of the plan', () => {
    const scene = made({ does: { pose: 'holds his head' }, things: [{ asset: 'mug', on: 'paperStack' }, { asset: 'paperStack', on: 'desk', at: 'right', choices: { height: 'low' } }] });
    expect(scene.props!.map((p) => p.id)).toEqual(['chair', 'desk', 'paperStack', 'mug']);
    expect(prop(scene, 'mug').on).toBe('paperStack');
  });

  test('a thing with a spot of its own gets it before the others choose', () => {
    const scene = made({ does: { asset: 'moneyBag', way: 'coins counted on a desk' }, things: [{ asset: 'plant', on: 'desk', choices: { kind: 'small', height: 'low' } }, { asset: 'laptop', on: 'desk', at: 'right' }] });
    expect(prop(scene, 'laptop').position![0]).toBeGreaterThan(prop(scene, 'plant').position![0]);
  });

  test('what stands behind him comes last, and keeps clear of what is on the desk', () => {
    const scene = made({ does: { asset: 'controlBox', way: 'its lever moved' }, things: [{ asset: 'pipe', place: 'behind him' }, { asset: 'toolbox', on: 'desk' }] });
    expect(scene.props!.map((p) => p.id)).toEqual(['desk', 'controlBox', 'toolbox', 'pipe']);
  });

  test('where his feet are seen, so are the legs of his table', () => {
    const spec = parseScene(made({ does: { asset: 'moneyBag', way: 'coins counted on a desk' }, things: [{ asset: 'laptop', on: 'desk', at: 'right' }, { asset: 'plant', on: 'desk', at: 'left' }] })), stage = buildStage(spec), desk = shotOf(spec, stage, {}).items.find((p) => p.name === 'desk')!, p = new THREE.Vector3(), low: number[] = [];
    for (const { points } of desk.thing.faces) for (let n = 0; n < points.length; n += 3) low.push(p.fromArray(points, n).project(stage.camera).y);
    stage.dispose();
    expect(low.reduce((least, y) => Math.min(least, y))).toBeGreaterThan(-0.98);
  });

  test('a mood is the light of a room, or a colour of the studio', () => {
    expect(made({ does: { pose: 'waves' }, backdrop: 'office', mood: 'evening' }).backdrop).toMatchObject({ id: 'office', options: { light: 'evening' } });
    expect(made({ does: { pose: 'waves' }, mood: 'lilac' }).backdrop).toMatchObject({ id: 'studio', options: { mood: 'lilac' } });
  });

  test('on the wall it hangs, and takes the options for that', () => {
    const calendar = prop(made({ does: { pose: 'thinks' }, things: [{ asset: 'calendar', place: 'on the wall' }], backdrop: 'homeDesk' }), 'calendar');
    expect(calendar.options).toMatchObject({ place: 'wall' });
  });

  test('a usual plan stays clear of errors', () => {
    expect(errors(made({ does: { asset: 'laptop', way: 'typed on' }, things: [{ asset: 'mug', on: 'desk', at: 'front' }, { asset: 'plant', place: 'behind him' }], backdrop: 'homeDesk', mood: 'evening' }))).toEqual([]);
  });
});
