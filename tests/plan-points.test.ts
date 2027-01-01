import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { readRecipe } from '../src/assets/recipe.ts';
import type { Plan } from '../src/plan/words.ts';
import { misses, shownOf, viewed, type View, type XY } from './plan-seen.ts';

// He points and shows AT the main thing, and at the part of it that matters.

const contact = (v: View, name: string, spot: string): XY => v.at(v.shot.items.find((i) => i.name === name)!.prop.contacts![spot]!.at.getWorldPosition(new THREE.Vector3()));
const middle = (v: View, name: string): XY => { const b = v.box(name); return [(b.left + b.right) / 2, (b.low + b.high) / 2]; };
/** The goal is ahead of the finger, and the line of the finger meets it. */
const aims = (v: View, goal: XY, room = 0.05): void => { expect(misses(v.arm(), goal)).toBeLessThan(room); };

describe('the finger and the open hand', () => {
  test('a calendar on the wall: at the ringed day', () => {
    const v = viewed({ does: { pose: 'points' }, things: [{ asset: 'calendar', place: 'on the wall', at: 'right' }], backdrop: 'meetingRoom' });
    aims(v, contact(v, 'calendar', 'day'));
    expect(v.arm().tip[0]).toBeLessThan(contact(v, 'calendar', 'day')[0]);
  });
  test.each(['points', 'shows'])('%s: a board, at its middle, and the hand covers little of it', (pose) => {
    const v = viewed({ does: { pose }, things: [{ asset: 'whiteboard', place: 'beside him', at: 'right' }], backdrop: 'office' });
    aims(v, contact(v, 'whiteboard', 'surface'));
    expect(v.seen.get('whiteboard')!.hiddenBy.get('left hand') ?? 0).toBeLessThan(0.04);
  });
  test('a robot: his arm does not lie across its face', () => {
    const v = viewed({ does: { pose: 'points' }, things: [{ asset: 'robot', place: 'beside him', at: 'right' }, { asset: 'laptop', on: 'desk', at: 'right' }], backdrop: 'office' });
    aims(v, middle(v, 'robot'), 0.16);
    expect(shownOf(v, 'robot')).toBeGreaterThan(0.95);
  });
  test('pointing up at something low: the finger still meets it', () => {
    const v = viewed({ does: { pose: 'points up' }, things: [{ asset: 'compass', on: 'desk', at: 'right' }], backdrop: 'studio' });
    aims(v, middle(v, 'compass'), 0.08);
  });
  test('something low: the hand goes down to it', () => {
    const v = viewed({ does: { pose: 'shows' }, things: [{ asset: 'toolbox', place: 'beside him' }], backdrop: 'studio' }), { tip, from } = v.arm();
    expect(tip[1]).toBeLessThan(from[1] + 0.02);
  });
  test('two towers on a desk: at the first one, not between them, and no arm before either', () => {
    const plan: Plan = { does: { pose: 'points' }, things: [{ asset: 'blocks', on: 'desk', at: 'left' }, { asset: 'blocks', on: 'desk', at: 'right' }], backdrop: 'homeDesk' }, v = viewed(plan);
    aims(v, middle(v, 'blocks'), 0.1);
    for (const name of ['blocks', 'blocks 2']) expect(shownOf(v, name), name).toBeGreaterThan(0.95);
  });
  test('an arm flung wide: what is beside him stands clear of it', () => {
    const v = viewed({ does: { pose: 'cheers' }, things: [{ asset: 'rocket', place: 'in the air' }, { asset: 'confetti' }], mood: 'sky' });
    expect(shownOf(v, 'rocket')).toBeGreaterThan(0.97);
  });
  test('what he shows is never in front of his feet', () => {
    const v = viewed({ does: { pose: 'shows' }, things: [{ asset: 'dominoes', place: 'in front of him' }], backdrop: 'office' });
    expect(v.box('dominoes').left).toBeGreaterThan(v.box('body').right);
  });
  test('without a thing the pose stays as it is', () => {
    expect(viewed({ does: { pose: 'points' } }).scene.pose).toBe('point');
  });
});

