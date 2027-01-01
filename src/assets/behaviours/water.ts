import * as THREE from 'three';
import { z } from '../../engine/kit.ts';
import { lathe, tube } from '../../shapes/index.ts';
import { clamp01, flow, group, lit, mesh, put, shapeOf, swash, type P2, type P3 } from '../finish.ts';
import { solidOf } from '../looks.ts';
import { behaviour } from './behaviour.ts';

/** [sideways, up, forward] speed, share of the fall that is drawn as a jet, thickness. */
const JETS: readonly (readonly [number, number, number, number, number])[] = [[-0.50, 0.66, 0.30, 0.44, 0.032], [0.54, 0.54, 0.30, 0.42, 0.032], [-0.24, 1.00, 0.22, 0.46, 0.024], [0.27, 0.88, 0.24, 0.44, 0.023]];

export default behaviour({
  says: 'Water from a leak: jets that run out to a point, drops that fly on from there, and a stream that falls into a puddle on the ground.',
  settings: z.strictObject({
    /** Where it leaks: across, how high, and how far in front of the middle the surface is. */
    x: z.number(), height: z.number().positive(), front: z.number(),
    /** How strong it leaks, 0 to 1, how much of that gets out, and the rounds the water has run. */
    leak: z.number(), out: z.number(), rounds: z.number(),
  }),
  create({ x: cx, height: top, front: R, ...first }) {
    const root = new THREE.Group(), water = solidOf(['#8fd0f2', '#5da9da'], 'water', { outline: 0.0092, edge: 0.0055, fold: 'none', shadowAt: 0.05, inside: 0.25 });
    const fly = ([vx, vy, vz]: readonly number[], t: number): THREE.Vector3 => new THREE.Vector3(cx + Math.sign(vx!) * 0.02 + vx! * t, top + vy! * t - 2.4 * t * t, R - 0.01 + vz! * t);
    /** When a drop thrown like this reaches the ground. */
    const lands = (vy: number): number => (vy + Math.sqrt(vy * vy + 9.6 * top)) / 4.8;
    const spray = group(...JETS.map((j) => mesh(tube(Array.from({ length: 14 }, (_, i): P3 => fly(j, (i / 13) * j[3]).toArray() as P3), (t) => Math.max(0.0045, j[4] * (1 - t) ** 0.55 * (0.5 + 0.5 * Math.min(1, t * 4))), { sides: 20 }), water)));
    const down = 0.075, stream = mesh(tube(Array.from({ length: 16 }, (_, i): P3 => { const t = i / 15; return [cx + 0.012 * Math.sin(t * 5), top - 0.012 - (top - 0.04) * t ** 1.6, R - 0.004 + down * Math.sqrt(t)]; }), (t) => 0.0150 + 0.008 * Math.sin(t * 9) * (1 - t) + 0.012 * t ** 3, { sides: 20 }), water);
    const drops = Array.from({ length: 12 }, () => { const d = mesh(lathe(flow([[0, -0.018], [0.014, -0.012], [0.017, 0], [0.009, 0.015], [0, 0.034]], 24)), water); root.add(d); return d; });
    // The puddle: an uneven spot, a light on it, and rings where the stream comes down.
    const spot = new THREE.ShapeGeometry(shapeOf(Array.from({ length: 80 }, (_, i): P2 => { const a = (i / 80) * Math.PI * 2, q = 1 + 0.10 * Math.sin(2 * a + 0.6) + 0.07 * Math.sin(3 * a + 2); return [q * Math.cos(a), q * Math.sin(a)]; })), 1).rotateX(-Math.PI / 2);
    const wet = solidOf(['#8fd0f2', '#5da9da'], 'puddle', { outline: 0.0110, edge: 0.0055, shadowAt: -1 }), puddle = put(group(mesh(spot, wet)), [cx, 0.002, R + down]);
    puddle.add(put(mesh(new THREE.ShapeGeometry(swash([[-0.62, 0.30], [-0.30, 0.52], [0.10, 0.58]], 0.16), 1).rotateX(-Math.PI / 2), lit(wet, 0.7)), [0, 0.001, 0]));
    root.add(spray, stream, puddle);

    const change = (now: { leak: number; out: number; rounds: number }): void => {
      // Less water: shorter jets, of which the thin ones stop first. They tremble a little as the water runs.
      spray.children.forEach((jet, i) => {
        const k = clamp01((now.out - (i > 1 ? 0.45 : 0.10)) / 0.55) * (1 + 0.05 * Math.sin((now.rounds * 3 + i * 0.37) * Math.PI * 2));
        jet.visible = k > 0.05;
        jet.position.set(cx * (1 - k), top * (1 - k), R * (1 - k));
        jet.scale.setScalar(Math.max(0.01, k));
      });
      stream.visible = now.out > 0.02;
      puddle.visible = now.leak > 0.02;
      puddle.scale.set(0.12 + 0.17 * now.leak, 1, 0.08 + 0.09 * now.leak);
      drops.forEach((d, i) => {
        // Each drop belongs to one jet, starts where that jet ends, and falls to the ground.
        const j = JETS[i % JETS.length]!, from = j[3] * 0.98, to = lands(j[1]), t = (((now.rounds + Math.floor(i / 4) / 3 + (i % 4) * 0.19 + 0.08) % 1) + 1) % 1;
        d.visible = now.out > (i % 4 > 1 ? 0.5 : 0.2);
        d.position.copy(fly(j, from + (to - from) * t));
        d.position.y += 0.02;
        d.scale.setScalar(0.95 - 0.13 * ((i * 5) % 4));
      });
    };
    change(first);
    return { root, change };
  },
});
