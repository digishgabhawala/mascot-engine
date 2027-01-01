import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { checkScene } from '../src/check/index.ts';
import type { SceneInput } from '../src/engine/scene.ts';
import { makeScene } from '../src/plan/scene.ts';
import { waysOf, type Plan } from '../src/plan/words.ts';
import { madeOf, shownOf, viewOf, viewed } from './plan-seen.ts';

// What carries the message is large enough and open to view.

const onWhat = (scene: SceneInput, id: string): (string | undefined)[] => scene.props!.filter((p) => p.id === id).map((p) => p.on);

describe('small things', () => {
  test('do not stand on the floor: they get a table, or stand on the one that is there', () => {
    expect(onWhat(madeOf({ does: { pose: 'thinks' }, things: [{ asset: 'compass', place: 'beside him', at: 'left' }, { asset: 'compass', place: 'beside him', at: 'right' }] }), 'compass')).toEqual(['desk', 'desk']);
    expect(onWhat(madeOf({ does: { asset: 'scales', way: 'one pan lifted' }, things: [{ asset: 'compass', place: 'beside him', at: 'right' }] }), 'compass')).toEqual(['desk']);
    expect(onWhat(madeOf({ does: { asset: 'gear', way: 'one wheel held' }, things: [{ asset: 'dominoes', place: 'beside him', at: 'right' }] }), 'dominoes')).toEqual(['desk']);
  });
  test('in front of him too: then the table is', () => {
    const v = viewed({ does: { pose: 'thinks' }, things: [{ asset: 'compass', place: 'in front of him' }] });
    expect(onWhat(v.scene, 'compass')).toEqual(['desk']);
    expect(shownOf(v, 'compass')).toBeGreaterThan(0.9);
  });
  test('behind him: on a desk of its own, not on the one before him', () => {
    const scene = madeOf({ does: { pose: 'holds his head' }, things: [{ asset: 'laptop', place: 'behind him' }] });
    expect(onWhat(scene, 'laptop')).toEqual(['desk 2']);
    const v = viewOf(scene), [desk, laptop] = ['desk 2', 'laptop'].map((name) => v.shot.items.find((i) => i.name === name)!.thing.box);
    expect(laptop!.min.y).toBeCloseTo(0.72, 1);
    expect(desk!.containsPoint(laptop!.getCenter(new THREE.Vector3()).setY(0.5))).toBe(true);
  });
  test('a parcel may still stand on the floor', () => {
    expect(onWhat(madeOf({ does: { asset: 'megaphone', way: 'spoken into' }, things: [{ asset: 'parcel', place: 'beside him' }] }), 'parcel')).toEqual([undefined]);
  });
});

describe('large things', () => {
  test('a board that faces him still shows its front', () => {
    for (const asset of ['whiteboard', 'serverRack']) {
      const v = viewed({ does: { pose: 'thinks' }, things: [{ asset, place: 'beside him', at: 'right', faces: 'him' }] }), item = v.shot.items.find((i) => i.name === asset)!;
      const out = new THREE.Vector3(0, 0, 1).transformDirection(item.place.matrixWorld), to = v.shot.stage.camera.position.clone().sub(item.place.getWorldPosition(new THREE.Vector3()));
      expect(out.setY(0).angleTo(to.setY(0)) * 180 / Math.PI, asset).toBeLessThan(45);
    }
  });
  test.each<[string, Plan, string[]]>([
    ['a board and a rack', { does: { pose: 'points' }, things: [{ asset: 'whiteboard', place: 'beside him', at: 'right' }, { asset: 'serverRack', place: 'beside him', at: 'left' }], backdrop: 'office' }, ['whiteboard', 'serverRack']],
    ['a rack beside a desk', { does: { asset: 'dominoes', way: 'the first one pushed' }, things: [{ asset: 'serverRack', place: 'beside him', at: 'right', faces: 'him' }], backdrop: 'office' }, ['serverRack']],
    ['a board and a plant', { does: { pose: 'points' }, things: [{ asset: 'whiteboard', place: 'beside him', choices: { design: 'bars' } }, { asset: 'plant', place: 'behind him', at: 'left' }], backdrop: 'office' }, ['whiteboard', 'plant']],
    ['a pin board on the wall', { does: { asset: 'compass', way: waysOf('compass')[0]!.name }, things: [{ asset: 'noteWall', place: 'on the wall', at: 'right' }], backdrop: 'office' }, ['noteWall']],
    ['two pin boards behind him', { does: { asset: 'calendar', way: 'a day ringed on the wall' }, things: [{ asset: 'noteWall', place: 'behind him', at: 'left' }, { asset: 'noteWall', place: 'behind him', at: 'right' }], backdrop: 'office' }, ['noteWall', 'noteWall 2']],
  ])('%s: no side edge of the picture cuts them', (_, plan, names) => {
    const v = viewed(plan);
    for (const name of names) { const { left, right } = v.box(name); expect(left, name).toBeGreaterThan(-0.01); expect(right, name).toBeLessThan(1.02); }
  });
  test('a low thing behind him is in the picture as a whole', () => {
    const v = viewed({ does: { asset: 'mug', way: 'held' }, things: [{ asset: 'laptop', on: 'desk', at: 'right', faces: 'him' }, { asset: 'toolbox', place: 'behind him', at: 'left' }], backdrop: 'homeDesk' });
    expect(shownOf(v, 'toolbox')).toBeGreaterThan(0.75);
  });
});

test('many things do not make him tiny', () => {
  const stack = { asset: 'paperStack' }, v = viewed({ does: { pose: 'holds his head' }, things: [{ ...stack, on: 'desk', at: 'left' }, { ...stack, on: 'desk', at: 'right' }, { ...stack, place: 'beside him', at: 'left' }, { ...stack, place: 'beside him', at: 'right' }, { ...stack, place: 'behind him' }], backdrop: 'office' });
  const { low, high } = v.box('head');
  expect(high - low).toBeGreaterThan(0.18);
});

