import { describe, expect, test } from 'vitest';
import { makeScene } from '../src/plan/scene.ts';
import type { Plan } from '../src/plan/words.ts';

describe('a plan that cannot work says in words why', () => {
  const says = (plan: Plan): string => { const { scene, mistakes } = makeScene(plan); expect(scene).toBeUndefined(); return mistakes.map((m) => `${m.what}: ${m.problem} -> ${m.try}`).join('\n'); };
  test('no room on a top', () => {
    expect(says({ does: { pose: 'thinks' }, things: [{ asset: 'paperStack', on: 'desk' }, { asset: 'parcel', on: 'paperStack' }] })).toMatch(/things\[1\]: a parcel is too large to stand on a paper stack -> .*on.*desk/);
  });
  test('a spot that is taken', () => {
    expect(says({ does: { asset: 'laptop', way: 'typed on' }, things: [{ asset: 'paperStack', on: 'laptop' }] })).toMatch(/things\[0\]: nothing can stand on a laptop/);
  });
});
