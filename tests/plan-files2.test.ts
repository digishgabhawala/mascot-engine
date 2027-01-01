import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { makeScene } from '../src/plan/scene.ts';

// Every saved plan gives a scene without a fault.
const files = readdirSync('scenes/plans').filter((f) => f.startsWith('like')).sort();

test.each(files)('%s', (file) => {
  const { scene, mistakes } = makeScene(JSON.parse(readFileSync(`scenes/plans/${file}`, 'utf8')));
  expect(mistakes).toEqual([]);
  expect(scene).toBeDefined();
});
