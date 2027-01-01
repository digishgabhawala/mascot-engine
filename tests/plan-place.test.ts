import { describe, expect, test } from 'vitest';
import { thingOf } from '../src/check/solid.ts';
import { waysOf, type Plan } from '../src/plan/words.ts';
import { viewed, type View } from './plan-seen.ts';

// The place behind him fits what the scene puts before it.

/** The parts of a piece of the backdrop, each as a box in the picture. */
function pieces(v: View, name: RegExp): { left: number; right: number; low: number; high: number }[] {
  const out: { left: number; right: number; low: number; high: number }[] = [];
  v.shot.stage.scene.traverse((n) => {
    if (!name.test(String(n.userData.piece))) return;
    const { box } = thingOf('piece', [n], { flat: true }), [left, low] = v.at(box.min), [right, high] = v.at(box.max);
    out.push({ left, right, low, high });
  });
  return out;
}

describe('a thing on the wall hangs on a wall', () => {
  const on = (asset: string, backdrop: string, at?: 'left' | 'right'): Plan => ({ does: { pose: 'thinks' }, things: [{ asset, place: 'on the wall', ...(at ? { at } : {}) }], backdrop });
  test.each([['calendar', 'right'], ['cctv', 'right'], ['clock', 'left']] as const)('%s in the office, %s: not on the glass', (asset, at) => {
    const v = viewed(on(asset, 'office', at)), b = v.box(asset), [wall] = pieces(v, /^solid wall$/);
    expect(wall).toBeDefined();
    expect(wall!.left).toBeLessThan(Math.max(0, b.left));
    expect(wall!.right).toBeGreaterThan(Math.min(1, b.right));
  });
  test('the office keeps its glass on the other side', () => {
    const v = viewed(on('calendar', 'office', 'right')), [wall] = pieces(v, /^solid wall$/);
    expect(wall!.left).toBeGreaterThan(0.15);
  });
  test('in the meeting room too, with something on both sides', () => {
    const v = viewed({ does: { pose: 'points' }, things: [{ asset: 'calendar', place: 'on the wall', at: 'left' }, { asset: 'cctv', place: 'on the wall', at: 'right' }], backdrop: 'meetingRoom' });
    for (const name of ['calendar', 'cctv']) { const b = v.box(name); for (const g of pieces(v, /^glass wall$/)) expect(g.left >= b.right || g.right <= b.left, name).toBe(true); }
  });
});

describe('nothing of the backdrop peeps out from behind a thing', () => {
  const left = (plan: Plan, name: RegExp) => pieces(viewed(plan), name);
  test('no lamp behind a calendar', () => {
    const v = viewed({ does: { pose: 'points' }, things: [{ asset: 'calendar', place: 'on the wall', at: 'right' }], backdrop: 'meetingRoom' }), c = v.box('calendar');
    for (const l of pieces(v, / lamp$/)) expect(l.left > c.right || l.right < c.left || l.low > c.high || l.high < c.low).toBe(true);
  });
  test('no office chair behind a plant', () => {
    expect(left({ does: { pose: 'shows' }, things: [{ asset: 'plant', place: 'beside him', at: 'right' }], backdrop: 'office' }, /^furniture$/)).toEqual([]);
  });
  test('no office chair behind a chair', () => {
    expect(left({ does: { pose: 'thinks' }, things: [{ asset: 'chair', place: 'beside him', at: 'right', faces: 'him' }], backdrop: 'office' }, /^office chair$/)).toEqual([]);
  });
  test('no plant on the sill behind a tower of blocks', () => {
    const v = viewed({ does: { pose: 'points' }, things: [{ asset: 'blocks', on: 'desk', at: 'left' }, { asset: 'blocks', on: 'desk', at: 'right' }], backdrop: 'homeDesk' });
    for (const p of pieces(v, /^sill plant$/)) for (const name of ['blocks', 'blocks 2']) { const b = v.box(name); expect(p.left > b.right || p.right < b.left || p.low > b.high, name).toBe(true); }
  });
  test('no picture frame behind a laptop', () => {
    const v = viewed({ does: { asset: 'moneyBag', way: waysOf('moneyBag')[0]!.name }, things: [{ asset: 'plant', on: 'desk', choices: { kind: 'small', height: 'low' } }, { asset: 'laptop', on: 'desk', at: 'right' }], face: 'bigSmile', backdrop: 'homeDesk' }), b = v.box('laptop');
    expect(pieces(v, /^shelf$/).length).toBeGreaterThan(0);
    for (const f of pieces(v, /^picture$/)) expect(f.left > b.right || f.right < b.left || f.low > b.high).toBe(true);
  });
  test('what nothing covers stays', () => {
    expect(left({ does: { pose: 'waves' }, backdrop: 'meetingRoom' }, / lamp$/).length).toBeGreaterThan(0);
  });
});
