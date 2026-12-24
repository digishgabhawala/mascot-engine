import * as THREE from 'three';
import { defineBackdrop, surface } from '../engine/kit.ts';

/** Plain wall and floor with a window: enough to show how a backdrop is made. */
export default defineBackdrop({
  id: 'room',
  background: '#cfdbe2',
  groundShadow: '#8a9cab',
  create() {
    const root = new THREE.Group();
    const flat = (color: string, w: number, h: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), surface({ color, shadowAt: -1, outline: 'none', edge: 'none', fold: 'none' }));
      m.position.set(x, y, z);
      root.add(m);
      return m;
    };
    const back = -1.6;
    flat('#a4b5c2', 30, 10, 0, 0, 2.5).rotation.x = -Math.PI / 2;
    flat('#cfdbe2', 30, 8, 0, 4, back);
    flat('#7d8ea0', 30, 0.1, 0, 0.05, back + 0.01);
    flat('#6d7f94', 1.7, 1.4, 0.85, 1.55, back + 0.01);
    flat('#dff4fb', 1.56, 1.26, 0.85, 1.55, back + 0.02);
    flat('#6d7f94', 0.06, 1.3, 0.85, 1.55, back + 0.03);
    return root;
  },
});
