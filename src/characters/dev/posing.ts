import * as THREE from 'three';
import { applyPose, createRig, type HandShape, type JointName, type JointPose, type Pose, type Side, type Vec3 } from '../../engine/kit.ts';
import { ease } from './form.ts';
import { GRIP } from './hands.ts';
import { BONE, H, JOINT, PLAN } from './size.ts';

/*
 * Poses are written the way one would direct an actor: weight on this leg, chest open to the viewer,
 * fist here, elbow out. This file turns that into the joint angles the engine wants.
 * Places are in metres and directions are vectors, both in his own space: +X his left, +Y up, +Z ahead.
 */

export interface FootPlan {
  /** Where the ankle stands on the floor when the foot is flat: [x, z], or [x, height, z] on a step or in the air. */
  at: readonly [number, number] | Vec3;
  /** Degrees the toes turn outwards. */
  out?: number;
  /** Degrees the heel is raised, over the ball of the foot. Negative stands on the heel. */
  heel?: number;
  /** Where the knee points. Default: along the foot. */
  knee?: Vec3;
}

export interface HandPlan {
  shape?: HandShape;
  /** Where the hand is. */
  at: Vec3;
  /** What `at` counts from. Default: the shoulder of that arm, so the arm keeps its shape when the body leans. */
  from?: 'shoulder' | 'floor';
  /** Which spot of the hand goes there. Default: the wrist. */
  by?: 'wrist' | 'grip';
  /** Where the elbow points. */
  elbow: Vec3;
  /** The way the fingers point when open, and the way the palm faces. */
  fingers: Vec3;
  palm: Vec3;
  /** Longer forearm, 1 to 1.2. */
  stretch?: number;
}

export interface BodyPlan {
  /** Trunk, bottom to top, in degrees as in the engine: [forward, towards his left, left side up]. */
  hips?: Vec3; spine?: Vec3; chest?: Vec3;
  /** Where the face looks, whatever the trunk does: [down, towards his left, tilt towards his right shoulder], in degrees. */
  head?: Vec3;
  /** Moves the hips sideways and forwards. */
  shift?: readonly [number, number];
  /** Height of the hip joints over the floor. Default: as high as the legs allow, with the straighter knee bent by `bend`. */
  height?: number;
  bend?: number;
  feet: Record<Side, FootPlan>;
  hands: Record<Side, HandPlan>;
  ground?: boolean;
}

const RAD = Math.PI / 180, SIDES = ['L', 'R'] as const;
const vec = (v: readonly number[]) => new THREE.Vector3(v[0], v[1], v[2]);
const ANKLE = (JOINT.hip[1] - BONE.thigh - BONE.shin) * H, BALL = 0.052 * H;

/** The skeleton has no collar bone, so a raised or reaching arm takes its shoulder along here. Depends on the angles of the shoulders only. */
export function moveShoulders(joints: Record<JointName, THREE.Object3D>): void {
  for (const side of SIDES) {
    const joint = joints[`shoulder${side}`], arm = new THREE.Vector3(0, -1, 0).applyQuaternion(joint.quaternion);
    const up = ease(arm.y, -0.45, 1), k = side === 'L' ? 1 : -1;
    const [x, y, z] = JOINT.shoulder, [cx, cy, cz] = JOINT.chest;
    joint.position.set(x * k - cx - (0.016 * up + 0.010 * ease(-arm.x * k, 0.05, 0.8)) * k, y - cy + 0.030 * up, z - cz + 0.012 * ease(arm.z, 0.3, 1)).multiplyScalar(H);
  }
}

const angles = (q: THREE.Quaternion): Vec3 => {
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  return [e.x, e.y, e.z].map((a) => Math.round((a / RAD) * 100) / 100) as Vec3;
};
const turn = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion());
const place = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

/** A frame whose -Y runs along `down` and whose +Z leans as far towards `front` as it can. */
function frame(down: THREE.Vector3, front: THREE.Vector3): THREE.Quaternion {
  const y = down.clone().normalize().negate(), z = front.clone().addScaledVector(y, -front.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
}

/** The middle joint of a two-bone limb from `a` to `b`, on the side of `towards`. */
function knee(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, towards: THREE.Vector3): { middle: THREE.Vector3; end: THREE.Vector3 } {
  const line = b.clone().sub(a), far = Math.min(line.length(), (l1 + l2) * 0.9995), along = line.normalize();
  const x = (far * far + l1 * l1 - l2 * l2) / (2 * far), out = towards.clone().addScaledVector(along, -towards.dot(along)).normalize();
  return { middle: a.clone().addScaledVector(along, x).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - x * x))), end: a.clone().addScaledVector(along, far) };
}

let rig: ReturnType<typeof createRig> | undefined;

