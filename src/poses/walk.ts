import { definePose } from '../engine/kit.ts';

/** One full stride per second. A movement is just a pose that depends on the time in seconds. */
export default definePose('walk', (t) => {
  const s = Math.sin(t * 2 * Math.PI);
  const c = Math.cos(t * 2 * Math.PI);
  return {
    joints: {
      hips: { turn: 6 * s }, chest: { turn: -10 * s, forward: 3 },
      hipL: { forward: 24 * -s + 4 }, hipR: { forward: 24 * s + 4 },
      kneeL: { bend: 12 + 26 * Math.max(0, -c) }, kneeR: { bend: 12 + 26 * Math.max(0, c) },
      ankleL: { bend: -8 * s }, ankleR: { bend: 8 * s },
      shoulderL: { forward: 28 * s, out: 8 }, shoulderR: { forward: -28 * s, out: 8 },
      elbowL: { bend: 24 + 12 * s }, elbowR: { bend: 24 - 12 * s },
    },
  };
});
