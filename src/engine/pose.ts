import * as THREE from 'three';
import {
  HAND_SHAPES, JOINT_NAMES,
  type BrowState, type FaceState, type JointName, type JointPose, type Pose, type Side, type Vec3,
} from './types.ts';

const RAD = Math.PI / 180;
type Joints = Record<JointName, THREE.Object3D>;

/** The joint's place at rest, remembered the first time it is asked for. */
export const restPosition = (joint: THREE.Object3D): THREE.Vector3 =>
  (joint.userData.rest ??= joint.position.clone()) as THREE.Vector3;

/** Sets every joint. Joints the pose does not mention go back to rest, so nothing is left over from before. */
export function applyPose(joints: Joints, pose: Pose): void {
  for (const name of JOINT_NAMES) {
    const [x, y, z] = pose.joints[name] ?? [0, 0, 0];
    joints[name].rotation.set(x * RAD, y * RAD, z * RAD, 'XYZ');
    joints[name].position.copy(restPosition(joints[name])).multiplyScalar(pose.stretch?.[name] ?? 1);
  }
  for (const side of ['L', 'R'] as const) {
    // The twist happens inside the wrist, so it is the last turn and leaves the contract as it is.
    joints[`wrist${side}`].rotateY((pose.handTwist?.[side] ?? 0) * RAD);
    joints[`wrist${side}`].position.multiplyScalar(pose.forearmStretch?.[side] ?? 1);
  }
  joints.hips.position.add(new THREE.Vector3(...(pose.offset ?? [0, 0, 0])));
}

/** A joint's present rotation, written the way poses are. */
export function readJoint(joint: THREE.Object3D): Vec3 {
  const e = new THREE.Euler().setFromQuaternion(joint.quaternion, 'XYZ');
  return [e.x / RAD, e.y / RAD, e.z / RAD];
}

/** The same pose with left and right exchanged. */
export function mirrorPose(pose: Pose): Pose {
  const other = <T>(v: Partial<Record<Side, T>> | undefined, map: (x: T) => T = (x) => x): Partial<Record<Side, T>> => ({
    ...(v?.R === undefined ? {} : { L: map(v.R) }), ...(v?.L === undefined ? {} : { R: map(v.L) }),
  });
  const joints: JointPose = {}, stretch: Pose['stretch'] = {};
  const across = (name: JointName) => (name.endsWith('L') ? name.slice(0, -1) + 'R' : name.endsWith('R') ? name.slice(0, -1) + 'L' : name) as JointName;
  for (const [name, [x, y, z]] of Object.entries(pose.joints) as [JointName, Vec3][]) joints[across(name)] = [x, -y, -z];
  for (const [name, k] of Object.entries(pose.stretch ?? {}) as [JointName, number][]) stretch[across(name)] = k;
  const [ox, oy, oz] = pose.offset ?? [0, 0, 0];
  return {
    ...pose, joints, offset: [-ox, oy, oz], hands: other(pose.hands),
    handTwist: other(pose.handTwist, (d) => -d), forearmStretch: other(pose.forearmStretch),
    ...(pose.stretch ? { stretch } : {}),
  };
}

const CHAIN: Partial<Record<JointName, JointName[]>> = { elbowL: ['shoulderL'], elbowR: ['shoulderR'], wristL: ['shoulderL', 'elbowL'], wristR: ['shoulderR', 'elbowR'] };

/**
 * The angles of a joint after turning it by `degrees` around the line from his back to his front,
 * whatever way the arm is held: this is how a forearm or a hand waves from side to side as seen
 * from the front. Positive goes towards his own right when the arm is up.
 */
export function swingSideways({ joints }: Pose, name: JointName, degrees: number): Vec3 {
  const turn = (v: Vec3 = [0, 0, 0]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(v[0] * RAD, v[1] * RAD, v[2] * RAD, 'XYZ'));
  const parents = (CHAIN[name] ?? []).reduce((q, n) => q.multiply(turn(joints[n])), new THREE.Quaternion());
  const across = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), degrees * RAD), joint = new THREE.Object3D();
  joint.quaternion.copy(parents.clone().invert().multiply(across).multiply(parents).multiply(turn(joints[name])));
  return readJoint(joint);
}

