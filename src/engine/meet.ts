import * as THREE from 'three';
import type { Contact, HandAt } from './define.ts';
import type { Character, Side } from './types.ts';

/** What a prop can be brought to. */
export const MEETERS = ['handL', 'handR', 'fingerL', 'fingerR', 'seat'] as const;
export type Meeter = (typeof MEETERS)[number];

/** Half the outline of a fingertip: a surface this far beyond it looks touched, not pierced. */
const SKIN = 0.004;

const sideOf = (who: Meeter): Side => (who.endsWith('L') ? 'L' : 'R');

/** The point of the mascot that touches, in world space. Matrices must be up to date. */
export function meeterAt(character: Character, who: Meeter): THREE.Vector3 {
  if (who === 'seat') return character.joints.hips.getWorldPosition(new THREE.Vector3());
  const grip = character.grips[sideOf(who)];
  if (who.startsWith('hand')) return grip.getWorldPosition(new THREE.Vector3());
  // The fingertip is whatever part of the hand reaches farthest the way the fingers point.
  const ahead = new THREE.Vector3(0, 0, 1).transformDirection(grip.matrixWorld);
  const p = new THREE.Vector3(), tip = new THREE.Vector3();
  let best = -Infinity;
  // The meshes of a hand may lie in groups; what the hand holds hangs from the grip and does not count.
  const scan = (n: THREE.Object3D): void => {
    const position = (n as THREE.Mesh).isMesh ? (n as THREE.Mesh).geometry.getAttribute('position') : undefined;
    if (position) for (let i = 0; i < position.count; i++) {
      const d = p.fromBufferAttribute(position, i).applyMatrix4(n.matrixWorld).dot(ahead);
      if (d > best) { best = d; tip.copy(p); }
    }
    for (const c of n.children) if (c !== grip) scan(c);
  };
  scan(character.joints[`wrist${sideOf(who)}`]);
  return tip.addScaledVector(ahead, SKIN);
}

/** Both fists in the space of `around`. */
export function handsIn(character: Character, around: THREE.Object3D): Record<Side, HandAt> {
  const toLocal = around.matrixWorld.clone().invert();
  const hand = (side: Side): HandAt => {
    const { matrixWorld } = character.grips[side];
    const way = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).transformDirection(matrixWorld).transformDirection(toLocal);
    return { at: new THREE.Vector3().setFromMatrixPosition(matrixWorld).applyMatrix4(toLocal), along: way(0, 1, 0), fingers: way(0, 0, 1), palm: way(side === 'L' ? -1 : 1, 0, 0) };
  };
  return { L: hand('L'), R: hand('R') };
}

/** Where on a contact the touch happens, in world space, when the prop cannot be lifted: an area is touched at the height of `target`. */
export function spotOn({ at, area = [0, 0] }: Contact, target: THREE.Vector3, [right, up]: readonly [number, number]): THREE.Vector3 {
  const { matrixWorld } = at;
  const middle = new THREE.Vector3().setFromMatrixPosition(matrixWorld);
  const x = new THREE.Vector3().setFromMatrixColumn(matrixWorld, 0), y = new THREE.Vector3().setFromMatrixColumn(matrixWorld, 1);
  middle.addScaledVector(x, right * area[0]);
  const level = area[1] > 0 && Math.abs(y.y) > 0.3 ? (target.y - middle.y) / (y.y * area[1]) : up;
  return middle.addScaledVector(y, Math.max(-1, Math.min(1, level)) * area[1]);
}

/** Slides `place` over what it stands on until `spot` is straight below or above `target`. */
export function slide(place: THREE.Object3D, spot: THREE.Vector3, target: THREE.Vector3): void {
  const from = place.parent!.worldToLocal(spot.clone()), to = place.parent!.worldToLocal(target.clone().setY(spot.y));
  place.position.add(to.sub(from));
  place.updateWorldMatrix(true, true);
}
