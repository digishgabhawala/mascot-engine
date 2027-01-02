import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { checkScene, type Check, type Finding } from '../src/check/index.ts';
import { checkWays } from '../src/check/ways.ts';
import { SHEETS } from './people.ts';

export const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));
const text = (found: Finding[]): string => found.map((f) => `${f.level} ${f.check}: ${f.problem} -> ${f.try}`).join('\n');

const errors = (scene: unknown): string => text(checkScene(scene).filter((f) => f.level === 'error'));

/** The owner has approved these scenes, so an error is a fault of the check. */
export function checkApproved(kind: 'lib' | 'loop', part = 0, parts = 1): void {
  const files = readdirSync('scenes').filter((f) => f.startsWith(`${kind}-`)).filter((_, i) => i % parts === part);
  test.each(files)('%s has no errors', (file) => expect(errors(read(`scenes/${file}`))).toBe(''));
}

/** The approved scenes also hold for everybody who shares his skeleton; those that move for the shortest and the tallest. */
export function checkEverybody(part: number, parts: number): void {
  const others = SHEETS.filter(({ id }) => id !== 'dev'), byHeight = others.toSorted((a, b) => (a.height ?? 1) - (b.height ?? 1)), all = { 'lib-': others, 'loop-': [byHeight[0]!, byHeight.at(-1)!] };
  const pairs = Object.entries(all).flatMap(([kind, who]) => readdirSync('scenes').filter((f) => f.startsWith(kind)).flatMap((file) => who.map(({ id }) => [file, id] as const)));
  test.each(pairs.filter((_, i) => i % parts === part))('%s has no errors with %s', (file, mascot) => expect(errors({ ...read(`scenes/${file}`) as object, mascot })).toBe(''));
}

/** Every way, pose and angle on the card of each asset gives a scene without errors. */
export function checkWaysOf(part: number, parts: number): void {
  test.each(readdirSync('assets').filter((f) => f.endsWith('.json')).filter((_, i) => i % parts === part))('the ways of %s have no errors', (file) => expect(checkWays(file.slice(0, -5), read(`assets/${file}`)).map((f) => `${f.what}: ${f.problem} -> ${f.try}`)).toEqual([]));
}

interface Broken { from: string; check: Check; wrong: string; level?: Finding['level'] }
/** Every scene in tests/broken is a good one with a fault, told in index.json. The check must name that kind of fault. */
export function checkBroken(...kinds: Check[]): void {
  const list = Object.entries(read('tests/broken/index.json') as Record<string, Broken>).filter(([, b]) => kinds.includes(b.check));
  for (const [name, { check, wrong, level = 'error' }] of list) test(`${name}: ${wrong}`, () => {
    const found = checkScene(read(`tests/broken/${name}.json`)), hit = found.find((f) => f.check === check && f.level === level);
    expect(hit, text(found)).toBeDefined();
    if (check !== 'file') expect(hit!.amount ?? 1).toBeGreaterThan(0);
    expect(hit!.try).toMatch(/^(set|remove|rename|move|turn|use|add|give|correct) /);
  });
}
