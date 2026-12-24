import * as THREE from 'three';
import { defineProp, surface } from '../engine/kit.ts';
import { lathe, tube } from '../shapes/index.ts';

/** Coffee mug, 9 cm tall, standing on its base. Held by the handle. */
export default defineProp({
  id: 'mug',
  create() {
    const root = new THREE.Group();
    const cup = surface({ color: '#f4f4f0', shade: '#c9ccd0', region: 'cup', edge: 'medium', fold: 'medium' });
    const body = lathe([
      [0, 0.001], [0.034, 0], [0.038, 0.004], [0.040, 0.012], [0.041, 0.088], [0.0395, 0.0905], [0.037, 0.088], [0.036, 0.012], [0, 0.010],
    ]);
    const handle = tube([[0, 0.070, 0.037], [0, 0.074, 0.056], [0, 0.062, 0.070], [0, 0.040, 0.070], [0, 0.024, 0.058], [0, 0.022, 0.037]], 0.0055);
    const coffee = new THREE.CircleGeometry(0.0365, 48).rotateX(-Math.PI / 2).translate(0, 0.076, 0);
    root.add(new THREE.Mesh(body, cup), new THREE.Mesh(handle, cup), new THREE.Mesh(coffee, surface({ color: '#5b3420', edge: 'medium', shadowAt: -1 })));
    // The fist closes round the handle, and the cup sits beyond the knuckles.
    const grip = new THREE.Object3D();
    grip.position.set(0, 0.048, 0.066);
    grip.rotation.y = Math.PI;
    root.add(grip);
    return { root, grip };
  },
});
