import type * as THREE from 'three';
import { expect, test } from 'vitest';
import { thingOf } from '../src/check/solid.ts';
import type { JointName, Pose } from '../src/engine/types.ts';
import { SHEETS, depth, hangingOn, person, posesOf, show } from './people.ts';

/** Legs lifted together, apart, and one at a time: more than the poses ask for. */
const LEGS: [string, Pose][] = [30, 60, 90, 110].flatMap((up) => ([[up, up, 0], [up, up, 22], [up, 0, 0], [0, up, 10]] as const).map(([l, r, out]): [string, Pose] =>
  [`legs at ${l} and ${r}, ${out} apart`, { joints: { hipL: [-l, 0, out], kneeL: [l * 0.9, 0, 0], hipR: [-r, 0, -out], kneeR: [r * 0.9, 0, 0] } }]));
/** The head turned, bowed and tilted. */
const HEADS: [string, Pose][] = ([[0, 60, 0], [0, -60, 0], [35, 0, 0], [30, 40, 0], [30, -40, 0], [-25, 0, 0], [0, 0, 25], [0, 0, -25]] as const).map((head): [string, Pose] => [`head at ${head.join()}`, { joints: { head: [...head] } }]);

const hangs = SHEETS.filter((s) => s.top.skirt || s.hair.fall);
test.each(hangs.flatMap((s) => [[s.id, 'poses'], [s.id, 'legs and heads']] as const))('long hair and cloth of %s stay outside the body: %s', (id, which) => {
  const who = person(id), { joints, root } = who, parts = (...names: JointName[]) => names.map((n) => joints[n]);
  for (const [name, pose] of which === 'poses' ? posesOf(id) : [...LEGS, ...HEADS]) {
    show(who, pose, 20);
    const all = hangingOn(who), hung: THREE.Object3D[] = all.map((h) => h.of);
    expect(all.length).toBeGreaterThan(0);
    const legs = thingOf('legs', parts('hipL', 'hipR'), { skip: new Set(hung) });
    const trunk = thingOf('trunk', [root], { skip: new Set([...hung, ...parts('head', 'hipL', 'hipR', 'shoulderL', 'shoulderR')]) });
    for (const { kind, points } of all) {
      const solid = kind === 'cloth' ? legs : trunk; // the hem of the trunk lies over the cloth
      expect(Math.max(...points.map((p) => depth(solid, p))), `${name}: ${kind} in the ${solid.name}`).toBeLessThan(0.006);
    }
  }
});

test('a panel of cloth keeps its width from the side when somebody stands, and its slit stays at the side', () => {
  for (const { id } of SHEETS.filter((s) => s.top.skirt)) {
    const who = person(id);
    show(who, posesOf(id).find(([name]) => name === 'stand')![1], 20);
    const panels = hangingOn(who).filter((h) => h.kind === 'cloth');
    expect(panels).toHaveLength(2);
    for (const { points } of panels) {
      // Its lower third, from the slit to the middle: seen from the side it must not shrink to a line.
      const low = Math.min(...points.map((p) => p.y)), z = points.filter((p) => p.y < low + 0.10).map((p) => p.z);
      expect(Math.max(...z) - Math.min(...z)).toBeGreaterThan(0.06);
    }
  }
});
