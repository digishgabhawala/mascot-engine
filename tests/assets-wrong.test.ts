import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { BEHAVIOURS } from '../src/assets/behaviours/index.ts';
import { checkAsset } from '../src/check/asset.ts';
import { nearest } from '../src/check/finding.ts';
import { box, create, found, mistakes, recipe, type Json } from './recipes.ts';

// Files that people and models get wrong, or that somebody made to do harm: each must give a plain message, soon.
const said = (input: unknown): string => mistakes(input).join('\n');
const within = <T>(ms: number, work: () => T): T => { const start = performance.now(), out = work(); expect(performance.now() - start).toBeLessThan(ms); return out; };
const many = <T>(n: number, make: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => make(i));

describe('no file ends the run', () => {
  test('names with signs in them, and names that every object has', () => {
    expect(said(recipe({ parts: [box, { kind: 'behaviour', do: 'steam(' }] }))).toMatch(/parts\[1\]\.do: there is no behaviour "steam\(".*"steam"/);
    expect(said(recipe({ parts: [box, { kind: 'behaviour', do: 'constructor' }] }))).toMatch(/parts\[1\]\.do: there is no behaviour "constructor"/);
    expect(said(recipe({ card: { contacts: { top: { in: 'top(', at: [0, 0.1, 0], faces: 'up' } } }, parts: [{ kind: 'group', name: 'top', parts: [box] }] }))).toMatch(/card\.contacts\.top\.in: there is no group called "top\(".*"top"/);
    expect(found(recipe({ options: { c: { type: 'choice', of: ['wood', 'constructor'], default: 'wood' } }, parts: [{ ...box, look: 'c' }] }))).toMatch(/there is no look "constructor"/);
  });
  test('such names cannot be given either', () => {
    for (const name of ['constructor', 'prototype', 'toString']) expect(said(recipe({ options: { [name]: { type: 'number', default: 1 } } })), name).toMatch(new RegExp(`options\\.${name}: .*choose another name`));
    expect(said(JSON.parse(JSON.stringify(recipe({ options: {} })).replace('"options":{}', '"options":{"__proto__":{"type":"number","default":1}}')))).toMatch(/options\.__proto__: .*choose another name/);
  });
  test('things inside things, thousands deep', () => {
    let group: Json = { kind: 'group', parts: [box] }, hole: Json = { circle: 0.01 };
    for (let i = 0; i < 3000; i++) { group = { kind: 'group', parts: [group] }; hole = { circle: 0.01, holes: [hole] }; }
    expect(said(recipe({ parts: [group] }))).toMatch(/^parts\[0\]: .*deep/);
    expect(said(recipe({ parts: [box, { kind: 'plate', look: 'wood', thick: 0.01, shape: hole }] }))).toMatch(/^parts\[1\]: .*deep/);
  });
  test('a file that is too large, or a text in it', () => {
    expect(said(recipe({ parts: many(5000, () => box) }))).toMatch(/^recipe: .*letters, more than 100000/);
    expect(said(recipe({ parts: [{ ...box, note: 'x'.repeat(5000) }] }))).toMatch(/^parts\[0\]\.note: .*letters, more than 400/);
  });
  test('a list of mistakes has an end', () => {
    const all = mistakes(recipe({ parts: many(150, () => ({ ...box, sise: 1, look: 'wod' })) }));
    expect(all.length).toBeLessThan(40);
    expect(all.at(-1)).toMatch(/more mistakes/);
    expect(mistakes(recipe({ parts: many(150, () => ({ ...box, look: 'wod' })) })).length).toBeLessThan(40);
  });
  test('the files after a bad one are still checked', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'assets-')), file = (name: string, text: string): string => { writeFileSync(join(folder, name), text); return join(folder, name); };
    const deep = JSON.stringify(recipe({ parts: ['deep'] })).replace('"deep"', `${'{"kind":"group","parts":['.repeat(30000)}${']}'.repeat(30000)}`);
    try {
      const run = (...args: string[]): Promise<string> => new Promise((done) => { execFile('node', ['tools/cli.ts', 'asset', ...args], (_, text, more) => done(text + more)); });
      const out = await run('check', file('deep.json', deep), file('huge.json', ' '.repeat(3e6)), file('half.json', '{"card": '), join(folder, 'none.json'), file('good.json', JSON.stringify(recipe())));
      expect(out).toMatch(/deep\.json: 1 error[^]*huge\.json: 1 error\n.*too large[^]*half\.json: 1 error[^]*none\.json: 1 error[^]*good\.json: ok/);
      expect(await run('show', join(folder, 'deep.json'))).toMatch(/^The recipe "deep" is not valid:\n {2}parts\[0\]: holds things that lie too deep/);
    } finally { rmSync(folder, { recursive: true }); }
  });
});

