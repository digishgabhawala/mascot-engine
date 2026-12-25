import { curve, defineMove, wrap, type Pose, type Side, type Vec3 } from '../engine/kit.ts';

/*
 * One stride of a foot, from the moment its heel comes down (0) to the next time (1): it lies on the
 * floor and glides back under him, the heel comes up, and it swings to the front again. The other
 * foot does the same half a stride later, so for a short while both are down.
 */
/** When the toes leave the floor, and how far ahead and behind the ankle gets. All distances are shares of the length of his leg. */
const OFF = 0.60, AHEAD = 0.51, BEHIND = -0.565;
/** Degrees the heel is up; below 0 the toes are. */
const HEEL = curve([[0, -20], [0.15, 0], [0.32, 0], [0.50, 24], [OFF, 46], [0.68, 52], [0.83, 5], [0.90, -7], [0.97, -20], [1, -20]]);
/** How far the foot is off the floor. */
const LIFT = curve([[OFF, 0], [0.73, 0.146], [0.88, 0.070], [1, 0]]);
const ahead = (u: number): number => {
  if (u <= OFF) return AHEAD + ((BEHIND - AHEAD) * u) / OFF;
  // Leaves the floor and meets it again at the speed the floor has.
  const h = (u - OFF) / (1 - OFF), slope = ((BEHIND - AHEAD) * (1 - OFF)) / OFF;
  return (2 * h ** 3 - 3 * h ** 2 + 1) * BEHIND + (h ** 3 - 2 * h ** 2 + h) * slope + (3 * h ** 2 - 2 * h ** 3) * AHEAD + (h ** 3 - h ** 2) * slope;
};
/** What each foot keeps from the middle, and degrees its toes point outwards. */
const BESIDE = 0.14, OUT = 10;
/** Height of the hips over the ankles, and how far they rise and sink: as high as the legs allow without locking a knee. */
const HIGH = 0.952, BOB = 0.035;
/** Seconds of one stride, both feet. */
const STRIDE = 1.1;

/** Upright, both arms hanging the same way. */
const UP: Pose = {
  joints: { hips: [3, 0, 0], spine: [1, 0, 0], chest: [1, 0, 0], neck: [-1, 0, 0], head: [-1, 0, 0], shoulderL: [0, 0, 6], shoulderR: [0, 0, -6], elbowL: [-20, 0, 0], elbowR: [-20, 0, 0], wristL: [0, 0, 0], wristR: [0, 0, 0] },
  handTwist: { L: 0, R: 0 },
};
const ALL = { hips: 1, spine: 1, chest: 1, neck: 1, head: 1, shoulderL: 1, shoulderR: 1, elbowL: 1, elbowR: 1, wristL: 1, wristR: 1 };

export default defineMove({
  id: 'walkOnSpot', says: 'walks with long strides and stays in his place, as if the floor ran under him; for progress, on the way, a routine', times: 1, whole: true, needs: 'free',
  length: () => 4,
  create({ seconds, loop, strength: k, feet, pose }) {
    const strides = loop ? Math.max(1, Math.round(seconds / STRIDE)) : seconds / STRIDE, stroll = pose('stroll') ?? UP, { leg, below } = feet.L;
    const foot = (side: Side, u: number): { by: Vec3; turn: Vec3 } => {
      // From where this foot stands in the still scene to where the walk wants it. It turns on the ball.
      const m = side === 'L' ? 1 : -1, { left, ahead: z, yaw, ball, leg } = feet[side], was = (yaw * Math.PI) / 180, is = (m * OUT * Math.PI) / 180;
      return {
        by: [m * BESIDE * leg - left + (Math.sin(is) - Math.sin(was)) * ball, (0.35 + 0.65 * k) * LIFT(u) * leg, k * ahead(u) * leg - z + (Math.cos(is) - Math.cos(was)) * ball],
        turn: [k * HEEL(u), m * OUT - yaw, 0],
      };
    };
    return (s) => {
      // 1 when the left foot is down in front, -1 when the right one is; parts further from the hips follow a little later.
      const at = (s * strides) / seconds, step = (late = 0) => Math.cos(2 * Math.PI * (at - late)), twice = (late: number) => Math.cos(4 * Math.PI * (at - late));
      // Over the standing leg, and highest there; lowest just after a heel has come down.
      const over = Math.sin(2 * Math.PI * (at - 0.05));
      return {
        toward: { pose: stroll, share: ALL },
        limbs: { footL: foot('L', wrap(at, 1)), footR: foot('R', wrap(at + 0.5, 1)) },
        shift: [0.040 * k * over * leg, (HIGH - BOB * k * twice(0.04)) * leg - below, 0],
        joints: {
          hips: [0, -9 * k * step(0.02), -2.6 * k * over], spine: [0.8 * k * twice(0.08), 6 * k * step(0.03), 2.2 * k * over], chest: [0.6 * k * twice(0.11), 9 * k * step(0.05), 1.4 * k * over],
          neck: [0, -2.5 * k * step(0.05), -0.4 * k * over], head: [-1.0 * k * twice(0.13), -3.0 * k * step(0.06), -0.6 * k * over],
          shoulderL: [27 * k * step(0.03), 0, 0], shoulderR: [-27 * k * step(0.03), 0, 0],
          elbowL: [10 * k * step(0.09) - 7 * k, 0, 0], elbowR: [-10 * k * step(0.09) - 7 * k, 0, 0], wristL: [9 * k - 11 * k * step(0.15), 0, 0], wristR: [9 * k + 11 * k * step(0.15), 0, 0],
        },
      };
    };
  },
});
