import { definePose, type Pose } from '../engine/kit.ts';

const arms = (out: number, bend: number): Pose['joints'] => ({
  shoulderL: { out }, shoulderR: { out }, elbowL: { bend }, elbowR: { bend },
});

export default [
  definePose('rest', { joints: {} }),
  definePose('stand', { joints: { ...arms(9, 10), hipL: { out: 3 }, hipR: { out: 3 } } }),
  definePose('t-pose', { joints: arms(90, 0), hands: { L: 'open', R: 'open' } }),
  definePose('point', {
    joints: { shoulderR: { forward: 78, out: 25 }, elbowR: { bend: 6 }, shoulderL: { out: 9 }, elbowL: { bend: 10 }, chest: { turn: 10 } },
    hands: { R: 'point' },
  }),
  definePose('hold', {
    joints: { shoulderR: { forward: 22, out: 12, twist: 15 }, elbowR: { bend: 95 }, shoulderL: { out: 9 }, elbowL: { bend: 10 } },
    hands: { R: 'grip' },
  }),
  definePose('sit', {
    joints: {
      hipL: { forward: 88, out: 6 }, hipR: { forward: 88, out: 6 }, kneeL: { bend: 88 }, kneeR: { bend: 88 },
      shoulderL: { forward: 25, out: 6 }, shoulderR: { forward: 25, out: 6 }, elbowL: { bend: 60 }, elbowR: { bend: 60 },
    },
  }),
  definePose('crawl', {
    joints: {
      hips: { forward: 78 }, neck: { forward: -30 }, head: { forward: -35 },
      shoulderL: { forward: 95, out: 4 }, shoulderR: { forward: 68, out: 4 }, elbowL: { bend: 8 }, elbowR: { bend: 20 },
      wristL: { bend: -75 }, wristR: { bend: -75 },
      hipL: { forward: 62 }, hipR: { forward: 95 }, kneeL: { bend: 78 }, kneeR: { bend: 100 }, ankleL: { bend: -55 }, ankleR: { bend: -55 },
    },
    hands: { L: 'open', R: 'open' },
  }),
];
