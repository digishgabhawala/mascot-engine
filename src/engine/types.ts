import type * as THREE from 'three';

export type Vec3 = [number, number, number];
export type Side = 'L' | 'R';

export const JOINT_NAMES = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR',
  'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR',
] as const;
export type JointName = (typeof JOINT_NAMES)[number];

/**
 * Joint angles are degrees with body meanings, the same on both sides, so the
 * same numbers on L and R always give a mirror-symmetric pose. Missing = 0.
 * What each one does is in README.md, "Joint angles".
 */
export interface JointAngles {
  forward?: number;
  side?: number;
  turn?: number;
  out?: number;
  twist?: number;
  bend?: number;
}

/** Which angles each kind of joint understands. */
export const JOINT_FIELDS: Record<JointName, readonly (keyof JointAngles)[]> = {
  hips: ['forward', 'side', 'turn'],
  spine: ['forward', 'side', 'turn'],
  chest: ['forward', 'side', 'turn'],
  neck: ['forward', 'side', 'turn'],
  head: ['forward', 'side', 'turn'],
  shoulderL: ['forward', 'out', 'twist'],
  shoulderR: ['forward', 'out', 'twist'],
  elbowL: ['bend', 'twist'],
  elbowR: ['bend', 'twist'],
  wristL: ['bend', 'side', 'twist'],
  wristR: ['bend', 'side', 'twist'],
  hipL: ['forward', 'out', 'twist'],
  hipR: ['forward', 'out', 'twist'],
  kneeL: ['bend'],
  kneeR: ['bend'],
  ankleL: ['bend', 'side', 'twist'],
  ankleR: ['bend', 'side', 'twist'],
};

export type JointPose = Partial<Record<JointName, JointAngles>>;

export const HAND_SHAPES = ['relaxed', 'fist', 'point', 'open', 'grip', 'thumbsUp'] as const;
export type HandShape = (typeof HAND_SHAPES)[number];

export interface Pose {
  joints: JointPose;
  /** Moves the hips from their rest place, in metres. */
  offset?: Vec3;
  /**
   * true (default): the body is moved up or down until its lowest point touches the floor.
   * false: height comes from `offset` only, for sitting or jumping.
   */
  ground?: boolean;
  /** Hand shapes that belong to the pose. A scene can override them. */
  hands?: Partial<Record<Side, HandShape>>;
}

export const MOUTH_SHAPES = ['flat', 'smile', 'grin', 'open', 'o', 'frown', 'smirk'] as const;
export type MouthShape = (typeof MOUTH_SHAPES)[number];

export interface BrowState {
  /** -1 low, 0 normal, 1 high */
  raise: number;
  /** 1 = inner end down (angry), -1 = inner end up (worried) */
  tilt: number;
}

export interface FaceState {
  brows: Record<Side, BrowState>;
  /** Eye size: 1 normal, 1.25 surprised, 0.85 squint */
  eyes: number;
  /** Where the pupils look, -1..1. [x, y]: +x = the mascot's own left, +y = up */
  gaze: [number, number];
  /** 0 = open, 1 = shut */
  lids: Record<Side, number>;
  mouth: MouthShape;
}

/** Every mascot meets this. The engine never looks past it. */
export interface Character {
  id: string;
  root: THREE.Object3D;
  joints: Record<JointName, THREE.Object3D>;
  setPose(pose: Pose): void;
  setFace(face: FaceState): void;
  setHand(side: Side, shape: HandShape): void;
  /**
   * Where a held prop attaches. Origin: middle of the closed fist.
   * +Y: out of the thumb side. +Z: the way the fingers point when open.
   * With the forearm level and the thumb up, +Y is up, so an upright mug stays upright.
   */
  grips: Record<Side, THREE.Object3D>;
}
