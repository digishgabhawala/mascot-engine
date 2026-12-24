import * as THREE from 'three';
import { defineProp, surface } from '../engine/kit.ts';
import { roundedBox } from '../shapes/index.ts';

/** Plain chair sized for Dev: seat top at 0.31 m, its middle at the origin, the back towards -Z. */
export default defineProp({
  id: 'dev-chair',
  create() {
    const root = new THREE.Group();
    const cloth = surface({ color: '#4a5160', shade: '#363c49', light: '#6b7485', region: 'chair', edge: 'medium', fold: 'medium' });
    const metal = surface({ color: '#8d95a0', shade: '#676e79', region: 'chair legs', edge: 'medium', fold: 'medium' });
    const add = (g: THREE.BufferGeometry, look: typeof cloth, at: readonly [number, number, number], lean = 0) => {
      const mesh = new THREE.Mesh(g, look);
      mesh.position.set(...at);
      mesh.rotation.x = lean;
      root.add(mesh);
    };
    add(roundedBox(0.44, 0.060, 0.40, 0.026), cloth, [0, 0.280, 0]);
    add(roundedBox(0.40, 0.36, 0.050, 0.024), cloth, [0, 0.610, -0.235], -0.16);
    for (const s of [-1, 1]) {
      add(roundedBox(0.026, 0.22, 0.026, 0.010), metal, [s * 0.13, 0.360, -0.205], -0.16);
      for (const z of [-0.155, 0.155]) add(roundedBox(0.028, 0.26, 0.028, 0.010), metal, [s * 0.185, 0.130, z]);
    }
    return { root };
  },
});
