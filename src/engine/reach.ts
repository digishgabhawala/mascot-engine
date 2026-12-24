import * as THREE from 'three';
import { readJoint, restPosition } from './pose.ts';
import type { Character, JointPose } from './types.ts';

export const REACHERS = ['handL', 'handR', 'footL', 'footR'] as const;
export type Reacher = (typeof REACHERS)[number];

/** Turns a joint by a rotation given in world space. */
function turnInWorld(joint: THREE.Object3D, turn: THREE.Quaternion): void {
  const parent = joint.parent!.getWorldQuaternion(new THREE.Quaternion());
  joint.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
  joint.updateWorldMatrix(false, true);
}

/**
 * Two-bone inverse kinematics: bends elbow and shoulder (or knee and hip) until the palm (or sole)
 * is at `target` in world space. It starts from the present pose and keeps the side the elbow points
 * to, so the pose still decides the style. Returns the changed joint angles and the distance left.
 */
export function reach(character: Character, who: Reacher, target: THREE.Vector3): { joints: JointPose; missing: number } {
  const side = who.endsWith('L') ? 'L' : 'R';
  const arm = who.startsWith('hand');
  const names = arm ? ([`shoulder${side}`, `elbow${side}`, `wrist${side}`] as const) : ([`hip${side}`, `knee${side}`, `ankle${side}`] as const);
  const [upper, middle, end] = names.map((n) => character.joints[n]) as [THREE.Object3D, THREE.Object3D, THREE.Object3D];
  character.root.updateWorldMatrix(true, true);

  // The sole is straight below the ankle, as far as the ankle is above the floor at rest.
  let height = 0;
  for (let j: THREE.Object3D | null = end; j && j !== character.root; j = j.parent) height += restPosition(j).y;
  const tipAt = (): THREE.Vector3 => (arm ? character.grips[side].getWorldPosition(new THREE.Vector3()) : end.localToWorld(new THREE.Vector3(0, -height, 0)));
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

  for (let round = 0; round < 12; round++) {
    const a = at(upper), b = at(middle), c = at(end);
    const goal = target.clone().sub(tipAt()).add(c); // where wrist or ankle must go
    if (goal.distanceTo(c) < 1e-5) break;
    const first = b.clone().sub(a), second = c.clone().sub(b);
    const l1 = first.length(), l2 = second.length();
    const far = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-4, goal.distanceTo(a)));
    const wanted = Math.acos(Math.max(-1, Math.min(1, (far * far - l1 * l1 - l2 * l2) / (2 * l1 * l2))));
    const hinge = first.clone().cross(second);
    // A straight limb has no bend to follow: elbows fold forwards, knees backwards.
    if (hinge.length() < 1e-3 * l1 * l2) hinge.set(arm ? -1 : 1, 0, 0).applyQuaternion(upper.getWorldQuaternion(new THREE.Quaternion()));
    turnInWorld(middle, new THREE.Quaternion().setFromAxisAngle(hinge.normalize(), wanted - first.angleTo(second)));
    const now = at(end).sub(a).normalize();
    turnInWorld(upper, new THREE.Quaternion().setFromUnitVectors(now, goal.sub(a).normalize()));
  }
  return {
    joints: { [names[0]]: readJoint(upper), [names[1]]: readJoint(middle) },
    missing: tipAt().distanceTo(target),
  };
}
