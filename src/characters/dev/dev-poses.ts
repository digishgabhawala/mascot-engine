import type { Pose } from '../../engine/kit.ts';

/** Angles are [x, y, z] in degrees; see "Joint angles" in the README. */
export const DEV_POSES: Record<string, Pose> = {
  stand: {
    joints: {
      shoulderL: [-6, 0, 7], elbowL: [-12, 0, 0], wristL: [5, 0, -13], shoulderR: [-6, 0, -7], elbowR: [-12, 0, 0], wristR: [5, 0, 13],
      ankleL: [0, 44, 0], ankleR: [0, -44, 0],
    },
    hands: { L: 'relaxed', R: 'relaxed' }, handTwist: { L: -50, R: 50 },
  },
};
