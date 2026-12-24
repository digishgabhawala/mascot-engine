import * as THREE from 'three';
import { defineProp, surface, z } from '../engine/kit.ts';
import { lathe, tube } from '../shapes/index.ts';
import { SMALL, footShadow, solidOf } from './parts/looks.ts';

/** Coffee mug, 13 cm tall because Dev's hands are big. Stands on its base; the handle is towards +Z. */
export default defineProp({
  id: 'mug',
  options: z.strictObject({
    color: z.enum(['cream', 'coral', 'yellow', 'blue', 'slate']).default('cream'),
    steam: z.boolean().default(false),
  }),
  create({ color, steam }) {
    const root = new THREE.Group(), cup = solidOf(color, 'cup', { outline: SMALL, edge: 0.006, fold: 0.006 });
    const body = lathe([[0, 0.001], [0.044, 0], [0.050, 0.005], [0.053, 0.016], [0.055, 0.124], [0.0535, 0.128], [0.0495, 0.124], [0.048, 0.016], [0, 0.014]]);
    const handle = tube([[0, 0.104, 0.049], [0, 0.109, 0.076], [0, 0.094, 0.096], [0, 0.062, 0.098], [0, 0.036, 0.082], [0, 0.032, 0.049]], 0.0085);
    root.add(new THREE.Mesh(body, cup), new THREE.Mesh(handle, cup));
    root.add(new THREE.Mesh(new THREE.CircleGeometry(0.0490, 48).rotateX(-Math.PI / 2).translate(0, 0.108, 0), surface({ color: '#5b3420', region: 'coffee', outline: SMALL, edge: 0.006, shadowAt: -1 })));
    if (steam) {
      const wisp = surface({ color: '#ffffff', opacity: 0.75, shadowAt: -1, outline: 'none' });
      for (const [x, y, k] of [[-0.024, 0.150, 1], [0.020, 0.164, 1]] as const) {
        root.add(new THREE.Mesh(tube([[x, y, 0], [x + 0.014 * k, y + 0.026, 0], [x - 0.010 * k, y + 0.058, 0], [x + 0.008 * k, y + 0.090, 0]], (t) => 0.0052 * Math.sin(Math.PI * (0.03 + 0.94 * t)) + 0.0004), wisp));
      }
    }
    root.add(footShadow([0.072, 0.066], [0.006, 0.006]));
    // The fist closes round the handle, and the cup sits beyond the knuckles.
    const grip = new THREE.Object3D();
    grip.position.set(0, 0.070, 0.090);
    grip.rotation.y = Math.PI;
    root.add(grip);
    return { root, grip };
  },
});
