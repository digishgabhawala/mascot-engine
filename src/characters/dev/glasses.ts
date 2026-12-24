import * as THREE from 'three';
import { surface, type Side } from '../../engine/kit.ts';
import { tube } from '../../shapes/index.ts';
import { gridMesh } from './form.ts';
import { JOINT, PALETTE, fromFront, seat } from './size.ts';

/** One lens: centre, half sizes to the middle of the frame, and how far its outer edge is swept back. */
export const LENS = { x: 0.0393, y: fromFront(0.834, 0.105), z: 0.1055, rx: 0.0297, ry: 0.0272, sweep: 11, frame: 0.0072 } as const;

/** Lens plane to head: (u, v) from the lens centre, `up` in front of the glass. */
export function onLens(side: Side, u: number, v: number, up = 0): THREE.Vector3 {
  const m = side === 'L' ? 1 : -1, a = (LENS.sweep * Math.PI) / 180;
  const out = u * m; // away from the nose
  return new THREE.Vector3(m * (LENS.x + out * Math.cos(a) + up * Math.sin(a)), LENS.y + v, LENS.z - out * Math.sin(a) + up * Math.cos(a));
}

function hoop(side: Side, rx: number, ry: number, wide: number, deep: number, up = 0): THREE.BufferGeometry {
  return gridMesh(97, 14, (i, j) => {
    const a = (i / 96) * Math.PI * 2, b = (j / 14) * Math.PI * 2;
    const r = (Math.cos(b) * wide) / 2;
    return onLens(side, Math.cos(a) * (rx + r), Math.sin(a) * (ry + r), up + (Math.sin(b) * deep) / 2);
  }, { loop: true });
}

/** The glass as a flat plate just behind the frame. Eyes are drawn on it, so they stay inside the frame from every side. */
export function lensPlate(side: Side): THREE.BufferGeometry {
  const rx = LENS.rx - 0.001, ry = LENS.ry - 0.001;
  return seat(gridMesh(9, 65, (i, j) => {
    const a = (j / 64) * Math.PI * 2, r = i / 8;
    return onLens(side, Math.cos(a) * rx * r, Math.sin(a) * ry * r, -0.0015);
  }, { flip: true }), JOINT.head);
}

export function buildGlasses(): THREE.Group {
  const root = new THREE.Group();
  // Black already, so no line is added around it: the frame keeps its drawn weight.
  const black = surface({ color: PALETTE.black, shade: PALETTE.black, region: 'glasses', edge: 'none', fold: 'none', outline: 'none', shadowAt: -1, drops: 0.0075 });
  const gleam = surface({ color: PALETTE.white, region: 'glasses', edge: 'none', fold: 'none', outline: 'none', shadowAt: -1 });
  const add = (g: THREE.BufferGeometry, s = black) => root.add(new THREE.Mesh(seat(g, JOINT.head), s));
  for (const side of ['L', 'R'] as const) {
    const m = side === 'L' ? 1 : -1;
    add(hoop(side, LENS.rx, LENS.ry, LENS.frame, 0.0075));
    add(hoop(side, LENS.rx - LENS.frame / 2 - 0.0005, LENS.ry - LENS.frame / 2 - 0.0005, 0.0011, 0.001, 0.0008), gleam);
    // Bar from the lens to the top of the ear.
    const hinge = onLens(side, m * (LENS.rx + 0.001), 0.0085, -0.002);
    const bar = tube([[hinge.x, hinge.y, hinge.z], [m * 0.0768, 0.8560, 0.075], [m * 0.0822, 0.8550, 0.040], [m * 0.0838, 0.8535, 0.012], [m * 0.0835, 0.8515, -0.004]], 0.0047, { sides: 12 });
    add(bar);
  }
  const inner = onLens('L', -(LENS.rx - 0.0005), 0.008), y = inner.y;
  add(tube([[-inner.x, y - 0.0005, inner.z], [-inner.x * 0.5, y + 0.0030, inner.z + 0.001], [0, y + 0.0040, inner.z + 0.0015], [inner.x * 0.5, y + 0.0030, inner.z + 0.001], [inner.x, y - 0.0005, inner.z]], 0.0044, { sides: 12 }));
  return root;
}
