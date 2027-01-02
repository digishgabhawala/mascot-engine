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

/** What must hold for everybody made from a sheet. The test files that use this run side by side. */
export function checkPeople(part: number, parts: number): void {
  describe.each(PEOPLE.filter((_, i) => i % parts === part))('%s', (id) => {
    const def = registry.characters.get(id)!, sheet = SHEETS.find((s) => s.id === id)!, height = sheet.height ?? 1;

    test('has the shared skeleton, poses and faces', () => {
      const who = def.create(), rig = createRig(PLAN);
      for (const name of JOINT_NAMES) expect(who.joints[name].position.toArray(), name).toEqual(rig.joints[name].position.toArray());
      expect(Object.keys(def.poses ?? {})).toEqual(Object.keys(POSES));
      expect(Object.keys(def.faces ?? {})).toEqual(Object.keys(FACES));
    });

    test('stands soundly on both feet, and so in every pose of their own', () => {
      const own = Object.keys(sheet.poses ?? {});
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
        const tall = box.setFromObject(who.root).getSize(new THREE.Vector3()).y / height;
        expect(tall, name).toBeGreaterThan(1.6);
        expect(tall, name).toBeLessThan(1.95);
      });
      expect(seen.size).toBe(faces.length);
    });
  });
}
