import { definePose, type Pose } from '../engine/kit.ts';

// Plain poses for trying out a mascot. Angles are [x, y, z] degrees; see "Joint angles" in the README.
const arms = (out: number, bend: number): Pose['joints'] => ({
  shoulderL: [0, 0, out], shoulderR: [0, 0, -out], elbowL: [-bend, 0, 0], elbowR: [-bend, 0, 0],
});

export default [
  definePose('rest', { joints: {} }),
  definePose('stand', { joints: { ...arms(9, 10), hipL: [0, 0, 3], hipR: [0, 0, -3] } }),
  definePose('t-pose', { joints: arms(90, 0), hands: { L: 'open', R: 'open' } }),
  definePose('point', {
    joints: { ...arms(9, 10), shoulderR: [-80, 0, -25], elbowR: [-6, 0, 0], chest: [0, 10, 0] },
    hands: { R: 'point' },
  }),
  definePose('hold', {
    joints: { ...arms(9, 10), shoulderR: [-15, 12, -10], elbowR: [-75, 0, 0] },
    hands: { R: 'grip' },
  }),
  definePose('sit', {
    joints: {
      hipL: [-88, 0, 6], hipR: [-88, 0, -6], kneeL: [88, 0, 0], kneeR: [88, 0, 0],
      shoulderL: [-25, 0, 6], shoulderR: [-25, 0, -6], elbowL: [-60, 0, 0], elbowR: [-60, 0, 0],
    },
  }),
  definePose('crawl', {
    joints: {
      hips: [78, 0, 0], neck: [-30, 0, 0], head: [-35, 0, 0],
      shoulderL: [-95, 0, 4], shoulderR: [-68, 0, -4], elbowL: [-8, 0, 0], elbowR: [-20, 0, 0],
      wristL: [-75, 0, 0], wristR: [-75, 0, 0],
      hipL: [-62, 0, 0], hipR: [-95, 0, 0], kneeL: [78, 0, 0], kneeR: [100, 0, 0], ankleL: [55, 0, 0], ankleR: [55, 0, 0],
    },
    hands: { L: 'open', R: 'open' }, handTwist: { L: -85, R: 85 },
  }),
];
