import * as THREE from 'three';
import { readJoint, restPosition } from './pose.ts';
import type { Character, JointName, JointPose, Side } from './types.ts';

export const REACHERS = ['handL', 'handR', 'footL', 'footR'] as const;
export type Reacher = (typeof REACHERS)[number];

/** Turns a joint by a rotation given in world space. */
export function turnInWorld(joint: THREE.Object3D, turn: THREE.Quaternion): void {
  const parent = joint.parent!.getWorldQuaternion(new THREE.Quaternion());
  joint.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
  joint.updateWorldMatrix(false, true);
}

const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

/**
 * One step of two-bone inverse kinematics: the end joint goes to `goal`, or as near as the limb is long.
 * `ease` above 0 lets a nearly straight limb fold its natural way little by little, so that a moving
 * one never flips its elbow.
 */
function bend(upper: THREE.Object3D, middle: THREE.Object3D, end: THREE.Object3D, goal: THREE.Vector3, arm: boolean, ease: number): void {
  const a = at(upper), b = at(middle), c = at(end);
  const first = b.clone().sub(a), second = c.clone().sub(b);
  const l1 = first.length(), l2 = second.length();
  const far = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-4, goal.distanceTo(a)));
  const wanted = Math.acos(Math.max(-1, Math.min(1, (far * far - l1 * l1 - l2 * l2) / (2 * l1 * l2))));
  const hinge = first.clone().cross(second);
  // A straight limb has no bend to follow: elbows fold forwards, knees backwards.
  const natural = () => new THREE.Vector3(arm ? -1 : 1, 0, 0).applyQuaternion(upper.getWorldQuaternion(new THREE.Quaternion()));
  if (ease > 0) hinge.addScaledVector(natural(), ease * l1 * l2);
  else if (hinge.length() < 1e-3 * l1 * l2) hinge.copy(natural());
  turnInWorld(middle, new THREE.Quaternion().setFromAxisAngle(hinge.normalize(), wanted - first.angleTo(second)));
  const now = at(end).sub(a).normalize();
  turnInWorld(upper, new THREE.Quaternion().setFromUnitVectors(now, goal.clone().sub(a).normalize()));
}

/** The three joints of a limb, from the body outwards. */
export function limbOf(who: Reacher): { arm: boolean; side: Side; names: readonly [JointName, JointName, JointName] } {
  const side = who.endsWith('L') ? 'L' : 'R', arm = who.startsWith('hand');
  return { arm, side, names: arm ? [`shoulder${side}`, `elbow${side}`, `wrist${side}`] : [`hip${side}`, `knee${side}`, `ankle${side}`] };
}

/**
 * Two-bone inverse kinematics: bends elbow and shoulder (or knee and hip) until the palm (or sole)
 * is at `target` in world space. It starts from the present pose and keeps the side the elbow points
 * to, so the pose still decides the style. Returns the changed joint angles and the distance left.
 */
export function reach(character: Character, who: Reacher, target: THREE.Vector3): { joints: JointPose; missing: number } {
  const { arm, side, names } = limbOf(who);
  const [upper, middle, end] = names.map((n) => character.joints[n]) as [THREE.Object3D, THREE.Object3D, THREE.Object3D];
  character.root.updateWorldMatrix(true, true);

  // The sole is straight below the ankle, as far as the ankle is above the floor at rest.
  let height = 0;
  for (let j: THREE.Object3D | null = end; j && j !== character.root; j = j.parent) height += restPosition(j).y;
  const tipAt = (): THREE.Vector3 => (arm ? character.grips[side].getWorldPosition(new THREE.Vector3()) : end.localToWorld(new THREE.Vector3(0, -height, 0)));
  for (let round = 0; round < 12; round++) {
    const goal = target.clone().sub(tipAt()).add(at(end)); // where wrist or ankle must go
    if (goal.distanceTo(at(end)) < 1e-5) break;
    bend(upper, middle, end, goal, arm, 0);
  }
  return {
    joints: { [names[0]]: readJoint(upper), [names[1]]: readJoint(middle) },
    missing: tipAt().distanceTo(target),
  };
}

/**
 * Puts the wrist or ankle exactly where `goal` says, and turned as it says, in world space: for
 * hands and feet that must not slide. `twist` is the pose's `handTwist` for this hand. Like `reach`, it works
 * on the joints as they are now and returns their new angles.
 */
export function fasten(joints: Character['joints'], who: Reacher, goal: THREE.Matrix4, twist = 0): { joints: JointPose; missing: number } {
  const { arm, names } = limbOf(who), [upper, middle, end] = names.map((n) => joints[n]) as [THREE.Object3D, THREE.Object3D, THREE.Object3D];
  const place = new THREE.Vector3(), facing = new THREE.Quaternion();
  goal.decompose(place, facing, new THREE.Vector3());
  for (let round = 0; round < 6 && at(end).distanceTo(place) > 1e-5; round++) bend(upper, middle, end, place, arm, 0.06);
  end.quaternion.copy(end.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(facing));
  end.updateWorldMatrix(false, true);
  // The twist belongs to the pose, not to the angles of the joint.
  const bare = new THREE.Object3D();
  bare.quaternion.copy(end.quaternion);
  bare.rotateY((-twist * Math.PI) / 180);
  return { joints: { [names[0]]: readJoint(upper), [names[1]]: readJoint(middle), [names[2]]: readJoint(bare) }, missing: at(end).distanceTo(place) };
}
