import { definePose } from '../engine/kit.ts';

/** One full stride per second. A movement is just a pose that depends on the time in seconds. */
export default definePose('walk', (t) => {
  const s = Math.sin(t * 2 * Math.PI);
  const c = Math.cos(t * 2 * Math.PI);
  return {
    joints: {
      hips: [0, 6 * s, 0], chest: [3, -10 * s, 0],
      hipL: [24 * s - 4, 0, 0], hipR: [-24 * s - 4, 0, 0],
      kneeL: [12 + 26 * Math.max(0, -c), 0, 0], kneeR: [12 + 26 * Math.max(0, c), 0, 0],
      ankleL: [8 * s, 0, 0], ankleR: [-8 * s, 0, 0],
      shoulderL: [-28 * s, 0, 8], shoulderR: [28 * s, 0, -8],
      elbowL: [-24 - 12 * s, 0, 0], elbowR: [-24 + 12 * s, 0, 0],
    },
  };
});
