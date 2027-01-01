import { DEV_FACES } from '../src/characters/dev/dev-faces.ts';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { nearest, set, the } from '../src/check/finding.ts';
import { checkScene, type Finding } from '../src/check/index.ts';
import { look } from '../src/check/picture.ts';
import { wayOut } from '../src/check/shot.ts';
import { solidOf } from '../src/assets/looks.ts';
import { heightsAt, nearestOn, overlap, sheetIn, thingOf } from '../src/check/solid.ts';

/** A box standing on y = 0. */
const box = (name: string, [w, h, d]: [number, number, number], [x, y, z]: [number, number, number]) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), solidOf('oak', name));
  mesh.position.set(x, y, z);
  mesh.updateMatrixWorld(true);
  return thingOf(name, [mesh]);
};

describe('measuring', () => {
  const a = box('a', [0.2, 0.2, 0.2], [0, 0, 0]);

  test('things that run through each other: how thick, and the shortest way out', () => {
    const b = box('b', [0.2, 0.2, 0.2], [0.15, 0.001, 0.003]);
    expect(overlap(a, b)!.thick).toBeGreaterThan(0.04);
    expect(overlap(a, b)!.thick).toBeLessThan(0.06);
    const way = wayOut(a, b)!;
    expect(way.x).toBeGreaterThan(0.03);
    expect(way.x).toBeLessThan(0.07);
    expect(Math.abs(way.z)).toBeLessThan(0.001);
  });
  test('things that only touch, or lie apart, share nothing', () => {
    expect(overlap(a, box('b', [0.2, 0.2, 0.2], [0.3, 0, 0]))).toBeUndefined();
    expect(wayOut(a, box('b', [0.2, 0.2, 0.2], [0, 0.2, 0]))).toBeUndefined();
  });
  test('a thin sheet, such as the canopy of an umbrella, that runs through something', () => {
    const sheet = (y: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), solidOf('red', 'sheet')); m.position.y = y; m.updateMatrixWorld(true); return thingOf('sheet', [m]); };
    expect(overlap(a, sheet(0.1))).toBeUndefined();
    expect(sheetIn(a, sheet(0.12))!.deep).toBeCloseTo(0.08, 1);
    expect(sheetIn(a, sheet(0.12))!.low).toBeCloseTo(0.12);
    expect(sheetIn(a, sheet(0.21))).toBeUndefined();
  });
  test('surfaces above a point, and the nearest point on a thing', () => {
    expect(heightsAt(a, 0.03, 0.02).map((v) => Math.round(v * 100) + 0).sort((p, q) => p - q)).toEqual([0, 20]);
    expect(heightsAt(a, 0.3, 0)).toEqual([]);
    expect(nearestOn(a, new THREE.Vector3(0.5, 0.1, 0)).x).toBeCloseTo(0.1);
  });
  test('what the camera sees: hidden by what stands before it, and cut by the edge', () => {
    const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 50);
    camera.position.set(0, 0.1, 3);
    camera.updateMatrixWorld(true);
    const half = box('half', [0.1, 0.4, 0.02], [0.05, -0.1, 0.5]), beside = box('beside', [0.2, 0.2, 0.2], [0.53, 0, 0]), seen = look([a, half, beside], camera);
    const middle = seen.get('a')!, edge = seen.get('beside')!;
    expect(middle.inside).toBeCloseTo(1, 2);
    expect(middle.visible / middle.whole).toBeGreaterThan(0.3);
    expect(middle.visible / middle.whole).toBeLessThan(0.6);
    expect([...middle.hiddenBy.keys()]).toEqual(['half']);
    expect(edge.inside).toBeGreaterThan(0.2);
    expect(edge.inside).toBeLessThan(0.8);
    expect(edge.past.right).toBeGreaterThan(0);
  });
});

test('words: the nearest names, and suggestions in the terms of the scene file', () => {
  expect(nearest('holdingMug', ['hold', 'holdMug', 'wave', 'holdCable'])[0]).toBe('holdMug');
  expect(nearest('coffeeMug', ['mug', 'desk', 'confetti'])[0]).toBe('mug');
  // A mood is matched by what it means: "satisfied" is spelt like "strained".
  const faces = ['strained', 'focused', 'smile', 'bigSmile', 'determined', 'worried'];
  expect(['satisfied', 'excited', 'confident', 'stressed'].map((w) => nearest(w, faces))).toEqual([['smile'], ['bigSmile'], ['determined'], ['worried']]);
  const dev = Object.keys(DEV_FACES);
  expect(['optimistic', 'exploratory', 'disappointed', 'sheepish', 'calm', 'puzzled'].map((w) => nearest(w, dev))).toEqual([['hopeful'], ['curious'], ['sad'], ['embarrassed'], ['relieved'], ['confused']]);
  expect(nearest('focussed', faces)[0]).toBe('focused');
  expect(nearest('zzz', ['mug', 'desk'])).toEqual([]);
  expect(set(['props', 1, 'position'], [0.1234, 0, -0])).toBe('set props[1].position to [0.123, 0, 0]');
  expect([the('mug', 'runs'), the('blocks', 'runs'), the('compass', 'is'), the('scales', 'is')]).toEqual(['the mug runs', 'the blocks run', 'the compass is', 'the scales are']);
});