/** Works out the joint angles of a pose. */
export function pose(plan: BodyPlan): Pose {
  const { root, joints } = (rig ??= createRig(PLAN));
  const out: JointPose = { hips: plan.hips ?? [0, 0, 0], spine: plan.spine ?? [0, 0, 0], chest: plan.chest ?? [0, 0, 0] };
  const twist: Record<Side, number> = { L: 0, R: 0 }, stretch: Record<Side, number> = { L: plan.hands.L.stretch ?? 1, R: plan.hands.R.stretch ?? 1 };
  const offset: Vec3 = [plan.shift?.[0] ?? 0, 0, plan.shift?.[1] ?? 0];
  const pose = (): Pose => ({ joints: out, handTwist: twist, forearmStretch: stretch, offset });
  const settle = () => { applyPose(joints, pose()); moveShoulders(joints); root.updateWorldMatrix(true, true); };
  settle();

  // Feet first: they decide how high the hips can be.
  const foot = (side: Side) => {
    const { at, out: toes = 0, heel = 0, knee: towards } = plan.feet[side], k = side === 'L' ? 1 : -1;
    const [x, y, z] = at.length === 2 ? [at[0], 0, at[1]] : at;
    const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), toes * k * RAD);
    const sole = flat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), heel * RAD));
    const pivot = new THREE.Vector3(0, -ANKLE, heel < 0 ? -0.03 * H : BALL);
    const ankle = new THREE.Vector3(x, y + ANKLE, z).add(pivot.clone().applyQuaternion(flat)).sub(pivot.clone().applyQuaternion(sole));
    return { ankle, sole, towards: towards ? vec(towards) : new THREE.Vector3(0, 0, 1).applyQuaternion(flat) };
  };
  const thigh = BONE.thigh * H, shin = BONE.shin * H;
  if (plan.height !== undefined) offset[1] = plan.height - JOINT.hip[1] * H;
  else {
    const reach = 2 * thigh * Math.cos(((plan.bend ?? 5) / 2) * RAD);
    offset[1] = Math.min(...SIDES.map((side) => {
      const hip = place(joints[`hip${side}`]), { ankle } = foot(side), wide = Math.hypot(hip.x - ankle.x, hip.z - ankle.z);
      return ankle.y + Math.sqrt(Math.max(0, reach * reach - wide * wide)) - hip.y;
    }));
  }
  settle();
  for (const side of SIDES) {
    const { ankle, sole, towards } = foot(side), a = place(joints[`hip${side}`]);
    const { middle, end } = knee(a, ankle, thigh, shin, towards);
    const down = middle.clone().sub(a), upper = frame(down, middle.clone().sub(end).lerp(towards, 0.02));
    const lower = end.clone().sub(middle).applyQuaternion(upper.clone().invert()), bend = Math.atan2(-lower.z, -lower.y);
    out[`hip${side}`] = angles(turn(joints.hips).invert().multiply(upper));
    out[`knee${side}`] = [bend / RAD, 0, 0];
    out[`ankle${side}`] = angles(upper.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), bend)).invert().multiply(sole));
  }

  // The head keeps its own mind; the neck takes a good third of the way there.
  const [nod, look, tilt] = plan.head ?? [0, 0, 0];
  const face = new THREE.Quaternion().setFromEuler(new THREE.Euler(nod * RAD, look * RAD, tilt * RAD, 'YXZ'));
  const whole = turn(joints.chest).invert().multiply(face), part = new THREE.Quaternion().slerp(whole, 0.4);
  out.neck = angles(part);
  out.head = angles(part.clone().invert().multiply(whole));

  // The arm moves its shoulder a little, so the angles are found in a few rounds.
  for (let round = 0; round < 6; round++) {
    settle();
    const chest = turn(joints.chest).invert();
    for (const side of SIDES) {
      const { at, from = 'shoulder', by = 'wrist', elbow, fingers, palm } = plan.hands[side], k = side === 'L' ? 1 : -1;
      const s = place(joints[`shoulder${side}`]), open = vec(fingers).normalize(), inner = vec(palm);
      // Palm of the left hand faces -X in its own space, of the right hand +X.
      const x = inner.addScaledVector(open, -inner.dot(open)).normalize().multiplyScalar(-k), y = open.clone().negate();
      const hand = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
      const goal = vec(at);
      if (from === 'shoulder') goal.add(s);
      if (by === 'grip') goal.sub(new THREE.Vector3(GRIP[0] * k, GRIP[1], GRIP[2]).multiplyScalar(H).applyQuaternion(hand));
      const { middle, end } = knee(s, goal, BONE.upperArm * H, BONE.forearm * H * stretch[side], vec(elbow));
      const upper = frame(middle.clone().sub(s), end.clone().sub(middle)), lower = end.clone().sub(middle).applyQuaternion(upper.clone().invert());
      const bend = Math.atan2(-lower.z, -lower.y), fore = upper.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), bend));
      out[`shoulder${side}`] = angles(chest.clone().multiply(upper));
      out[`elbow${side}`] = [bend / RAD, 0, 0];
      // The turn about the hand's long axis is kept apart from the bend of the wrist.
      const wrist = fore.invert().multiply(hand), spin = new THREE.Quaternion(0, wrist.y, 0, wrist.w).normalize();
      if (spin.w < 0) spin.set(0, -spin.y, 0, -spin.w);
      twist[side] = (2 * Math.asin(Math.max(-1, Math.min(1, spin.y)))) / RAD;
      out[`wrist${side}`] = angles(wrist.multiply(spin.invert()));
    }
  }
  return {
    joints: { ...out }, hands: { L: plan.hands.L.shape ?? 'relaxed', R: plan.hands.R.shape ?? 'relaxed' },
    handTwist: { ...twist }, forearmStretch: { ...stretch }, offset: [...offset], ...(plan.ground === undefined ? {} : { ground: plan.ground }),
  };
}
