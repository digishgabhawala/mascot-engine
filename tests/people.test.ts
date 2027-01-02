import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { checkScene } from '../src/check/index.ts';
import { registry } from '../src/engine/registry.ts';
import { createRig } from '../src/engine/rig.ts';
import { JOINT_NAMES } from '../src/engine/types.ts';
import { FACES } from '../src/characters/people/faces.ts';
import { POSES } from '../src/characters/people/poses.ts';
import { PLAN } from '../src/characters/people/size.ts';
import { fingerprint } from './made.ts';
import { PEOPLE, SHEETS, person, posesOf, show } from './people.ts';

const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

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

describe.each(PEOPLE)('%s', (id) => {
  const def = registry.characters.get(id)!;

  test('has the shared skeleton, poses and faces', () => {
    const who = def.create(), rig = createRig(PLAN);
    for (const name of JOINT_NAMES) expect(who.joints[name].position.toArray(), name).toEqual(rig.joints[name].position.toArray());
    expect(Object.keys(def.poses ?? {})).toEqual(Object.keys(POSES));
    expect(Object.keys(def.faces ?? {})).toEqual(Object.keys(FACES));
  });

  test('stands soundly on both feet, and so in every pose of their own', () => {
    const own = Object.keys(SHEETS.find((s) => s.id === id)!.poses ?? {});
    for (const pose of new Set(['stand', ...own])) expect(checkScene({ mascot: id, pose, face: 'smile' }), pose).toEqual([]);
  });

  test('looks the same in a pose, whatever came before it', () => {
    const who = person(id), poses = posesOf(id), look = ([, pose]: (typeof poses)[number], i: number) => { show(who, pose, ANGLES[i % 8]); return fingerprint(who.root); };
    const first = poses.map(look), again = [...poses.keys()].reverse().map((i) => look(poses[i]!, i)).reverse();
    poses.forEach(([name], i) => expect(again[i] === first[i], name).toBe(true));
  });

  test('has sound shapes with every face from every side', () => {
    const who = person(id), faces = Object.entries(def.faces ?? {}), box = new THREE.Box3(), seen = new Set<string>();
    faces.forEach(([name, face], i) => {
      who.setFace(face);
      for (const angle of [0, ANGLES[i % 8]!]) {
        show(who, POSES.stand!, angle);
        // A place that is not a number makes the box empty or endless.
        who.root.traverseVisible((n) => { const at = (n as THREE.Mesh).geometry?.getAttribute('position'); if (at) expect(Array.prototype.every.call(at.array, Number.isFinite), `${name} at ${angle}`).toBe(true); });
        if (angle === 0) seen.add(fingerprint(who.root));
      }
      const size = box.setFromObject(who.root).getSize(new THREE.Vector3());
      expect(size.y, name).toBeGreaterThan(1.6);
      expect(size.y, name).toBeLessThan(1.95);
    });
    expect(seen.size).toBe(faces.length);
  });
});
