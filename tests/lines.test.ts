import { expect, test } from 'vitest';
import { closeUpScale } from '../src/engine/renderer.ts';

test('lines are full width on a full figure and grow more slowly than the figure in a close-up', () => {
  expect(closeUpScale(1.95)).toBe(1);
  expect(closeUpScale(4)).toBe(1);
  expect(closeUpScale(0.75)).toBeGreaterThan(0.7);
  expect(closeUpScale(0.75)).toBeLessThan(0.75);
});
