import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { propOf } from '../src/assets/build.ts';
import { Formula } from '../src/assets/formula.ts';
import { LIMITS, RecipeError } from '../src/assets/recipe.ts';
import { checkAsset } from '../src/check/asset.ts';
import { fingerprint } from './made.ts';

type Json = Record<string, unknown>;
const box = { kind: 'box', look: 'wood', size: [0.2, 0.1, 0.2], at: [0, 0.05, 0] };
const card = { what: 'A box.', when: 'a test', words: ['box'], size: [0.2, 0.1, 0.2], front: 'any side', stands: ['table'] };
/** A good small recipe, with some of it replaced. */
const recipe = ({ card: own = {}, ...more }: Json = {}): Json => ({ card: { ...card, ...own as Json }, looks: { wood: { tone: 'oak' } }, parts: [box], ...more });
const create = (input: unknown, options: Json = {}) => { const def = propOf('test', input); return def.create(def.options.parse(options) as never, 1); };
const mistakes = (input: unknown): string[] => { try { propOf('test', input); return []; } catch (e) { if (!(e instanceof RecipeError)) throw e; return e.mistakes.map((m) => `${m.what}: ${m.problem} -> ${m.try}`); } };
const found = (input: unknown): string => checkAsset('test', input).map((f) => `${f.level} ${f.check} ${f.what}: ${f.problem} -> ${f.try}`).join('\n');

describe('formulas', () => {
  const gives = (text: string, scope: Json = {}): unknown => new Formula(text, 'anything').solve(Object.assign(Object.create(null) as Json, scope));
  test('arithmetic, questions, angles in degrees and colours', () => {
    expect(gives('1 + 2 * 3 - 4 / 2')).toBe(5);
    expect(gives('-(w - 0.1) * 2', { w: 0.6 })).toBe(-1);
    expect(gives('w > 1 and not (w == 3) ? 1 : 0', { w: 2 })).toBe(1);
    expect(gives('sin(90) + max(1, min(5, 3))')).toBe(4);
    expect(gives('mix(#000000, #ffffff, 0.5)')).toBe('#808080');
    expect(gives('kind == wood ? oak : slate', { kind: 'wood', wood: 'birch' })).toBe('oak');
  });
  test('nothing of the language around it can be reached', () => {
    for (const text of ['constructor(1)', 'a.b', 'a[0]', 'toString()', '`x`', 'x = 1', 'x => x', '"a"', '1;2']) expect(() => gives(text), text).toThrow();
    expect(gives('constructor')).toBe('constructor'); // an unknown name is only a word
    expect(() => new Formula('1 +'.repeat(100), 'number')).toThrow(/longer than/);
  });
});

