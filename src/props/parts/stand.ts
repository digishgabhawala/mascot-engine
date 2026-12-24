import * as THREE from 'three';
import { tube } from '../../shapes/index.ts';
import { footShadow, slab, solidOf } from './looks.ts';

/** Two posts on feet with castors, to carry a board `width` wide whose top edge is at `top`. */
export function rollingStand(width: number, bottom: number, top: number): THREE.Group {
  const g = new THREE.Group(), metal = solidOf('slate', 'stand'), wheel = solidOf('dark', 'wheels'), x = width / 2 - 0.10;
  for (const side of [-1, 1]) {
    g.add(slab([0.040, top - 0.10, 0.030], [side * x, (top - 0.10) / 2 + 0.07, -0.032], metal, { lines: false }));
    g.add(new THREE.Mesh(tube([[side * x, 0.062, -0.25], [side * x, 0.080, -0.032], [side * x, 0.062, 0.21]], 0.020), metal));
    for (const z of [-0.24, 0.20]) g.add(new THREE.Mesh(new THREE.SphereGeometry(0.030, 24, 16).translate(side * x, 0.030, z), wheel));
    g.add(footShadow([0.06, 0.27], [side * x, -0.02], 0.2));
  }
  g.add(slab([x * 2, 0.034, 0.024], [0, bottom * 0.42, -0.032], metal, { lines: false }));
  return g;
}
