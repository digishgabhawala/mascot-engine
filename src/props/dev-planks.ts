import * as THREE from 'three';
import { defineProp, surface } from '../engine/kit.ts';
import { inkLine, roundedBox } from '../shapes/index.ts';

/** The same "random" number every time for the same plank. */
const chance = (n: number): number => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const PLANKS = 23, DEEP = 0.165, GAP = 0.014, THICK = 0.045;

/** A footbridge of loose planks, lying across his way. The tops are at y = 0; its middle is at the origin. */
export default defineProp({
  id: 'dev-planks',
  create() {
    const root = new THREE.Group();
    const wood = surface({ color: '#a47c53', shade: '#6d533c', region: 'planks', edge: 'medium', fold: 'medium', shadowAt: 0.3 });
    const worn = surface({ ...wood.options, color: '#94714d' });
    for (let i = 0; i < PLANKS; i++) {
      const plank = new THREE.Group(), long = 1.16 + 0.10 * chance(i), deep = DEEP - 0.012 * chance(i + 40), own = i % 3 === 1 ? worn : wood;
      plank.add(new THREE.Mesh(roundedBox(long, THICK, deep, 0.006), own));
      // Grain: a few pen strokes along each plank, and a nail near each end.
      const top = THICK / 2;
      const stroke = (points: readonly (readonly [number, number])[], width: number, taper: [number, number]) => plank.add(inkLine(
        points.map(([x, z]) => ({ at: new THREE.Vector3(x, top, z), normal: new THREE.Vector3(0, 1, 0) })), { host: own, width, taper }));
      for (let k = 0; k < 4; k++) {
        const n = i * 7 + k, z = (-0.34 + 0.23 * k + 0.06 * (chance(n) - 0.5)) * deep, x = (chance(n + 90) - 0.5) * long * 0.62, half = 0.07 + 0.13 * chance(n + 50);
        stroke([[x - half, z], [x - half * 0.3, z + 0.003], [x + half * 0.4, z - 0.003], [x + half, z + 0.001]], 0.0036, [0.45, 0.45]);
      }
      for (const m of [-1, 1]) stroke([[m * (long / 2 - 0.055), -0.004], [m * (long / 2 - 0.055), 0.004]], 0.010, [0, 0]);
      plank.position.set(0.05 * (chance(i + 20) - 0.5), -THICK / 2 - 0.006 * chance(i + 60), (i - (PLANKS - 1) / 2) * (DEEP + GAP));
      plank.rotation.set(0, (chance(i + 70) - 0.5) * 0.045, (chance(i + 80) - 0.5) * 0.012);
      root.add(plank);
    }
    return { root };
  },
});
