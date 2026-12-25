import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { registry } from '../src/engine/registry.ts';
import { checkScene } from '../src/check/index.ts';
import { menu } from '../src/menu.ts';

const text = menu();

test('the saved menu is up to date: node tools/cli.ts menu -o docs/SCENE-MENU.md', () => {
  expect(readFileSync('docs/SCENE-MENU.md', 'utf8')).toBe(text);
});

test('it is short, and names every pose, prop, place, move and face', () => {
  expect(text.split(/\s+/).length).toBeLessThanOrEqual(2500);
  const dev = registry.characters.get('dev')!, names = [...Object.keys(dev.poses ?? {}), ...registry.poses.keys(), ...Object.keys(dev.faces ?? {}), ...registry.faces.keys(), ...registry.props.keys(), ...registry.moves.keys(), ...registry.backdrops.keys()];
  for (const name of names.filter((n) => !n.startsWith('dev-') && n !== 'room')) expect(text, name).toMatch(new RegExp(`(\\*\\*|\\s)${name}(\\*\\*|,|\\n)`));
  // A pose without a comment in the source would be a bare name.
  for (const name of Object.keys(dev.poses ?? {})) expect(text, name).toMatch(new RegExp(`\\*\\*${name}\\*\\*( \\([^)]*\\))?: \\S`));
});

test('its five examples are complete scenes without a fault in the file', () => {
  const examples = [...text.matchAll(/```json\n([^]*?)```/g)].map(([, json]) => JSON.parse(json!) as object);
  expect(examples).toHaveLength(5);
  for (const scene of examples) expect(checkScene(scene).filter((f) => f.level === 'error')).toEqual([]);
});
