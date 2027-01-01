import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { RecipeError } from '../src/assets/recipe.ts';
import { checkAsset } from '../src/check/asset.ts';
import { makeAsset } from '../src/sketch/make.ts';
import { SHAPES, SIDES, type SketchPart } from '../src/sketch/words.ts';
import type { Json } from './recipes.ts';

// Many sketches, without a look for ways to use them. What a model may write has no end, so no mix of shapes and sides may fall apart.

type Part = Partial<SketchPart>;
const sketch = (...parts: Part[]): Json => ({ what: 'A thing.', when: 'a test', words: ['thing'], held_by: '', parts: parts.map((p, i) => ({ name: `p${i}`, shape: 'box', color: 'oak', width: 0.1, height: 0.1, depth: 0.1, side: i ? 'top' : 'ground', of: i ? `p${i - 1}` : '', ...p })) });

describe('every shape on every side of every other touches it', () => {
  // Left is right, mirrored.
  test.each(SHAPES)('on a %s', (below) => {
    const host: Part = { shape: below, color: 'cream', width: 0.2, height: 0.24, depth: 0.2 }, on: Part[] = below === 'band' ? [{ shape: 'cylinder', width: 0.19, height: 0.3, depth: 0.19 }, { ...host, height: 0.1, side: 'around' }] : below === 'bow' ? [{}, host] : [host], faults: string[] = [];
    for (const shape of SHAPES) for (const side of SIDES.filter((s) => s !== 'ground' && s !== 'left')) {
      const { findings } = makeAsset(sketch(...on, { shape, color: 'red', width: 0.1, height: 0.08, depth: 0.04, side, tilt: 10 }), false);
      for (const f of findings) if (f.level === 'error') faults.push(`${shape} ${side} of ${below}: ${f.problem}`);
    }
    expect(faults).toEqual([]);
  });
});

describe('the thinnest, the smallest and the longest', () => {
  test.each(SHAPES)('a %s', (shape) => {
    const sizes = [0, 0.03, 1], faults: string[] = [];
    for (const width of sizes) for (const height of sizes) for (const depth of sizes) for (const f of makeAsset(sketch({ shape: 'cylinder', width: 0.3, depth: 0.3 }, { shape, color: 'red', width, height, depth, side: shape === 'band' ? 'around' : 'top' }), false).findings) if (f.level === 'error') faults.push(`${width} x ${height} x ${depth}: ${f.problem}`);
    expect(faults).toEqual([]);
  });
  test('what is too large to be drawn says so', () => {
    const say = (input: Json): object => { try { return makeAsset(input, false).findings[0]!; } catch (e) { return (e as RecipeError).mistakes[0]!; } }, plain = { problem: 'the whole is too large to be drawn', try: 'use metres: 0.13 is 13 cm' };
    expect(say(sketch({}, { shape: 'bow', width: 3, height: 3, depth: 3 }))).toMatchObject(plain);
    // A wardrobe is not too large, and a door that hangs beside it is still found.
    const { recipe, findings } = makeAsset(sketch({ name: 'wardrobe', width: 1.2, height: 1.9, depth: 0.55 }, { name: 'door', of: 'wardrobe', color: 'birch', width: 0.55, height: 1.75, depth: 0.03, side: 'front', right: 0.9, copies: 'pair' }), false);
    expect(findings).toEqual([]);
    const wrong = structuredClone(recipe), [body] = wrong.parts as Json[], door = (body!.parts as Json[]).find((p) => p.name === 'door')!;
    door.at = [0.3, 0.95, 0.34];
    const problems = checkAsset('sketch', wrong).filter((f) => f.level === 'error').map((f) => f.problem);
    expect(problems).toContainEqual(expect.stringMatching(/^hangs \d/));
  });
});

describe('answers spoiled at random', () => {
  const answers = readdirSync('tests/sketches').map((f) => readFileSync(`tests/sketches/${f}`, 'utf8')), odd = [null, '', 0, -1, 1e9, 3, 0.001, [], {}, 'ball', 'band', 'top', 'around', 'inside', 'pair', 'constructor', 90, -170];
  test.each([1, 2, 3, 4])('end soon: a list of mistakes, or a recipe that can be read (%i)', (seed) => {
    let roll = seed * 7919;
    const dice = (n: number): number => { roll = (Math.imul(roll, 1103515245) + 12345) >>> 0; return (roll >>> 8) % n; };
    let made = 0;
    for (let i = 0; i < 50; i++) {
      const input = JSON.parse(answers[dice(answers.length)]!) as Json, parts = input.parts as Json[], start = performance.now();
      for (let k = 0; k <= dice(3); k++) {
        const part = parts[dice(parts.length)]!, keys = [...Object.keys(part), 'right', 'up', 'tilt', 'taper', 'copies'], key = keys[dice(keys.length)]!;
        if (dice(8)) part[key] = dice(3) ? parts[dice(parts.length)]![key] : odd[dice(odd.length)]; else delete part[key];
      }
      if (!dice(10)) parts.splice(dice(parts.length), 1);
      let recipe: Json | undefined;
      try { ({ recipe } = makeAsset(input, false)); made++; } catch (e) { expect(e, JSON.stringify(input)).toBeInstanceOf(RecipeError); }
      if (recipe) expect(() => checkAsset('sketch', recipe)).not.toThrow();
      expect(performance.now() - start, JSON.stringify(input)).toBeLessThan(8000);
    }
    expect(made).toBeGreaterThan(5); // else this tests nothing but the schema
  });
});
