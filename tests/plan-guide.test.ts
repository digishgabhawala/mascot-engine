import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { makeScene } from '../src/plan/scene.ts';

const guide = readFileSync('docs/PLANS.md', 'utf8'), examples = [...guide.matchAll(/```json\n([^]*?)```/g)].map((m) => m[1]!);

test('the guide is short', () => { expect(guide.split(/\s+/).filter(Boolean).length).toBeLessThan(500); });
test('it has four examples', () => { expect(examples).toHaveLength(4); });
test.each(examples)('an example can be drawn: %s', (text) => {
  const { scene, mistakes } = makeScene(JSON.parse(text));
  expect(mistakes).toEqual([]);
  expect(scene).toBeDefined();
});
