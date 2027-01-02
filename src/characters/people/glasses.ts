import * as THREE from 'three';
import { surface, type Side } from '../../engine/kit.ts';
import { tube } from '../../shapes/index.ts';
import { ease, gridMesh, through } from './form.ts';
import type { GlassesSheet } from './sheet.ts';
import { H, JOINT, PALETTE, seat } from './size.ts';

type Lens = GlassesSheet['lens'];

const radians = Math.PI / 180;

/** Lens plane to head: (u, v) from the lens centre, `up` in front of the glass. */
export function onLens(LENS: Lens, side: Side, u: number, v: number, up = 0): THREE.Vector3 {
  const m = side === 'L' ? 1 : -1, a = LENS.sweep * radians;
  const out = u * m; // away from the nose
  return new THREE.Vector3(m * (LENS.x + out * Math.cos(a) + up * Math.sin(a)), LENS.y + v, LENS.z - out * Math.sin(a) + up * Math.cos(a));
}

/** A ring in the lens plane, or part of one, `from` and `to` in degrees from his left, up. */
function hoop(LENS: Lens, side: Side, rx: number, ry: number, wide: number, deep: number, up = 0, from = 0, to = 360): THREE.BufferGeometry {
  const steps = Math.round((to - from) / 3.75), whole = to - from >= 360;
  return gridMesh(steps + 1, 14, (i, j) => {
    const k = i / steps, a = (from + (to - from) * k) * radians, b = (j / 14) * Math.PI * 2;
    const thin = whole ? 1 : Math.max(0.05, Math.sin(Math.PI * k) ** 0.6), r = (Math.cos(b) * wide * thin) / 2;
    return onLens(LENS, side, Math.cos(a) * (rx + r), Math.sin(a) * (ry + r), up + (Math.sin(b) * deep * thin) / 2);
  }, { loop: true });
}

/** The glass as a flat plate just behind the frame. Eyes are drawn on it, so they stay inside the frame from every side. */
export function lensPlate(LENS: Lens, side: Side): THREE.BufferGeometry {
  const rx = LENS.rx - 0.001, ry = LENS.ry - 0.001;
  return seat(gridMesh(9, 65, (i, j) => {
    const a = (j / 64) * Math.PI * 2, r = i / 8;
    return onLens(LENS, side, Math.cos(a) * rx * r, Math.sin(a) * ry * r, -0.0015);
  }, { flip: true }), JOINT.head);
}

/** Drawn glasses sit closer to the middle of a turned face than real ones would: how far they slide along the picture. */
export const slideAt = (yaw: number): number => 0.0200 * Math.sign(yaw) * ease(Math.abs(yaw), 3, 44) * (1 - ease(Math.abs(yaw), 58, 90));

/**
 * How wide each lens looks in a turned head, as a share of its width from the front. In the side
 * drawings the near one is an upright oval and the far one a narrow one, tucked behind the nose.
 */
const NEAR = through([[0, 1], [45, 0.94], [60, 0.84], [75, 0.72], [90, 0.60], [120, 0.42]]);
/** For the far one: how many degrees it is turned away from the viewer. Exactly from the side only its edge is left. */
const farTurn = (sweep: number) => through([[0, sweep], [20, 17], [32, 27], [45, 41], [60, 57], [75, 72], [90, 85], [120, 86]]);

/**
 * The glasses. A drawing never shows a lens edge-on: as the head turns to the side, both lenses
 * open towards the viewer, about the bridge.
 */
export class Glasses {
  readonly root = new THREE.Group();
  /** What belongs to each lens, in the head's own coordinates; the eyes go in here too. */
  readonly lens: Record<Side, THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private readonly hinge: Record<Side, THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private readonly bar: Record<Side, THREE.Mesh>;
  /** The light along the top of each arm. */
  private readonly glint: Record<Side, THREE.Mesh>;
  private readonly bridge: THREE.Mesh;
  private readonly far: (degrees: number) => number;
  private readonly sheet: GlassesSheet;
  /** Thickness of arms and bridge, as a share of Dev's. */
  private readonly thin: number;