describe('no file uses up the memory', () => {
  /** Every number in the settings of a behaviour, with its name. */
  const numbers = (schema: z.ZodType, name: string): [string, z.ZodNumber][] => {
    if (schema instanceof z.ZodDefault || schema instanceof z.ZodOptional) return numbers(schema.unwrap() as z.ZodType, name);
    if (schema instanceof z.ZodObject) return Object.entries(schema.shape as Record<string, z.ZodType>).flatMap(([k, s]) => numbers(s, `${name}.${k}`));
    if (schema instanceof z.ZodTuple) return (schema.def.items as z.ZodType[]).flatMap((s, i) => numbers(s, `${name}.${i}`));
    return schema instanceof z.ZodNumber ? [[name, schema]] : [];
  };
  test('every length and count of a behaviour has a limit', () => {
    // Turns, rounds and shares change no amount.
    const free = /\.(turn|fall|raised|round|rounds|slip|swing|sway|wobble|pull|heat|drawn|done|pulse|wiped|leak|out)$/;
    const open = Object.entries(BEHAVIOURS).flatMap(([name, { settings }]) => numbers(settings, name)).filter(([name, n]) => !free.test(name) && !(n.maxValue !== null && n.maxValue <= 200)).map(([name]) => name);
    expect(open).toEqual([]);
  });
  test('a gear 30 kilometres thick', () => within(1000, () => expect(found(recipe({ parts: [box, { kind: 'behaviour', do: 'gear', with: { teeth: 12, thick: 30000, look: 'wood', hub: 'wood' } }] }))).toMatch(/parts\[1\]\.with\.thick: 30000 is too much, at most 6/)));
  test('triangles are counted before they are made', () => {
    const line = many(100, (i) => ({ arc: [0, 0, 1, i, i + 1], steps: 15 })), cross = many(200, () => ({ color: '#ff0000', repeat: { i: 64, j: 3 }, line: [{ repeat: { a: 64, b: 3 }, point: ['a * 0.001', 'b * 0.01'] }], width: 0.01 }));
    within(500, () => expect(() => create(recipe({ parts: [{ kind: 'tube', look: 'wood', radius: 0.01, sides: 256, path: line }] }))).toThrow(/triangles/));
    within(1500, () => expect(() => create(recipe({ parts: [box, { kind: 'print', region: 'p', shapes: cross }] }))).toThrow(/triangles|copies/));
  });
  test('a shape on a surface is not cut into millions of triangles', () => {
    const balls = { juggled: false, count: 5, size: 6, round: 0, height: 0.5, slip: 0, swing: 0 }, cup = { kind: 'lathe', name: 'cup', look: 'wood', profile: [[0, 0], [1, 0], [1, 1.4], [0, 1.4]] };
    within(500, () => expect(() => create(recipe({ parts: [{ kind: 'behaviour', do: 'balls', with: balls }] }))).toThrow(/parts\[0\]: a shape is too large/));
    within(500, () => expect(() => create(recipe({ parts: [cup, { kind: 'patch', on: 'cup', look: 'wood', lit: 0.3, shape: { rect: [1.4, 1.4] }, at: [0, 0.7, 0] }] }))).toThrow(/parts\[1\]: .*more than 230000 triangles/));
  });
  test('points that are left out count too', () => {
    const none = { repeat: { i: 64, j: 3 }, if: 'i < 0', point: [0, 0] };
    within(1000, () => expect(() => create(recipe({ parts: [{ kind: 'plate', look: 'wood', thick: 0.01, shape: { polygon: many(200, () => none) } }] }))).toThrow(/more than 20000 copies/));
  });
  test('an outline with curves has no more points than one without', () => within(1500, () => expect(() => create(recipe({ parts: [{ kind: 'plate', look: 'wood', thick: 0.01, shape: { polygon: [[0, 0], ...many(199, (i) => [Math.cos(i * 2.4), Math.sin(i * 2.4), Math.cos(i), Math.sin(i), Math.sin(i * 3), Math.cos(i * 5)])] } }] }))).toThrow(/points, more than 2000/)));
});

