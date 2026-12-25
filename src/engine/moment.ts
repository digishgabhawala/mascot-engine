import * as THREE from 'three';
import type { Reacher } from './reach.ts';
import { JOINT_NAMES, type FaceState, type HandShape, type JointName, type JointPose, type Pose, type Side, type Vec3 } from './types.ts';
import { blendFaces, readJoint } from './pose.ts';

/** Takes a hand or a foot somewhere by bending the whole limb. */
export interface Put {
  /**
   * Metres away from where it rests in the still scene. A hand that touches something moves along
   * that surface: [right, up, out of it]. A free hand and a foot: [the mascot's left, up, forwards].
   */
  by?: Vec3;
  /** Degrees around the same three axes, turning on the spot that touches: the fingertip, the palm, the ball of the foot, or its heel when the toes come up. */
  turn?: Vec3;
  /**
   * Only for a free hand: 0 (default) = it goes along with body and arm, 1 = it stays at its place in
   * the room, moved by `by`. A hand or foot that touches something always stays.
   */
  hold?: number;
  /** Only for a hand with something to drink: 0 = where it rests, 1 = the rim is at the lips, tipped by `tip` degrees. */
  sip?: { share: number; tip: number };
}

/** How a foot stands, in metres and degrees. */
export interface Stance {
  /** From the middle of the hip joints to the ankle: to his left, forwards, and down. */
  left: number; ahead: number; below: number;
  /** How far the toes point to his left. */
  yaw: number;
  /** From the ankle to the ball of the foot, and the length of thigh and shin together. */
  ball: number; leg: number;
}

/**
 * What one source of movement (a named move, the life in a figure, a track) adds at one moment.
 * An empty one leaves the still scene as it is.
 */
export interface Moment {
  /** Degrees added to the pose. */
  joints?: JointPose;
  /** Takes some joints towards another pose: 0 = not at all, 1 = there, a little above 1 = past it. Each joint has its own share, so an arm can unfold from the shoulder. */
  toward?: { pose: Pose; share: Partial<Record<JointName, number>> };
  /** Metres added to the place of the hips: [left, up, forwards]. The feet stay where they are. */
  shift?: Vec3;
  /** Factors for the length of a bone, such as `chest` for the back below it: breathing, squash and stretch. */
  stretch?: Partial<Record<JointName, number>>;
  hands?: Partial<Record<Side, HandShape>>;
  limbs?: Partial<Record<Reacher, Put>>;
  face?: {
    /** Goes towards this face by `share`. */
    to?: FaceState; share?: number;
    /** How far the eyes are open, times this: 0 shuts them. */
    lids?: number;
    /** Added to the gaze and to the height of the brows. */
    gaze?: readonly [number, number]; brows?: number;
  };
  /** Options of props, by the prop's name in the scene. */
  options?: Record<string, Record<string, unknown>>;
}

const RAD = Math.PI / 180;
const add = (a: Vec3 = [0, 0, 0], b: Vec3 = [0, 0, 0]): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const turnOf = (v: Vec3 = [0, 0, 0]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(v[0] * RAD, v[1] * RAD, v[2] * RAD, 'XYZ'));

/** The still pose with everything that moves it. Adding comes after going towards another pose, so a waving hand waves up there. */
export function movePose(still: Pose, moments: readonly Moment[]): Pose {
  const joints: JointPose = { ...still.joints }, stretch = { ...still.stretch }, twist = { ...still.handTwist };
  let offset = still.offset ?? ([0, 0, 0] as Vec3);
  const between = new THREE.Object3D();
  for (const { toward } of moments) for (const name of JOINT_NAMES) {
    const share = toward?.share[name];
    if (!toward || !share) continue;
    between.quaternion.slerpQuaternions(turnOf(joints[name]), turnOf(toward.pose.joints[name]), share);
    joints[name] = readJoint(between);
    const side = name === 'wristL' ? 'L' : name === 'wristR' ? 'R' : undefined;
    if (side) twist[side] = (twist[side] ?? 0) + ((toward.pose.handTwist?.[side] ?? 0) - (twist[side] ?? 0)) * share;
  }
  for (const m of moments) {
    for (const [name, v] of Object.entries(m.joints ?? {}) as [JointName, Vec3][]) joints[name] = add(joints[name], v);
    for (const [name, k] of Object.entries(m.stretch ?? {}) as [JointName, number][]) stretch[name] = (stretch[name] ?? 1) * k;
    offset = add(offset, m.shift);
  }
  return { ...still, joints, stretch, handTwist: twist, offset };
}

export function moveFace(still: FaceState, moments: readonly Moment[]): FaceState {
  let face = still, lids = 1, brows = 0, x = 0, y = 0;
  for (const { face: f } of moments) {
    if (!f) continue;
    if (f.to && f.share) face = blendFaces(face, f.to, Math.max(0, Math.min(1, f.share)));
    lids *= f.lids ?? 1;
    brows += f.brows ?? 0;
    x += f.gaze?.[0] ?? 0;
    y += f.gaze?.[1] ?? 0;
  }
  return {
    ...face, lidL: face.lidL * lids, lidR: face.lidR * lids, gaze: [face.gaze[0] + x, face.gaze[1] + y],
    browL: { ...face.browL, raise: face.browL.raise + brows }, browR: { ...face.browR, raise: face.browR.raise + brows },
  };
}

/** Several sources may move one limb; `sip` is for one at a time. */
export function movePuts(moments: readonly Moment[]): Partial<Record<Reacher, Put>> {
  const out: Partial<Record<Reacher, Put>> = {};
  for (const { limbs = {} } of moments) for (const [who, put] of Object.entries(limbs) as [Reacher, Put][]) {
    const had = out[who];
    out[who] = had ? { ...had, ...put, by: add(had.by, put.by), turn: add(had.turn, put.turn), hold: Math.max(had.hold ?? 0, put.hold ?? 0) } : put;
  }
  return out;
}

