import * as THREE from 'three';
import { expect, test } from 'vitest';
import { applyPose, blendPoses, mirrorPose, readPoses } from '../src/engine/pose.ts';
import { createRig } from '../src/engine/rig.ts';
import { parseScene } from '../src/engine/scene.ts';
import { buildStage } from '../src/engine/stage.ts';
import type { JointName, Pose } from '../src/engine/types.ts';

const rig = () => createRig({
  hips: [0, 0.9, 0], spine: [0, 1, 0], chest: [0, 1.2, 0], neck: [0, 1.4, 0], head: [0, 1.5, 0],
  shoulder: [0.2, 1.3, 0], upperArm: 0.3, forearm: 0.25, hip: [0.1, 0.85, 0], thigh: 0.4, shin: 0.38,
});
const at = (pose: Pose, joint: JointName) => {
  const { root, joints } = rig();
  applyPose(joints, pose);
  root.updateMatrixWorld(true);
  return joints[joint].getWorldPosition(new THREE.Vector3());
};
const close = (v: THREE.Vector3, [x, y, z]: number[]) => {
  expect(v.x).toBeCloseTo(x!, 4); expect(v.y).toBeCloseTo(y!, 4); expect(v.z).toBeCloseTo(z!, 4);
};

test('joint angles mean what the README says', () => {
  close(at({ joints: { elbowL: [-90, 0, 0] } }, 'wristL'), [0.2, 1, 0.25]); // elbow bends forwards
  close(at({ joints: { shoulderL: [0, 0, 90] } }, 'wristL'), [0.75, 1.3, 0]); // left arm out to his left
  close(at({ joints: { shoulderR: [0, 0, -90] } }, 'wristR'), [-0.75, 1.3, 0]);
  close(at({ joints: { kneeL: [90, 0, 0] } }, 'ankleL'), [0.1, 0.45, -0.38]); // knee bends backwards
  close(at({ joints: { chest: [0, 90, 0] } }, 'shoulderL'), [0, 1.3, -0.2]); // turned to face his left
  close(at({ joints: {}, forearmStretch: { L: 1.2 } }, 'wristL'), [0.2, 0.7, 0]);
});

test('nothing is left over from the pose before', () => {
  const { joints } = rig();
  applyPose(joints, { joints: { elbowL: [-90, 0, 0] }, forearmStretch: { L: 1.2 }, handTwist: { L: 40 }, offset: [0, 1, 0] });
  applyPose(joints, { joints: {} });
  expect(joints.elbowL.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(0);
  expect(joints.wristL.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(0);
  close(joints.wristL.position, [0, -0.25, 0]);
  close(joints.hips.position, [0, 0.9, 0]);
});

test('blending goes from one pose to the other', () => {
  const a: Pose = { joints: { elbowL: [-20, 0, 0] }, hands: { L: 'fist' } };
  const b: Pose = { joints: { elbowL: [-80, 0, 0], head: [0, 40, 0] }, hands: { L: 'open' }, offset: [0, 0.2, 0], forearmStretch: { R: 1.2 } };
  expect(blendPoses(a, b, 0).joints.elbowL![0]).toBeCloseTo(-20);
  expect(blendPoses(a, b, 1).joints.elbowL![0]).toBeCloseTo(-80);
  const half = blendPoses(a, b, 0.5);
  expect(half.joints.elbowL![0]).toBeCloseTo(-50);
  expect(half.joints.head![1]).toBeCloseTo(20);
  expect(half.offset![1]).toBeCloseTo(0.1);
  expect(half.forearmStretch!.R).toBeCloseTo(1.1);
  expect(blendPoses(a, b, 0.49).hands!.L).toBe('fist');
  expect(blendPoses(a, b, 0.51).hands!.L).toBe('open');
});

test('a mirrored pose is the mirror image', () => {
  const pose: Pose = { joints: { shoulderL: [-40, 20, 30], elbowL: [-60, 10, 0], chest: [5, 15, -8] }, handTwist: { L: 30 }, hands: { L: 'point' } };
  const here = at(pose, 'wristL'), there = at(mirrorPose(pose), 'wristR');
  close(there, [-here.x, here.y, here.z]);
  expect(mirrorPose(pose)).toMatchObject({ handTwist: { R: -30 }, hands: { R: 'point' } });
});

test('poses can be read from a style spec', () => {
  const spec = { shrug: { joints: { elbowL: [-135, 0, 0] }, hands: { L: 'open' }, handTwist: { L: 85 }, reference: 'a.png', hipsHeight: 0.36 } };
  expect(readPoses(spec)).toEqual({ shrug: { joints: { elbowL: [-135, 0, 0] }, hands: { L: 'open' }, handTwist: { L: 85 } } });
  expect(() => readPoses({ x: { joints: { elbow: [0, 0, 0] } } })).toThrow(/unknown joint "elbow"/);
});

test('reach puts palm and sole on their targets', () => {
  const { character } = buildStage(parseScene({
    mascot: 'placeholder', pose: { name: 'hold', ground: false }, position: [0.1, 0, 0.2], turn: 30,
    reach: { handL: [0.35, 1.25, 0.5], footR: [0.05, 0.25, 0.45] },
  }));
  character.root.updateWorldMatrix(true, true);
  expect(character.grips.L.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(0.35, 1.25, 0.5))).toBeLessThan(0.002);
  const box = new THREE.Box3().setFromObject(character.joints.ankleR);
  expect(box.distanceToPoint(new THREE.Vector3(0.05, 0.25, 0.45))).toBeLessThan(0.03);
});