  constructor(sheet: GlassesSheet) {
    this.sheet = sheet;
    const LENS = sheet.lens, { color, shade, light } = sheet.tone ?? { color: PALETTE.black, shade: PALETTE.black, light: PALETTE.frameLight };
    this.far = farTurn(LENS.sweep);
    this.thin = LENS.frame / 0.0072;
    // Black already, so no line is added around it: the frame keeps its drawn weight.
    const black = surface({ color, shade, region: 'glasses', edge: 'none', fold: 'none', outline: 'none', shadowAt: -1, drops: 0.0075 });
    const gleam = surface({ color: PALETTE.white, region: 'glasses', edge: 'none', fold: 'none', outline: 'none', shadowAt: -1 });
    const sheen = surface({ color: light, region: 'glasses', edge: 'none', fold: 'none', outline: 'none', shadowAt: -1 });
    const mesh = (g: THREE.BufferGeometry, s = black) => new THREE.Mesh(seat(g, JOINT.head), s);
    for (const side of ['L', 'R'] as const) {
      const lens = this.lens[side], hinge = this.hinge[side], pivot = this.pivot(side);
      lens.add(
        mesh(hoop(LENS, side, LENS.rx, LENS.ry, LENS.frame, 0.0075)),
        mesh(hoop(LENS, side, LENS.rx - LENS.frame / 2 - 0.0005, LENS.ry - LENS.frame / 2 - 0.0005, 0.0011, 0.001, 0.0008), gleam),
        mesh(hoop(LENS, side, LENS.rx + 0.0006, LENS.ry + 0.0006, 0.0017, 0.001, 0.0040, 98, 172), sheen),
        mesh(hoop(LENS, side, LENS.rx + 0.0006, LENS.ry + 0.0006, 0.0013, 0.001, 0.0040, -62, -18), sheen),
      );
      hinge.position.copy(pivot);
      lens.position.copy(pivot).negate();
      hinge.add(lens);
      this.root.add(hinge);
    }
    this.bar = { L: new THREE.Mesh(undefined, black), R: new THREE.Mesh(undefined, black) };
    this.glint = { L: new THREE.Mesh(undefined, sheen), R: new THREE.Mesh(undefined, sheen) };
    this.bridge = new THREE.Mesh(undefined, black);
    this.root.add(this.bar.L, this.bar.R, this.glint.L, this.glint.R, this.bridge);
    this.look(0, 0);
  }

