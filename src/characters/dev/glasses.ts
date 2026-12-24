import * as THREE from 'three';
import { surface, type Side } from '../../engine/kit.ts';
import { tube } from '../../shapes/index.ts';
import { ease, gridMesh } from './form.ts';
import { H, JOINT, PALETTE, fromFront, seat } from './size.ts';

/** One lens: centre, half sizes to the middle of the frame, and how far its outer edge is swept back. */
export const LENS = { x: 0.0393, y: fromFront(0.834, 0.105), z: 0.1055, rx: 0.0297, ry: 0.0272, sweep: 11, frame: 0.0072 } as const;

const radians = Math.PI / 180;

/** Lens plane to head: (u, v) from the lens centre, `up` in front of the glass. */
export function onLens(side: Side, u: number, v: number, up = 0): THREE.Vector3 {
  const m = side === 'L' ? 1 : -1, a = LENS.sweep * radians;
  const out = u * m; // away from the nose
  return new THREE.Vector3(m * (LENS.x + out * Math.cos(a) + up * Math.sin(a)), LENS.y + v, LENS.z - out * Math.sin(a) + up * Math.cos(a));
}

/** A ring in the lens plane, or part of one, `from` and `to` in degrees from his left, up. */
function hoop(side: Side, rx: number, ry: number, wide: number, deep: number, up = 0, from = 0, to = 360): THREE.BufferGeometry {
  const steps = Math.round((to - from) / 3.75), whole = to - from >= 360;
  return gridMesh(steps + 1, 14, (i, j) => {
    const k = i / steps, a = (from + (to - from) * k) * radians, b = (j / 14) * Math.PI * 2;
    const thin = whole ? 1 : Math.max(0.05, Math.sin(Math.PI * k) ** 0.6), r = (Math.cos(b) * wide * thin) / 2;
    return onLens(side, Math.cos(a) * (rx + r), Math.sin(a) * (ry + r), up + (Math.sin(b) * deep * thin) / 2);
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

/**
 * The glasses. A drawing never shows a lens edge-on: as the head turns to the side, the near lens
 * opens towards the viewer and the far one swings forward, both about the bridge.
 */
export class Glasses {
  readonly root = new THREE.Group();
  /** What belongs to each lens, in the head's own coordinates; the eyes go in here too. */
  readonly lens: Record<Side, THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private readonly hinge: Record<Side, THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private readonly bar: Record<Side, THREE.Mesh>;

  constructor() {
    // Black already, so no line is added around it: the frame keeps its drawn weight.
    const black = surface({ color: PALETTE.black, shade: PALETTE.black, region: 'glasses', edge: 'none', fold: 'none', outline: 'none', shadowAt: -1, drops: 0.0075 });
    const gleam = surface({ color: PALETTE.white, region: 'glasses', edge: 'none', fold: 'none', outline: 'none', shadowAt: -1 });
    const sheen = surface({ color: PALETTE.frameLight, region: 'glasses', edge: 'none', fold: 'none', outline: 'none', shadowAt: -1 });
    const mesh = (g: THREE.BufferGeometry, s = black) => new THREE.Mesh(seat(g, JOINT.head), s);
    for (const side of ['L', 'R'] as const) {
      const lens = this.lens[side], hinge = this.hinge[side], pivot = this.pivot(side);
      lens.add(
        mesh(hoop(side, LENS.rx, LENS.ry, LENS.frame, 0.0075)),
        mesh(hoop(side, LENS.rx - LENS.frame / 2 - 0.0005, LENS.ry - LENS.frame / 2 - 0.0005, 0.0011, 0.001, 0.0008), gleam),
        mesh(hoop(side, LENS.rx + 0.0002, LENS.ry + 0.0002, 0.0014, 0.001, 0.0040, 105, 158), sheen),
      );
      hinge.position.copy(pivot);
      lens.position.copy(pivot).negate();
      hinge.add(lens);
      this.root.add(hinge);
    }
    this.bar = { L: new THREE.Mesh(undefined, black), R: new THREE.Mesh(undefined, black) };
    this.root.add(this.bar.L, this.bar.R);
    const inner = onLens('L', -(LENS.rx - 0.0005), 0.008), y = inner.y;
    this.root.add(mesh(tube([[-inner.x, y - 0.0005, inner.z], [-inner.x * 0.5, y + 0.0030, inner.z + 0.001], [0, y + 0.0040, inner.z + 0.0015], [inner.x * 0.5, y + 0.0030, inner.z + 0.001], [inner.x, y - 0.0005, inner.z]], 0.0044, { sides: 12 })));
    this.look(0);
  }

  /** `yaw`: degrees from which the head is seen. */
  look(yaw: number): void {
    const turned = ease(Math.abs(yaw), 38, 92) * (1 - ease(Math.abs(yaw), 110, 170));
    for (const side of ['L', 'R'] as const) {
      const m = side === 'L' ? 1 : -1, near = m * yaw > 0;
      this.hinge[side].rotation.y = m * turned * (near ? 40 : -33) * radians;
      this.hinge[side].position.copy(this.pivot(side));
      if (near) this.hinge[side].position.add(new THREE.Vector3(m * 0.030, 0, -0.006).multiplyScalar(H * turned)); // clear of the cheek and the nose
      this.hinge[side].updateMatrix();
      const at = onLens(side, m * (LENS.rx - 0.001), 0.0085, -0.003).sub(new THREE.Vector3(...JOINT.head)).multiplyScalar(H)
        .sub(this.pivot(side)).applyMatrix4(this.hinge[side].matrix).divideScalar(H).add(new THREE.Vector3(...JOINT.head));
      const shown = 1 - ease(-m * yaw, 30, 48); // the far one is behind its lens by then
      this.bar[side].visible = shown > 0.05;
      this.bar[side].geometry.dispose();
      // From the lens to the top of the ear, where it slips under the hair.
      this.bar[side].geometry = seat(tube([
        [at.x, at.y, at.z], [m * 0.0790, 0.8560, Math.min(0.074, at.z - 0.012)], [m * 0.0850, 0.8550, 0.040], [m * 0.0845, 0.8540, 0.014], [m * 0.0790, 0.8525, -0.002],
      ], 0.0045 * Math.max(0.05, shown), { sides: 12 }), JOINT.head);
    }
  }

  private pivot(side: Side): THREE.Vector3 {
    return onLens(side, -(side === 'L' ? 1 : -1) * LENS.rx, 0).sub(new THREE.Vector3(...JOINT.head)).multiplyScalar(H);
  }
}
