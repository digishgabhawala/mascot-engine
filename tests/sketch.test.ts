import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { RecipeError } from '../src/assets/recipe.ts';
import { checkWhole } from '../src/check/ways.ts';
import { makeAsset } from '../src/sketch/make.ts';
import { GUIDE, SHAPES, SIDES, jsonSchema, type SketchPart } from '../src/sketch/words.ts';
import type { Json } from './recipes.ts';

const read = (name: string): Json => JSON.parse(readFileSync(`tests/sketches/${name}.sketch.json`, 'utf8')) as Json;
const answers = readdirSync('tests/sketches').map((f) => f.replace('.sketch.json', ''));
type Part = Partial<SketchPart>;
/** A sketch of these parts; each stands on the one before it, unless it says otherwise. */
const sketch = (...parts: Part[]): Json => ({ what: 'A thing.', when: 'a test', words: ['thing'], held_by: '', parts: parts.map((p, i) => ({ name: `p${i}`, shape: 'box', color: 'oak', width: 0.1, height: 0.1, depth: 0.1, side: i ? 'top' : 'ground', of: i ? parts[i - 1]!.name ?? `p${i - 1}` : '', ...p })) });
const made = (input: unknown): Json => { const { recipe, findings } = makeAsset(input, false); expect(findings.filter((f) => f.level === 'error')).toEqual([]); return recipe; };
const mistakes = (input: unknown): string => { try { makeAsset(input, false); return ''; } catch (e) { if (!(e instanceof RecipeError)) throw e; return e.mistakes.map((m) => `${m.what}: ${m.problem} -> ${m.try}`).join('\n'); } };
/** All parts of a recipe, by the name of the group they are in. */
function kinds(recipe: Json): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  (function walk(parts: Json[], name: string): void { for (const p of parts) if (p.kind === 'group') walk(p.parts as Json[], (p.name as string | undefined) ?? name); else (out[name] ??= []).push(p.kind as string); })(recipe.parts as Json[], '');
  return out;
}
const group = (recipe: Json, name: string): Json => { let found: Json | undefined; (function walk(parts: Json[]): void { for (const p of parts) { if (p.name === name) found = p; if (p.parts) walk(p.parts as Json[]); } })(recipe.parts as Json[]); return found!; };
const sizeOf = (recipe: Json): number[] => (recipe.card as { size: number[] }).size;

describe('eight answers of a small model', () => {
  test.each(answers)('%s becomes an asset without faults, and he can use it', (name) => {
    const { recipe, findings } = makeAsset(read(name)), { ways, stands } = recipe.card as { ways: Json[]; stands: string[] };
    expect(findings).toEqual([]);
    expect(checkWhole(name, recipe).filter((f) => f.level === 'error')).toEqual([]);
    expect(ways.length).toBeGreaterThan(0);
    if (stands.includes('hand')) expect(ways[0]!.hand).toBeDefined();
    expect((recipe.parts as Json[]).length).toBe(2); // the thing and its shadow
  });
  test('they have the size the model gave them', () => {
    for (const [name, high] of [['trafficCone', 0.45], ['waterBottle', 0.29], ['padlock', 0.24], ['umbrella', 1.03], ['trophy', 0.34]] as const) expect(Math.abs(sizeOf(made(read(name)))[1]! - high), name).toBeLessThan(0.02);
  });
  test('the gift box: ribbons cross, and the bow has two loops', () => {
    const recipe = made(read('giftBox')), size = (name: string): number[] => (group(recipe, name).parts as Json[])[0]!.size as number[], [level, over] = [size('ribbonV'), size('ribbonH')];
    expect(level[0]).toBeGreaterThan(0.25);
    expect(level[1]).toBe(0.03);
    expect(over[0]).toBe(0.03);
    expect(over[1]).toBeGreaterThan(0.2);
    expect(kinds(recipe).bow).toContain('lathe');
    expect(kinds(recipe).bow).not.toContain('tube');
  });
  test('the umbrella: a canopy whose rim is its hem, not a hoop that hangs below', () => {
    const recipe = made(read('umbrella')), all = kinds(recipe);
    expect(all.canopy).toEqual(expect.arrayContaining(['lathe', 'pen']));
    expect(all.rim).toEqual(['lathe']);
    expect((recipe.card as Json).stands).toEqual(['hand']);
    expect(sizeOf(recipe)[1]).toBeLessThan(1.1);
  });
  test('at most one light patch each', () => {
    for (const name of answers) expect(Object.values(kinds(made(read(name)))).flat().filter((k) => k === 'patch').length, name).toBeLessThanOrEqual(name === 'giftBox' ? 2 : 1); // and the fold in a loop
  });
});

