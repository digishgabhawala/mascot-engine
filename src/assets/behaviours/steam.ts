import * as THREE from 'three';
import { surface, wrap, z } from '../../engine/kit.ts';
import { tube } from '../../shapes/index.ts';
import { behaviour, place } from './behaviour.ts';

export default behaviour({
  says: 'Steam over something hot. In a moving scene it rises.',
  settings: z.strictObject({
    /** Height at which it begins. */
    from: place,
    /** How much rises: 0 to 1. */
    heat: z.number().default(1),
  }),
  create({ from, heat }, { root: whole }) {
    const wisp = surface({ color: '#ffffff', opacity: 0.75, shadowAt: -1, outline: 'none' }), root = new THREE.Group(), still = new THREE.Group(), rising = new THREE.Group();
    let warm = heat;
    root.add(still, rising);
    for (const [x, up] of [[-0.024, 0.032], [0.020, 0.046]] as const) {
      const y = from + up;
      still.add(new THREE.Mesh(tube([[x, y, 0], [x + 0.014, y + 0.026, 0], [x - 0.010, y + 0.058, 0], [x + 0.008, y + 0.090, 0]], (t) => 0.0052 * Math.sin(Math.PI * (0.03 + 0.94 * t)) + 0.0004), wisp));
    }
    // Three wisps, one after another: each grows out of the cup, sways upwards and thins out.
    const wisps = [[-0.022, 0], [0.020, 0.36], [-0.002, 0.70]].map(([x, late]) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), wisp); m.frustumCulled = false; rising.add(m); return { x: x!, late: late!, m }; });
    return {
      root,
      change(now) { warm = now.heat; },
      live(clock) {
        still.visible = false;
        // Steam goes straight up, however the cup is held, and is lost when the cup tips.
        const turn = whole.getWorldQuaternion(new THREE.Quaternion()), level = new THREE.Vector3(0, 1, 0).applyQuaternion(turn).y;
        rising.position.y = from;
        rising.quaternion.copy(turn.invert());
        const calm = Math.max(0, Math.min(1, (level - 0.80) / 0.12)) * warm;
        for (const { x, late, m } of wisps) {
          const age = wrap(clock.rounds(2.6) + late, 1), thick = 0.0058 * Math.sin(Math.PI * age) ** 0.8 * calm, low = 0.012 + 0.085 * age, long = 0.050 + 0.060 * age;
          m.visible = thick > 0.0006;
          if (!m.visible) continue;
          m.geometry.dispose();
          m.geometry = tube(Array.from({ length: 7 }, (_, i) => { const u = i / 6; return [x * (1 + 0.4 * age) + 0.0125 * Math.sin(u * 5.2 - age * 7 + x * 90) * (0.35 + u), low + long * u, 0] as const; }), (t) => thick * Math.sin(Math.PI * (0.03 + 0.94 * t)) + 0.0003, { segments: 30, sides: 8 });
        }
      },
    };
  },
});