describe('no file hangs', () => {
  test('words of any length are compared quickly', () => { within(200, () => nearest('x'.repeat(50000), ['y'.repeat(50000), 'pose'])); });
  test('names and the number of options and choices have limits', () => {
    const choice = (of: string[]): Json => ({ type: 'choice', of, default: of[0] });
    within(500, () => expect(said(recipe({ options: { c: choice(['y'.repeat(300)]) } }))).toMatch(/options\.c\.of\[0\]: .*40 letters/));
    expect(said(recipe({ options: { c: choice(many(60, (i) => `c${i}`)) } }))).toMatch(/options\.c\.of: has 60 .*at most 40/);
    expect(said(recipe({ options: Object.fromEntries(many(31, (i) => [`o${i}`, choice(['a'])])) }))).toMatch(/options: has 31 .*at most 30/);
  });
  test('what cannot be built as it is, is not tried with all its options', () => {
    const cup = { kind: 'lathe', look: 'wood', sides: 256, profile: [[0, 0], { flow: [[0.1, 0], [0.1, 0.2]], steps: 256 }, [0, 0.2]] };
    within(900, () => expect(found(recipe({ options: { o: { type: 'choice', of: many(40, (k) => `c${k}`), default: 'c0' } }, parts: [cup, { ...cup, if: 'o != c9' }] }))).toMatch(/^error file parts\[1\]: the asset has more than 230000 triangles -> .*$/));
  });
  const options = (n: number): Json => Object.fromEntries(many(Math.ceil(n / 30), (i) => [`o${i}`, { type: 'choice', of: many(Math.min(31, n - 30 * i + 1), (k) => `c${k}`), default: 'c0' }]));
  test('only so many choices are tried', () => {
    const shifted = { ...box, at: ['o0 == c0 ? 0 : 0.01', 0.05, 0] };
    expect(found(recipe({ options: options(40), parts: [shifted] }))).not.toMatch(/error/);
    expect(found(recipe({ options: options(41), parts: [shifted] }))).toMatch(/error file options: have 41 other values to try, more than 40 -> use fewer choices/);
  });
  test('measuring ends after a while, and says how much is left', () => {
    const parts = [{ kind: 'lathe', look: 'wood', sides: 200, at: ['o0 == c0 ? 0 : 0.01', 0, 'o1 == c0 ? 0 : 0.01'], profile: [[0, 0], { flow: [[0.1, 0], [0.1, 0.1], [0.1, 0.2]], steps: 250 }, [0, 0.2]] }];
    within(1200, () => expect(checkAsset('test', recipe({ options: options(40), parts }), 250).map((f) => f.problem).join()).toMatch(/takes too long to measure: of 41 ways to set its options, \d+ are left/));
  });
});