describe('a recipe with mistakes', () => {
  test('the good one has none', () => expect(mistakes(recipe())).toEqual([]));
  test('every mistake is listed, with its place and what to write instead', () => {
    const all = mistakes({ ...recipe({ options: { wide: { type: 'number', default: 5, max: 1 }, kind: { type: 'choice', of: ['a', 'b'], default: 'c' } } }), parts: [{ ...box, look: 'wod', rond: 1 }, { kind: 'bal', look: 'wood', radius: 1 }] });
    expect(all.join('\n')).toMatch(/parts\[0\]\.rond: .*rename parts\[0\]\.rond to "round"/);
    expect(all.join('\n')).toMatch(/parts\[1\]\.kind: there is no choice "bal".*set parts\[1\]\.kind to "ball"/);
    const names = mistakes(recipe({ options: { wide: { type: 'number', default: 5, max: 1 }, kind: { type: 'choice', of: ['a', 'b'], default: 'c' } }, parts: [{ ...box, look: 'wod', size: ['wibe', 0.1, 0.2] }, { kind: 'behaviour', do: 'steem' }] }));
    expect(names).toHaveLength(5);
    expect(names.join('\n')).toMatch(/options\.wide\.default: .*set options\.wide\.default to 1/);
    expect(names.join('\n')).toMatch(/parts\[0\]\.look: there is no such name "wod".*set parts\[0\]\.look to "wood"/);
    expect(names.join('\n')).toMatch(/parts\[0\]\.size\[0\]: .*"wibe".*"wide"/);
    expect(names.join('\n')).toMatch(/parts\[1\]\.do: .*"steam"/);
  });
  test('a moving option may not change a size', () => {
    const options = { tall: { type: 'number', default: 0.1, moving: true } };
    expect(mistakes(recipe({ options, parts: [{ ...box, size: [0.2, 'tall', 0.2] }] })).join()).toMatch(/parts\[0\]\.size\[1\]: .*can change while the scene moves/);
    expect(mistakes(recipe({ options, parts: [{ ...box, at: [0, 'tall / 2', 0] }] }))).toEqual([]);
  });
  test('no file can keep the page busy', () => {
    const nest = (deep: number): Json => ({ kind: 'group', repeat: { i: 60 }, parts: deep ? [nest(deep - 1)] : [{ ...box, if: false }] }), pairs = Object.fromEntries('abcdefgh'.split('').map((n) => [n, 64]));
    const start = performance.now();
    for (const [parts, why] of [
      [[nest(5)], /more than 20000 copies/], [[{ ...box, repeat: pairs }], /copies, more than 200/], [[{ ...box, repeat: { i: 1e6 } }], /whole number up to 64/], [[{ ...box, at: [1e5, 0, 0] }], /too far/],
      [Array.from({ length: 150 }, () => ({ ...box, repeat: { i: 64 } })), /more than (1500 pieces|600000 corners)/],
      [[{ kind: 'pen', look: 'wood', repeat: { i: 64 }, points: [{ repeat: { k: 64 }, point: ['k % 2 * 5', 0, 0] }] }], /metres of pen lines/],
      [[{ kind: 'plate', look: 'wood', thick: 0.1, shape: { polygon: Array.from({ length: 50 }, () => ({ arc: [0, 0, 1, 0, 300], steps: 200 })) } }], /points, more than 2000/],
    ] as [Json[], RegExp][]) expect(() => create(recipe({ parts })), String(why)).toThrow(why);
    expect(performance.now() - start).toBeLessThan(4000);
    expect(LIMITS.deep).toBeLessThan(20);
    expect(mistakes(recipe({ parts: [nest(12)] })).join()).toMatch(/deep in each other/);
  });
});

describe('building', () => {
  test('a moved part looks as if it was built that way, and can go back', () => {
    const input = recipe({ options: { open: { type: 'number', default: 0, moving: true } }, parts: [box, { kind: 'group', turn: ['open * 90', 0, 0], parts: [{ ...box, if: 'open < 0.9' }] }] });
    const prop = create(input), first = fingerprint(prop.root);
    for (const open of [0.5, 1]) { prop.change!({ open }); expect(fingerprint(prop.root)).toBe(fingerprint(create(input, { open }).root)); }
    prop.change!({ open: 0 });
    expect(fingerprint(prop.root)).toBe(first);
  });
  test('grip, contacts and top stand where the card says, on the group they belong to', () => {
    const own = { grip: [{ if: false, at: [1, 1, 1], thumb: 'up', fingers: 'front' }, { in: 'lid', at: [0, 0.1, 0], thumb: 'left', fingers: 'down' }], tops: [{ height: 0.1, size: [0.2, 0.2] }], contacts: { side: { at: [0.1, 0.05, 0], faces: 'right', area: [0.02, 0.02] } } };
    const { root, grip, contacts, top } = create(recipe({ card: own, parts: [box, { kind: 'group', name: 'lid', at: [0, 0.1, 0], parts: [box] }] }));
    root.updateMatrixWorld(true);
    expect(grip!.getWorldPosition(root.position.clone()).toArray()).toEqual([0, 0.2, 0]);
    expect(contacts!.side!.area).toEqual([0.02, 0.02]);
    expect(top).toBe(0.1);
  });
});

