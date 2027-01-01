import * as THREE from 'three';
import { defineProp, wrap, z } from '../engine/kit.ts';
import { Chance, roundedBox } from '../shapes/index.ts';
import { SMALL, solidOf, type Tone } from '../assets/looks.ts';

/** Paper falling around whoever stands at its origin. In a moving scene it keeps falling: what leaves at the bottom comes in again at the top. */
export default defineProp({
  id: 'confetti',
  options: z.strictObject({
    count: z.number().int().min(4).max(120).default(54),
    /** Width and height of the air it falls through, in metres. */
    width: z.number().min(0.8).max(5).default(2.6),
    height: z.number().min(1).max(4).default(2.7),
  }),
  create({ count, width, height }, seed) {
    const root = new THREE.Group(), chance = new Chance(seed, 'confetti'), tones: Tone[] = ['coral', 'yellow', 'blue', 'cream', 'terracotta', 'steel'];
    const looks = tones.map((t, i) => solidOf(t, `paper ${i}`, { outline: SMALL * 0.75, inside: 0.1 })), shape = roundedBox(0.046, 0.026, 0.004, 0.002);
    const pieces = Array.from({ length: count }, (_, i) => {
      const mesh = new THREE.Mesh(shape, looks[i % looks.length]);
      // None falls in front of his face or through him.
      let x = 0, z = 0;
      do { x = chance.between(-width / 2, width / 2); z = chance.between(-0.55, 0.45); } while (Math.abs(x) < 0.30);
      root.add(mesh);
      return { mesh, x, z, late: chance.next(), pace: chance.pick([3.4, 4, 4.6]), sway: chance.between(0.03, 0.08), phase: chance.next(), turns: [chance.whole(1, 3), chance.whole(1, 2)] as const, tilt: chance.between(0, 6.28) };
    });
    const fall = (rounds: (seconds: number) => number) => {
      for (const { mesh, x, z, late, pace, sway, phase, turns, tilt } of pieces) {
        const gone = wrap(rounds(pace) + late, 1), a = 2 * Math.PI * (rounds(pace / 2) + phase);
        mesh.position.set(x + sway * Math.sin(a), 0.02 + height * (1 - gone), z);
        mesh.rotation.set(tilt + a * turns[0] * 0.5 * 2, tilt * 2 + a * turns[1], 0.5 * Math.sin(a));
        // It comes and goes above the picture and at the floor, never in one jump.
        mesh.scale.setScalar(Math.max(0.001, Math.min(1, gone / 0.04, (1 - gone) / 0.02)));
      }
    };
    fall(() => 0);
    return { root, live: (clock) => fall((seconds) => clock.rounds(seconds)) };
  },
});
