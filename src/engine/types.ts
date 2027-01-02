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
 * Joint rotations are [x, y, z] in degrees, three.js Euler order 'XYZ', in the parent's frame.
 * At rest every joint frame is parallel to the world: arms and legs hang along -Y, face to +Z.
 *   x negative: arm or leg swings forward, elbow bends. x positive: knee bends, body or head leans forward.
 *   y positive: turns towards the mascot's own left (+X).
 *   z positive: a left arm or leg moves away from the body. For the right side it is negative.
 * To mirror a pose swap L and R and change the sign of y and z (`mirrorPose`).
 */
export type JointPose = Partial<Record<JointName, Vec3>>;

/** `cup`: palm up, the fingers curled a little round something that lies in it. `pen`: the tips of three fingers round something thin. */
export const HAND_SHAPES = ['relaxed', 'fist', 'point', 'open', 'cup', 'grip', 'pen', 'thumbsUp'] as const;
export type HandShape = (typeof HAND_SHAPES)[number];

export interface Pose {
  joints: JointPose;
  /** Hand shapes that belong to the pose. A scene can override them. */
  hands?: Partial<Record<Side, HandShape>>;
  /** Degrees about the hand's own long axis. At 0 the thumb points forward and the palm faces the thigh. */
  handTwist?: Partial<Record<Side, number>>;
  /** Longer forearm, 1 to 1.2, for poses the drawings cheat on: crossed arms, typing. */
  forearmStretch?: Partial<Record<Side, number>>;
  /** Longer or shorter bones, by the joint at their end: `chest` 1.02 makes the back below the chest 2% longer. For breathing, squash and stretch. */
  stretch?: Partial<Record<JointName, number>>;
  /** Moves the hips from their rest place, in metres. */
  offset?: Vec3;
  /**
   * true (default): the body is moved up or down until its lowest point touches the floor.
   * false: height comes from `offset` only, for sitting on something or jumping.
   */
  ground?: boolean;
}

export interface BrowState {
  /** Up or down, as a share of the mascot's height: 0.01 is a clear lift. */
  raise: number;
  /** Degrees. Positive drops the inner end (angry), negative lifts it (worried). */
  tilt: number;
}

export interface MouthState {
  kind: 'line' | 'open';
  /** All sizes are shares of the mascot's height. */
  width: number;
  /** How far the middle hangs below the ends. Negative = frown. */
  curve: number;
  /** Height of the opening; 0 for a line. */
  open: number;
}

export interface FaceState {
  browL: BrowState;
  browR: BrowState;
  /** How far each eye is open: 0 shut, 0.5 half, 1 normal, 1.45 wide with surprise. */
  lidL: number;
  lidR: number;
  /** Moves the irises: [towards the mascot's own left, up], as shares of its height. */
  gaze: [number, number];
  mouth: MouthState;
}

/** Where the camera is, in degrees: 0 = straight in front, 90 = on the mascot's own left. */
export interface ViewAngles {
  body: number;
  head: number;
  /** How far above the head's own level the camera is. */
  pitch: number;
}

/** Every mascot meets this. The engine never looks past it. */
export interface Character {
  id: string;
  /** Its scale says how tall they are: poses, seats and places to touch are written for somebody of scale 1. */
  root: THREE.Object3D;
  joints: Record<JointName, THREE.Object3D>;
  setPose(pose: Pose): void;
  /**
   * Optional. For a mascot whose joints also move, not only turn, such as a shoulder that rises with
   * its arm: puts those joints where the present angles want them. The engine asks for it while it
   * bends a limb towards something. `setPose` must include it.
   */
  followJoints?(): void;
  setFace(face: FaceState): void;
  setHand(side: Side, shape: HandShape): void;
  /**
   * Where a held prop attaches. Origin: middle of the closed fist, or for `pen` the spot between the fingertips, with the pen along +Y.
   * +Y: out of the thumb side. +Z: the way the fingers point when open.
   * With the forearm level and the thumb up, +Y is up, so an upright mug stays upright.
   */
  grips: Record<Side, THREE.Object3D>;
  /** Optional. Middle of the lips in the space of the `head` joint, in metres, for drinking. Estimated from the shape of the face when missing. */
  lips?: Vec3;
  /**
   * Optional. Called after the pose is set and before drawing, so a mascot can cheat as a
   * draughtsman would: put the nose line on the far side, shift the irises. Must depend on `view` only.
   */
  setView?(view: ViewAngles): void;
}
