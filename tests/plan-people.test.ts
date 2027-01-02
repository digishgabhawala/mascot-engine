import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { findText } from '../src/plan/find.ts';
import { readPlan } from '../src/plan/read.ts';
import { makeScene } from '../src/plan/scene.ts';
import { jsonSchema } from '../src/plan/words.ts';
import { PEOPLE } from './people.ts';

const others = PEOPLE.filter((id) => id !== 'dev'), plans = readdirSync('scenes/plans').sort();

test('who is in it is said by name, and it is Dev if nobody is', () => {
  expect(makeScene({ does: { pose: 'thinks' } }).scene!.mascot).toBe('dev');
  for (const who of PEOPLE) expect(makeScene({ who, does: { pose: 'thinks' } }).scene!.mascot).toBe(who);
});
test('the words for a plan, its form and its guide name everybody', () => {
  const guide = readFileSync('docs/PLANS.md', 'utf8'), form = JSON.stringify(jsonSchema(['mug']));
  for (const who of PEOPLE) { expect(findText('coffee')).toMatch(new RegExp(`"${who}" \\(\\w.{12,}?\\)`)); expect(form).toContain(`"${who}"`); expect(guide).toMatch(new RegExp(`\`${who}\` \\(`)); }
  expect(findText('coffee')).not.toContain('placeholder');
});
test.each([
  [{ who: 'roa', does: { pose: 'thinks' } }, /^who: there is no who "roa".* -> set who to "rao"$/],
  [{ who: 3, does: { pose: 'thinks' } }, /^who: must be one word -> set who to "dev"$/],
  [{ mascot: 'rao', does: { pose: 'thinks' } }, /^mascot: there is no field "mascot".* -> rename mascot to "who"$/],
] as const)('%j says what to change', (plan, says) => {
  expect(readPlan(plan).mistakes.map((m) => `${m.what}: ${m.problem} -> ${m.try}`).join('\n')).toMatch(says);
});
// One after another, so that each of them comes to every kind of plan.
test.each(plans.map((file, i) => [file, others[i % others.length]!] as const))('%s can be drawn with %s', (file, who) => {
  expect(makeScene({ ...JSON.parse(readFileSync(`scenes/plans/${file}`, 'utf8')) as object, who }).mistakes).toEqual([]);
});
