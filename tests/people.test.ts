import { expect, test } from 'vitest';
import { registry } from '../src/engine/registry.ts';
import { PEOPLE, SHEETS } from './people.ts';
import { checkPeople } from './peopling.ts';

test('every sheet is a mascot of the same name', () => {
  expect(PEOPLE.length).toBeGreaterThan(1);
  for (const id of PEOPLE) expect([...registry.characters.keys()]).toContain(id);
});

test('no two people share a head, a face or their clothes', () => {
  const parts: Record<string, (s: (typeof SHEETS)[number]) => unknown> = {
    skull: (s) => s.head.skull, nose: (s) => s.head.nose, eyes: (s) => s.face.eye, brows: (s) => s.face.brow, mouth: (s) => [s.face.mouth, s.face.mouthWide, s.face.lips, s.faces],
    hair: (s) => s.hair.cap, trunk: (s) => s.top.trunk, cloth: (s) => s.top.tone, trousers: (s) => s.trousers, shoes: (s) => s.shoes, stance: (s) => s.poses?.stand,
  };
  for (const [name, of] of Object.entries(parts)) expect(new Set(SHEETS.map((s) => JSON.stringify(of(s)) ?? 'the shared one')).size, name).toBe(SHEETS.length);
});

checkPeople(0, 3);