const mix = (a: number, b: number, w: number) => a + (b - a) * w;

/** Pose between a (w = 0) and b (w = 1). Each joint takes the shortest way. Hand shapes and `ground` switch halfway. */
export function blendPoses(a: Pose, b: Pose, w: number): Pose {
  const turn = (v: Vec3 = [0, 0, 0]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(v[0] * RAD, v[1] * RAD, v[2] * RAD, 'XYZ'));
  const between = new THREE.Object3D();
  const joints: JointPose = {};
  for (const name of JOINT_NAMES) {
    if (!a.joints[name] && !b.joints[name]) continue;
    between.quaternion.slerpQuaternions(turn(a.joints[name]), turn(b.joints[name]), w);
    joints[name] = readJoint(between);
  }
  const sides = (pick: (p: Pose) => Partial<Record<Side, number>> | undefined, otherwise: number) => ({
    L: mix(pick(a)?.L ?? otherwise, pick(b)?.L ?? otherwise, w), R: mix(pick(a)?.R ?? otherwise, pick(b)?.R ?? otherwise, w),
  });
  const near = w < 0.5 ? a : b, stretch: Pose['stretch'] = {};
  for (const name of JOINT_NAMES) if (a.stretch?.[name] || b.stretch?.[name]) stretch[name] = mix(a.stretch?.[name] ?? 1, b.stretch?.[name] ?? 1, w);
  const oa = a.offset ?? [0, 0, 0], ob = b.offset ?? [0, 0, 0];
  return {
    joints,
    ...(near.hands ? { hands: near.hands } : {}),
    handTwist: sides((p) => p.handTwist, 0),
    forearmStretch: sides((p) => p.forearmStretch, 1),
    ...(Object.keys(stretch).length ? { stretch } : {}),
    offset: [0, 1, 2].map((i) => mix(oa[i]!, ob[i]!, w)) as Vec3,
    ground: near.ground ?? true,
  };
}

/** Face between a and b. An open mouth closes or opens smoothly; its kind switches halfway. */
export function blendFaces(a: FaceState, b: FaceState, w: number): FaceState {
  const brow = (p: BrowState, q: BrowState): BrowState => ({ raise: mix(p.raise, q.raise, w), tilt: mix(p.tilt, q.tilt, w) });
  return {
    browL: brow(a.browL, b.browL), browR: brow(a.browR, b.browR),
    lidL: mix(a.lidL, b.lidL, w), lidR: mix(a.lidR, b.lidR, w),
    gaze: [mix(a.gaze[0], b.gaze[0], w), mix(a.gaze[1], b.gaze[1], w)],
    mouth: {
      kind: w < 0.5 ? a.mouth.kind : b.mouth.kind,
      width: mix(a.mouth.width, b.mouth.width, w), curve: mix(a.mouth.curve, b.mouth.curve, w), open: mix(a.mouth.open, b.mouth.open, w),
    },
  };
}

/**
 * Reads a table of poses from plain JSON, for example the `poses` part of a style spec, and checks
 * it. Notes such as `reference` or `hipsHeight` are ignored: the floor contact is worked out here.
 */
export function readPoses(json: unknown): Record<string, Pose> {
  const out: Record<string, Pose> = {};
  for (const [name, raw] of Object.entries(json as Record<string, Partial<Pose>>)) {
    for (const [joint, v] of Object.entries(raw.joints ?? {})) {
      if (!(JOINT_NAMES as readonly string[]).includes(joint)) throw new Error(`Pose "${name}": unknown joint "${joint}"`);
      if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) throw new Error(`Pose "${name}": ${joint} must be [x, y, z] in degrees`);
    }
    for (const shape of Object.values(raw.hands ?? {})) if (!HAND_SHAPES.includes(shape)) throw new Error(`Pose "${name}": unknown hand shape "${shape}"`);
    const { joints = {}, hands, handTwist, forearmStretch, stretch, offset, ground } = raw;
    out[name] = {
      joints, ...(hands ? { hands } : {}), ...(handTwist ? { handTwist } : {}), ...(forearmStretch ? { forearmStretch } : {}),
      ...(stretch ? { stretch } : {}), ...(offset ? { offset } : {}), ...(ground === undefined ? {} : { ground }),
    };
  }
  return out;
}