  /** `yaw` and `pitch`: degrees from which the head is seen, round it and above it. */
  look(yaw: number, pitch: number): void {
    const LENS = this.sheet.lens;
    const far = Math.abs(yaw), front = 1 - ease(far, 110, 170), angle = yaw * radians;
    const turn = ease(far, 10, 88) * front;
    const slide = slideAt(yaw);
    const shift = new THREE.Vector3(slide * Math.cos(angle), 0, -slide * Math.sin(angle));
    // Straight towards the viewer changes nothing in the picture, but keeps nose and cheek behind the glass.
    const up = pitch * radians;
    shift.addScaledVector(new THREE.Vector3(Math.sin(angle) * Math.cos(up), Math.sin(up), Math.cos(angle) * Math.cos(up)), 0.026 * ease(far, 20, 52) * front);
    const inner = {} as Record<Side, THREE.Vector3>, above = ease(pitch, 14, 32);
    for (const side of ['L', 'R'] as const) {
      const m = side === 'L' ? 1 : -1, near = m * yaw > 0, hinge = this.hinge[side], middle = new THREE.Vector3(...JOINT.head);
      // Up to three quarters the near one opens by a fixed amount; from there on by what the drawings show.
      const round = 40 * turn, look = far - Math.acos(NEAR(far)) / radians - LENS.sweep;
      hinge.rotation.y = m * (near ? round + (look * front - round) * ease(far, 36, 60) : -(far + LENS.sweep - this.far(far)) * front) * radians;
      hinge.position.copy(shift);
      if (near) hinge.position.add(new THREE.Vector3(m * 0.012, 0, -0.006).multiplyScalar(turn)); // clear of the nose
      else {
        // The rim stays whole in front of the long nose, and level with the near one although it is further away.
        const past = ease(far, 40, 62) * front;
        hinge.position.addScaledVector(new THREE.Vector3(Math.sin(angle) * Math.cos(up), Math.sin(up), Math.cos(angle) * Math.cos(up)), 0.024 * past);
        hinge.position.y -= 0.35 * 2 * LENS.x * Math.abs(Math.sin(angle)) * Math.tan(Math.min(up, 0.35)) * past;
      }
      hinge.position.multiplyScalar(H).add(this.pivot(side));
      hinge.updateMatrix();
      const placed = (u: number, v: number, up: number) => onLens(LENS, side, u, v, up).sub(middle).multiplyScalar(H).sub(this.pivot(side)).applyMatrix4(hinge.matrix).divideScalar(H).add(middle);
      const at = placed(m * (LENS.rx - 0.001), 0.0085, -0.003);
      inner[side] = placed(-m * (LENS.rx - 0.0005), 0.008, 0);
      // The far one goes behind its lens, and does so sooner when seen from above, where it would stand clear of the brow.
      const shown = 1 - ease(-m * yaw, 30 - 16 * above, 48 - 22 * above), tuck = (0.80 + 0.20 * shown) * (this.sheet.arms ?? 1);
      this.bar[side].visible = shown > 0.05;
      const lit = ease(m * yaw, 10, 26);
      this.glint[side].visible = lit > 0.02;
      this.bar[side].geometry.dispose();
      this.glint[side].geometry.dispose();
      // From the lens to the top of the ear, where it slips under the hair.
      const arm = [[at.x, at.y, at.z], [m * 0.0790 * tuck, 0.8560, Math.min(0.074, at.z - 0.012)], [m * 0.0850 * tuck, 0.8550, 0.040], [m * 0.0845 * tuck, 0.8540, 0.014], [m * 0.0790 * tuck, 0.8525, -0.002]] as const;
      this.bar[side].geometry = seat(tube(arm, 0.0045 * this.thin * Math.max(0.05, shown), { sides: 12 }), JOINT.head);
      const top = arm.map(([x, y, z], k) => {
        const a = arm[Math.max(0, k - 1)]!, b = arm[Math.min(4, k + 1)]!, l = Math.hypot(b[0] - a[0], b[2] - a[2]);
        return [x - (m * 0.0038 * (b[2] - a[2])) / l, y + 0.0024, z + (m * 0.0038 * (b[0] - a[0])) / l] as const;
      });
      this.glint[side].geometry = seat(tube(top, (t) => 0.0011 * lit * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.08) / 0.72))) ** 0.5, { sides: 8 }), JOINT.head);
    }
    const { L, R } = inner, on = (k: number, up: number) => { const p = R.clone().lerp(L, k); return [p.x, p.y + up, p.z + up * 0.3] as const; };
    this.bridge.geometry.dispose();
    this.bridge.geometry = seat(tube([on(0, -0.0005), on(0.25, 0.0030), on(0.5, 0.0040), on(0.75, 0.0030), on(1, -0.0005)], 0.0044 * this.thin, { sides: 12 }), JOINT.head);
  }

  private pivot(side: Side): THREE.Vector3 {
    return onLens(this.sheet.lens, side, -(side === 'L' ? 1 : -1) * this.sheet.lens.rx, 0).sub(new THREE.Vector3(...JOINT.head)).multiplyScalar(H);
  }
}
