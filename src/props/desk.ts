import * as THREE from 'three';
import { defineProp, surface } from '../engine/kit.ts';
import { creases, roundedBox } from '../shapes/index.ts';

/** Desk, 1.3 m wide, top at 0.74 m. Its middle is at the origin. */
export default defineProp({
  id: 'desk',
  create() {
    const root = new THREE.Group();
    const wood = surface({ color: '#c08a55', shade: '#99683a', region: 'wood', edge: 'medium', fold: 'medium' });
    const top = new THREE.Mesh(roundedBox(1.3, 0.04, 0.62, 0.006), wood);
    top.position.y = 0.72;
    const lines = creases(new THREE.BoxGeometry(1.3, 0.04, 0.62), wood, { width: 'fine' });
    lines.position.copy(top.position);
    root.add(top, lines);
    const metal = surface({ color: '#5d6672', shade: '#434b56', region: 'legs', edge: 'medium' });
    for (const x of [-0.58, 0.58]) for (const z of [-0.25, 0.25]) {
      const leg = new THREE.Mesh(roundedBox(0.04, 0.70, 0.04, 0.008), metal);
      leg.position.set(x, 0.35, z);
      root.add(leg);
    }
    return { root };
  },
});