describe('what is meant', () => {
  const bottle: Part = { name: 'bottle', shape: 'cylinder', width: 0.08, height: 0.2, color: 'blue' };
  test('a flat thing as wide as the bottle is a label round it; a small one stays on its front', () => {
    const label = (width: number): string[] => kinds(made(sketch(bottle, { name: 'label', color: 'cream', width, height: 0.06, depth: 0.01, side: 'front' }))).label!;
    expect(label(0.08)).toEqual(['lathe']);
    expect(label(0.04)).toEqual(['box']);
  });
  test('a hoop round something round lies flat, much wider it is a brim, and one on a stick faces the viewer', () => {
    const size = (width: number, side: 'top' | 'around'): number[] => sizeOf(made(sketch(bottle, { name: 'hoop', shape: 'ring', color: 'steel', width, height: width, depth: 0.02, side })));
    expect(size(0.3, 'around')[2]).toBeCloseTo(0.3, 1);
    expect(size(0.3, 'around')[1]).toBeCloseTo(0.2, 1);
    expect(size(0.3, 'top')[1]).toBeGreaterThan(0.45);
  });
  test('a plate in a pan lies there', () => expect(sizeOf(made(sketch({ name: 'pan', shape: 'cylinder', width: 0.3, height: 0.05 }, { name: 'egg', shape: 'disc', color: 'cream', width: 0.1, height: 0.1, depth: 0.02 })))[1]).toBeLessThan(0.08));
  test('the letter J stands on its bend, and hangs with its bend below', () => {
    const cane = made(sketch({ name: 'hook', shape: 'hook', width: 0.12, height: 0.3, depth: 0.03 }, { name: 'ball', shape: 'ball', color: 'red' }));
    expect(sizeOf(cane)[1]).toBeCloseTo(0.4, 1);
    expect(makeAsset(sketch({ name: 'bar', width: 0.3, height: 0.05, side: 'ground' }, { name: 'hook', shape: 'hook', color: 'steel', width: 0.1, height: 0.2, depth: 0.03, side: 'bottom' }), false).findings).toEqual([]);
  });
  test('what is inside something solid looks out of it, and a cup is filled until one sees what is in it', () => {
    const high = (shape: 'box' | 'cup', part: Part): number => sizeOf(made(sketch({ name: 'pot', shape, width: 0.2, height: 0.2, depth: 0.2 }, { color: 'leaf', side: 'inside', ...part })))[1]!;
    expect(high('box', { shape: 'ball' })).toBeCloseTo(0.294, 2);
    expect(high('cup', { shape: 'ball' })).toBeCloseTo(0.274, 2); // on earth
    expect(high('cup', { shape: 'cylinder', width: 0.02, height: 0.3 })).toBeCloseTo(0.326, 2); // a pencil stands on the floor
  });
  test('a small bow on a wreath sits on the wreath, not in its hole; a bell in an arch hangs from it', () => {
    const at = (shape: 'ring' | 'arch', part: Part): number[] => group(made(sketch({ name: 'frame', shape, width: 0.4, height: 0.4, depth: 0.04 }, { name: 'guest', color: 'red', width: 0.1, height: 0.08, depth: 0.04, ...part })), 'guest').at as number[];
    expect(at('ring', { shape: 'bow', side: 'front' })[1]).toBeGreaterThan(0.35);
    expect(at('ring', { shape: 'bow', side: 'front', up: -1 })[1]).toBeLessThan(0.05);
    expect(at('arch', { shape: 'dome', side: 'inside' })[1]).toBeGreaterThan(0.25);
    expect(group(made(sketch({ name: 'rim', shape: 'ring', width: 0.4, height: 0.4, depth: 0.04 }, { name: 'hub', shape: 'ball', color: 'red', side: 'inside' }, { name: 'spoke', color: 'steel', width: 0.37, height: 0.02, depth: 0.02, side: 'inside' })), 'hub').at).toEqual([0, 0.2, 0]); // its spokes hold it
  });
  test('an umbrella may begin with its cloth: it does not stand on it', () => {
    const { recipe, findings } = makeAsset({ ...sketch({ name: 'cloth', shape: 'canopy', color: 'coral', width: 0.9, height: 0.25, depth: 0.9 }, { name: 'pole', shape: 'cylinder', width: 0.03, height: 0.8, depth: 0.03, side: 'bottom' }), held_by: 'pole' }, false);
    expect(findings).toEqual([]);
    expect((recipe.card as Json).stands).toEqual(['hand']);
    expect(sizeOf(recipe)[1]).toBeCloseTo(1.04, 1);
  });
  test('two ears, left and right, touch the head', () => {
    const recipe = made(sketch({ name: 'head', shape: 'ball', width: 0.2, height: 0.2, depth: 0.2 }, { name: 'ear', shape: 'ball', color: 'cork', width: 0.07, height: 0.07, depth: 0.05, right: 0.8, copies: 'pair' }));
    expect(group(recipe, 'ear').mirror).toBe(true);
    expect((group(recipe, 'ear').at as number[])[0]).toBeGreaterThan(0.05);
  });
});