describe('asset check finds', () => {
  const patch = { kind: 'patch', look: 'wood', lit: 0.3, shape: { circle: 0.03 } }, pen = { kind: 'pen', look: 'wood', out: [0, 0, 1] };
  const size = (x: number, y: number, zed: number): Json => ({ size: [x, y, zed] });
  test('a patch in the air, in front of its part or beside it', () => {
    expect(found(recipe({ parts: [box, { ...patch, at: [0, 0.05, 0.3] }] }))).toMatch(/error stand parts\[1\] \(patch\): floats 20 cm .*set parts\[1\]\.at to \[0, 0\.05, 0\.1\]/);
    expect(found(recipe({ parts: [box, { ...patch, at: [0.2, 0.05, 0.1004] }] }))).toMatch(/error stand parts\[1\] \(patch\): floats/);
    expect(found(recipe({ parts: [box, { ...patch, at: [0, 0.05, 0.105] }] }))).toMatch(/error stand parts\[1\] \(patch\): floats 0\.5 cm/);
  });
  test('a pen line in the air, but not one that is fixed at an end', () => {
    expect(found(recipe({ parts: [box, { ...pen, points: [[-0.05, 0.05, 0.3], [0.05, 0.05, 0.3]] }] }))).toMatch(/error stand parts\[1\] \(pen\): floats 20 cm/);
    expect(found(recipe({ parts: [box, { ...pen, points: [[0, 0.05, 0.1], [0, 0.05, 0.2]] }] }))).toMatch(/^warning stand parts\[1\] \(pen\): .*10 cm/);
  });
  test('a patch on glass is not in the air', () => expect(found(recipe({ looks: { wood: { tone: 'oak' }, glass: { tone: 'pale', opacity: 0.5 } }, card: size(0.2, 0.1, 0.2), parts: [box, { kind: 'box', look: 'glass', size: [0.1, 0.1, 0.02], at: [0, 0.05, 0.15] }, { ...patch, at: [0, 0.05, 0.1604] }] }))).toBe(''));
  test('a patch one millimetre inside its part', () => expect(found(recipe({ parts: [box, { ...patch, at: [0, 0.05, 0.099] }] }))).toMatch(/error picture parts\[1\] \(patch\): .*inside/));
  test('a contact beside the surface or below it, but not one in the middle of a bar', () => {
    const contact = (at: number[], faces: string, more: Json = {}): string => found(recipe({ card: { contacts: { here: { at, faces, ...more } } } }));
    expect(contact([0, 0.05, 0.115], 'front')).toMatch(/error reach card\.contacts\.here: is 1\.5 cm away/);
    expect(contact([0, 0.05, 0.085], 'front')).toMatch(/error reach card\.contacts\.here: is 1\.5 cm away/);
    expect(contact([0, 0.05, 0.1], 'front')).toBe('');
    expect(contact([0.12, 0.05, 0.1], 'front', { area: [0.05, 0.02] })).toBe('');
    expect(found(recipe({ card: { ...size(0.036, 0.1, 0.2), contacts: { bar: { at: [0, 0.05, 0], faces: 'right' } } }, parts: [{ ...box, size: [0.036, 0.1, 0.2] }] }))).toBe('');
  });
  test('a thing that hangs above the ground with an option, but not one for a wall', () => {
    const hung = (...stands: string[]): string => found(recipe({ card: { stands }, options: { up: { type: 'choice', of: ['no', 'yes'], default: 'no' } }, parts: [{ ...box, at: [0, 'up == yes ? 1.5 : 0.05', 0] }] }));
    expect(hung('floor')).toMatch(/warning stand ground: it hangs 145 cm above the ground, with \{"up":"yes"\}/);
    expect(hung('floor', 'wall')).toBe('');
    expect(found(recipe({ card: { stands: ['floor', 'wall'] }, parts: [{ ...box, at: [0, 1.5, 0] }] }))).toMatch(/error stand ground: it hangs 145 cm/);
  });
  test('two solids 7 millimetres apart', () => expect(found(recipe({ card: size(0.2, 0.157, 0.2), parts: [box, { ...box, size: [0.1, 0.05, 0.1], at: [0, 0.132, 0] }] }))).toMatch(/error stand parts\[1\] \(box\): hangs 0\.7 cm away/));
});

