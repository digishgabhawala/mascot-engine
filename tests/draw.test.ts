import { readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { SceneInput } from '../src/engine/scene.ts';
import type { Finding } from '../src/check/index.ts';
import { applyChanges, objectIn, plan, readCards, readChoice, type Ask } from '../tools/draw.ts';

const cards = { 'lib-a': 'A', 'lib-b': 'B' };
const base = { mascot: 'dev', pose: 'holdMug', face: 'smile', props: [{ id: 'mug', hand: 'R', options: { color: 'yellow', steam: true } }], backdrop: { id: 'homeDesk' } } as unknown as SceneInput;
const picked = JSON.stringify({ candidates: [{ name: 'lib-b', score: 7 }], missing: ['kite'] });
const fault = { level: 'error', check: 'overlap', what: 'mug', problem: 'in the wall', try: 'move it' } as Finding;
const answers = (...list: string[]): Ask & { asked: number } => Object.assign(async () => list[ask.asked++] ?? '', { asked: 0 }) as never;
let ask: ReturnType<typeof answers>;
const run = (check: () => Finding[] = () => []) => plan('words', 1, { ask, cards, menu: '', approved: async () => base, check });

test('every approved library scene has a card, and every card a scene', async () => {
  const files = readdirSync('scenes'), names = Object.keys(await readCards());
  expect(files.filter((f) => f.startsWith('lib-')).map((f) => f.slice(0, -5)).filter((f) => !names.includes(f))).toEqual([]);
  expect(names.filter((n) => !files.includes(`${n}.json`))).toEqual([]);
});

test('the best known picture wins; invented names do not count', () => {
  expect(readChoice('Sure: {"candidates":[{"name":"lib-a","score":3},{"name":"lib-x","score":10},{"name":"lib-b","score":7}],"missing":["kite",""]}', cards)).toEqual({ name: 'lib-b', score: 7, missing: ['kite'] });
  expect(() => readChoice('{"candidates":[{"name":"toString","score":10}]}', cards)).toThrow(/no picture/);
  expect(() => objectIn('no')).toThrow(/no JSON/);
});

test('changes touch only backdrop, face and options of props that are there', () => {
  const s = applyChanges(base, { backdrop: { id: 'office' }, face: 'focused', options: { mug: { color: 'coral' }, laptop: { open: 90 } }, pose: 'crawl', props: [] } as never);
  expect(s).toEqual({ ...base, face: 'focused', backdrop: { id: 'office' }, props: [{ id: 'mug', hand: 'R', options: { color: 'coral', steam: true } }] });
  expect(base.face).toBe('smile');
});

test('a new mood keeps where he looks, not the lids of the old one', () => {
  const scene = { ...base, face: { name: 'focused', lidL: 0.94, lidR: 0.94, gaze: [0, -0.005] } } as SceneInput;
  expect(applyChanges(scene, { face: 'relieved' }).face).toEqual({ name: 'relieved', gaze: [0, -0.005] });
  expect(applyChanges(scene, { face: 'focused' }).face).toEqual(scene.face);
});

test('a bad reply is asked again, then the changed scene comes out', async () => {
  ask = answers('hm', picked, '{"face":"focused"}');
  expect(await run()).toMatchObject({ name: 'lib-b', missing: ['kite'], adapted: true, scene: { face: 'focused' } });
});

test('changes that never pass the checks are dropped', async () => {
  ask = answers(picked, '{"face":"a"}', 'hm', '{"face":"b"}');
  expect(await run(() => [fault])).toMatchObject({ adapted: false, scene: base });
  expect(ask.asked).toBe(4);
});

test('no choice after three tries is an error', async () => {
  ask = answers('', '', '');
  await expect(run()).rejects.toThrow(/did not choose/);
});
