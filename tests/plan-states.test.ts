import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { checkScene } from '../src/check/index.ts';
import { Surface } from '../src/engine/surface.ts';
import { lineOf } from '../src/plan/find.ts';
import { makeScene } from '../src/plan/scene.ts';
import { optionsFor, planSchema, type Plan } from '../src/plan/words.ts';
import { fingerprint, make } from './made.ts';

// What state a thing is in can be said in plain words, and is seen in the picture.

describe('the words for a state', () => {
  test.each([
    ['cctv', /on=watching\|switched off/], ['dominoes', /fall=standing\|falling\|fallen/], ['paperStack', /lean=straight\|leaning\|about to fall/], ['parcel', /open=shut\|half open\|open/],
    ['toolbox', /open=shut\|half open\|open/], ['lightBulb', /glow=off\|dim\|bright/], ['clock', /ring=silent\|ringing/], ['pipe', /leak=dry\|dripping\|bursting/],
    ['scales', /tip=left heavier\|level\|right heavier/], ['blocks', /wobble=neat\|crooked\|very crooked, sway=upright\|leaning left\|leaning right/], ['laptop', /open=shut\|open/], ['serverRack', /state=fine\|busy\|broken\|off/],
    ['padlock', /open=locked\|open/], ['envelope', /state=closed\|open/], ['sheet', /content=list\|ticks\|text\|blank, done=nothing ticked\|half ticked\|all ticked/], ['bucket', /water=empty\|half full\|full/], ['target', /arrow=middle\|missed\|none/],
    ['priceTag', /sign=percent\|rising\|blank/], ['hourglass', /run=just started\|half over\|nearly over\|over/], ['door', /open=closed\|half open\|open/], ['monitor', /design=.*\|error\|off/],
  ])('%s has them in what find says', (id, says) => { expect(lineOf(id)).toMatch(says); });
  test('they stand for what the recipe takes, and the levels still count', () => {
    expect(optionsFor('dominoes', { fall: 'falling' }).fall).toBeGreaterThan(0.2);
    expect(optionsFor('dominoes', { fall: 'fallen' })).toEqual({ fall: 1 });
    expect(optionsFor('cctv', { on: 'switched off' })).toEqual({ on: false });
    expect(optionsFor('cctv', { on: false })).toEqual({ on: false });
    expect(optionsFor('parcel', { open: 'highest' })).toEqual({ open: 1 });
    const plan: Plan = { does: { pose: 'thinks' }, things: [{ asset: 'cctv', choices: { on: 'switched off' } }, { asset: 'parcel', choices: { open: 'half open' } }, { asset: 'parcel', choices: { open: 'high' } }] };
    expect(planSchema(['cctv', 'parcel']).safeParse(plan).success).toBe(true);
  });
});

describe('a state is seen', () => {
  const colours = (id: string, options: object): string[] => { const all = new Set<string>(); make(id, options).root.traverseVisible((n) => { const m = (n as THREE.Mesh).material; if (m instanceof Surface) all.add(String(m.options.color)); }); return [...all]; };
  const light = (colour: string): number => { const { r, g, b } = new THREE.Color(colour); return (r + g + b) / 3; };
  test('a camera that is off hangs its head, and its lamp is dark', () => {
    const down = (on: boolean): number => new THREE.Vector3(0, 0, 1).transformDirection(make('cctv', { on }).contacts!.lens!.at.matrixWorld).y;
    expect(down(true)).toBeGreaterThan(-0.35);
    expect(down(false)).toBeLessThan(-0.6);
    // Lower still, and its hood would hide the lens.
    expect(down(false)).toBeGreaterThan(-0.7);
    expect(colours('cctv', { on: true })).toContain('#e2483a');
    expect(colours('cctv', { on: false })).not.toContain('#e2483a');
  });
  test('a stack that is about to fall leans far out, a leaning one half as far', () => {
    const out = (lean: string): number => make('paperStack', optionsFor('paperStack', { lean })).contacts!.top!.at.getWorldPosition(new THREE.Vector3()).x;
    expect(Math.abs(out('straight'))).toBeLessThan(0.01);
    expect(out('leaning')).toBeGreaterThan(0.05);
    expect(out('about to fall')).toBeGreaterThan(out('leaning') + 0.05);
  });
  test('an error makes the screen red, and only then', () => {
    for (const id of ['laptop', 'monitor']) {
      const print = (design: string): string[] => colours(id, { design });
      expect(print('error'), id).toContain('#d4463a');
      for (const design of ['terminal', 'bars', 'off']) expect(print(design), `${id} ${design}`).not.toContain('#d4463a');
    }
  });
  test('a door opens towards the viewer, a lock lifts its shackle, and more sand lies below', () => {
    const box = (id: string, options: object): THREE.Box3 => new THREE.Box3().setFromObject(make(id, options).root, true);
    const handle = (open: number): number => make('door', { open }).contacts!.handle!.at.getWorldPosition(new THREE.Vector3()).z;
    expect(handle(1)).toBeGreaterThan(handle(0) + 0.5);
    expect(box('padlock', { open: 1 }).max.y).toBeGreaterThan(box('padlock', { open: 0 }).max.y + 0.05);
    expect(new Set([0, 0.5, 1].map((run) => fingerprint(make('hourglass', { run }).root))).size).toBe(3);
  });
  test('a server that is off is dark all over', () => {
    const brightest = (state: string): number => Math.max(...colours('serverRack', { state }).map(light));
    expect(brightest('off')).toBeLessThan(0.6 * brightest('fine'));
  });
});

describe('a cable that he does not use', () => {
  test('lies there by itself, and its ends do not run to his hands', () => {
    for (const state of ['tangled', 'free', 'straight']) {
      const prop = make('cable', { state, held: false });
      expect(prop.follow, state).toBeUndefined();
      const box = new THREE.Box3().setFromObject(prop.root, true);
      expect(box.max.y, state).toBeLessThan(0.15);
      expect(box.min.y, state).toBeGreaterThan(-0.005);
    }
    expect(fingerprint(make('cable').root)).toBe(fingerprint(make('cable', { held: true }).root));
  });
  // With a pose that closes no fist the check refused it: the cable always asked for both.
  test.each<[string, Plan]>([
    ['beside him while he points', { does: { pose: 'points' }, things: [{ asset: 'cable', place: 'beside him', at: 'right' }, { asset: 'laptop', on: 'desk', at: 'left', faces: 'him' }], backdrop: 'homeDesk' }],
    ['in front of him while he holds his head', { does: { pose: 'holds his head' }, things: [{ asset: 'cable', place: 'in front of him' }, { asset: 'mug', on: 'desk', at: 'left' }], backdrop: 'homeDesk' }],
  ])('%s', (_, plan) => {
    const { scene, mistakes } = makeScene(plan);
    expect(mistakes).toEqual([]);
    expect(scene!.props!.find((p) => p.id === 'cable')!.options).toMatchObject({ held: false });
    expect(checkScene(scene).filter((f) => f.level === 'error')).toEqual([]);
  });
});
