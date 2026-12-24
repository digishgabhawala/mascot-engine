import * as THREE from 'three';
import { JOINT_FIELDS, JOINT_NAMES, type FaceState, type JointAngles, type JointName, type JointPose, type Pose, type Vec3 } from './types.ts';

const RAD = Math.PI / 180;

/** Turns body-meaning angles into a rotation. Rest pose: arms and legs hang along -Y, face to +Z. */
export function jointRotation(joint: JointName, a: JointAngles = {}): THREE.Quaternion {
  // On the mascot's left (+X) outwards is +X and inwards is -X; the right side is the mirror image.
  const m = joint.endsWith('R') ? -1 : 1;
  const { forward = 0, side = 0, turn = 0, out = 0, twist = 0, bend = 0 } = a;
  const e = (x: number, y: number, z: number, order: THREE.EulerOrder) =>
    new THREE.Quaternion().setFromEuler(new THREE.Euler(x * RAD, y * RAD, z * RAD, order));
  switch (joint) {
    case 'hips': case 'spine': case 'chest': case 'neck': case 'head':
      return e(forward, turn, -side, 'YXZ');
    case 'shoulderL': case 'shoulderR': case 'hipL': case 'hipR':
      return e(-forward, -twist * m, out * m, 'XZY');
    case 'elbowL': case 'elbowR':
      return e(-bend, -twist * m, 0, 'XYZ');
    case 'kneeL': case 'kneeR':
      return e(bend, 0, 0, 'XYZ');
    case 'wristL': case 'wristR':
      return e(-side, -twist * m, -bend * m, 'YXZ');
    case 'ankleL': case 'ankleR':
      return e(-bend, -twist * m, side * m, 'YXZ');
  }
}

/** Sets every joint. Joints the pose does not mention go back to rest, so nothing is left over from before. */
export function applyPose(joints: Record<JointName, THREE.Object3D>, pose: Pose): void {
  for (const name of JOINT_NAMES) joints[name].quaternion.copy(jointRotation(name, pose.joints[name]));
  const hips = joints.hips;
  const rest = (hips.userData.rest ??= hips.position.clone()) as THREE.Vector3;
  hips.position.copy(rest).add(new THREE.Vector3(...(pose.offset ?? [0, 0, 0])));
}

/** Scene overrides win over the pose, one angle at a time. */
export function overrideJoints(base: JointPose, over: JointPose): JointPose {
  const out: JointPose = { ...base };
  for (const name of Object.keys(over) as JointName[]) out[name] = { ...base[name], ...over[name] };
  return out;
}

const mix = (a: number, b: number, w: number) => a + (b - a) * w;

/** Pose between a (w = 0) and b (w = 1). Hand shapes and `ground` switch halfway. */
export function blendPoses(a: Pose, b: Pose, w: number): Pose {
  const joints: JointPose = {};
  for (const name of JOINT_NAMES) {
    const ja = a.joints[name], jb = b.joints[name];
    if (!ja && !jb) continue;
    const j: JointAngles = {};
    for (const f of JOINT_FIELDS[name]) {
      if (ja?.[f] !== undefined || jb?.[f] !== undefined) j[f] = mix(ja?.[f] ?? 0, jb?.[f] ?? 0, w);
    }
    joints[name] = j;
  }
  const near = w < 0.5 ? a : b;
  const oa = a.offset ?? [0, 0, 0], ob = b.offset ?? [0, 0, 0];
  return {
    joints,
    offset: [0, 1, 2].map((i) => mix(oa[i]!, ob[i]!, w)) as Vec3,
    ground: near.ground ?? true,
    ...(near.hands ? { hands: near.hands } : {}),
  };
}

/** Face between a and b. The mouth switches halfway. */
export function blendFaces(a: FaceState, b: FaceState, w: number): FaceState {
  const brow = (s: 'L' | 'R') => ({
    raise: mix(a.brows[s].raise, b.brows[s].raise, w), tilt: mix(a.brows[s].tilt, b.brows[s].tilt, w),
  });
  return {
    brows: { L: brow('L'), R: brow('R') },
    eyes: mix(a.eyes, b.eyes, w),
    gaze: [mix(a.gaze[0], b.gaze[0], w), mix(a.gaze[1], b.gaze[1], w)],
    lids: { L: mix(a.lids.L, b.lids.L, w), R: mix(a.lids.R, b.lids.R, w) },
    mouth: w < 0.5 ? a.mouth : b.mouth,
  };
}