describe('the file', () => {
  const check = (scene: object): Finding[] => checkScene({ mascot: 'dev', ...scene });
  test('an option next to "options" is told where it belongs', () => {
    expect(check({ props: [{ id: 'mug', color: 'blue' }] })).toMatchObject([{ level: 'error', what: 'props[0].color', try: 'set props[0].options.color to "blue" and remove props[0].color' }]);
  });
  test('every wrong name is found at once', () => {
    expect(check({ pose: 'holdingMug', face: 'smiles', backdrop: 'offices' }).map((f) => f.try)).toEqual(['set pose to "holdMug"', 'set face to "smile"', 'set backdrop to "office"']);
  });
  test('what is no scene at all', () => {
    for (const input of [null, [], 'dev', 3]) expect(checkScene(input)).toMatchObject([{ level: 'error', check: 'file' }]);
    expect(checkScene({})[0]).toMatchObject({ what: 'mascot', try: 'set mascot to "dev"' });
  });
});

test('the command: JSON for programs, and 1 at the end when there are errors', async () => {
  const run = (...args: string[]) => promisify(execFile)(process.execPath, ['tools/cli.ts', 'check', ...args]).then((r) => ({ ...r, code: 0 }), (e: { stdout: string; stderr: string; code: number }) => e);
  const [good, bad] = await Promise.all([run('scenes/stand.json'), run('scenes/stand.json', 'tests/broken/file-names.json', 'no-such.json', '--json')]);
  expect(good.stdout).toBe('scenes/stand.json: ok\n');
  expect(good.code).toBe(0);
  expect(bad.code).toBe(1);
  const { ok, scenes, findings } = JSON.parse(bad.stdout) as { ok: boolean; scenes: string[]; findings: (Finding & { scene: string })[] };
  expect(ok).toBe(false);
  expect(scenes).toHaveLength(3);
  expect(findings.map((f) => f.scene)).toEqual([...Array<string>(3).fill('tests/broken/file-names.json'), 'no-such.json']);
});

test('what is made for the air may float, a mug may not', () => {
  const floating = (id: string) => checkScene({ mascot: 'dev', pose: 'pointUp', props: [{ id, position: [0.3, 1.72, 0.05] }] }).filter((f) => f.check === 'stand');
  expect(floating('lightBulb')).toEqual([]);
  expect(floating('mug')).toHaveLength(1);
});
test('what stands on a palm that faces up is held, what an open hand hangs onto is not', () => {
  const shape = (scene: object) => checkScene({ mascot: 'dev', hands: { R: 'open' }, ...scene }).filter((f) => /its shape is/.test(f.problem)).length;
  expect(shape({ pose: 'holdUp', props: [{ id: 'rocket', hand: 'R', scale: 0.45, position: [0.055, 0.01, 0.02] }] })).toBe(0);
  expect(shape({ pose: 'holdMug', props: [{ id: 'mug', hand: 'R' }] })).toBe(1);
});
test('confetti falls, whatever the seed: it never hangs in the air', () => {
  for (const seed of [2, 7, 9]) {
    const found = checkScene({ mascot: 'dev', pose: 'cheer', props: [{ id: 'confetti', options: { count: 60, height: 2.5 } }], seed });
    expect(found.filter((f) => f.check === 'stand')).toEqual([]);
  }
});

test('what belongs on a table: onto the desk if there is one, otherwise away with it, and nothing else about it', () => {
  const mug = { id: 'mug', hand: 'R' }, laptop = { id: 'laptop', position: [0.21, 0, 0] }, desk = { id: 'desk', position: [0.9, 0, 0.5] }, scene = (props: unknown[]) => checkScene({ mascot: 'dev', pose: 'holdMug', props }).filter((f) => /laptop/.test(f.what));
  expect(scene([mug, laptop]).map((f) => f.try)).toEqual(['remove props[1]']);
  expect(scene([mug, desk, laptop])[0]!.try).toMatch(/^set props\[2\].on to "desk"/);
});
