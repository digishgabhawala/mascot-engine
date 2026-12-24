import * as THREE from 'three';
import { JOINT_NAMES, type JointName, type Vec3 } from './types.ts';

/** Rest places of the joints in metres, in the mascot's own space. Limbs are given for the left (+X) side. */
export interface RigPlan {
  hips: Vec3; spine: Vec3; chest: Vec3; neck: Vec3; head: Vec3;
  shoulder: Vec3;
  /** Lengths, because arms and legs hang straight down at rest. */
  upperArm: number; forearm: number;
  hip: Vec3;
  thigh: number; shin: number;
}

const PARENT: Record<JointName, JointName | null> = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  shoulderL: 'chest', elbowL: 'shoulderL', wristL: 'elbowL', shoulderR: 'chest', elbowR: 'shoulderR', wristR: 'elbowR',
  hipL: 'hips', kneeL: 'hipL', ankleL: 'kneeL', hipR: 'hips', kneeR: 'hipR', ankleR: 'kneeR',
};

/** Builds the skeleton every mascot shares. Add meshes to the joints. */
export function createRig(plan: RigPlan): { root: THREE.Group; joints: Record<JointName, THREE.Object3D> } {
  const at = {} as Record<JointName, Vec3>;
  for (const n of ['hips', 'spine', 'chest', 'neck', 'head'] as const) at[n] = plan[n];
  for (const [side, m] of [['L', 1], ['R', -1]] as const) {
    const [sx, sy, sz] = plan.shoulder, [hx, hy, hz] = plan.hip;
    at[`shoulder${side}`] = [sx * m, sy, sz];
    at[`elbow${side}`] = [sx * m, sy - plan.upperArm, sz];
    at[`wrist${side}`] = [sx * m, sy - plan.upperArm - plan.forearm, sz];
    at[`hip${side}`] = [hx * m, hy, hz];
    at[`knee${side}`] = [hx * m, hy - plan.thigh, hz];
    at[`ankle${side}`] = [hx * m, hy - plan.thigh - plan.shin, hz];
  }
  const root = new THREE.Group();
  const joints = {} as Record<JointName, THREE.Object3D>;
  for (const name of JOINT_NAMES) {
    const j = new THREE.Group();
    j.name = name;
    joints[name] = j;
  }
  for (const name of JOINT_NAMES) {
    const parent = PARENT[name];
    const [x, y, z] = at[name], [px, py, pz] = parent ? at[parent] : [0, 0, 0];
    joints[name].position.set(x - px!, y - py!, z - pz!);
    (parent ? joints[parent] : root).add(joints[name]);
  }
  return { root, joints };
}
