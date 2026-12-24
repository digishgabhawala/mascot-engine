import { curve, defineMove, swingSideways, type Pose } from '../engine/kit.ts';

/** Arms up and well out to the sides: straight up, the hair would hide them. */
const UP: Pose = {
  joints: { shoulderL: [-62, -32, 111], shoulderR: [-62, 32, -111], elbowL: [-24, 0, 0], elbowR: [-24, 0, 0], wristL: [0, 0, 0], wristR: [0, 0, 0] },
  handTwist: { L: 0, R: 0 }, hands: { L: 'open', R: 'open' },
};
/** Seconds: one bounce, the crouch before, the throw, and coming down. */
const BOUNCE = 0.42, READY = 0.40, THROW = 0.56, DOWN = 1.15;

export default defineMove({
  id: 'cheer', says: 'crouches, throws his arms up and bounces; for a milestone or launch', times: 2, needs: 'free',
  length: (times) => READY + THROW + times * BOUNCE + DOWN,
  create({ times, strength: k, pose, face, sits }) {
    const up = pose('cheer') ?? UP, high = READY + 0.46, end = READY + THROW + times * BOUNCE, happy = face('bigSmile', 'grin');
    const bounces = Array.from({ length: times }, (_, i) => READY + THROW + i * BOUNCE);
    const part = (late: number, over: number) => curve([[late, 0], [READY - 0.02 + late, -0.10], [high + late, 1 + over], [high + 0.16 + late, 1], [end + late * 0.7, 1], [end + 0.10 + late, 1 + over * 0.5], [end + 0.76 + late, -0.04], [end + DOWN, 0]]);
    const shoulder = part(0, 0.05), elbow = part(0.05, 0.10), wrist = part(0.09, 0.10);
    // Down to take a run, up on his toes, and once more for every bounce.
    const height = curve([[0, 0], [READY - 0.10, -1], [READY + 0.28, 0.62], ...bounces.flatMap((at): [number, number][] => [[at + 0.06, -0.42], [at + 0.25, 0.42]]), [end + 0.30, -0.30], [end + 0.80, 0]]);
    const pump = curve([[high, 0], ...bounces.flatMap((at): [number, number][] => [[at + 0.10, 1], [at + 0.30, -0.4]]), [end + 0.25, 0]]), glad = curve([[READY - 0.06, 0], [READY + 0.12, 1], [end + 0.50, 1], [end + 0.90, 0]]);
    const back = curve([[0.06, 0], [READY, -1], [high + 0.06, 1], [end + 0.05, 0.8], [end + 0.55, -0.15], [end + 0.95, 0]]);
    return (s) => {
      const y = height(s) * (sits ? 0 : k), heel = Math.max(0, y) * 26;
      return {
        toward: { pose: { ...up, joints: { ...up.joints, elbowL: swingSideways(up, 'elbowL', 12 * k * pump(s - 0.05)), elbowR: swingSideways(up, 'elbowR', -12 * k * pump(s - 0.05)) } }, share: { shoulderL: shoulder(s), shoulderR: shoulder(s - 0.03 * Math.sin((Math.PI * Math.min(s, end + DOWN)) / (end + DOWN))), elbowL: elbow(s), elbowR: elbow(s), wristL: wrist(s), wristR: wrist(s) } },
        hands: s > READY && s < end + 0.40 ? { L: 'open', R: 'open' } : {},
        shift: [0, y > 0 ? y * 0.045 : y * 0.060, 0], stretch: { chest: 1 + 0.045 * y, neck: 1 + 0.03 * y },
        limbs: sits ? {} : { footL: { turn: [heel, 0, 0] }, footR: { turn: [heel, 0, 0] } },
        joints: {
          shoulderL: [0, 0, -9 * k * pump(s)], shoulderR: [0, 0, 9 * k * pump(s)],
          hips: [y < 0 ? -8 * y : 0, 0, 0], spine: [-3 * k * back(s), 0, 0], chest: [-4 * k * back(s), 0, 0], neck: [-1.5 * k * back(s), 0, 0], head: [-5 * k * back(s) + 2 * k * pump(s - 0.08), 0, 0],
        },
        face: { ...(happy ? { to: happy, share: glad(s) } : {}), brows: 0.006 * k * glad(s) },
      };
    };
  },
});
