import * as THREE from 'three';
import { defineProp, surface } from '../engine/kit.ts';
import { creases, roundedBox } from '../shapes/index.ts';

/** Plain desk for sitting at, sized for Dev: 1.3 m wide, top at 0.61 m. Its middle is at the origin. */
export default defineProp({
  id: 'dev-desk',
  create() {
    const root = new THREE.Group(), wide = 1.30, deep = 0.60, thick = 0.040, top = 0.61;
    const wood = surface({ color: '#c08a55', shade: '#99683a', light: '#dcab78', region: 'wood', edge: 'medium', fold: 'medium' });
    const board = new THREE.Mesh(roundedBox(wide, thick, deep, 0.006), wood);
    board.position.y = top - thick / 2;
    const lines = creases(new THREE.BoxGeometry(wide, thick, deep), wood, { width: 'fine' });
    lines.position.copy(board.position);
    root.add(board, lines);
    const metal = surface({ color: '#5d6672', shade: '#434b56', region: 'legs', edge: 'medium' });
    for (const x of [-0.58, 0.58]) for (const z of [-0.24, 0.24]) {
      const leg = new THREE.Mesh(roundedBox(0.040, top - thick, 0.040, 0.008), metal);
      leg.position.set(x, (top - thick) / 2, z);
      root.add(leg);
    }
    return { root };
  },
});