describe('messages say what to write', () => {
  const look = (own: Json): string => said(recipe({ looks: { wood: own } }));
  test('tones and colours', () => {
    expect(look({ tone: '#ff0000' })).toMatch(/looks\.wood\.tone: "#ff0000" is a colour.*"color": "#ff0000", "shade": "#[0-9a-f]{6}"/);
    expect(look({ tone: 'gold' })).toMatch(/looks\.wood\.tone: there is no tone "gold"; there are: steel, .*brass/);
    expect(look({ color: 'green' })).toMatch(/looks\.wood\.color: "green" is not a colour.*"#/);
    expect(found(recipe({ options: { c: { type: 'choice', of: ['red', 'green'], default: 'red' } }, looks: { wood: { tone: 'c' } } }))).toMatch(/error file looks\.wood: there is no tone "green"; there are: steel.*, with \{"c":"green"\}/);
    expect(said(recipe({ parts: [{ ...box, look: 'blue' }] }))).toMatch(/parts\[0\]\.look: .*add "blue": \{"tone": "blue"\} to looks/);
  });
  test('a patch that lies on a part needs a colour of its own', () => {
    const named = { ...box, name: 'body' }, on = { kind: 'patch', on: 'body', look: 'wood', shape: { circle: 0.02 }, at: [0, 0.05, 0] };
    expect(said(recipe({ parts: [named, on] }))).toMatch(/parts\[1\]: .*lit, dim, tint or layer.*"lit"/);
    for (const own of [{ lit: 0.3 }, { dim: true }, { tint: '#ff0000' }, { layer: 1 }]) expect(found(recipe({ parts: [named, { ...on, ...own }] })), JSON.stringify(own)).toBe('');
    expect(said(recipe({ parts: [{ ...on, lit: 0.3 }, named] }))).toMatch(/parts\[0\]\.on: .*move the part "body" before/);
    expect(found(recipe({ parts: [named, { ...on, lit: 0.3, at: [0, 0.5, 0] }] }))).toMatch(/parts\[1\]: .*misses .*the surface reaches from \[-0\.1, 0\] to \[0\.1, 0\.1\]/);
  });
  test('names in values', () => {
    const values = (own: Json): string => said(recipe({ options: { width: { type: 'number', default: 0.2 } }, values: own, parts: [{ ...box, size: ['width', 0.1, 0.2] }] }));
    expect(values({ half: 'widht / 2' })).toMatch(/values\.half: .*"widht".*set values\.half to "width \/ 2"/);
    expect(values({ half: 'widht' })).toMatch(/values\.half: .*"widht".*set values\.half to "width"/);
    expect(values({ tone: 'width > 1 ? oak : slate' })).toBe('');
    expect(values({ a: 'b', b: 'a' })).toMatch(/values\.a: .*need each other/);
    expect(values({ a: 'a + 1' })).toMatch(/values\.a: .*needs itself/);
    expect(values({ a: 'b + 1', b: 'width' })).toMatch(/values\.a: .*"b".*write values\.b before values\.a/);
    expect(said(recipe({ options: { a: { type: 'number', default: 'b' }, b: { type: 'number', default: 'a' } } }))).toMatch(/options\.a\.default: .*need each other/);
  });
  test('grips and contacts go along with groups only', () => {
    const grip = (own: string, part: Json): string => said(recipe({ card: { grip: { in: own, at: [0, 0.05, 0], thumb: 'up', fingers: 'front' } }, parts: [part] }));
    expect(grip('body', { ...box, name: 'body' })).toMatch(/card\.grip\.in: "body" is a box, and only a named group will do.*"kind": "group", "name": "body"/);
    expect(grip('handle', box)).toMatch(/card\.grip\.in: there is no group called "handle".*remove card\.grip\.in/);
  });
  test('a behaviour that needs a group says so', () => {
    const marks = (parts: Json[]): string => found(recipe({ parts: [box, { kind: 'group', name: 'marks', parts }, { kind: 'behaviour', do: 'writing', with: { lines: 'markz', done: 1 } }] }));
    expect(marks([box])).toMatch(/parts\[2\]\.with\.lines: there is no group "markz" before it; there are: marks -> set parts\[2\]\.with\.lines to "marks"/);
    expect(found(recipe({ parts: [{ kind: 'group', name: 'marks', parts: [box] }, { kind: 'behaviour', do: 'writing', with: { lines: 'marks', done: 1 } }] }))).toMatch(/parts\[1\]: the group "marks" holds no pen lines/);
  });
  test('a wrong kind of thing, in plain words, with a right one', () => {
    expect(said(recipe({ parts: [{ ...box, size: '0.2' }] }))).toMatch(/parts\[0\]\.size: must be a list of 3, not a text -> set parts\[0\]\.size to \[0\.1, 0\.1, 0\.1\]/);
    expect(said(recipe({ card: { stands: 'table' } }))).toMatch(/card\.stands: must be a list, not a text -> set card\.stands to \["table"\]/);
    expect(said(recipe({ parts: [{ kind: 'ball', look: 'wood', radius: 0.1, sides: 32 }] }))).toMatch(/parts\[0\]\.sides: must be a list of 2, not a number -> set parts\[0\]\.sides to \[32, 32\]/);
    expect(said(recipe({ parts: [{ ...box, size: ['20cm', 0.1, 0.2] }] }))).toMatch(/parts\[0\]\.size\[0\]: .*metres.*set parts\[0\]\.size\[0\] to 0\.2/);
    expect(said(recipe({ parts: [{ ...box, size: [20, 0.1, 0.2] }] }))).toMatch(/parts\[0\]\.size\[0\]: 20 is too .*metres.*set parts\[0\]\.size\[0\] to 0\.2/);
    expect(said(recipe({ parts: [{ ...box, at: [null, 0.1, 0.2] }] }))).toMatch(/parts\[0\]\.at\[0\]: must be a number.*set parts\[0\]\.at\[0\] to 0\.1/);
    expect(said(recipe({ parts: [{ ...box, repeat: 5 }] }))).toMatch(/parts\[0\]\.repeat: .*not a number -> set parts\[0\]\.repeat to \{"i": 5\}/);
    expect(said(recipe({ parts: [{ kind: 'lathe', look: 'wood', profile: [0, 0.1] }] }))).toMatch(/parts\[0\]\.profile\[0\]: must be a list.*not a number -> set parts\[0\]\.profile\[0\] to \[0\.1, 0\.1\]/);
    expect(said(recipe({ parts: [{ kind: 'box', look: 'wood' }] }))).toMatch(/parts\[0\]\.size: is missing -> add "size": \[0\.1, 0\.1, 0\.1\] to parts\[0\]/);
    expect(said(recipe({ parts: [{ kind: 'lathe', look: 'wood' }, { kind: 'tube', look: 'wood', radius: 0.01 }] }))).toMatch(/add "profile": \[\[0, 0\], \[0\.1, 0\], \[0\.1, 0\.1\]\] to parts\[0\][^]*add "path": \[\[0, 0, 0\], \[0, 0\.1, 0\]\] to parts\[1\]/);
    expect(said({})).toMatch(/card: is missing -> add "card": \{"what": .*\n.*parts: is missing -> add "parts": \[\{"kind": "box"/);
    expect(said(recipe({ parts: [{ ...box, round: 'small' }] }))).toMatch(/parts\[0\]\.round: .*"small".*write a number/);
    expect(found(recipe({ parts: [box, { kind: 'behaviour', do: 'steam' }] }))).toMatch(/error file parts\[1\]\.with\.from: is missing/);
    expect(found(recipe({ parts: [{ kind: 'lathe', look: 'wood', profile: [[0, 0, 0], [0.1, 0, 0], [0.1, 0.1, 0]] }] }))).toMatch(/parts\[0\]: the point \[0,0,0\] needs 2 numbers/);
    expect(found(recipe({ parts: [{ kind: 'tube', look: 'wood', radius: 0.01, path: [{ repeat: { i: 3 }, if: 'i < 0', point: [0, 0, 0] }] }] }))).toMatch(/parts\[0\]: .*0 points.*at least 2/);
    expect(said(recipe({ options: { a: { type: 'number', min: 2, max: 1, default: 1 } } }))).toMatch(/options\.a: .*min.*max/);
    expect(said(recipe({ options: { a: { type: 'number', whole: true, min: 0.5, default: 1 } } }))).toMatch(/options\.a\.min: .*whole/);
  });
  test('what to write is a thing to do, not only a place', () => {
    const says = (parts: Json[]): string => found(recipe({ parts }));
    expect(says([{ kind: 'group', scale: 1e6, parts: [box] }])).toMatch(/parts\[0\]\.scale: 1000000 is too .*set parts\[0\]\.scale to 6/);
    expect(says([{ kind: 'group', scale: {}, parts: [box] }])).toMatch(/parts\[0\]\.scale: must be .*number.*set parts\[0\]\.scale to/);
    expect(says([{ kind: 'lathe', look: 'wood', repeat: { i: 64 }, sides: 256, profile: [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1], [0, 0.05], [0.1, 0.02], [0.05, 0.05], [0, 0.07], [0.1, 0.03], [0.02, 0.01], [0.01, 0.1], [0.1, 0.07], [0.04, 0.04]] }])).toMatch(/parts\[0\]: the asset has more than 230000 triangles -> use fewer copies, points or sides in parts\[0\]/);
    expect(says([box, { kind: 'plate', look: 'wood', thick: 0.01, shape: { polygon: [{ repeat: { i: 64, j: 3 }, point: ['i'] }] } }])).not.toMatch(/-> correct/);
    expect(says([{ kind: 'lathe', look: 'wood', profile: [[0, 0, 0], [0.1, 0, 0], [0.1, 0.1, 0]] }])).toMatch(/needs 2 numbers -> write \[0, 0\]/);
    expect(says([{ kind: 'lathe', look: 'wood', profile: [{ arc: [0, 0, 0.1, 0] }, [0, 0.1]] }])).toMatch(/arc: has 4 values, but needs 5 -> set parts\[0\]\.profile\[0\]\.arc to \[0, 0, 0\.1, 0, 0\]/);
    expect(said(recipe({ card: { contacts: { top: [] } } }))).toMatch(/card\.contacts\.top: has 0 values, but takes at least 1 -> add 1 more to card\.contacts\.top, such as \{"at": /);
    expect(says([{ ...box, look: 'shiny' }])).toMatch(/there is no look "shiny".*add "shiny": \{"tone": "oak"\} to looks/);
    expect(says([{ kind: 'plate', look: 'wood', thick: 0.01, shape: { rectangle: [0.1, 0.1] } }]).split('\n')).toHaveLength(1);
    expect(said(recipe({ card: { stands: ['desk'] } }))).toMatch(/set card\.stands\[0\] to "table"/);
  });
  test('names from other programs', () => {
    const { size, at, look, ...bare } = box;
    expect(mistakes(recipe({ parts: [{ ...bare, dimensions: size, position: at, material: look, rotation: [0, 0, 0] }] })).map((m) => /rename \S+\.(\w+ to "\w+")/.exec(m)?.[1])).toEqual(['dimensions to "size"', 'position to "at"', 'material to "look"', 'rotation to "turn"']);
    expect(said(recipe({ parts: [{ ...box, kind: 'cube' }, { ...box, kind: 'sphere' }, { ...box, kind: 'cylinder' }] }))).toMatch(/kind to "box"[^]*kind to "ball"[^]*kind to "disc"/);
    expect(said(recipe({ options: { on: { type: 'boolean', default: true }, c: { type: 'choice', options: ['a'], default: 'a' } } }))).toMatch(/type to "yes\/no"[^]*rename options\.c\.options to "of"/);
  });
  test('sizes below nothing or beyond reason', () => {
    const shaped = (shape: Json): Json => ({ kind: 'plate', look: 'wood', thick: 0.01, shape });
    for (const [part, place] of [[{ ...box, size: [-0.2, 0.1, 0.2] }, 'size[0]'], [shaped({ circle: -1 }), 'shape.circle'], [shaped({ circle: 1e6 }), 'shape.circle'], [shaped({ ellipse: [0.1, 7] }), 'shape.ellipse[1]'], [shaped({ rect: [0.1, -1] }), 'shape.rect[1]'], [{ kind: 'group', scale: 1e6, parts: [box] }, 'scale'], [{ kind: 'group', scale: [1, 1, -1], parts: [box] }, 'scale[2]'],
      [{ kind: 'ball', look: 'wood', radius: 0.1, stretch: [1e6, 1, 1] }, 'stretch[0]'], [{ kind: 'ball', look: 'wood', radius: -0.1 }, 'radius']] as [Json, string][]) expect(said(recipe({ parts: [part] })), place).toContain(`parts[0].${place}: `);
    expect(found(recipe({ options: { s: { type: 'number', default: 1 } }, parts: [{ ...box, size: ['s - 2', 0.1, 0.2] }] }))).toMatch(/parts\[0\]: "s - 2" gives "-1"/);
    expect(found(recipe({ parts: [{ kind: 'group', scale: 6, parts: [{ kind: 'group', scale: 6, parts: [box] }] }] }))).toMatch(/error file size: it is 720 cm long/);
  });
});
