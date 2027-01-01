import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { checkAsset } from '../src/check/asset.ts';
import type { Json } from './recipes.ts';

// The approved assets, broken at random but always in the same way: each must end with a list of findings, soon.
const ROUNDS = 320, PATIENCE = 150;

/** Numbers from 0 to 1 that look random: the same row for the same start. */
const dice = (seed: number) => (): number => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const good = readdirSync('assets').filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), readFileSync(`assets/${f}`, 'utf8')] as const);
/** What people, models and enemies write in the wrong place. */
const ODD: readonly unknown[] = [null, true, '', 'left', '20cm', '(', '1/0', '0/0', 'sqrt(-1)', 'constructor', '__proto__', '#ff0000', 'a'.repeat(3000), -1, 0, 0.5, 7, 64, 1e9, 1e-9, -1e308, [], {}, [[]], [null], [0, 0], [0, 0, 0], { i: 64, j: 64 }, { x: { y: {} } }];

/** Breaks one thing of a recipe and says what. */
function spoil(recipe: Json, roll: () => number): string {
  const places: [owner: Json, key: string, path: string][] = [];
  (function walk(v: unknown, path: string): void { if (v && typeof v === 'object') for (const key of Object.keys(v)) { places.push([v as Json, key, `${path}.${key}`]); walk((v as Json)[key], `${path}.${key}`); } })(recipe, '');
  const pick = <T>(of: readonly T[]): T => of[Math.floor(roll() * of.length)]!, [owner, key, path] = pick(places), old = owner[key], list = Array.isArray(owner);
  const ways: Record<string, () => void> = {
    remove: () => { if (list) owner.splice(Number(key), 1); else delete owner[key]; },
    rename: () => { if (list) owner.reverse(); else { delete owner[key]; owner[key.slice(0, -1) || 'x'] = old; } },
    swap: () => { const [other, k] = pick(places); owner[key] = structuredClone(other[k]); },
    odd: () => { owner[key] = pick(ODD); },
    change: () => { owner[key] = typeof old === 'number' ? old * pick([-1, 0, 0.1, 3, 10, 1000]) : typeof old === 'string' ? pick([old.slice(1), `${old}x`, `${old} + 1`, `(${old}) * 40`, `-(${old})`]) : Array.isArray(old) ? [...old, ...old] : { ...old as Json, extra: 1 }; },
    many: () => { owner[key] = Array.from({ length: pick([3, 70, 190]) }, () => structuredClone(old)); },
    nest: () => { let v = old; for (let i = 0; i < 50; i++) v = list ? [v] : { [key]: v }; owner[key] = v; },
  };
  const way = pick(Object.keys(ways));
  ways[way]!();
  return `${way} ${path}`;
}

/** Words of the machine, not of the guide. */
const INSIDE = /undefined|NaN(?!")|\[object|Cannot |is not a function|not iterable|call stack|Invalid |expected |received|ZodError/;

test('recipes broken at random end with a plain message or a build', { timeout: 20_000 }, () => {
  for (let round = 0; round < ROUNDS; round++) {
    const roll = dice(round), [id, text] = good[round % good.length]!, recipe = JSON.parse(text) as Json, done = Array.from({ length: 1 + Math.floor(roll() * 2) }, () => spoil(recipe, roll)).join(', '), start = performance.now();
    let said: string[];
    try { said = checkAsset(id, recipe, PATIENCE).map((f) => `${f.what}: ${f.problem} -> ${f.try}`); } catch (e) { throw new Error(`round ${round}, ${id}, ${done}: ${(e as Error).stack}`); }
    expect(performance.now() - start, `round ${round}, ${id}, ${done}`).toBeLessThan(2000);
    for (const line of said) expect(line, `round ${round}, ${id}, ${done}`).not.toMatch(INSIDE);
  }
});
