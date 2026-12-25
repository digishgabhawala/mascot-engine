import * as THREE from 'three';
import { defineProp, surface, wrap, z, type Prop } from '../engine/kit.ts';
import { lathe, tube } from '../shapes/index.ts';
import { SMALL, footShadow, marker, solidOf } from './parts/looks.ts';

/** Coffee mug, 13 cm tall because Dev's hands are big. Stands on its base; the handle is towards +Z. */
export default defineProp({
  id: 'mug',
  options: z.strictObject({
    color: z.enum(['cream', 'coral', 'yellow', 'blue', 'slate']).default('cream'),
    steam: z.boolean().default(false),
    /** How much steam rises in a moving scene. */
    heat: z.number().min(0).max(1).default(1),
  }),
  moving: ['heat'],
  create({ color, steam, heat }) {
    const root = new THREE.Group(), cup = solidOf(color, 'cup', { outline: SMALL, edge: 0.006, fold: 0.006 });
    const body = lathe([[0, 0.001], [0.044, 0], [0.050, 0.005], [0.053, 0.016], [0.055, 0.124], [0.0535, 0.128], [0.0495, 0.124], [0.048, 0.016], [0, 0.014]]);
    const handle = tube([[0, 0.104, 0.049], [0, 0.109, 0.076], [0, 0.094, 0.096], [0, 0.062, 0.098], [0, 0.036, 0.082], [0, 0.032, 0.049]], 0.0085);
    root.add(new THREE.Mesh(body, cup), new THREE.Mesh(handle, cup));
    let live: Prop['live'], warm = heat;
    root.add(new THREE.Mesh(new THREE.CircleGeometry(0.0490, 48).rotateX(-Math.PI / 2).translate(0, 0.108, 0), surface({ color: '#5b3420', region: 'coffee', outline: SMALL, edge: 0.006, shadowAt: -1 })));
    if (steam) {
      const wisp = surface({ color: '#ffffff', opacity: 0.75, shadowAt: -1, outline: 'none' });
      const still = new THREE.Group(), rising = new THREE.Group();
      root.add(still, rising);
      for (const [x, y, k] of [[-0.024, 0.150, 1], [0.020, 0.164, 1]] as const) {
        still.add(new THREE.Mesh(tube([[x, y, 0], [x + 0.014 * k, y + 0.026, 0], [x - 0.010 * k, y + 0.058, 0], [x + 0.008 * k, y + 0.090, 0]], (t) => 0.0052 * Math.sin(Math.PI * (0.03 + 0.94 * t)) + 0.0004), wisp));
      }
      // Three wisps, one after another: each grows out of the cup, sways upwards and thins out.
      const wisps = [[-0.022, 0], [0.020, 0.36], [-0.002, 0.70]].map(([x, late]) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), wisp); m.frustumCulled = false; rising.add(m); return { x: x!, late: late!, m }; });
      live = (clock) => {
        still.visible = false;
        // Steam goes straight up, however the cup is held, and is lost when the cup tips.
        const turn = root.getWorldQuaternion(new THREE.Quaternion()), level = new THREE.Vector3(0, 1, 0).applyQuaternion(turn).y;
        rising.position.y = 0.118;
        rising.quaternion.copy(turn.invert());
        const calm = Math.max(0, Math.min(1, (level - 0.80) / 0.12)) * warm;
        for (const { x, late, m } of wisps) {
          const age = wrap(clock.rounds(2.6) + late, 1), thick = 0.0058 * Math.sin(Math.PI * age) ** 0.8 * calm, low = 0.012 + 0.085 * age, long = 0.050 + 0.060 * age;
          m.visible = thick > 0.0006;
          if (!m.visible) continue;
          m.geometry.dispose();
          m.geometry = tube(Array.from({ length: 7 }, (_, i) => { const u = i / 6; return [x * (1 + 0.4 * age) + 0.0125 * Math.sin(u * 5.2 - age * 7 + x * 90) * (0.35 + u), low + long * u, 0] as const; }), (t) => thick * Math.sin(Math.PI * (0.03 + 0.94 * t)) + 0.0003, { segments: 30, sides: 8 });
        }
      };
    }
    root.add(footShadow([0.072, 0.066], [0.006, 0.006]));
    // The fist closes round the handle, and the cup sits just beyond the fingers, so that they are seen.
    const grip = new THREE.Object3D();
    grip.position.set(0, 0.070, 0.112);
    grip.rotation.y = Math.PI;
    root.add(grip);
    return { root, grip, change(now: { heat: number }) { warm = now.heat; }, ...(live ? { live } : {}), contacts: { rim: { at: marker(root, [0, 0.127, 0]), area: [0.0545, 0.0545] } } };
  },
});