describe('at a desk, with the thing beyond it', () => {
  /** What the plan stands in front of him, and how much of that his showing arm covers. */
  const at = (pose: string, asset: string, table: string, things: Plan['things'] = [], place: 'beside him' | 'on the wall' = 'beside him'): View => viewed({ does: { pose }, things: [{ asset, place }, { asset: table, place: 'in front of him' }, ...things], backdrop: 'homeDesk' });
  test.each([['points', 'whiteboard', 'desk'], ['shows', 'serverRack', 'desk'], ['points', 'robot', 'counter'], ['points', 'door', 'desk']])('%s, %s, %s: he stands at the end nearer to it, and his arm is free', (pose, asset, table) => {
    const v = at(pose, asset, table, [{ asset: 'laptop', on: table }]), { left, right } = v.box(table), { tip, from } = v.arm(), body = v.box('body');
    expect(right).toBeLessThan((body.right + from[0]) / 2 + 0.02);
    expect(left).toBeLessThan(body.left - 0.05);
    expect(tip[0]).toBeGreaterThan(right);
    expect(v.box('laptop').right).toBeLessThan(from[0]);
  });
  test('a bare desk is not cut by the edge of the picture', () => expect(shownOf(at('points', 'warningSign', 'desk', [], 'on the wall'), 'desk')).toBeGreaterThan(0.95));
  test('with something over his head he stands in the middle of it', () => {
    const v = viewed({ does: { pose: 'points up' }, things: [{ asset: 'lightBulb', place: 'in the air' }, { asset: 'desk', place: 'in front of him' }] }), desk = v.box('desk'), body = v.box('body');
    expect(Math.abs((desk.left + desk.right) / 2 - (body.left + body.right) / 2)).toBeLessThan(0.1);
  });
});

test('of two things on a table neither hides the other', () => {
  const v = viewed({ does: { pose: 'thinks' }, things: [{ asset: 'padlock', on: 'desk' }, { asset: 'key', on: 'desk' }], backdrop: 'office' });
  for (const name of ['padlock', 'key']) expect(shownOf(v, name), name).toBeGreaterThan(0.95);
});

describe('his eyes', () => {
  const turn = (plan: Plan): number => viewed(plan).scene.headTurn ?? 0;
  test('go to what he points at or shows', () => {
    for (const pose of ['points', 'shows']) expect(turn({ does: { pose }, things: [{ asset: 'serverRack', place: 'beside him' }] }), pose).toBeGreaterThan(5);
  });
  test('go up to what hangs high', () => {
    const { face } = viewed({ does: { pose: 'points up' }, things: [{ asset: 'lightBulb', place: 'in the air' }] }).scene;
    expect((face as { gaze: [number, number] }).gaze[1]).toBeGreaterThan(0);
  });
  test('stay with the viewer when he waves, and with his work when he uses something', () => {
    expect(turn({ does: { pose: 'waves' }, things: [{ asset: 'robot' }] })).toBe(0);
    expect(viewed({ does: { asset: 'mug', way: 'held' }, things: [{ asset: 'robot', place: 'beside him' }] }).scene.headTurn).toBe(viewed({ does: { asset: 'mug', way: 'held' } }).scene.headTurn);
  });
});

test('a card names only a place to touch that it has as its heart', () => {
  const recipe = (heart: string): object => ({ card: { what: 'A box.', when: 'now', words: ['box'], size: [0.2, 0.1, 0.2], front: 'the lid', stands: ['table'], heart, contacts: { lid: { at: [0, 0.1, 0], faces: 'up' } } }, looks: { wood: { tone: 'oak' } }, parts: [{ kind: 'box', look: 'wood', size: [0.2, 0.1, 0.2], at: [0, 0.05, 0] }] });
  expect(readRecipe('box', recipe('lid')).card.heart).toBe('lid');
  expect(() => readRecipe('box', recipe('foot'))).toThrow(/card\.heart: there is no place to touch "foot"; there are: lid/);
});