describe('what the model is told', () => {
  test('the guide is short and names every shape and side', () => {
    expect(GUIDE.split(/\s+/).length).toBeLessThan(600);
    for (const word of [...SHAPES, ...SIDES, 'taper', 'tilt', 'copies', 'held_by', 'walnut']) expect(GUIDE, word).toMatch(new RegExp(`\\b${word}\\b`));
  });
  test('its two examples have no faults', () => {
    const examples = [...GUIDE.matchAll(/^Example, .*:\n([^]*?\]\})/gm)].map(([, json]) => JSON.parse(json!) as Json);
    expect(examples).toHaveLength(2);
    for (const example of examples) expect(makeAsset(example, false).findings).toEqual([]);
  });
  test('the schema asks for all that is needed', () => {
    const { required, properties } = jsonSchema() as { required: string[]; properties: { parts: { items: { required: string[]; properties: Record<string, { enum?: string[] }> } } } };
    expect(required).toEqual(['what', 'when', 'words', 'held_by', 'parts']);
    expect(properties.parts.items.required).toEqual(['name', 'shape', 'color', 'width', 'height', 'depth', 'side', 'of']);
    expect(properties.parts.items.properties.shape!.enum).toEqual([...SHAPES]);
  });
});

describe('sketches with mistakes', () => {
  test('are answered in their own words', () => {
    expect(mistakes(sketch({ name: 'lamp foot' }, { of: 'lampfoots' }))).toMatch(/^parts\[1\]\.of: there is no earlier part "lampfoots".*set parts\[1\]\.of to "lamp foot"/);
    expect(mistakes(sketch({}, { name: 'a', of: 'b' }, { name: 'b', of: 'p0' }))).toMatch(/parts\[1\]\.of: "b" comes after it.*move the part "b" before parts\[1\]/);
    expect(mistakes(sketch({}, { name: 'a', of: 'a' }))).toMatch(/it cannot sit on itself -> set parts\[1\]\.of to "p0"/);
    expect(mistakes({ ...sketch({ name: 'pole' }), held_by: 'hand' })).toMatch(/held_by: there is no part "hand"/);
    expect(mistakes(sketch({ shape: 'band' }))).toMatch(/the first part stands on the ground, and a band cannot/);
    expect(mistakes(sketch({ shape: 'sphere' as 'ball' }))).toMatch(/parts\[0\]\.shape: there is no choice "sphere".*"ball"/);
    expect(mistakes(sketch({ width: -1 }))).toMatch(/parts\[0\]\.width: -1 is too little/);
    expect(mistakes(sketch({ colour: 'red' } as Part))).toMatch(/parts\[0\]\.colour/);
    expect(mistakes(sketch(...Array.from({ length: 15 }, () => ({}))))).toMatch(/parts: has 15 values, but takes at most 14/);
    expect(makeAsset(sketch(...Array.from({ length: 5 }, () => ({ height: 2.5 }))), false).findings[0]).toMatchObject({ level: 'error', problem: 'it is 1247.6 cm long; Dev is 180 cm tall', try: 'use metres: 0.13 is 13 cm' });
    for (const input of [null, [], 'a lamp', 7, {}]) expect(mistakes(input)).not.toBe('');
  });
  test('names may be odd, long, the same or words of the program', () => {
    for (const name of ['constructor', '__proto__', 'and', 'true', '123', 'übergroß', '—', 'x'.repeat(40), 'lower_arm', 'Lower Arm!']) expect(makeAsset(sketch({ name }, { name, of: name, color: 'red' }), false).findings, name).toEqual([]);
  });
});

test('the command writes recipes, says what to correct, and never writes over the sketch', async () => {
  const run = (...args: string[]): Promise<{ text: string; code: number }> => new Promise((done) => { execFile('node', ['tools/cli.ts', 'asset', 'sketch', ...args], (e, out, more) => done({ text: out + more, code: e ? Number(e.code) : 0 })); });
  const folder = mkdtempSync(join(tmpdir(), 'sketch-')), wrong = join(folder, 'wrong.json'), cone = 'tests/sketches/trafficCone.sketch.json';
  writeFileSync(wrong, JSON.stringify(sketch({}, { of: 'nothing' })));
  try {
    const [good, bad, over, guide, schema] = await Promise.all([run(cone, '-o', join(folder, 'cone.json')), run(cone, wrong, '-o', join(folder, 'two'), '--json'), run(wrong, '-o', wrong), run('--guide'), run('--schema')]);
    expect(good).toEqual({ code: 0, text: `${join(folder, 'cone.json')}\n` });
    expect(JSON.parse(readFileSync(join(folder, 'cone.json'), 'utf8'))).toEqual(makeAsset(read('trafficCone')).recipe);
    expect(bad.code).toBe(1);
    expect(JSON.parse(bad.text)).toMatchObject([{ ok: true, mistakes: [], findings: [] }, { ok: false, mistakes: [{ what: 'parts[1].of' }] }]);
    expect([existsSync(join(folder, 'two/trafficCone.json')), existsSync(join(folder, 'two/wrong.json'))]).toEqual([true, false]);
    expect(over.text).toMatch(/would be written over/);
    expect(guide.text.trim()).toBe(GUIDE.trim());
    expect(JSON.parse(schema.text)).toEqual(jsonSchema());
  } finally { rmSync(folder, { recursive: true }); }
});
