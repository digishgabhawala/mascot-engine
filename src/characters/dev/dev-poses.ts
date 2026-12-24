import type { Pose } from '../../engine/kit.ts';

const standing = {
  shoulderL: [-6, 0, 7], elbowL: [-12, 0, 0], wristL: [5, 0, -13], shoulderR: [-6, 0, -7], elbowR: [-12, 0, 0], wristR: [5, 0, 13],
  ankleL: [0, 44, 0], ankleR: [0, -44, 0],
} as const satisfies Pose['joints'];

/** Angles are [x, y, z] in degrees; see "Joint angles" in the README. */
export const DEV_POSES: Record<string, Pose> = {
  stand: { joints: standing, hands: { L: 'relaxed', R: 'relaxed' }, handTwist: { L: -50, R: 50 } },
  /** Standing, to be seen from the side: splayed feet look odd from there, so the toes point ahead. */
  standSide: { joints: { ...standing, shoulderL: [-4, 0, 6], shoulderR: [6, 0, -6], ankleL: [0, 5, 0], ankleR: [0, -5, 0] }, hands: { L: 'relaxed', R: 'relaxed' }, handTwist: { L: -50, R: 50 } },
  /** Straight ahead of him, level, with his left arm. */
  point: {
    joints: { ...standing, shoulderL: [-88, 0, 0], elbowL: [-3, 0, 0], wristL: [0, 0, 0], chest: [0, -8, 0] },
    hands: { L: 'point', R: 'relaxed' }, handTwist: { L: 0, R: 50 },
  },
  /** Up, forward and to his left; the other hand rests behind his back. */
  pointUp: {
    joints: {
      ...standing, shoulderL: [-119, 0, 16], elbowL: [-5, 0, 6], wristL: [-15, 0, 15], shoulderR: [25, 75, 0], elbowR: [-40, 0, 0], wristR: [0, 0, 0],
      hipL: [0, 0, 5], hipR: [0, 0, -5], ankleL: [0, 44, -5], ankleR: [0, -44, 5],
    },
    hands: { L: 'point', R: 'relaxed' }, handTwist: { L: -50, R: 25 },
  },
  /** Leaning over a desk, one hand each side of what he holds. */
  holdCable: {
    joints: {
      hips: [10, 0, 0], spine: [5, 0, 0], head: [10, 0, 0], shoulderL: [-40, -30, 0], elbowL: [-60, 0, 0], wristL: [-10, 0, 0],
      shoulderR: [-40, 5, 0], elbowR: [-75, 0, 0], wristR: [10, 0, 0], hipL: [-15, 0, 0], hipR: [-15, 0, 0], ankleL: [5, 0, 0], ankleR: [5, 0, 0],
    },
    hands: { L: 'grip', R: 'grip' }, handTwist: { L: -10, R: 10 },
  },
  /** On hands and feet, not knees: back arched, head up, one foot ahead of the other. */
  crawl: {
    joints: {
      hips: [62, 0, -6], spine: [8, 0, 0], chest: [18, 10, 10], neck: [-28, 0, 0], head: [-32, 0, 0],
      shoulderL: [-100, 0, 8], elbowL: [-8, 0, 0], wristL: [-60, 0, 0], shoulderR: [-100, 0, 8], elbowR: [-8, 0, 0], wristR: [-60, 0, 0],
      hipL: [-55, 0, 0], kneeL: [75, 0, 0], ankleL: [-20, 0, 0], hipR: [-105, 0, 0], kneeR: [95, 0, 0], ankleR: [-45, 0, 0],
    },
    hands: { L: 'open', R: 'open' }, handTwist: { L: -85, R: 85 },
  },
};