test('a thing on a table beside him does not make a waist picture a whole one', () => {
  const { low, high } = viewed({ does: { pose: 'thinks' }, things: [{ asset: 'scales', on: 'desk' }, { asset: 'calendar', place: 'on the wall' }], backdrop: 'homeDesk' }).box('head');
  expect(high - low).toBeGreaterThan(0.3);
});
test.each<[string, Plan, number]>([
  ['a clock in the office while he holds his phone', { does: { asset: 'phone', way: 'held and read' }, things: [{ asset: 'clock', place: 'on the wall' }], face: 'surprised', backdrop: 'office' }, 0.3],
  ['a calendar at home while he types', { does: { asset: 'laptop', way: 'typed on' }, things: [{ asset: 'calendar', place: 'on the wall', at: 'right' }], backdrop: 'homeDesk' }, 0.28],
])('%s: the picture stays close to him', (_, plan, least) => {
  const { low, high } = viewed(plan).box('head');
  expect(high - low).toBeGreaterThan(least);
});
test('a counter beside him shows its front, and he stays large', () => {
  const v = viewed({ does: { pose: 'thinks' }, things: [{ asset: 'counter', place: 'in front of him' }, { asset: 'parcel', on: 'counter', at: 'right' }, { asset: 'clock', place: 'on the wall' }] }), { low, high } = v.box('head'), front = v.box('counter');
  expect(high - low).toBeGreaterThan(0.27);
  expect(front.high).toBeGreaterThan(0.2);
});

test('things of one kind stand clear of each other', () => {
  const pan = { asset: 'scales' }, v = viewed({ does: { asset: 'scales', way: 'one pan lifted' }, things: [{ ...pan, on: 'desk', at: 'left' }, { ...pan, on: 'desk', at: 'right', faces: 'him' }], backdrop: 'office' });
  for (const a of ['scales', 'scales 2', 'scales 3']) for (const b of ['scales', 'scales 2', 'scales 3']) expect(v.seen.get(a)!.hiddenBy.get(b) ?? 0, `${a} behind ${b}`).toBeLessThan(0.03);
});

describe('no plan ends because the engine chose a number', () => {
  test('a narrow desk that becomes a counter is as wide as a counter must be', () => {
    const scene = madeOf({ does: { asset: 'parcel', way: 'open on a desk' }, things: [{ asset: 'counter', place: 'in front of him' }, { asset: 'clock', place: 'on the wall', at: 'right' }], backdrop: 'homeDesk' });
    expect(checkScene(scene).filter((f) => f.level === 'error')).toEqual([]);
  });
  test('a desk that is full: the next thing stands on the floor or on a table of its own', () => {
    for (const asset of ['desk', 'counter']) {
      const things = [...(asset === 'counter' ? [{ asset, place: 'in front of him' as const }] : []), { asset: 'moneyBag', on: asset, at: 'right' as const }];
      const scene = madeOf({ does: { asset: 'parcel', way: 'open on a desk' }, things, backdrop: 'office' });
      expect(scene.props!.some((p) => p.id === 'moneyBag'), asset).toBe(true);
      expect(checkScene(scene).filter((f) => f.level === 'error'), asset).toEqual([]);
    }
  });
  test.each<[string, Plan, string[]]>([
    ['a long row beside one who types', { does: { asset: 'laptop', way: 'typed on' }, things: [{ asset: 'dominoes', place: 'beside him', at: 'left' }] }, ['dominoes']],
    ['two cables beside one whose hands are full', { does: { asset: 'net', way: 'held in both hands' }, things: [{ asset: 'cable', on: 'desk', at: 'right' }, { asset: 'cable', on: 'desk', at: 'middle' }] }, ['cable', 'cable 2']],
    ['a calendar on the wall beside a board', { does: { pose: 'thinks' }, things: [{ asset: 'whiteboard', place: 'beside him', at: 'right', faces: 'him' }, { asset: 'calendar', place: 'on the wall', at: 'right' }], backdrop: 'office' }, ['whiteboard', 'calendar']],
  ])('%s: there is room', (_, plan, names) => {
    const v = viewed(plan);
    for (const name of names) expect(shownOf(v, name), name).toBeGreaterThan(0.75);
  });
  test('what cannot stand there at all is still said', () => {
    expect(makeScene({ does: { pose: 'thinks' }, things: [{ asset: 'paperStack', on: 'desk' }, { asset: 'parcel', on: 'paperStack' }] }).mistakes[0]!.problem).toMatch(/too large/);
  });
});

describe('the same thing twice', () => {
  test('differs as the plan says', () => {
    const scene = madeOf({ does: { pose: 'thinks' }, things: [{ asset: 'paperStack', on: 'desk', at: 'left', choices: { height: 'low' } }, { asset: 'paperStack', on: 'desk', at: 'right', choices: { height: 'high', lean: 'about to fall' } }] });
    const [low, high] = scene.props!.filter((p) => p.id === 'paperStack').map((p) => p.options as { height: number; lean?: number });
    expect(high!.height).toBeGreaterThan(low!.height + 0.3);
    expect(high!.lean).toBe(1);
  });
  test('is no exact copy when the plan says nothing', () => {
    const [one, two] = madeOf({ does: { pose: 'thinks' }, things: [{ asset: 'paperStack', on: 'desk', at: 'left' }, { asset: 'paperStack', on: 'desk', at: 'right' }] }).props!.filter((p) => p.id === 'paperStack');
    expect(two!.seed).not.toBe(one!.seed);
  });
});