describe('measuring an asset', () => {
  const ball = { kind: 'ball', look: 'wood', radius: 0.03 };
  test('the good one is fine', () => expect(found(recipe())).toBe(''));
  test('a part that hangs in the air, and how to bring it back', () => expect(found(recipe({ card: { size: [0.2, 0.33, 0.2] }, parts: [box, { ...ball, at: [0, 0.3, 0] }] }))).toMatch(/error stand parts\[1\] \(ball\): hangs 17 cm away .*set parts\[1\]\.at to \[0, 0\.13, 0\]/));
  test('only with one of its options', () => expect(found(recipe({ options: { up: { type: 'yes/no', default: false } }, parts: [box, { ...ball, at: [0, 'up ? 0.3 : 0.1', 0] }], card: { size: [0.2, 0.13, 0.2] } }))).toMatch(/hangs 17 cm .*with \{"up":true\}/));
  test('sunk below the ground, or above it', () => {
    expect(found(recipe({ parts: [{ ...box, at: [0, 0, 0] }] }))).toMatch(/error stand ground: it reaches 5 cm below/);
    expect(found(recipe({ parts: [{ ...box, at: [0, 0.15, 0] }] }))).toMatch(/error stand ground: it hangs 10 cm above/);
  });
  test('another size than the card says', () => expect(found(recipe({ card: { size: [0.2, 0.3, 0.2] } }))).toMatch(/card\.size: says 30 cm high, but it is 10 cm -> set card\.size to \[0\.2, 0\.1, 0\.2\]/));
  test('a part inside another', () => expect(found(recipe({ parts: [box, { ...ball, at: [0, 0.05, 0] }] }))).toMatch(/warning picture parts\[1\] \(ball\): cannot be seen/));
  test('a light patch that lies inside its part', () => {
    const patch = { kind: 'patch', look: 'wood', lit: 0.4, shape: { circle: 0.02 } };
    expect(found(recipe({ parts: [box, { ...patch, at: [0, 0.05, 0.08] }] }))).toMatch(/warning picture parts\[1\] \(patch\)/);
    expect(found(recipe({ parts: [box, { ...patch, at: [0, 0.05, 0.1004] }] }))).toBe('');
  });
  test('grip and contacts away from the surface', () => expect(found(recipe({ card: { grip: { at: [0, 0.3, 0], thumb: 'up', fingers: 'front' }, contacts: { side: { at: [0.2, 0.05, 0], faces: 'right' } } } }))).toMatch(/error reach card\.grip.*\n.*error reach card\.contacts\.side: is 10 cm away .*\[-0\.1, 0, 0\]/));
  test('a top where nothing is', () => expect(found(recipe({ card: { tops: [{ height: 0.2, size: [0.2, 0.2] }] } }))).toMatch(/card\.tops: there is no surface 20 cm/));
  test('options and looks that do nothing', () => expect(found(recipe({ options: { idle: { type: 'yes/no', default: true } }, looks: { wood: { tone: 'oak' }, other: { tone: 'red' } } }))).toMatch(/options\.idle: changes nothing[^]*looks\.other/));
});

describe('the guide', () => {
  const text = readFileSync('docs/ASSETS.md', 'utf8'), examples = [...text.matchAll(/```json\n([^]*?)```/g)].map(([, json]) => JSON.parse(json!) as Json);
  test('is short, and its two examples have no faults', () => {
    expect(text.split(/\s+/).length).toBeLessThan(1200);
    expect(examples).toHaveLength(2);
    for (const example of examples) expect(found(example)).toBe('');
  });
});

describe('the library', () => {
  test.each(readdirSync('assets'))('%s has no errors', (file) => expect(checkAsset(file.slice(0, -5), JSON.parse(readFileSync(`assets/${file}`, 'utf8'))).filter((f) => f.level === 'error')).toEqual([]));
});
